# WasmBridge

WasmBridge is a typed bridge from TypeScript and Node to selected Rattle functions. It compiles one Rattle source file with a pinned toolchain, exports the chosen functions by name, and generates TypeScript declarations for those functions.

Published npm packages are version 0.1.0. This repository also contains the 0.2 layouts and returns work. That work is not a new npm release.

## Purpose

A TypeScript or Node program can call a chosen Rattle function through generated JavaScript glue. The caller uses the generated TypeScript declarations. The caller does not pack values into WebAssembly memory by hand.

The demonstrated benefit is the typed call. WasmBridge generates the declarations and a shorter caller. The Adler-32 typed caller has 5 lines. The hand-written WebAssembly path has 13 lines.

## Why this project exists

Rattle is Anthropic's Rust-like, dependently typed language. Anthropic released Rattle on 17 December 2026 as an Apache-2.0 research preview. The upstream README says that Rattle is not maintained.

The official Rattle backends target x86-64 Linux. [rattle-wasm](https://github.com/mikamika06/rattle-wasm) v0.1.0 compiles Rattle MIR to WebAssembly. A rattle-wasm module exports `_start`, `memory`, and `rattle_map`. The module does not export library functions by name.

WasmBridge adds the missing named exports, the interface file, the glue, and the runtime. A TypeScript or JavaScript program can then load the module and call a chosen function by name.

WasmBridge is unofficial. It is not affiliated with Anthropic. rattle-wasm is unofficial and unverified.

## Playground and site

Open these pages:

- [Playground](https://wasmbridge.com/playground): call the committed examples in the browser. The page title is "Playground · WasmBridge".
- [WasmBridge site](https://wasmbridge.com)
- [Getting started](https://wasmbridge.com/start)
- [Examples](https://wasmbridge.com/examples)
- [Workloads](https://wasmbridge.com/workloads)
- [Types](https://wasmbridge.com/types)
- [Architecture](https://wasmbridge.com/architecture)
- [Compatibility](https://wasmbridge.com/compatibility)
- [Roadmap](https://wasmbridge.com/roadmap)
- [Status](https://wasmbridge.com/status)

The playground loads a module that was compiled from Rattle. It calls one exported function. It does not compile Rattle.

The status page lists working support, partial support, and unsupported features.

## What you can do

You can do the following with the current bridge:

- Compile one Rattle source file.
- Choose the functions to export in `wasmbridge.toml`.
- Generate an interface JSON file, JavaScript glue, and TypeScript declarations.
- Load a committed module in Node. This step does not need the Rattle compiler.
- Call the committed examples in the [playground](https://wasmbridge.com/playground).
- Check the supported `requires` forms at the JavaScript boundary.
- Compare an exported function with `rattle interpret`.

The committed examples cover these calls:

- integers, `bool`, `usize`, and `u8`
- `&str` and slices of `i32`, `u8`, `u16`, and `i64`
- a two-field `i32` struct and the `Mixed` struct
- an enum with an empty variant and a one-`i32` variant
- a returned `String` and a returned `Vec<i32>`
- original workload kernels: a static book walk, Adler-32, a voxel height-field march, and an integer matrix-vector checksum

## Current limits

The current bridge is not a complete Rattle FFI. Read the [status page](https://wasmbridge.com/status) for the recorded list.

These limits apply now:

- The playground does not compile Rattle in the browser.
- The bridge compiles one source file. It does not compile a crate that depends on another local crate.
- The bridge does not call Rattle from a threaded module.
- Foreign functions trap.
- Generics other than the `Vec<T>` instances that an exported function uses are not supported.
- Traits, methods, and closures are not supported.
- `u128` arguments and returns are not marshaled.
- Proof checking is out of scope. Builds use the compiler's unproved MIR output.
- OpenRattle is not supported.
- Compilation from source needs x86-64 Linux with AVX2, the pinned Rattle compiler, and rattle-wasm v0.1.0.

## Calls that ran

These calls were compiled from the Rattle sources in `examples/` and run from Node on 20 December 2026:

- `add(2, 3)` returned `5`
- `manhattan({ x: 3, y: -4 })` returned `7`
- `translate({ x: 3, y: -4 }, 1, 2)` returned `{ x: 4, y: -2 }`
- `length("hello")` returned `5n`
- `pick(9)` returned `{ tag: "Number", value: 9 }`
- `sum([1, 2, 3, 4])` returned `10`
- `checked_add(800, 800)` was rejected because `a + b < 1000` failed
- `greet("world")` returned `"hello, world"`
- `numbers()` returned `[1, 2, 3]`
- `sum_u8([1, 2, 3, 4])` returned `10`
- `code({ a: 1, b: 2, c: 3 })` returned `123`

The same small modules run in the [playground](https://wasmbridge.com/playground).

The original workload examples and the measured comparison are on the [Workloads](https://wasmbridge.com/workloads) page. Those measurements are published as recorded. No measured case was faster than JavaScript. Repeat the size and repeat stress test with `node examples/stress-workloads.mjs`. The demonstrated benefit is the typed caller: 5 lines for Adler-32, against 13 lines for the hand-written WebAssembly path.

## Architecture

```mermaid
flowchart LR
  source[Rattle source] --> mir[rattle mir]
  mir --> wasm[rattle-wasm v0.1.0]
  wasm --> exports[Export chosen functions by name]
  exports --> iface[Interface JSON]
  iface --> glue[JavaScript glue and TypeScript declarations]
  glue --> runtime[Runtime loader]
```

rattle-wasm v0.1.0 compiles the code that `main` reaches. Its modules export `_start`, `memory`, and `rattle_map`. Threaded modules also export `rattle_init` and `rattle_thread`. They do not export library functions by name. Foreign functions trap.

WasmBridge generates a `main` that keeps each chosen function alive. It then adds a WebAssembly export for each chosen function. Compiler probes record type size, alignment, and field offsets in the interface file.

## Try it

Call a committed module:

```sh
npm test
node examples/run-node.mjs
node examples/run-workloads.mjs
node examples/stress-workloads.mjs
```

Compile from source. This step needs x86-64 Linux with AVX2, [rattleup](https://github.com/mikamika06/rattleup) for Rattle commit `3237c1496bb7566637d2bacf51c67d8c984d4e56`, and [rattle-wasm v0.1.0](https://github.com/mikamika06/rattle-wasm/releases/tag/v0.1.0):

```sh
export RATTLE_HOME="$HOME/.rattle/rattle-x86_64-linux"
export RATTLE_WASM_HOME="$HOME/rattle-tools/rattle-wasm-v0.1.0-x86_64-linux"
node packages/cli/src/cli.js build examples/add
```

The project file for that example is:

```toml
[package]
name = "Add"
crate = "add"
source = "src/lib.rt"
out = "dist"

[exports]
functions = ["add", "checked_add"]
```

## Packages

Published npm packages at 0.1.0 are `wasm-bridge-js`, `rattle-wasmbridge`, `@wasmbridge/cli`, `@wasmbridge/runtime`, and `@wasmbridge/codegen`. This repository does not publish a new npm version from the current branch.

## Documentation

- [Roadmap](ROADMAP.md)
- [Architecture notes](backend/README.md)
- [Changelog](CHANGELOG.md)
- Docs sources are in `docs/`. `npm run build:docs` writes `site/`.
- A merge to `main` deploys `site/` to the existing Cloudflare Pages project `wasmbridge`, which serves [https://wasmbridge.com](https://wasmbridge.com). The deploy uses the repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. Pull requests do not deploy.
- `deployed/cloudflare-pages/` records the site that was live on Cloudflare Pages before this repository took over the deploy.

## Upstream pins

| Component | Pin |
|---|---|
| anthropics/rattle | `3237c1496bb7566637d2bacf51c67d8c984d4e56`, no tags, no releases |
| rattle-wasm | v0.1.0 |
| OpenRattle | Not supported |

## License

Apache-2.0. Vendored rattle-wasm host files keep their upstream notice.
