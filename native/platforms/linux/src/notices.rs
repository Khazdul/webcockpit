//! The desktop's notices over D-Bus (org.freedesktop.Notifications: GNOME, KDE, swaync, mako, dunst). They
//! go no further than the player's own session bus. The bus is not met before the first notice.

use std::collections::HashMap;
use std::pin::Pin;
use std::sync::mpsc::{Receiver, Sender, channel};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use winit::raw_window_handle::{HasDisplayHandle, HasWindowHandle, RawDisplayHandle, RawWindowHandle};
use winit::window::Window;
use zbus::export::futures_core::Stream;
use zbus::{Connection, Proxy, Variant};

const NAME: &str = "org.freedesktop.Notifications";
const PATH: &str = "/org/freedesktop/Notifications";
/// The app's drawing, for a desktop that does not have it by name (an AppImage installs none).
static ICON: &[u8] = include_bytes!("../../windows/src/icon-64.rgba");

enum Say {
    Tell { key: String, title: String, body: String, urgent: bool },
    /// One, or with '' all.
    Drop(String),
    End(Sender<()>),
}
/// What stands, by the desktop's number.
type Standing = Arc<Mutex<HashMap<u32, String>>>;
type Heard = Arc<dyn Fn(Result<Option<String>, String>) + Send + Sync>;

pub struct Notices(Sender<Say>);

impl Notices {
    pub fn start(heard: impl Fn(Result<Option<String>, String>) + Send + Sync + 'static) -> Notices {
        let (tx, rx) = channel();
        let heard: Heard = Arc::new(heard);
        let _ = std::thread::Builder::new().name("notices".into()).spawn(move || run(rx, heard));
        Notices(tx)
    }
    pub fn tell(&self, key: String, title: String, body: String, urgent: bool) {
        let _ = self.0.send(Say::Tell { key, title, body, urgent });
    }
    pub fn drop(&self, key: String) {
        let _ = self.0.send(Say::Drop(key));
    }
    /// Takes all away; a desktop that does not answer is not waited for.
    pub fn end(&self) {
        let (tx, rx) = channel();
        if self.0.send(Say::End(tx)).is_ok() {
            let _ = rx.recv_timeout(Duration::from_millis(300));
        }
    }
}

fn run(rx: Receiver<Say>, heard: Heard) {
    let standing = Standing::default();
    let mut desk: Option<Desk> = None;
    for say in rx {
        let end = matches!(say, Say::End(_));
        let done = match say {
            Say::Tell { key, title, body, urgent } => {
                let met = match desk.take() {
                    Some(d) => Ok(d),
                    None => pollster::block_on(Desk::meet(&standing, &heard)),
                };
                met.and_then(|d| {
                    let told = pollster::block_on(d.tell(&standing, key, &title, &body, urgent));
                    // (After an error the next one meets the bus again: the service may have been started anew.)
                    told.map(|()| desk = Some(d))
                })
            }
            Say::Drop(key) => desk.as_ref().map_or(Ok(()), |d| pollster::block_on(d.close(&standing, &key))),
            Say::End(tx) => {
                let r = desk.as_ref().map_or(Ok(()), |d| pollster::block_on(d.close(&standing, "")));
                let _ = tx.send(());
                r
            }
        };
        if let Err(e) = done {
            heard(Err(e.to_string()));
        }
        if end {
            return;
        }
    }
}

struct Desk {
    at: Proxy<'static>,
    /// The body may have marks in it (`<b>`), so a `<` of the game's must not be one.
    markup: bool,
}

