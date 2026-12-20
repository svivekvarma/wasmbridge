# Backend

WasmBridge does not contain its own MIR-to-WebAssembly compiler. The pinned pipeline is:

1. `rattle mir` from the rattleup build of Anthropic Rattle commit `3237c1496bb7566637d2bacf51c67d8c984d4e56` writes `.rtm` files.
2. `rattle-wasm` v0.1.0 lowers the MIR that `main` reaches and writes a module. That module exports `_start`, `memory`, and `rattle_map`. It does not export library functions by name.
3. WasmBridge keeps each chosen function alive by generating a `main` that takes the function's address, then reads the module's name section and adds a WebAssembly export for each chosen function.
4. Compiler probes ask the pinned toolchain for type size, alignment, and field offsets. The interface file records those layouts, the source types, the observed WebAssembly signature, the inferred calling convention, and the `requires` and `ensures` text copied from the source.

rattle-wasm is unofficial and unverified. Its own release notes say foreign functions trap and that the backend is not verified. WasmBridge inherits those limits.

Allocation and free are provided by the JavaScript runtime. The module's `rattle_map` helper maps pages; it is not a byte allocator. The runtime bump allocator grows memory and reclaims space only by resetting to the end of memory before each call.
