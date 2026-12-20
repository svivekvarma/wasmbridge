# Contributing

WasmBridge is developed on GitHub at https://github.com/tuskerenterpriseslimited/wasmbridge.

## Workflow

1. Open an issue for a bug or a planned change.
2. Branch from `main`.
3. Keep the change inside the current roadmap milestone unless the roadmap is updated in the same pull request.
4. Add or update unit tests.
5. Run `npm test`.
6. Update `CHANGELOG.md`. List the features added and the issues fixed, with issue links.
7. Open a pull request against `main`.
8. Fill in the pull request template.

Every merged change and every published release updates `CHANGELOG.md`.

`main` is protected. Changes go through a pull request. A person merges. Automatic merging is not used.

## Toolchain

Compilation needs x86-64 Linux with AVX2, Rattle commit `3237c1496bb7566637d2bacf51c67d8c984d4e56`, and rattle-wasm v0.1.0. Calling a committed fixture does not need the compiler.

```sh
export RATTLE_HOME="$HOME/.rattle"
export RATTLE_WASM_HOME="$HOME/rattle-tools/rattle-wasm-v0.1.0-x86_64-linux"
npm test
```

The installer from rattleup unpacks the compiler into `~/.rattle`. `RATTLE_HOME` may also point at `~/.rattle/rattle-x86_64-linux` when that layout is present.

## Review

Follow `docs/REVIEW_GUIDELINES.md`. Every review comment must be fixed in the pull request or answered there with the reason it was not changed. Copilot review is advisory. Vivek makes the final merge decision.

## Packages

Published npm packages at 0.1.0 are `wasm-bridge-js`, `rattle-wasmbridge`, `@wasmbridge/cli`, `@wasmbridge/runtime`, and `@wasmbridge/codegen`. Do not publish a new version unless the owner asks for it.

## License

Contributions are accepted under Apache-2.0.
