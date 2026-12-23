//! The game connection: MUME's WebSocket (as the web client's, ADR 0002) or
//! plain TCP (the bench, a proxy). Reading has a thread of its own; writing
//! happens at once on the caller's thread.

use polling::{Event, Events, Poller};
use std::io::{ErrorKind, Read, Write};
use std::net::{TcpStream, ToSocketAddrs};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tungstenite::{Error, Message, WebSocket, client::IntoClientRequest, stream::MaybeTlsStream};

/// A connection that is not up by then is given up, and so is each step of what is said first.
const PATIENCE: Duration = Duration::from_secs(15);
/// What was sent and nobody has acknowledged for so long says that the link is
/// dead. The core asks the game for a sign every 10 s, so one that dies in
/// silence is found within 30 s, and within 20 after a command. A phone's link
/// that changes mast or goes through a short tunnel is back sooner; the
/// system's own patience is some 15 minutes.
const DEAD: Duration = Duration::from_secs(20);
/// Silence before the system asks by itself (at the login the core does not), and between its questions.
const ASK: (Duration, Duration) = (Duration::from_secs(10), Duration::from_secs(5));
/// A sleep shorter than this is none.
const NAP: Duration = Duration::from_secs(5);

#[derive(Clone, Debug)]
pub enum Address {
    /// `wss://…`, or `ws://…` for tests.
    Web(String),
    Tcp(String),
}

pub enum NetEvent {
    Open,
    Data(Vec<u8>),
    /// The computer has slept: the link may be dead and nobody has said so.
    Woke,
    /// The end, with the reason in the words the web client's socket uses.
    Closed(String),
}

enum Sock {
    Web(Box<WebSocket<MaybeTlsStream<TcpStream>>>),
    Tcp(TcpStream),
}

#[derive(Clone, Default)]
pub struct Conn(Arc<Mutex<Option<Sock>>>, Arc<AtomicBool>);

/// How long the computer has slept since it was started.
fn slept() -> Duration {
    let clock = |id| {
        let mut t = libc::timespec { tv_sec: 0, tv_nsec: 0 };
        // SAFETY: fills in `t`.
        unsafe { libc::clock_gettime(id, &mut t) };
        Duration::new(t.tv_sec as u64, t.tv_nsec as u32)
    };
    let up = clock(libc::CLOCK_MONOTONIC);
    clock(libc::CLOCK_BOOTTIME).saturating_sub(up)
}

/// Each of the name's addresses in turn, IPv4 first: one that leads nowhere
/// does not take the time of the others.
fn reach(at: impl ToSocketAddrs, patience: Duration) -> Result<TcpStream, String> {
    let mut all: Vec<_> = at.to_socket_addrs().map_err(|e| e.to_string())?.collect();
    all.sort_by_key(|a| a.is_ipv6());
    let mut why = "the name has no address".to_string();
    let end = Instant::now() + patience;
    for (i, a) in all.iter().enumerate() {
        let left = end.saturating_duration_since(Instant::now()) / (all.len() - i) as u32;
        if left.is_zero() {
            break;
        }
        match TcpStream::connect_timeout(a, left) {
            Ok(s) => {
                s.set_read_timeout(Some(patience)).and_then(|_| s.set_write_timeout(Some(patience))).map_err(|e| e.to_string())?;
                return Ok(s);
            }
            Err(e) if e.kind() == ErrorKind::TimedOut => why = "no answer".into(),
            Err(e) => why = e.to_string(),
        }
    }
    Err(why)
}

/// The system watches over the link: one that is dead ends with `TimedOut`.
fn watch(s: &TcpStream, dead: Duration, (idle, between): (Duration, Duration)) -> std::io::Result<()> {
    use std::os::fd::AsRawFd;
    let set = |level, name, v: libc::c_int| {
        // SAFETY: an int for an option that takes one, on a socket that is open.
        match unsafe { libc::setsockopt(s.as_raw_fd(), level, name, (&raw const v).cast(), size_of_val(&v) as libc::socklen_t) } {
            0 => Ok(()),
            _ => Err(std::io::Error::last_os_error()),
        }
    };
    set(libc::SOL_SOCKET, libc::SO_KEEPALIVE, 1)?;
    set(libc::IPPROTO_TCP, libc::TCP_KEEPIDLE, idle.as_secs() as _)?;
    set(libc::IPPROTO_TCP, libc::TCP_KEEPINTVL, between.as_secs() as _)?;
    set(libc::IPPROTO_TCP, libc::TCP_USER_TIMEOUT, dead.as_millis() as _)
}

