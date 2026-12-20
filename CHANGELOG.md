# Changelog

## 0.1.0 — 2026-12-20

- First working bridge for the example types.
- Pins Rattle `3237c1496bb7566637d2bacf51c67d8c984d4e56` and rattle-wasm v0.1.0.
- Published npm packages: `wasm-bridge-js`, `rattle-wasmbridge`, `@wasmbridge/cli`, `@wasmbridge/runtime`, and `@wasmbridge/codegen`.

## Unreleased — 0.2 layouts and returns

- Ask the compiler for field offsets instead of using only the layout rules observed for the first example types.
- Marshal returned `String` and `Vec` values.
- Add slices of types other than `i32`.
- Compare exported functions with `rattle interpret`.
- Evaluate more `requires` forms. Full AnTT evaluation stays out of scope.
