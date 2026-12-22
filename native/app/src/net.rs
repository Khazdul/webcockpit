//! The game connection: MUME's WebSocket (as the web client's, ADR 0002) or
//! plain TCP (the bench, a proxy). Reading has a thread of its own; writing
//! happens at once on the caller's thread.

use polling::{Event, Events, Poller};
use std::io::{ErrorKind, Read, Write};
use std::net::TcpStream;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tungstenite::{Error, Message, WebSocket, client::IntoClientRequest, stream::MaybeTlsStream};

#[derive(Clone, Debug)]
pub enum Address {
    /// `wss://…`, or `ws://…` for tests.
    Web(String),
    Tcp(String),
}

pub enum NetEvent {
    Open,
    Data(Vec<u8>),
    /// The end, with the reason in the words the web client's socket uses.
    Closed(String),
}

enum Sock {
    Web(Box<WebSocket<MaybeTlsStream<TcpStream>>>),
    Tcp(TcpStream),
}

#[derive(Clone, Default)]
pub struct Conn(Arc<Mutex<Option<Sock>>>);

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
        let conn = Conn::default();
        let me = conn.clone();
        std::thread::Builder::new()
            .name("net".into())
            .spawn(move || {
                let end = me.run(&addr, &emit).unwrap_or_else(|e| e);
                *me.0.lock().unwrap() = None;
                emit(NetEvent::Closed(end));
            })
            .expect("net thread");
        conn
    }

    fn run(&self, addr: &Address, emit: &impl Fn(NetEvent)) -> Result<String, String> {
        let fail = |e: &dyn std::fmt::Display| format!("connection failed: {e}");
        let sock = match addr {
            Address::Tcp(a) => Sock::Tcp(TcpStream::connect(a).map_err(|e| fail(&e))?),
            Address::Web(url) => {
                let mut req = url.as_str().into_client_request().map_err(|e| fail(&e))?;
                req.headers_mut().insert("Sec-WebSocket-Protocol", "binary".parse().unwrap());
                Sock::Web(Box::new(tungstenite::connect(req).map_err(|e| fail(&e))?.0))
            }
        };
        let tcp = match &sock {
            Sock::Tcp(s) => s.try_clone(),
            Sock::Web(w) => tcp_of(w).try_clone(),
        }
        .map_err(|e| fail(&e))?;
        tcp.set_nodelay(true).and_then(|_| tcp.set_nonblocking(true)).map_err(|e| fail(&e))?;
        *self.0.lock().unwrap() = Some(sock);
        emit(NetEvent::Open);

        let poller = Poller::new().map_err(|e| fail(&e))?;
        // SAFETY: `tcp` outlives the poller's use of it, and is deleted below.
        unsafe { poller.add(&tcp, Event::readable(0)) }.map_err(|e| fail(&e))?;
        let mut events = Events::new();
        let mut buf = vec![0u8; 65536];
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
                        Err(e) => end = Some(format!("closed by server (code 1006): {e}")),
                    },
                    Some(Sock::Web(w)) => match w.read() {
                        Ok(Message::Binary(b)) => got.extend_from_slice(&b),
                        Ok(Message::Text(t)) => got.extend_from_slice(t.as_bytes()),
                        Ok(Message::Close(f)) => end = Some(f.map_or("closed by server (code 1005)".into(), |f| format!("closed by server (code {})", u16::from(f.code)))),
                        Ok(_) => continue,
                        Err(Error::Io(e)) if e.kind() == ErrorKind::WouldBlock => {}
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
        if let Some(Sock::Web(w)) = self.0.lock().unwrap().take().as_mut() {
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

    #[test]
    fn websocket() {
        echo(true);
    }
    #[test]
    fn tcp() {
        echo(false);
    }
}