fn tcp_of(w: &WebSocket<MaybeTlsStream<TcpStream>>) -> &TcpStream {
    match w.get_ref() {
        MaybeTlsStream::Plain(s) => s,
        MaybeTlsStream::Rustls(s) => &s.sock,
        _ => unreachable!("only rustls is built in"),
    }
}

impl Conn {
    /// Connects in the background; `emit` gets the events, `Closed` last.
    pub fn open(addr: Address, emit: impl Fn(NetEvent) + Send + 'static) -> Conn {
        Conn::open_within(PATIENCE, addr, emit)
    }
    fn open_within(patience: Duration, addr: Address, emit: impl Fn(NetEvent) + Send + 'static) -> Conn {
        let conn = Conn::default();
        let me = conn.clone();
        std::thread::Builder::new()
            .name("net".into())
            .spawn(move || {
                let end = me.run(patience, &addr, &emit).unwrap_or_else(|e| e);
                *me.0.lock().unwrap() = None;
                emit(NetEvent::Closed(end));
            })
            .expect("net thread");
        conn
    }

    fn run(&self, patience: Duration, addr: &Address, emit: &impl Fn(NetEvent)) -> Result<String, String> {
        let fail = |e: &dyn std::fmt::Display| format!("connection failed: {e}");
        let sock = match addr {
            Address::Tcp(a) => Sock::Tcp(reach(a.as_str(), patience).map_err(|e| fail(&e))?),
            Address::Web(url) => {
                let mut req = url.as_str().into_client_request().map_err(|e| fail(&e))?;
                req.headers_mut().insert("Sec-WebSocket-Protocol", "binary".parse().unwrap());
                let host = req.uri().host().unwrap_or("").trim_matches(['[', ']']).to_string();
                let port = req.uri().port_u16().unwrap_or(if req.uri().scheme_str() == Some("ws") { 80 } else { 443 });
                let s = reach((host.as_str(), port), patience).map_err(|e| fail(&e))?;
                Sock::Web(Box::new(tungstenite::client_tls(req, s).map_err(|e| match e {
                    // The answer did not come in time.
                    tungstenite::HandshakeError::Interrupted(_) => fail(&"no answer"),
                    tungstenite::HandshakeError::Failure(Error::Io(e)) if matches!(e.kind(), ErrorKind::WouldBlock | ErrorKind::TimedOut) => fail(&"no answer"),
                    e => fail(&e),
                })?.0))
            }
        };
        let tcp = match &sock {
            Sock::Tcp(s) => s.try_clone(),
            Sock::Web(w) => tcp_of(w).try_clone(),
        }
        .map_err(|e| fail(&e))?;
        tcp.set_nodelay(true).and_then(|_| tcp.set_nonblocking(true)).map_err(|e| fail(&e))?;
        // (Without it the link is as good; it only dies more slowly.)
        if let Err(e) = watch(&tcp, DEAD, ASK) {
            crate::log::say(&format!("net: {e}"));
        }
        {
            let mut mine = self.0.lock().unwrap();
            // (Given up while it was on its way.)
            if self.1.load(Ordering::SeqCst) {
                return Ok("closed by client".into());
            }
            *mine = Some(sock);
        }
        emit(NetEvent::Open);
        let mut naps = slept();

        let poller = Poller::new().map_err(|e| fail(&e))?;
        // SAFETY: `tcp` outlives the poller's use of it, and is deleted below.
        unsafe { poller.add(&tcp, Event::readable(0)) }.map_err(|e| fail(&e))?;
        let mut events = Events::new();
        let mut buf = vec![0u8; 65536];
        // As the web's socket says it (`isLinkLoss`), and why: core/main.ts has words for it.
        let lost = |e: &std::io::Error| match e.kind() {
            ErrorKind::TimedOut => format!("closed by server (code 1006): no answer for {} s", DEAD.as_secs()),
            _ => format!("closed by server (code 1006): {e}"),
        };
        let end = loop {
            let mut got = vec![];
            let mut end = None;
            {
                let mut sock = self.0.lock().unwrap();
                match sock.as_mut() {
                    None => end = Some("closed by client".to_string()),
                    Some(Sock::Tcp(s)) => match s.read(&mut buf) {
                        Ok(0) => end = Some("closed by server".into()),
                        Ok(n) => got.extend_from_slice(&buf[..n]),
                        Err(e) if e.kind() == ErrorKind::WouldBlock => {}
                        Err(e) => end = Some(lost(&e)),
                    },
                    Some(Sock::Web(w)) => match w.read() {
                        Ok(Message::Binary(b)) => got.extend_from_slice(&b),
                        Ok(Message::Text(t)) => got.extend_from_slice(t.as_bytes()),
                        Ok(Message::Close(f)) => end = Some(f.map_or("closed by server (code 1005)".into(), |f| format!("closed by server (code {})", u16::from(f.code)))),
                        Ok(_) => continue,
                        Err(Error::Io(e)) if e.kind() == ErrorKind::WouldBlock => {}
                        Err(Error::Io(e)) if e.kind() == ErrorKind::TimedOut => end = Some(lost(&e)),
                        Err(_) => end = Some("closed by server (code 1006)".into()),
                    },
                }
            }
            if let Some(e) = end {
                break e;
            }
            if !got.is_empty() {
                emit(NetEvent::Data(got));
                continue;
            }
            let _ = poller.modify(&tcp, Event::readable(0));
            events.clear();
            // The timeout only serves a close from our side.
            let _ = poller.wait(&mut events, Some(Duration::from_millis(500)));
            // (Asked only when the game is quiet: text that comes says that the link lives.)
            if events.is_empty() {
                let now = slept();
                if now.saturating_sub(naps) >= NAP {
                    emit(NetEvent::Woke);
                }
                naps = now;
            }
            // What a full socket kept back goes out here.
            if let Some(Sock::Web(w)) = self.0.lock().unwrap().as_mut() {
                let _ = w.flush();
            }
        };
        let _ = poller.delete(&tcp);
        Ok(end)
    }

