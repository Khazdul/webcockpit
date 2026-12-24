//! Notices from the desktop. Not made yet on Windows: a toast wants an AppUserModelID
//! and a shortcut in the Start menu, which the package does not make.
//! What the window itself can do (its mark, the number in its title) works here too.

use winit::window::Window;

pub struct Notices;

impl Notices {
    /// `heard`: that there are none here is said at the first one.
    pub fn start(_heard: impl Fn(Result<Option<String>, String>) + Send + Sync + 'static) -> Notices {
        Notices
    }
    pub fn tell(&self, _key: String, _title: String, _body: String, _urgent: bool) {}
    pub fn drop(&self, _key: String) {}
    pub fn end(&self) {}
}

pub fn bring_forward(window: &Window, _token: Option<String>) {
    window.set_minimized(false);
    window.focus_window();
}
