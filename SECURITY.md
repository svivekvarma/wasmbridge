# Security

## Supported versions

| Version | Supported |
|---|---|
| 0.1.0 npm packages | Yes |
| Development branch 0.2 work | Best effort until a release |

## Reporting a vulnerability

Report a vulnerability privately through GitHub Security Advisories on https://github.com/tuskerenterpriseslimited/wasmbridge. Do not open a public issue for an unfixed vulnerability.

Include the affected package or file, the impact, and a reproduction if you have one.

## Scope

WasmBridge compiles Rattle with a pinned, unofficial toolchain and loads the resulting WebAssembly module. Rattle's own README says the research preview is not security audited. rattle-wasm is unofficial and unverified. Do not use WasmBridge to run untrusted Rattle code.

The JavaScript runtime checks a subset of `requires` clauses. That check is not a proof checker.

## Secrets

Do not commit npm tokens, GitHub tokens, or other credentials. Publishing waits for the owner.
