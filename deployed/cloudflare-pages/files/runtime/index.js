import { createHost } from "./host/host.mjs";
import { MemoryArena, prepareCall, readReturn } from "./marshal.js";
import { addFunctionExports, functionSignature, readWasm } from "./wasm.js";

export { addFunctionExports, functionSignature, readWasm } from "./wasm.js";
export { layoutOf } from "./layout.js";
export { checkRequires } from "./marshal.js";

export async function loadBridge(options) {
  const wasmBytes = await readBytes(options.wasm);
  const iface = typeof options.interface === "string" || options.interface instanceof URL
    ? JSON.parse(new TextDecoder().decode(await readBytes(options.interface)))
    : options.interface;
  const module = await WebAssembly.compile(wasmBytes);
  const host = createHost({
    stderr(bytes) {
      if (options.stderr) options.stderr(bytes);
    },
    stdout(bytes) {
      if (options.stdout) options.stdout(bytes);
    },
  });
  const instance = await WebAssembly.instantiate(module, host.imports(module));
  host.bind(instance);
  const memory = instance.exports.memory;
  const arena = new MemoryArena(memory);
  const exports = {};
  for (const fn of iface.functions) {
    const raw = instance.exports[fn.name];
    if (typeof raw !== "function") {
      throw new Error(`module does not export ${fn.name}`);
    }
    exports[fn.name] = (...values) => {
      if (values.length !== fn.params.length) {
        throw new Error(`${fn.name} expects ${fn.params.length} arguments`);
      }
      arena.reset(memory.buffer.byteLength);
      const prepared = prepareCall(fn, values, arena, iface.types, options.checkRequires, iface.layouts ?? {});
      const result = raw(...prepared.wasmArgs);
      return readReturn(fn, result, arena, iface.types, prepared.returnPointer, iface.layouts ?? {});
    };
  }
  return {
    exports,
    instance,
    interface: iface,
    memory,
    alloc(size) {
      arena.reset(memory.buffer.byteLength);
      return arena.alloc(size, 8);
    },
    free() {
      arena.reset(memory.buffer.byteLength);
    },
  };
}

async function readBytes(source) {
  if (source instanceof Uint8Array) return source;
  if (source instanceof ArrayBuffer) return new Uint8Array(source);
  if (typeof source === "string" || source instanceof URL) {
    const url = String(source);
    const remote = url.startsWith("http://") || url.startsWith("https://") || (typeof process === "undefined" && typeof fetch === "function");
    if (remote) {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`failed to fetch ${url}: ${response.status}`);
      return new Uint8Array(await response.arrayBuffer());
    }
    const fs = await import("node:fs/promises");
    const file = url.startsWith("file:") ? new URL(url) : source;
    return new Uint8Array(await fs.readFile(file));
  }
  throw new Error("wasm and interface must be bytes, a path, or a URL");
}

export function describeSignature(bytes, crateName, name) {
  return functionSignature(readWasm(bytes), name, crateName);
}
