# Changelog

Every merged change and every published release updates this file. Each entry lists features added and issues fixed, with issue links.

## 0.1.0 — 2026-12-20

### Features added

- First working bridge for the example types.
- Pins Rattle `3237c1496bb7566637d2bacf51c67d8c984d4e56` and rattle-wasm v0.1.0.
- Published npm packages: `wasm-bridge-js`, `rattle-wasmbridge`, `@wasmbridge/cli`, `@wasmbridge/runtime`, and `@wasmbridge/codegen`.

### Issues fixed

- No GitHub issue was open when 0.1.0 was published.

## Unreleased — 0.2 layouts and returns

### Features added

- Rewrite `README.md` so a reader can see the purpose of WasmBridge, why the project exists, what a developer can do, the current limits, and direct links to the playground and documentation pages.
- Ask the compiler for field offsets instead of using only the layout rules observed for the first example types. Pull request #1.
- Marshal returned `String` and `Vec` values. Pull request #1.
- Add slices of types other than `i32`. Pull request #1.
- Compare exported functions with `rattle interpret`. Pull request #1.
- Evaluate more `requires` forms. Full AnTT evaluation stays out of scope. Pull request #1.
- Record the live Cloudflare Pages site and deploy `main` to the existing Pages project `wasmbridge`. Pull request #6: https://github.com/tuskerenterpriseslimited/wasmbridge/pull/6
- Add runnable real-world workload examples: a static book walk, Adler-32 of a byte buffer, a voxel height-field march, and an integer matrix-vector checksum. Pull request #16: https://github.com/tuskerenterpriseslimited/wasmbridge/pull/16
- Add a Workloads page that states what each example does, how a TypeScript or JavaScript caller uses the generated types, why the example fits the current bridge, and the measured comparison. Pull request #16.
- Record that those measurements do not show WasmBridge faster than JavaScript. The WasmBridge Adler-32 caller is 5 lines. The hand-written export path is 13 lines. Pull request #16.
- Copy scalar slices into module memory in bulk, including a `Uint8Array` passed to Adler-32, without changing call results. On the same machine, Adler-32 of 1 MiB went from 211.478 ms to 7.247 ms.
- Record upstream Rattle, rattle-wasm, and OpenRattle heads and open a labeled issue when a recorded head changes. Pins stay unchanged unless compatibility tests pass.
- Require a changelog entry for every merged change and every published release.
- Remove the copied third-party finance and quantity examples, their generated fixtures, and the public links that recommended those repositories. The original book walk, Adler-32, voxel march, and matrix-vector examples remain. Pull request #33: https://github.com/tuskerenterpriseslimited/wasmbridge/pull/33
- Add a stress test of the original WasmBridge examples. It increases input size, repeats each call, checks that results stay correct, and records WasmBridge, JavaScript, and direct WebAssembly times as measured. No measured stress case was faster than JavaScript.
- Remove recommendations and links to other people's example repositories from the Workloads page. The page keeps the original book walk, Adler-32, voxel march, and matrix-vector examples, and names Anthropic Rattle and rattle-wasm only as the toolchain.
- Keep the custom 404 page assets and links at the site root, search closed upstream issues before filing another, and fail the upstream check if a labeled tracking issue cannot be created.

### Issues fixed

- The repository README did not link to the live playground at https://wasmbridge.com/playground, and it did not state the project purpose, the reason the project exists, and the current limits in one place.
- Production Pages deployments can overlap and publish stale content: https://github.com/tuskerenterpriseslimited/wasmbridge/issues/20
- The Cloudflare Pages snapshot copied vendored host files without the Apache-2.0 notice: https://github.com/tuskerenterpriseslimited/wasmbridge/issues/21
- The upstream compatibility workflow did not record changes or open issues: https://github.com/tuskerenterpriseslimited/wasmbridge/issues/22
- `CHANGELOG.md` omitted merged website and deployment changes: https://github.com/tuskerenterpriseslimited/wasmbridge/issues/23
- The public roadmap page described 0.2 as future work: https://github.com/tuskerenterpriseslimited/wasmbridge/issues/28
- Missing paths on the docs site returned homepage HTML with status 200: https://github.com/tuskerenterpriseslimited/wasmbridge/issues/26
- The source parser missed functions with named `ensures` clauses: https://github.com/tuskerenterpriseslimited/wasmbridge/issues/13
- WasmBridge slice marshal was much slower than JavaScript and a direct export: https://github.com/tuskerenterpriseslimited/wasmbridge/issues/31
- WasmBridge returned `u32` values above 2^31−1 as negative JavaScript numbers. Adler-32 of 4 MiB now stays unsigned: https://github.com/tuskerenterpriseslimited/wasmbridge/issues/34
- Pull request #16 recorded that no previously filed GitHub issue was closed by the workload examples. The small committed examples remain the playground calls.

### Limitations recorded

- Lanternwold does not run through the current bridge: https://github.com/tuskerenterpriseslimited/wasmbridge/issues/7
- Anthropic zlib does not run through the current bridge: https://github.com/tuskerenterpriseslimited/wasmbridge/issues/10
- The Anthropic ray tracer does not run through the current bridge: https://github.com/tuskerenterpriseslimited/wasmbridge/issues/11
- No Rattle language-model engine runs through the current bridge: https://github.com/tuskerenterpriseslimited/wasmbridge/issues/12
- `u128` arguments and returns are not marshaled: https://github.com/tuskerenterpriseslimited/wasmbridge/issues/14
- Docs site deploy fails because Cloudflare secrets are missing: https://github.com/tuskerenterpriseslimited/wasmbridge/issues/19
- The repository has no GitHub releases: https://github.com/tuskerenterpriseslimited/wasmbridge/issues/24
- The Release workflow refuses to publish npm packages: https://github.com/tuskerenterpriseslimited/wasmbridge/issues/25
