//! What the core writes and takes away in the player's folder (settings, profiles, the day's copy of the account), on a
//! thread of its own: a disk may take seconds, and the game's text goes through the core's thread. One after the
//! other, in the order they were asked for; a file is replaced whole or not at all (`folder::replace`).
//!
//! As with `store.rs`: at an end in order all of it is on the disk (`sync`), and so it is when something in the app
//! fails (`ending.rs`). A program that is killed outright loses what the disk had not taken yet; the file
//! is then as it was before.

use std::collections::VecDeque;
use std::io;
use std::path::PathBuf;
use std::sync::atomic::{AtomicUsize, Ordering::SeqCst};
use std::sync::{Arc, Condvar, Mutex, MutexGuard};

pub enum What {
    /// `soon`: it may be lost with the machine's power (`folder::replace_soon`).
    Write { text: String, soon: bool },
    /// A place the player chose: neither the file nor its folder is made private.
    Export { text: String },
    /// (One that is not there is gone too.)
    Remove,
}
/// So many are asked for and not done.
static LEFT: AtomicUsize = AtomicUsize::new(0);
pub fn left() -> usize {
    LEFT.load(SeqCst)
}

type Then = Box<dyn FnOnce(&io::Result<()>) + Send>;
struct Job {
    path: PathBuf,
    what: What,
    then: Vec<Then>,
}
#[derive(Default)]
struct State {
    waiting: VecDeque<Job>,
    busy: bool,
    ended: bool,
}
#[derive(Default)]
struct Shared {
    state: Mutex<State>,
    turn: Condvar,
}
impl Shared {
    fn state(&self) -> MutexGuard<'_, State> {
        self.state.lock().unwrap_or_else(|e| e.into_inner())
    }
}

pub struct Files(Arc<Shared>);

fn work(path: &std::path::Path, what: &What) -> io::Result<()> {
    match what {
        What::Write { text, soon: true } => crate::folder::replace_soon(path, text),
        What::Write { text, soon: false } => crate::folder::replace(path, text, true),
        What::Export { text } => crate::folder::replace(path, text, false),
        What::Remove => match std::fs::remove_file(path) {
            Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(()),
            r => r,
        },
    }
}

impl Files {
    pub fn start() -> Files {
        Files::with(work)
    }
    fn with(work: impl Fn(&std::path::Path, &What) -> io::Result<()> + Send + 'static) -> Files {
        let all = Arc::new(Shared::default());
        let mine = all.clone();
        let run = move || {
            loop {
                let job = {
                    let mut s = mine.state();
                    s.busy = false;
                    mine.turn.notify_all();
                    loop {
                        if let Some(j) = s.waiting.pop_front() {
                            s.busy = true;
                            break j;
                        }
                        if s.ended {
                            return;
                        }
                        s = mine.turn.wait(s).unwrap_or_else(|e| e.into_inner());
                    }
                };
                let done = crate::trace::took("file", || work(&job.path, &job.what));
                LEFT.fetch_sub(1, SeqCst);
                for then in job.then {
                    then(&done);
                }
            }
        };
        std::thread::Builder::new().name("files".into()).spawn(run).expect("files thread");
        Files(all)
    }

    /// Comes back at once. `then` hears how it went, on the other thread.
    pub fn ask(&self, path: PathBuf, what: What, then: impl FnOnce(&io::Result<()>) + Send + 'static) {
        let mut s = self.0.state();
        // The same file again before its turn has come (a slider that is dragged): the newer text is written, once.
        // Only when nothing was asked for between the two, so that the order holds.
        if let (Some(last), What::Write { text, soon }) = (s.waiting.back_mut(), &what)
            && last.path == path
            && let What::Write { text: old, soon: old_soon } = &mut last.what
        {
            old.clone_from(text);
            *old_soon &= *soon;
            last.then.push(Box::new(then));
            return;
        }
        LEFT.fetch_add(1, SeqCst);
        s.waiting.push_back(Job { path, what, then: vec![Box::new(then)] });
        self.0.turn.notify_all();
    }

