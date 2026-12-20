# Changelog

## 0.1.0 — 2026-12-20

- First working bridge for the example types.
- Pins Rattle `3237c1496bb7566637d2bacf51c67d8c984d4e56` and rattle-wasm v0.1.0.
- Published npm packages: `wasm-bridge-js`, `rattle-wasmbridge`, `@wasmbridge/cli`, `@wasmbridge/runtime`, and `@wasmbridge/codegen`.

## Unreleased — 0.2 layouts and returns

### Features added

- Rewrite `README.md` so a reader can see the purpose of WasmBridge, why the project exists, what a developer can do, the current limits, and direct links to the playground and documentation pages.
- Ask the compiler for field offsets instead of using only the layout rules observed for the first example types.
- Marshal returned `String` and `Vec` values.
- Add slices of types other than `i32`.
- Compare exported functions with `rattle interpret`.
- Evaluate more `requires` forms. Full AnTT evaluation stays out of scope.
- Add runnable real-world workload examples: a static book walk, Adler-32 of a byte buffer, a voxel height-field march, and an integer matrix-vector checksum.
- Add a Workloads page that states what each example does, how a TypeScript or JavaScript caller uses the generated types, why the example fits the current bridge, and the measured comparison.
- Record that those measurements do not show a speed benefit from the bridge. The measured benefit is the shorter typed caller.
- Remove the copied third-party finance and quantity examples, their generated fixtures, and the public links that recommended those repositories. The original book walk, Adler-32, voxel march, and matrix-vector examples remain.

### Issues fixed

- The repository README did not link to the live playground at https://wasmbridge.com/playground, and it did not state the project purpose, the reason the project exists, and the current limits in one place.
- No previously filed GitHub issue is closed by the workload examples. The repository had no open issues when this change was prepared.
- The small committed examples remain the playground calls. The new workloads sit beside them and do not replace `add`, `greet`, or the other 0.2 fixtures.

### Limitations recorded

- Lanternwold does not run through the current bridge: https://github.com/tuskerenterpriseslimited/wasmbridge/issues/7
- Anthropic zlib does not run through the current bridge: https://github.com/tuskerenterpriseslimited/wasmbridge/issues/10
- The Anthropic ray tracer does not run through the current bridge: https://github.com/tuskerenterpriseslimited/wasmbridge/issues/11
- No Rattle language-model engine runs through the current bridge: https://github.com/tuskerenterpriseslimited/wasmbridge/issues/12
- The source parser misses functions with named `ensures` clauses: https://github.com/tuskerenterpriseslimited/wasmbridge/issues/13
- `u128` arguments and returns are not marshaled: https://github.com/tuskerenterpriseslimited/wasmbridge/issues/14
