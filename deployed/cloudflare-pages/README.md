# Live Cloudflare Pages snapshot

This directory records the WasmBridge website that was live on Cloudflare Pages on 20 December 2026, before this repository changed the deploy workflow.

- Production URLs: https://wasmbridge.com, https://www.wasmbridge.com, and https://wasmbridge.pages.dev
- Pages project: `wasmbridge`
- Production deployment id: `a149bf9b-0925-49e1-a5fc-32f61046029f`

`files/` holds the downloaded files. `MANIFEST.json` lists each path, byte length, and SHA-256.

Cloudflare Pages returns the home page HTML with status 200 for a missing path. A response was stored only when the content type and body were a real asset. For example, `https://wasmbridge.com/fixtures/owned/owned.wasm` and `https://wasmbridge.com/runtime/requires.js` returned the home page HTML and were not stored as those assets.

The docs build does not publish this snapshot. `npm run build:docs` still copies `docs/`, `packages/runtime/src`, and `fixtures/` into `site/`. Where the live files disagreed with the examples and code on `main`, the website source kept the version that matches `main`.

`files/runtime/host/` is the JavaScript host from rattle-wasm v0.1.0 (https://github.com/mikamika06/rattle-wasm), Apache-2.0. It is the same vendored host kept in `packages/runtime/src/host/`. `NOTICE` and `NOTICE.rattle-wasm` in this directory record that source and license. `LICENSE` is the Apache License 2.0 text.