    /// Comes back when all that was asked for before it is done, or has failed.
    pub fn sync(&self) {
        let mut s = self.0.state();
        while s.busy || !s.waiting.is_empty() {
            s = self.0.turn.wait(s).unwrap_or_else(|e| e.into_inner());
        }
    }
}
impl Drop for Files {
    fn drop(&mut self) {
        self.0.state().ended = true;
        self.0.turn.notify_all();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::mpsc::{Receiver, Sender, channel};
    use std::time::{Duration, Instant};

    /// A disk that does one thing for each word it gets, and tells what it did.
    fn slow() -> (Files, Sender<()>, Receiver<String>) {
        let ((go, gone), (tx, did)) = (channel(), channel());
        let f = Files::with(move |p, w| {
            gone.recv().unwrap();
            let p = p.display();
            tx.send(match w {
                What::Write { text, soon } => format!("{p}={text}{}", if *soon { " soon" } else { "" }),
                What::Export { text } => format!("{p}:={text}"),
                What::Remove => format!("-{p}"),
            })
            .unwrap();
            Ok(())
        });
        (f, go, did)
    }
    fn put(text: &str) -> What {
        What::Write { text: text.into(), soon: false }
    }

    #[test]
    fn nobody_waits_for_a_slow_disk_and_the_order_holds() {
        let (f, go, did) = slow();
        let heard = Arc::new(Mutex::new(vec![]));
        let ask = |p: &str, w| {
            let (h, p2) = (heard.clone(), p.to_string());
            f.ask(p.into(), w, move |r| h.lock().unwrap().push((p2, r.is_ok())));
        };
        let begun = Instant::now();
        ask("a", put("1"));
        while !f.0.state().busy {
            std::thread::yield_now();
        }
        for i in 2..=50 {
            ask("a", put(&i.to_string()));
        }
        // (A profile that gets another name: the old one goes only after the new one is there.)
        ask("b", put("new"));
        ask("a", What::Remove);
        ask("a", put("51"));
        ask("a", What::Write { text: "52".into(), soon: true });
        assert!(begun.elapsed() < Duration::from_millis(500));
        for _ in 0..6 {
            let _ = go.send(());
        }
        f.sync();
        assert_eq!(did.try_iter().collect::<Vec<_>>(), ["a=1", "a=50", "b=new", "-a", "a=52"]);
        // Everybody who asked has an answer.
        let heard = heard.lock().unwrap();
        assert!(heard.len() == 54 && heard.iter().all(|h| h.1));
    }

    #[test]
    fn a_close_waits_until_all_is_on_the_disk() {
        let d = std::env::temp_dir().join(format!("mumecockpit-test-{}-files", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        let f = Files::with(|p, w| {
            std::thread::sleep(Duration::from_millis(30));
            work(p, w)
        });
        for (name, text) in [("settings.json", "1"), ("profiles/a.tin", "a"), ("settings.json", "2"), ("profiles/a.tin", "b")] {
            f.ask(d.join(name), put(text), |r| assert!(r.is_ok()));
        }
        f.sync();
        let read = |n: &str| std::fs::read_to_string(d.join(n)).unwrap();
        assert_eq!((read("settings.json"), read("profiles/a.tin")), ("2".into(), "b".into()));
        // One that cannot be written says so, and the next is.
        let (tx, rx) = channel();
        f.ask(d.join("settings.json/x"), put("x"), move |r| _ = tx.send(r.is_err()));
        f.ask(d.join("settings.json"), put("3"), |_| ());
        f.sync();
        assert!(rx.recv().unwrap());
        assert_eq!(read("settings.json"), "3");
        assert_eq!(std::fs::read_dir(&d).unwrap().count(), 2); // (no half file is left)
        drop(f);
        std::fs::remove_dir_all(d).unwrap();
    }
}
