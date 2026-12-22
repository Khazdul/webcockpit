//! Bundles the TypeScript core (../core, ../../src) into OUT_DIR/core.js.
use std::{env, path::Path, process::Command};

fn main() {
    let out = Path::new(&env::var("OUT_DIR").unwrap()).join("core.js");
    for p in ["../core", "../../src", "../../package.json", "build.rs"] {
        println!("cargo:rerun-if-changed={p}");
    }
    let ok = Command::new("node").arg("../core/build.mjs").arg(&out).status().expect("node is needed to build the core").success();
    assert!(ok, "the core did not build");
}
