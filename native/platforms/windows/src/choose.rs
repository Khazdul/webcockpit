//! Choosing a file: Windows's own dialog. It belongs to no window of ours, so
//! the game goes on behind it.

use std::os::windows::ffi::OsStringExt;
use std::path::PathBuf;
use windows::Win32::Foundation::ERROR_CANCELLED;
use windows::Win32::System::Com::{CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED, COINIT_DISABLE_OLE1DDE, CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize};
use windows::Win32::UI::Shell::{Common::COMDLG_FILTERSPEC, FOS_FILEMUSTEXIST, FOS_FORCEFILESYSTEM, FOS_NOCHANGEDIR, FileOpenDialog, IFileOpenDialog, SIGDN_FILESYSPATH};
use windows::core::{PCWSTR, Result, w};

pub fn pick_picture() -> std::result::Result<Option<PathBuf>, String> {
    pick(w!("Add image"), w!("Pictures"), w!("*.png;*.jpg;*.jpeg;*.webp;*.gif;*.bmp"))
}
pub fn pick_map() -> std::result::Result<Option<PathBuf>, String> {
    pick(w!("Import map file"), w!("MMapper maps"), w!("*.mm2"))
}

/// (On a thread of its own: the dialog wants COM in a way that the caller's may not have.)
fn pick(title: PCWSTR, what: PCWSTR, files: PCWSTR) -> std::result::Result<Option<PathBuf>, String> {
    let (title, what, files) = (Text(title), Text(what), Text(files));
    let ask = move || {
        // SAFETY: COM is this thread's, from before the dialog to after it.
        unsafe {
            CoInitializeEx(None, COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE).ok()?;
            let got = dialog(&title, &what, &files);
            CoUninitialize();
            got
        }
    };
    let got = std::thread::Builder::new().name("dialog".into()).spawn(ask).map_err(|e| e.to_string())?.join().map_err(|_| "the dialog failed")?;
    match got {
        Ok(p) => Ok(Some(p)),
        Err(e) if e.code() == ERROR_CANCELLED.to_hresult() => Ok(None),
        Err(e) => Err(e.message()),
    }
}

/// A text of the program's own.
struct Text(PCWSTR);
// SAFETY: it is never written and never goes away.
unsafe impl Send for Text {}

/// # Safety
/// COM is begun on this thread, with a message loop of its own allowed.
unsafe fn dialog(title: &Text, what: &Text, files: &Text) -> Result<PathBuf> {
    // SAFETY: the caller's word; the texts live for ever.
    unsafe {
        let d: IFileOpenDialog = CoCreateInstance(&FileOpenDialog, None, CLSCTX_INPROC_SERVER)?;
        d.SetTitle(title.0)?;
        d.SetFileTypes(&[COMDLG_FILTERSPEC { pszName: what.0, pszSpec: files.0 }])?;
        d.SetOptions(d.GetOptions()? | FOS_FORCEFILESYSTEM | FOS_FILEMUSTEXIST | FOS_NOCHANGEDIR)?;
        d.Show(None)?;
        let name = d.GetResult()?.GetDisplayName(SIGDN_FILESYSPATH)?;
        let path = std::ffi::OsString::from_wide(name.as_wide());
        CoTaskMemFree(Some(name.0.cast()));
        Ok(path.into())
    }
}
