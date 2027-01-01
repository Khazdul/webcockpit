//! The Secret Service over D-Bus (GNOME's keyring, KWallet, KeePassXC). The secret goes over the
//! player's own session bus.

use std::collections::HashMap;
use zbus::export::futures_core::Stream;
use zbus::{Connection, ObjectPath, OwnedObjectPath, OwnedVariant, Proxy, Variant};

type R<T> = zbus::Result<T>;
const NAME: &str = "org.freedesktop.secrets";
const LABEL: &str = "MUME Cockpit for the desktop";

/// `path`'s methods of one kind.
async fn at<'a>(c: &Connection, path: &'a str, kind: &'static str) -> R<Proxy<'a>> {
    Proxy::new(c, NAME, path, kind).await
}
async fn service(c: &Connection) -> R<Proxy<'static>> {
    at(c, "/org/freedesktop/secrets", "org.freedesktop.Secret.Service").await
}
/// The keyring's own question to the player ("/": it has none); false when they said no.
async fn prompt(c: &Connection, path: &OwnedObjectPath) -> R<bool> {
    Ok(path.as_str() == "/" || answer(c, path).await?.is_some())
}
/// What came of its question; none when they said no.
async fn answer(c: &Connection, path: &OwnedObjectPath) -> R<Option<OwnedVariant>> {
    let p = at(c, path.as_str(), "org.freedesktop.Secret.Prompt").await?;
    let mut answers = p.receive_signal("Completed").await?;
    p.call_method("Prompt", &("",)).await?;
    let answer = std::future::poll_fn(|cx| std::pin::Pin::new(&mut answers).poll_next(cx)).await;
    let Some(m) = answer else { return Ok(None) };
    let (dismissed, what): (bool, OwnedVariant) = m.body().deserialize()?;
    Ok((!dismissed).then_some(what))
}
/// The entries for this service and folder, opened.
async fn found(c: &Connection, service_: &str, folder: &str) -> R<Vec<OwnedObjectPath>> {
    let s = service(c).await?;
    let (mut open, locked): (Vec<OwnedObjectPath>, Vec<OwnedObjectPath>) = s.call("SearchItems", &(attributes(service_, folder),)).await?;
    if !locked.is_empty() {
        let (now, ask): (Vec<OwnedObjectPath>, OwnedObjectPath) = s.call("Unlock", &(&locked,)).await?;
        open.extend(if ask.as_str() == "/" { now } else if prompt(c, &ask).await? { locked } else { vec![] });
    }
    Ok(open)
}
fn attributes<'a>(service: &'a str, folder: &'a str) -> HashMap<&'static str, &'a str> {
    HashMap::from([("application", "mumecockpit"), ("service", service), ("folder", folder)])
}
/// The bus, and a session with the keyring. First of all: Fedora's keyring (oo7) puts its question on
/// the screen only to one who has a session, and to others in a terminal that is not there.
async fn open() -> R<(Connection, OwnedObjectPath)> {
    let c = Connection::session().await?;
    let (_, path): (OwnedVariant, OwnedObjectPath) = service(&c).await?.call("OpenSession", &("plain", Variant::from(""))).await?;
    Ok((c, path))
}

pub fn read(service: &str, folder: &str) -> R<Option<String>> {
    pollster::block_on(read_it(service, folder))
}
async fn read_it(service: &str, folder: &str) -> R<Option<String>> {
    let (c, session) = open().await?;
    let Some(item) = found(&c, service, folder).await?.into_iter().next() else { return Ok(None) };
    let (secret,): ((OwnedObjectPath, Vec<u8>, Vec<u8>, String),) = {
        let m = at(&c, item.as_str(), "org.freedesktop.Secret.Item").await?.call_method("GetSecret", &(&session,)).await?;
        m.body().deserialize()?
    };
    Ok(String::from_utf8(secret.2).ok().filter(|s| !s.is_empty()))
}

/// An empty text takes the entry away.
pub fn write(service: &str, folder: &str, secret: &str) -> R<()> {
    pollster::block_on(write_it(service, folder, secret))
}
async fn write_it(service_: &str, folder: &str, secret: &str) -> R<()> {
    let (c, session) = open().await?;
    let refused = || zbus::Error::Failure("the player did not open it".into());
    if secret.is_empty() {
        for item in found(&c, service_, folder).await? {
            let ask: OwnedObjectPath = at(&c, item.as_str(), "org.freedesktop.Secret.Item").await?.call("Delete", &()).await?;
            if !prompt(&c, &ask).await? {
                return Err(refused());
            }
        }
        return Ok(());
    }
    let s = service(&c).await?;
    let mut own: OwnedObjectPath = s.call("ReadAlias", &("default",)).await?;
    if own.as_str() == "/" {
        // (KDE's first time: it makes one, and asks what it is to be locked with.)
        let about = HashMap::from([("org.freedesktop.Secret.Collection.Label", Variant::from("Default"))]);
        let (made, ask): (OwnedObjectPath, OwnedObjectPath) = s.call("CreateCollection", &(about, "default")).await?;
        own = if made.as_str() != "/" { made } else { answer(&c, &ask).await?.ok_or_else(refused)?.try_into().map_err(zbus::Error::from)? };
    }
    let (_, ask): (Vec<OwnedObjectPath>, OwnedObjectPath) = s.call("Unlock", &(vec![&own],)).await?;
    if !prompt(&c, &ask).await? {
        return Err(refused());
    }
    // (The kind is secret-tool's, so that either finds and replaces the other's.)
    let mut attributes = attributes(service_, folder);
    attributes.insert("xdg:schema", "org.freedesktop.Secret.Generic");
    let about = HashMap::from([("org.freedesktop.Secret.Item.Label", Variant::from(LABEL)), ("org.freedesktop.Secret.Item.Attributes", Variant::from(attributes))]);
    let secret = (ObjectPath::from(session.as_ref()), Vec::<u8>::new(), secret.as_bytes(), "text/plain");
    let (_, ask): (OwnedObjectPath, OwnedObjectPath) = at(&c, own.as_str(), "org.freedesktop.Secret.Collection").await?.call("CreateItem", &(about, secret, true)).await?;
    if prompt(&c, &ask).await? { Ok(()) } else { Err(refused()) }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// By hand, in a session bus and a keyring of its own: ../tools/keyring.sh.
    #[test]
    #[ignore]
    fn the_entry_is_the_one_secret_tool_has() {
        assert!(std::env::var_os("KEYRING_OF_ITS_OWN").is_some(), "never in the player's keyring: tools/keyring.sh");
        let (service, folder) = ("http://127.0.0.1:1", "/a/b å");
        let tool = |what: &[&str]| std::process::Command::new("secret-tool").args(what).args(["application", "mumecockpit", "service", service, "folder", folder]).output().unwrap().stdout;
        assert_eq!(read(service, folder).unwrap(), None);
        write(service, folder, "one å").unwrap();
        assert_eq!(tool(&["lookup"]), "one å".as_bytes());
        write(service, folder, "two").unwrap();
        assert_eq!((read(service, folder).unwrap().as_deref(), read(service, "/a").unwrap()), (Some("two"), None));
        assert_eq!(pollster::block_on(async { found(&open().await?.0, service, folder).await }).unwrap().len(), 1);
        write(service, folder, "").unwrap();
        assert!(tool(&["lookup"]).is_empty() && read(service, folder).unwrap().is_none());
    }
}
