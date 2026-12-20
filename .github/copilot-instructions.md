# GitHub Copilot instructions for WasmBridge

These instructions apply when Copilot reviews or edits this repository. Copilot review is advisory. The final merge decision stays with Vivek.

## What to check

- Unit tests pass. The command is `npm test`.
- CI passes on the pull request head.
- The change fits the assigned milestone.
- The change fits `ROADMAP.md`.
- Upstream changes were considered in Anthropic Rattle (https://github.com/anthropics/rattle), rattle-wasm (https://github.com/mikamika06/rattle-wasm), and OpenRattle (https://github.com/Tom-R-Main/OpenRattle).
- Toolchain versions stay pinned: Rattle commit `3237c1496bb7566637d2bacf51c67d8c984d4e56` and rattle-wasm v0.1.0, unless the pull request updates the compatibility matrix on purpose.
- Documentation and the status page match the code.
- Compatibility with the pinned pair is preserved or explicitly revised.
- Security and licensing are sound. The project license is Apache-2.0. Vendored rattle-wasm host files keep their notice.
- `CHANGELOG.md` lists the features added and the issues fixed, with issue links. Every merged change and every published release updates the changelog.

## Comments

Every review comment must be fixed in the pull request or answered there with the reason it was not changed.

## Merge

Do not treat a Copilot review as approval to merge. Do not recommend automatic merging. Vivek decides the merge.
