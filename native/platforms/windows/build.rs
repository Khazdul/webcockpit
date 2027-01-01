//! ANGLE compiled without this define draws wrong and fails, but only now and then: so it is asked for here.
fn main() {
    const FLAGS: &str = "CXXFLAGS_x86_64_pc_windows_msvc";
    println!("cargo:rerun-if-env-changed={FLAGS}");
    if std::env::var_os("CARGO_FEATURE_ANGLE").is_some() {
        let flags = std::env::var(FLAGS).unwrap_or_default();
        assert!(flags.contains("ANGLE_FORCE_CONTEXT_CHECK_EVERY_CALL"), "{FLAGS} is not native/.cargo/config.toml's");
    }
}
