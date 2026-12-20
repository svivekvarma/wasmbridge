# @wasmbridge/cli

`wasmbridge build` compiles a Rattle source file with the pinned toolchain and writes a module whose chosen functions are exported by name.

Compilation needs x86-64 Linux, the rattleup compiler for Rattle commit `3237c1496`, and rattle-wasm v0.1.0. Calling an already built module does not.

This package is not published to npm.