impl Desk {
    async fn meet(standing: &Standing, heard: &Heard) -> zbus::Result<Desk> {
        let c = Connection::session().await?;
        let at = Proxy::new(&c, NAME, PATH, NAME).await?;
        let can: Vec<String> = at.call("GetCapabilities", &()).await?;
        let (ear, standing, heard) = (at.clone(), standing.clone(), heard.clone());
        let _ = std::thread::Builder::new().name("notices heard".into()).spawn(move || pollster::block_on(listen(ear, standing, heard)));
        Ok(Desk { at, markup: can.iter().any(|c| c == "body-markup") })
    }
    async fn tell(&self, standing: &Standing, key: String, title: &str, body: &str, urgent: bool) -> zbus::Result<()> {
        let was = standing.lock().unwrap().iter().find(|(_, k)| **k == key).map_or(0, |(id, _)| *id);
        let body = if self.markup { body.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;") } else { body.to_string() };
        let hints = HashMap::from([
            ("desktop-entry", Variant::from("mumecockpit")),
            ("urgency", Variant::from(if urgent { 2u8 } else { 1u8 })),
            // Width, height, bytes a row, alpha, bits, channels.
            ("image-data", Variant::from((64i32, 64i32, 256i32, true, 8i32, 4i32, ICON))),
        ]);
        let id: u32 = self.at.call("Notify", &("MUME Cockpit", was, "", title, body.as_str(), &["default", "Show"][..], hints, -1i32)).await?;
        let mut all = standing.lock().unwrap();
        all.retain(|_, k| *k != key);
        all.insert(id, key);
        Ok(())
    }
    async fn close(&self, standing: &Standing, key: &str) -> zbus::Result<()> {
        let gone: Vec<u32> = {
            let mut all = standing.lock().unwrap();
            let ids = all.iter().filter(|(_, k)| key.is_empty() || *k == key).map(|(id, _)| *id).collect();
            all.retain(|_, k| !key.is_empty() && *k != key);
            ids
        };
        for id in gone {
            // (One that has gone by itself is an error to some desktops.)
            let _ = self.at.call_method("CloseNotification", &(id,)).await;
        }
        Ok(())
    }
}

/// Presses, and those the player or the desktop took away. Every program hears of every notice: only ours count.
async fn listen(at: Proxy<'static>, standing: Standing, heard: Heard) {
    let Ok(mut all) = at.receive_all_signals().await else { return };
    let mut token = None;
    while let Some(m) = std::future::poll_fn(|cx| Pin::new(&mut all).poll_next(cx)).await {
        let header = m.header();
        let what = header.member().map(|m| m.to_string()).unwrap_or_default();
        let ours = |id: &u32| standing.lock().unwrap().contains_key(id);
        match what.as_str() {
            "ActivationToken" => token = m.body().deserialize::<(u32, String)>().ok().filter(|t| ours(&t.0)).map(|t| t.1),
            "ActionInvoked" if m.body().deserialize::<(u32, String)>().is_ok_and(|a| ours(&a.0)) => heard(Ok(token.take())),
            "NotificationClosed" => {
                if let Ok((id, _)) = m.body().deserialize::<(u32, u32)>() {
                    standing.lock().unwrap().remove(&id);
                }
            }
            _ => {}
        }
    }
}

/// Puts a window in front with the word the desktop gave for it. Without one it is the desktop's to say (most mark the window instead).
pub fn bring_forward(window: &Window, token: Option<String>) {
    window.set_minimized(false);
    let (Ok(w), Ok(d)) = (window.window_handle(), window.display_handle()) else { return };
    if let (RawWindowHandle::Wayland(w), RawDisplayHandle::Wayland(d)) = (w.as_raw(), d.as_raw()) {
        if let Some(t) = token {
            // SAFETY: winit's own display and surface, which are there while the window is.
            let _ = unsafe { wayland::activate(d.display.as_ptr(), w.surface.as_ptr(), t) };
        }
        // Hyprland only marks a window that asks (`focus_on_activate` is off as it comes). The player has asked by the
        // press, so it is asked by its own way: as it has been since its settings are Lua, and as it was before.
        if std::env::var_os("HYPRLAND_INSTANCE_SIGNATURE").is_some() {
            let pid = std::process::id();
            let _ = std::thread::Builder::new().name("focus".into()).spawn(move || {
                for how in [vec![format!("hl.dsp.focus({{ window = \"pid:{pid}\" }})")], vec!["focuswindow".into(), format!("pid:{pid}")]] {
                    let done = std::process::Command::new("hyprctl").arg("dispatch").args(how).output();
                    if done.is_ok_and(|o| o.stdout.starts_with(b"ok")) {
                        return;
                    }
                }
            });
        }
    } else {
        window.focus_window();
    }
}

/// xdg-activation for a window that is there: winit has it only for one that is made.
mod wayland {
    use std::error::Error;
    use std::ffi::c_void;
    use wayland_client::backend::{Backend, ObjectId};
    use wayland_client::globals::{GlobalListContents, registry_queue_init};
    use wayland_client::protocol::{wl_registry::WlRegistry, wl_surface::WlSurface};
    use wayland_client::{Connection, Proxy, delegate_noop};
    use wayland_protocols::xdg::activation::v1::client::xdg_activation_v1::XdgActivationV1;

    struct None_;
    impl wayland_client::Dispatch<WlRegistry, GlobalListContents> for None_ {
        fn event(_: &mut Self, _: &WlRegistry, _: <WlRegistry as Proxy>::Event, _: &GlobalListContents, _: &Connection, _: &wayland_client::QueueHandle<Self>) {}
    }
    delegate_noop!(None_: ignore XdgActivationV1);

    /// SAFETY: a live `wl_display` and a live `wl_surface` of it.
    pub unsafe fn activate(display: *mut c_void, surface: *mut c_void, token: String) -> Result<(), Box<dyn Error>> {
        let c = Connection::from_backend(unsafe { Backend::from_foreign_display(display.cast()) });
        let (globals, queue) = registry_queue_init::<None_>(&c)?;
        let act: XdgActivationV1 = globals.bind(&queue.handle(), 1..=1, ())?;
        let surface = WlSurface::from_id(&c, unsafe { ObjectId::from_ptr(WlSurface::interface(), surface.cast()) }?)?;
        act.activate(token, &surface);
        act.destroy();
        c.flush()?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// By hand, on a session bus of its own with a stand-in for the desktop: ../tools/notices.sh.
    #[test]
    #[ignore]
    fn one_takes_the_place_of_the_last_and_a_press_is_heard() {
        assert!(std::env::var_os("NOTICES_OF_ITS_OWN").is_some(), "never on the player's desktop: tools/notices.sh");
        let (tx, rx) = channel();
        let n = Notices::start(move |h| _ = tx.send(h));
        n.tell("a".into(), "Borin tells you".into(), "is 1 < 2 & 3?".into(), false);
        n.tell("a".into(), "2 tells from Borin".into(), "press me".into(), true);
        assert_eq!(rx.recv_timeout(Duration::from_secs(5)).unwrap(), Ok(Some("a token".into())));
        n.tell("b".into(), "Level 28".into(), String::new(), false);
        n.end();
    }
}
