//! What the core's account code (core/cloud-shim.js) asks of the machine:
//! cryptography, gzip, requests to the service, the desktop's keyring.

use crate::js::*;
use ring::{aead, digest, hkdf, hmac, pbkdf2};
use std::io::Write as _;
use std::num::NonZeroU32;
use std::process::{Command, Stdio};
use std::time::Duration;

/// An answer to a request made with a number: a status (0: it failed, the
/// body says why), the cookie it set, its body.
pub struct Done(pub f64, pub u16, pub String, pub Vec<u8>);

/// More than any answer of the service.
const MOST: u64 = 64 << 20;

pub fn hkdf(scope: &mut Scope, a: Args, mut r: Ret) {
    struct Len(usize);
    impl hkdf::KeyType for Len {
        fn len(&self) -> usize {
            self.0
        }
    }
    let n = a.get(3).number_value(scope).unwrap_or(0.0) as usize;
    let mut out = vec![0; n];
    let prk = hkdf::Salt::new(hkdf::HKDF_SHA256, &bytes(&a, 1)).extract(&bytes(&a, 0));
    let info = bytes(&a, 2);
    match prk.expand(&[&info], Len(n)).and_then(|o| o.fill(&mut out)) {
        Ok(()) => r.set(buffer(scope, out).into()),
        Err(_) => throw(scope, "hkdf: too long"),
    }
}

/// `aes(seal, key, nonce, extra, data)`: AES-256-GCM; null when it does not open.
pub fn aes(scope: &mut Scope, a: Args, mut r: Ret) {
    let seal = a.get(0).boolean_value(scope);
    let mut data = bytes(&a, 4);
    let key = aead::UnboundKey::new(&aead::AES_256_GCM, &bytes(&a, 1)).map(aead::LessSafeKey::new);
    let nonce = aead::Nonce::try_assume_unique_for_key(&bytes(&a, 2));
    let (Ok(key), Ok(nonce)) = (key, nonce) else { return throw(scope, "aes: a bad key or nonce") };
    let extra = aead::Aad::from(bytes(&a, 3));
    let ok = if seal {
        key.seal_in_place_append_tag(nonce, extra, &mut data).is_ok()
    } else {
        match key.open_in_place(nonce, extra, &mut data).map(|p| p.len()) {
            Ok(n) => {
                data.truncate(n);
                true
            }
            Err(_) => false,
        }
    };
    if ok { r.set(buffer(scope, data).into()) } else { r.set_null() }
}
pub fn hmac(scope: &mut Scope, a: Args, mut r: Ret) {
    let tag = hmac::sign(&hmac::Key::new(hmac::HMAC_SHA256, &bytes(&a, 0)), &bytes(&a, 1));
    r.set(buffer(scope, tag.as_ref().to_vec()).into());
}
pub fn sha256(scope: &mut Scope, a: Args, mut r: Ret) {
    let d = digest::digest(&digest::SHA256, &bytes(&a, 0));
    r.set(buffer(scope, d.as_ref().to_vec()).into());
}

/// Seconds of a processor at the service's rounds, so never on the core's thread.
pub fn derive(id: f64, password: Vec<u8>, salt: Vec<u8>, rounds: u32, len: usize, done: impl FnOnce(Done) + Send + 'static) {
    std::thread::spawn(move || {
        let mut out = vec![0; len];
        let rounds = NonZeroU32::new(rounds).unwrap_or(NonZeroU32::MIN);
        pbkdf2::derive(pbkdf2::PBKDF2_HMAC_SHA256, rounds, &salt, &password, &mut out);
        done(Done(id, 200, String::new(), out));
    });
}

