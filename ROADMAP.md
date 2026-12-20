# Roadmap

WasmBridge 0.1.0 is a working bridge for a small set of Rattle functions. The items below are the plan, not a claim that they already work.

## 0.1 — this release

- Compile one Rattle source file with Rattle commit `3237c1496` and rattle-wasm v0.1.0.
- Choose exports in `wasmbridge.toml`.
- Export each chosen function by name.
- Write an interface JSON file with names, types, the observed WebAssembly signature, the inferred calling convention, memory layout notes, and `requires` / `ensures` text.
- Generate JavaScript glue and TypeScript declarations.
- Load the module in Node and the browser and marshal the types listed on the status page.
- Optionally check the two supported `requires` shapes at the JavaScript boundary.
- Ship running examples, a playground, a status page, and a docs site.

## 0.2 — layouts and returns

These items are implemented on the development branch. They are not a new npm release.

- Ask the compiler for field offsets instead of using the layout rules observed for the example types.
- Marshal returned `String` and `Vec` values.
- Add slices of types other than `i32`.
- Drive `rattle interpret` with a generated program for each exported function and compare the result with the bridge call.
- Evaluate more `requires` forms. Full AnTT evaluation stays out of scope until a checker can run beside the bridge.

## 0.3 — crates and allocation

- Compile a crate that depends on another local crate.
- Instantiate generic functions from an explicit type list in `wasmbridge.toml`.
- Export a byte allocator and a free function from the module.
- Document which rattle-wasm traps a bridge call can still hit.

## Later

- Re-pin when a newer rattle-wasm release compiles the examples and the calls still match.
- Consider OpenRattle only after a release exists and the same examples pass.
- npm packages 0.1.0 are published: `wasm-bridge-js`, `rattle-wasmbridge`, `@wasmbridge/cli`, `@wasmbridge/runtime`, and `@wasmbridge/codegen`. Later versions wait for the owner.
- A browser compiler is blocked on a WebAssembly build of Rattle. None is pinned.

## Compatibility policy

Each WasmBridge minor release pins one Rattle commit and one rattle-wasm release. The compatibility matrix records that pair. A scheduled workflow checks for newer upstream commits and does not change the pin by itself. When a pin is replaced, the previous pin stays in the matrix for one further minor release.
