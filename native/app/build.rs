//! Bundles the TypeScript core (../core, ../../src) into core.js, map.js and sky.js in OUT_DIR.
use std::{env, process::Command};

fn main() {
    let out = env::var("OUT_DIR").unwrap();
    for p in ["../core", "../../src", "../../package.json", "build.rs"] {
        println!("cargo:rerun-if-changed={p}");
    }
    let ok = Command::new("node").arg("../core/build.mjs").arg(&out).status().expect("node is needed to build the core").success();
    assert!(ok, "the core did not build");
}
