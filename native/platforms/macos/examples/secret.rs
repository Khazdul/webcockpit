//! For `tools/keychain.sh`: `secret write <text>`, `secret read`.
#[cfg(target_os = "macos")]
fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    let (service, folder) = ("http://check.invalid", "/check");
    match &a.iter().map(|s| &**s).collect::<Vec<_>>()[..] {
        ["write", text] => println!("{}", if mumecockpit_macos::secret_write(service, folder, text) { "kept" } else { "NOT kept" }),
        ["read"] => println!("{}", mumecockpit_macos::secret_read(service, folder).unwrap_or("nothing".into())),
        _ => panic!("write <text> | read"),
    }
}
#[cfg(not(target_os = "macos"))]
fn main() {}
