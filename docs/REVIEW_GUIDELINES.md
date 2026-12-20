# Review guidelines

These guidelines apply to every WasmBridge pull request. GitHub Copilot review is advisory. The final merge decision stays with Vivek.

## Required checks

A review must confirm all of the following:

1. Unit tests pass. Run `npm test` and read the result.
2. CI passes on the pull request head commit.
3. The change fits the assigned milestone.
4. The change fits `ROADMAP.md`. Work that belongs to a later milestone stays out unless the roadmap is updated in the same pull request.
5. Upstream changes were considered in:
   - Anthropic Rattle: https://github.com/anthropics/rattle
   - rattle-wasm: https://github.com/mikamika06/rattle-wasm
   - OpenRattle: https://github.com/Tom-R-Main/OpenRattle
6. Versions stay pinned. A pin change needs a compatibility-matrix update and a recorded reason.
7. Documentation and the status page (`docs/status.json` and `docs/status.html`) match what the branch actually does.
8. Compatibility with the pinned Rattle commit and rattle-wasm release is preserved or explicitly revised.
9. Security and licensing are sound. Do not add secrets, untrusted install scripts, or code whose license is incompatible with Apache-2.0. Vendored rattle-wasm host files keep their notice.
10. `CHANGELOG.md` is updated. Every merged change and every published release lists the features added and the issues fixed, with issue links.

## Changelog

Every merged change updates `CHANGELOG.md`. Every published release updates `CHANGELOG.md` before the release is published. The entry names features added and issues fixed. A fix links the GitHub issue. A pull request that skips the changelog is not ready to merge.

## Review comments

Every review comment must be fixed in the pull request or answered on the pull request with the reason it was not changed. Unanswered comments block merge.

## Copilot

A requested GitHub Copilot review is advisory. Copilot does not approve the merge. Vivek decides whether the pull request is merged.

## Merge

Do not merge a pull request that fails tests or CI. Do not enable automatic merging. A person merges after the required checks and review comments are done.
