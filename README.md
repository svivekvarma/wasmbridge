# WasmBridge

WasmBridge lets a TypeScript or Node program call selected Rattle functions. Version 0.1.0 compiles a Rattle source file with a pinned toolchain, exports the chosen functions by name, and generates TypeScript declarations for them.

Rattle is Anthropic's Rust-like, dependently typed language. It was released on 17 December 2026 as an Apache-2.0 research preview. The upstream README says it is not maintained. WasmBridge is unofficial.

## What works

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

The browser playground calls the same precompiled modules. It does not compile Rattle.

The docs site is hosted at [https://wasmbridge.com](https://wasmbridge.com). The [status page](https://wasmbridge.com/status) lists partial support and unsupported features.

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

rattle-wasm v0.1.0 compiles the code that `main` reaches. Its modules export `_start`, `memory`, and `rattle_map`. Threaded modules also export `rattle_init` and `rattle_thread`. They do not export library functions by name, and foreign functions trap. WasmBridge generates a `main` that keeps each chosen function alive, then adds a WebAssembly export for each one. The backend is unofficial and unverified.

## Try it

Calling a committed module:

```sh
npm test
node examples/run-node.mjs
node examples/run-workloads.mjs
node examples/stress-workloads.mjs
```

The workload examples, the candidate programs that the current bridge cannot call, and the measured comparison are on the [Workloads](https://wasmbridge.com/workloads) page. Those measurements do not show that WasmBridge makes the compiled computation faster.

Compiling from source needs x86-64 Linux with AVX2, [rattleup](https://github.com/mikamika06/rattleup) for Rattle commit `3237c1496bb7566637d2bacf51c67d8c984d4e56`, and [rattle-wasm v0.1.0](https://github.com/mikamika06/rattle-wasm/releases/tag/v0.1.0):

```sh
export RATTLE_HOME="$HOME/.rattle/rattle-x86_64-linux"
export RATTLE_WASM_HOME="$HOME/rattle-tools/rattle-wasm-v0.1.0-x86_64-linux"
node packages/cli/src/cli.js build examples/add
```

Published npm packages at 0.1.0 are `wasm-bridge-js`, `rattle-wasmbridge`, `@wasmbridge/cli`, `@wasmbridge/runtime`, and `@wasmbridge/codegen`. This repository does not publish a new npm version from the current branch.

## Documentation

- [Roadmap](ROADMAP.md)
- [Architecture notes](backend/README.md)
- Docs sources are in `docs/`. `npm run build:docs` writes `site/`.
- A merge to `main` deploys `site/` to the existing Cloudflare Pages project `wasmbridge`, which serves https://wasmbridge.com. The deploy uses the repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. Pull requests do not deploy.
- `deployed/cloudflare-pages/` records the site that was live on Cloudflare Pages before this repository took over the deploy.

## Upstream pins

| Component | Pin |
|---|---|
| anthropics/rattle | `3237c1496bb7566637d2bacf51c67d8c984d4e56`, no tags, no releases |
| rattle-wasm | v0.1.0 |
| OpenRattle | Not supported |

## License

Apache-2.0. Vendored rattle-wasm host files keep their upstream notice.
