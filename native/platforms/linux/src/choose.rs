//! Choosing a file: the desktop's portal for a picture; zenity or kdialog for a map, and the portal without them.

use ashpd::desktop::{ResponseError, file_chooser::{FileFilter, SelectedFiles}};
use std::path::PathBuf;
use std::process::Command;

pub fn pick_picture() -> Result<Option<PathBuf>, String> {
    portal("Add image", ["image/png", "image/jpeg", "image/webp", "image/gif", "image/bmp"].iter().fold(FileFilter::new("Pictures"), |f, m| f.mimetype(m)))
}

fn portal(title: &str, kinds: FileFilter) -> Result<Option<PathBuf>, String> {
    let ask = async { SelectedFiles::open_file().title(title).accept_label("Open").multiple(false).filter(kinds).send().await?.response() };
    match pollster::block_on(ask) {
        Ok(f) => Ok(f.uris().first().and_then(|u| from_uri(u.as_str())).map(PathBuf::from)),
        Err(ashpd::Error::Response(ResponseError::Cancelled)) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

/// `file:///a%20b` as a path.
fn from_uri(uri: &str) -> Option<String> {
    let path = uri.strip_prefix("file://")?.as_bytes();
    let mut out = vec![];
    let mut i = 0;
    while i < path.len() {
        let hex = (path[i] == b'%').then(|| path.get(i + 1..i + 3)).flatten().and_then(|h| u8::from_str_radix(std::str::from_utf8(h).ok()?, 16).ok());
        out.push(hex.unwrap_or(path[i]));
        i += if hex.is_some() { 3 } else { 1 };
    }
    String::from_utf8(out).ok()
}

pub fn pick_map() -> Result<Option<PathBuf>, String> {
    let zenity = ["--file-selection", "--title=Import map file", "--file-filter=MMapper maps | *.mm2"];
    let kdialog = ["--title", "Import map file", "--getopenfilename", ".", "*.mm2"];
    let ask = |program: &str, args: &[&str]| Command::new(program).args(args).output().ok();
    let Some(o) = ask("zenity", &zenity).or_else(|| ask("kdialog", &kdialog)) else {
        return portal("Import map file", FileFilter::new("MMapper maps").glob("*.mm2")).map_err(|e| format!("The desktop gave no file dialog: {e}"));
    };
    let path = String::from_utf8_lossy(&o.stdout).trim_end_matches('\n').to_string();
    Ok((!path.is_empty()).then(|| path.into()))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// By hand, on a desktop: opens the dialogs one after the other and says what was chosen.
    #[test]
    #[ignore]
    fn the_portals_dialogs() {
        println!("a map: {:?}", portal("Import map file", FileFilter::new("MMapper maps").glob("*.mm2")));
        println!("a picture: {:?}", pick_picture());
    }

    #[test]
    fn a_path_comes_out_of_its_address() {
        assert_eq!(from_uri("file:///home/a%20b/%C3%A5.png").unwrap(), "/home/a b/å.png");
        assert_eq!(from_uri("file:///50%").unwrap(), "/50%");
        assert!(from_uri("https://x/y").is_none());
    }
}