const CRC: [u32; 256] = {
    let (mut t, mut i) = ([0; 256], 0);
    while i < 256 {
        let (mut c, mut k) = (i as u32, 0);
        while k < 8 {
            c = if c & 1 == 1 { c >> 1 ^ 0xedb8_8320 } else { c >> 1 };
            k += 1;
        }
        t[i] = c;
        i += 1;
    }
    t
};
fn crc32(b: &[u8]) -> u32 {
    !b.iter().fold(!0u32, |c, x| c >> 8 ^ CRC[((c ^ u32::from(*x)) & 255) as usize])
}
pub fn pack_gzip(b: &[u8]) -> Vec<u8> {
    let mut out = vec![0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 3];
    out.extend(miniz_oxide::deflate::compress_to_vec(b, 6));
    out.extend(crc32(b).to_le_bytes());
    out.extend((b.len() as u32).to_le_bytes());
    out
}
pub fn unpack_gzip(b: &[u8]) -> Option<Vec<u8>> {
    if b.len() < 18 || b[..3] != [0x1f, 0x8b, 8] {
        return None;
    }
    let flags = b[3];
    let mut at = 10;
    if flags & 4 != 0 {
        at += 2 + usize::from(u16::from_le_bytes([*b.get(at)?, *b.get(at + 1)?]));
    }
    for f in [8, 16] {
        if flags & f != 0 {
            at += b.get(at..)?.iter().position(|c| *c == 0)? + 1;
        }
    }
    if flags & 2 != 0 {
        at += 2;
    }
    let end = b.len() - 8;
    // (Text packs some ten times; what claims far more is no backup.)
    let most = (b.len() * 40).clamp(MOST as usize, 1 << 30);
    let out = miniz_oxide::inflate::decompress_to_vec_with_limit(b.get(at..end)?, most).ok()?;
    (crc32(&out).to_le_bytes() == b[end..end + 4]).then_some(out)
}
/// One request; redirects are not followed (the cookie goes to the service alone).
pub fn http(id: f64, method: String, url: String, headers: Vec<(String, String)>, body: Option<Vec<u8>>, done: impl FnOnce(Done) + Send + 'static) {
    std::thread::spawn(move || {
        let ask = |family| -> Result<Done, (bool, String)> {
            let agent = ureq::Agent::config_builder()
                .http_status_as_error(false)
                .ip_family(family)
                .max_redirects(0)
                .max_redirects_will_error(false)
                .timeout_global(Some(Duration::from_secs(30 + body.as_ref().map_or(0, |b| b.len() as u64 / 50_000))))
                .user_agent(concat!("MumeCockpitDesktop/", env!("CARGO_PKG_VERSION")))
                .build()
                .new_agent();
            let mut req = ureq::http::Request::builder().method(method.as_str()).uri(&url);
            for (k, v) in &headers {
                req = req.header(k, v);
            }
            let res = match &body {
                Some(b) => agent.run(req.body(b.as_slice()).map_err(|e| (false, e.to_string()))?),
                None => agent.run(req.body(()).map_err(|e| (false, e.to_string()))?),
            };
            // Nothing was sent when there was no connection: only then may it be tried again.
            let mut res = res.map_err(|e| (matches!(e, ureq::Error::HostNotFound | ureq::Error::ConnectionFailed), e.to_string()))?;
            let cookie = res.headers().get("set-cookie").and_then(|v| v.to_str().ok()).unwrap_or("").to_string();
            let body = res.body_mut().with_config().limit(MOST).read_to_vec().map_err(|e| (false, e.to_string()))?;
            Ok(Done(id, res.status().as_u16(), cookie, body))
        };
        // IPv4 first: a machine with an IPv6 address that leads nowhere waits
        // half a minute at each address otherwise.
        use ureq::config::IpFamily::{Any, Ipv4Only};
        let got = ask(Ipv4Only).or_else(|(again, e)| if again { ask(Any) } else { Err((false, e)) });
        done(got.unwrap_or_else(|(_, e)| Done(id, 0, String::new(), e.into_bytes())));
    });
}

/// The desktop's keyring, through libsecret's own program: the secret goes
/// by a pipe, never on a command line. One entry per service and app folder.
pub struct Keyring {
    pub service: String,
    pub dir: String,
}
impl Keyring {
    fn run(&self, what: &[&str], secret: Option<&str>) -> Option<String> {
        let mut c = Command::new("secret-tool");
        c.args(what).args(["application", "mumecockpit", "service", &self.service, "folder", &self.dir]);
        c.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null());
        let mut child = c.spawn().ok()?;
        let mut pipe = child.stdin.take()?;
        if let Some(s) = secret {
            pipe.write_all(s.as_bytes()).ok()?;
        }
        drop(pipe);
        let out = child.wait_with_output().ok()?;
        out.status.success().then(|| String::from_utf8_lossy(&out.stdout).into_owned())
    }
    pub fn read(&self) -> Option<String> {
        self.run(&["lookup"], None).filter(|s| !s.is_empty())
    }
    /// An empty text takes the entry away.
    pub fn write(&self, secret: &str) -> bool {
        if secret.is_empty() {
            // (It refuses when there was none.)
            return self.run(&["clear"], None).is_some() || self.read().is_none();
        }
        self.run(&["store", "--label=MUME Cockpit for the desktop"], Some(secret)).is_some()
    }
}

/// What the owner has allowed so far on the real service. `looks` and `lookImage` open the directory of
/// shared looks too (`allowed`).
const REAL: [&str; 10] = ["profile", "script", "comm", "timers", "scriptData", "run", "settings", "character", "looks", "lookImage"];

fn on_this_machine(address: &str) -> bool {
    ["http://127.0.0.1:", "http://localhost:"].iter().any(|p| address.starts_with(p))
}

/// Whether the app counts itself among those online (core/beat.ts). `check`: started for a check, which
/// is nobody playing: only a service on this machine hears of it.
pub fn may_beat(address: &str, check: bool) -> bool {
    on_this_machine(address) || !check
}

