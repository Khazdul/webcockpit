// `vite preview` for the latency bench with NOISO=1 (series-93-lib.sh): the build served as the deployed
// site serves it, with no Cross-Origin-Opener-Policy / Cross-Origin-Embedder-Policy, so the page is not
// cross-origin isolated (no SharedArrayBuffer; coarser clocks). Used with `--config`; the repository's
// vite.config.ts is not loaded then, and none of its plugins is needed to serve a finished build.
export default { preview: { headers: {} } };