    pub fn send(&self, bytes: &[u8]) {
        match self.0.lock().unwrap().as_mut() {
            Some(Sock::Web(w)) => {
                let _ = w.send(Message::binary(bytes.to_vec()));
            }
            Some(Sock::Tcp(s)) => {
                // Commands are small; a full buffer means the link is dead.
                let _ = s.write_all(bytes);
            }
            None => {}
        }
    }

    pub fn close(&self) {
        let was = {
            let mut mine = self.0.lock().unwrap();
            self.1.store(true, Ordering::SeqCst);
            mine.take()
        };
        if let Some(Sock::Web(mut w)) = was {
            let _ = w.close(None);
            let _ = w.flush();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::TcpListener;
    use std::sync::mpsc::channel;

    /// Both kinds of address against a small echo server of their own.
    fn echo(web: bool) {
        let l = TcpListener::bind("127.0.0.1:0").unwrap();
        let at = l.local_addr().unwrap();
        let server = std::thread::spawn(move || {
            let (s, _) = l.accept().unwrap();
            if web {
                #[allow(clippy::result_large_err)]
                let mut w = tungstenite::accept_hdr(s, |r: &tungstenite::handshake::server::Request, mut a: tungstenite::handshake::server::Response| {
                    a.headers_mut().insert("Sec-WebSocket-Protocol", r.headers()["Sec-WebSocket-Protocol"].clone());
                    Ok(a)
                })
                .unwrap();
                let m = w.read().unwrap();
                w.send(m).unwrap();
                let _ = w.read(); // the client's close
            } else {
                let mut s = s;
                let mut b = [0; 16];
                let n = s.read(&mut b).unwrap();
                s.write_all(&b[..n]).unwrap();
            }
        });
        let (tx, rx) = channel();
        let conn = Conn::open(if web { Address::Web(format!("ws://{at}/")) } else { Address::Tcp(at.to_string()) }, move |e| tx.send(e).unwrap());
        let next = || rx.recv_timeout(Duration::from_secs(5)).unwrap();
        assert!(matches!(next(), NetEvent::Open));
        conn.send(b"look\n");
        assert!(matches!(next(), NetEvent::Data(d) if d == b"look\n"));
        if web {
            conn.close();
        }
        assert!(matches!(next(), NetEvent::Closed(r) if r == if web { "closed by client" } else { "closed by server" }));
        server.join().unwrap();
    }

    /// One that takes the connection and says nothing, as a dead proxy.
    #[test]
    fn what_never_answers_is_given_up() {
        let l = TcpListener::bind("127.0.0.1:0").unwrap();
        let (tx, rx) = channel();
        let begun = Instant::now();
        let _conn = Conn::open_within(Duration::from_millis(300), Address::Web(format!("ws://{}/", l.local_addr().unwrap())), move |e| tx.send(e).unwrap());
        assert!(matches!(rx.recv_timeout(Duration::from_secs(5)).unwrap(), NetEvent::Closed(r) if r == "connection failed: no answer"));
        assert!(begun.elapsed() < Duration::from_secs(3));
    }

    /// Closed before it is up: it never opens, and does not stay behind.
    #[test]
    fn one_given_up_on_its_way_never_opens() {
        let l = TcpListener::bind("127.0.0.1:0").unwrap();
        let (tx, rx) = channel();
        let conn = Conn::open(Address::Web(format!("ws://{}/", l.local_addr().unwrap())), move |e| tx.send(e).unwrap());
        let (s, _) = l.accept().unwrap();
        conn.close();
        #[allow(clippy::result_large_err)]
        let _ = tungstenite::accept_hdr(s, |r: &tungstenite::handshake::server::Request, mut a: tungstenite::handshake::server::Response| {
            a.headers_mut().insert("Sec-WebSocket-Protocol", r.headers()["Sec-WebSocket-Protocol"].clone());
            Ok(a)
        });
        assert!(matches!(rx.recv_timeout(Duration::from_secs(5)).unwrap(), NetEvent::Closed(r) if r == "closed by client"));
    }

    /// With packets really lost, in a network of its own: tools/dead-link.sh.
    #[test]
    #[ignore]
    fn a_link_that_dies_without_a_word_is_found() {
        let drops = |on: bool| {
            let rules = if on { "add table inet t; add chain inet t c { type filter hook output priority 0; policy drop; }" } else { "delete table inet t" };
            assert!(std::process::Command::new("nft").arg(rules).status().unwrap().success());
        };
        for say in [true, false] {
            let l = TcpListener::bind("127.0.0.1:0").unwrap();
            let (tx, rx) = channel();
            let conn = Conn::open(Address::Tcp(l.local_addr().unwrap().to_string()), move |e| tx.send(e).unwrap());
            let _server = l.accept().unwrap();
            assert!(matches!(rx.recv_timeout(Duration::from_secs(5)).unwrap(), NetEvent::Open));
            // Gone for ten seconds, and back: it lives.
            drops(true);
            conn.send(b"look\n");
            assert!(rx.recv_timeout(Duration::from_secs(10)).is_err());
            drops(false);
            assert!(rx.recv_timeout(Duration::from_secs(15)).is_err(), "a link that came back lives");
            drops(true);
            let begun = Instant::now();
            if say {
                conn.send(b"flee\n");
            }
            let end = rx.recv_timeout(Duration::from_secs(60)).unwrap();
            let took = begun.elapsed().as_secs_f32();
            drops(false);
            println!("{}: found after {took:.1} s", if say { "after a command" } else { "in silence" });
            assert!(matches!(end, NetEvent::Closed(r) if r == "closed by server (code 1006): no answer for 20 s"));
            assert!((10.0..32.0).contains(&took));
        }
    }

    #[test]
    fn websocket() {
        echo(true);
    }
    #[test]
    fn tcp() {
        echo(false);
    }
}