/// The kinds this app may write to an account. The real service: those in
/// `REAL`, or the ones of them `asked` names (`--cloud-write none`: none). A service on this machine: what is asked for.
/// `check`: started for a check, whose character is nobody's: its look is never told on the real one.
pub fn may_write(address: &str, asked: Option<&str>, check: bool) -> Vec<String> {
    let here = on_this_machine(address);
    let real = address == "https://mumecockpit.com";
    let all = REAL.join(",");
    let kinds = asked.unwrap_or(if real { &all } else { "" });
    kinds.split(',').filter(|k| !k.is_empty() && *k != "none" && (here || real && REAL.contains(k) && !(check && k.starts_with("look")))).map(String::from).collect()
}

/// Whether a request may leave: inside the service's API, and an item only of a kind in `writes`.
/// The directory of shared looks is always asked; it is told of the character's look only with `looks`, and gets an
/// own image only with `lookImage` too: a guest's by its key and without a cookie, an account's with one (ADR 0173).
/// The heartbeat goes only with `beats`, and never with a cookie (`cookie`), so that it is nobody's (ADR 0147).
pub fn allowed(address: &str, writes: &[String], beats: bool, method: &str, url: &str, cookie: bool) -> bool {
    let Some(path) = url.strip_prefix(address).and_then(|p| p.strip_prefix("/api/")) else { return false };
    let bare = path.split(['?', '#']).next().unwrap_or("");
    // (A path another way round to the same place.)
    if bare.contains(['%', '\\']) || bare.split('/').any(|p| matches!(p, "" | "." | "..")) {
        return false;
    }
    if bare.get(..4).is_some_and(|p| p.eq_ignore_ascii_case("beat")) {
        return beats && !cookie && method == "POST" && path == "beat";
    }
    let looks = bare.strip_prefix("u/").unwrap_or(bare);
    if looks.get(..4).is_some_and(|p| p.eq_ignore_ascii_case("look")) {
        let may = |k: &str| writes.iter().any(|w| w == k);
        return match (method, bare) {
            ("POST", "look/find") => path == bare,
            ("GET", _) => path.starts_with("look/img/"),
            ("PUT" | "DELETE", "look") => may("looks") && !cookie && path == bare,
            ("PUT" | "DELETE", "u/look") => may("looks") && cookie && path == bare,
            ("PUT" | "DELETE", "u/look/image") => may("looks") && may("lookImage") && cookie && !path.contains('#'),
            _ => false,
        };
    }
    if method != "GET" && path.starts_with("u/runs") {
        return writes.iter().any(|w| w == "run");
    }
    if method == "GET" || !path.starts_with("u/sync/") {
        return true;
    }
    path.strip_prefix("u/sync/items/").and_then(|p| p.split_once('/')).is_some_and(|(kind, _)| writes.iter().any(|w| w == kind))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_what_the_owner_allows_is_written_to_the_real_service() {
        let real = "https://mumecockpit.com";
        let w = may_write(real, None, false);
        assert_eq!(w, ["profile", "script", "comm", "timers", "scriptData", "run", "settings", "character", "looks", "lookImage"]);
        // A check says nothing of its character's look there, also when it is asked to.
        assert_eq!(may_write(real, None, true), w[..8]);
        assert!(may_write(real, Some("looks,lookImage"), true).is_empty());
        assert_eq!(may_write(real, Some("exportDoc,profile,looks"), false), ["profile", "looks"]);
        assert!(may_write(real, Some("none"), false).is_empty());
        assert!(may_write("https://mumecockpit.com.example", Some("profile"), false).is_empty());
        assert!(may_write("http://127.0.0.1:1", None, false).is_empty());
        let ok = |m, p: &str| allowed(real, &w, false, m, &format!("{real}{p}"), true);
        assert!(ok("PUT", "/api/u/sync/items/profile/x") && ok("PUT", "/api/u/sync/items/comm/x") && ok("PUT", "/api/u/sync/items/timers/x") && ok("GET", "/api/u/sync/changes?since=0") && ok("POST", "/api/auth/login"));
        assert!(ok("PUT", "/api/u/sync/items/scriptData/x") && ok("PUT", "/api/u/sync/items/run/x") && ok("PUT", "/api/u/runs/x") && !allowed(real, &may_write(real, Some("profile"), false), false, "PUT", "https://mumecockpit.com/api/u/runs/x", true) && ok("GET", "/api/u/runs") && ok("PUT", "/api/u/sync/items/settings/x") && ok("PUT", "/api/u/sync/items/character/x") && ok("PUT", "/api/u/sync/items/script/x") && !ok("PUT", "/api/u/sync/items/exportDoc/x") && ok("PUT", "/api/u/sync/items/looks/x") && ok("PUT", "/api/u/sync/items/lookImage/x") && ok("DELETE", "/api/u/sync/items/script/x") && !ok("POST", "/api/u/sync/other"));
        assert!(!allowed(real, &w, true, "GET", "https://mumecockpit.com.example/api/config", false));
    }

    /// Every way to the directory but the two that ask: which of them are open for `w`.
    fn told(address: &str, w: &[String]) -> Vec<String> {
        let mut open = vec![];
        for m in ["PUT", "DELETE", "POST", "PATCH", "GET", "put", "delete"] {
            for p in ["look", "look/", "look?x=1", "look#x", "look/find", "look/find/x", "u/look", "u/look?name=x", "u/look/", "u/look/image?name=a&ref=b", "u/look/image?ref=b#x", "u/look/find", "LOOK", "u/Look", "x/../look", "./look", "/look", "u//look", "u/%6cook", "l%6fok", "u\\look", "u/look/image/x"] {
                for (cookie, with) in [(false, ""), (true, " with a cookie")] {
                    if allowed(address, w, true, m, &format!("{address}/api/{p}"), cookie) && (m, p) != ("POST", "look/find") {
                        open.push(format!("{m} {p}{with}"));
                    }
                }
            }
        }
        open
    }

    #[test]
    fn a_look_is_told_only_when_looks_are_written() {
        let (real, here) = ("https://mumecockpit.com", "http://127.0.0.1:1");
        let all = Some("looks,lookImage");
        for (address, w) in [(real, may_write(real, None, true)), (real, may_write(real, all, true)), (real, may_write(real, Some("none"), false)), (real, may_write(real, Some("profile,lookImage"), false)), (here, may_write(here, None, false)), (here, may_write(here, Some("profile,lookImage"), false))] {
            assert!(allowed(address, &w, true, "POST", &format!("{address}/api/look/find"), false) && allowed(address, &w, true, "GET", &format!("{address}/api/look/img/AAAAAAAAAAAAAAAAAAAAAA"), false));
            assert!(told(address, &w).is_empty(), "{address} {w:?}");
        }
        let rows = ["PUT look", "PUT u/look with a cookie", "DELETE look", "DELETE u/look with a cookie"];
        let images = ["PUT look", "PUT u/look with a cookie", "PUT u/look/image?name=a&ref=b with a cookie", "DELETE look", "DELETE u/look with a cookie", "DELETE u/look/image?name=a&ref=b with a cookie"];
        for (address, check) in [(here, true), (real, false)] {
            assert_eq!(told(address, &may_write(address, Some("looks"), check)), rows);
            assert_eq!(told(address, &may_write(address, all, check)), images);
        }
        // What the owner has allowed, and nothing else, without a word on the command line.
        assert_eq!(told(real, &may_write(real, None, false)), images);
    }

    #[test]
    fn only_a_player_is_counted_and_without_a_name() {
        let (real, here) = ("https://mumecockpit.com", "http://127.0.0.1:1");
        assert!(may_beat(real, false) && !may_beat(real, true) && may_beat(here, true) && !may_beat("http://127.0.0.1.example", true));
        let ok = |beats, m, p: &str, cookie| allowed(real, &[], beats, m, &format!("{real}/api/{p}"), cookie);
        assert!(ok(true, "POST", "beat", false));
        assert!(!ok(false, "POST", "beat", false) && !ok(true, "POST", "beat", true));
        for p in ["beat?x=1", "beat/", "Beat", "b%65at"] {
            assert!(!ok(true, "POST", p, false), "{p}");
        }
    }

    /// By hand, it needs the network: `cargo test --release -- --ignored`.
    #[test]
    #[ignore]
    fn the_service_answers_over_https() {
        let (tx, rx) = std::sync::mpsc::channel();
        let from = std::time::Instant::now();
        http(1.0, "GET".into(), "https://mumecockpit.com/api/config".into(), vec![], None, move |d| _ = tx.send(d));
        let Done(_, status, _, body) = rx.recv().unwrap();
        println!("{}", String::from_utf8_lossy(&body));
        assert_eq!(status, 200);
        assert!(from.elapsed() < Duration::from_secs(5));
    }

    #[test]
    fn gzip_goes_both_ways_and_a_broken_one_is_refused() {
        assert_eq!(crc32(b"123456789"), 0xcbf4_3926);
        let text = b"The valley opens here. ".repeat(50);
        let z = pack_gzip(&text);
        assert!(z.len() < text.len() / 4);
        assert_eq!(unpack_gzip(&z).unwrap(), text);
        let mut bad = z.clone();
        let n = bad.len();
        bad[n - 6] ^= 1;
        assert!(unpack_gzip(&bad).is_none());
        assert!(unpack_gzip(b"plain").is_none());
    }
}
