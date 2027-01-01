//! The link's time (core/link.ts): one HEAD at a time to MUME's web server,
//! on a connection that is kept, as the web client's `fetch` does.

use crate::cloud::Done;
use std::sync::Mutex;
use std::sync::mpsc::{Sender, channel};
use std::time::Duration;
use ureq::config::IpFamily;

const FILE: &str = "https://mume.org/favicon.ico";

type Ask = (String, f64, String, Box<dyn FnOnce(Done) + Send>);
static ASK: Mutex<Option<Sender<Ask>>> = Mutex::new(None);

/// Whether it may be asked: only by a player's own game at MUME, never by a check.
pub fn wanted(url: Option<&str>, check: bool) -> bool {
    !check && url.is_some_and(|u| u.starts_with("wss://mume.org/"))
}

fn agent(family: IpFamily) -> ureq::Agent {
    // (No name of ours, no cookie, nobody told of where it goes on to.)
    ureq::Agent::config_builder().http_status_as_error(false).ip_family(family).max_redirects(0).max_redirects_will_error(false).timeout_global(Some(Duration::from_secs(5))).user_agent("").build().new_agent()
}

pub fn ask(id: f64, tag: String, done: impl FnOnce(Done) + Send + 'static) {
    ask_at(FILE.into(), id, tag, done);
}
fn ask_at(file: String, id: f64, tag: String, done: impl FnOnce(Done) + Send + 'static) {
    let mut to = ASK.lock().unwrap();
    let to = to.get_or_insert_with(|| {
        let (tx, rx) = channel::<Ask>();
        let run = move || {
            // IPv4 first, as in cloud.rs; what works is stayed with.
            let mut with = agent(IpFamily::Ipv4Only);
            for (file, id, tag, done) in rx {
                let url = format!("{file}?lp={}", tag.chars().filter(char::is_ascii_alphanumeric).take(16).collect::<String>());
                let got = with.head(&url).call().or_else(|e| match e {
                    ureq::Error::HostNotFound | ureq::Error::ConnectionFailed => {
                        with = agent(IpFamily::Any);
                        with.head(&url).call()
                    }
                    e => Err(e),
                });
                done(match got {
                    Ok(r) => Done(id, r.status().as_u16(), String::new(), vec![]),
                    Err(e) => Done(id, 0, String::new(), e.to_string().into_bytes()),
                });
            }
        };
        let _ = std::thread::Builder::new().name("link time".into()).spawn(run);
        tx
    });
    let _ = to.send((file, id, tag, Box::new(done)));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_game_at_mume_is_timed() {
        assert!(wanted(Some("wss://mume.org/ws-play/"), false));
        assert!(!wanted(Some("wss://mume.org/ws-play/"), true));
        assert!(!wanted(Some("ws://127.0.0.1:1/"), false));
        assert!(!wanted(None, false));
    }

    /// A server of the test's own, never MUME's.
    #[test]
    fn one_small_question_at_a_time_on_one_connection() {
        use std::io::{Read, Write};
        let l = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let file = format!("http://{}/favicon.ico", l.local_addr().unwrap());
        let server = std::thread::spawn(move || {
            let (mut s, _) = l.accept().unwrap();
            let mut heard = String::new();
            for _ in 0..3 {
                let mut b = [0; 2048];
                let n = s.read(&mut b).unwrap();
                heard += &String::from_utf8_lossy(&b[..n]);
                s.write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 15086\r\n\r\n").unwrap();
            }
            heard
        });
        let (tx, rx) = channel();
        for i in 0..3 {
            let tx = tx.clone();
            ask_at(file.clone(), i.into(), format!("t{i}&x"), move |d| tx.send(d).unwrap());
            assert_eq!(rx.recv_timeout(Duration::from_secs(12)).unwrap().1, 200);
        }
        let heard = server.join().unwrap();
        assert!(heard.contains("HEAD /favicon.ico?lp=t2x HTTP/1.1"), "{heard}");
        assert!(!heard.to_lowercase().contains("cookie") && !heard.to_lowercase().contains("cockpit"), "{heard}");
    }
}
