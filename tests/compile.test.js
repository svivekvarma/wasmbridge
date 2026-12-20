import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildProject, findTools } from "../packages/cli/src/compile.js";
import { loadBridge } from "../packages/runtime/src/index.js";
import { compareWithInterpreter } from "../packages/cli/src/interpret.js";
import { parseRattle } from "../packages/cli/src/parse.js";

const available = (() => {
  try {
    findTools();
    return true;
  } catch {
    return false;
  }
})();

test("rebuilding the add example exports add and returns 5", { skip: !available }, async () => {
  const source = path.resolve(import.meta.dirname, "..", "examples", "add");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wasmbridge-add-"));
  fs.cpSync(source, dir, { recursive: true });
  const built = await buildProject(dir);
  const bridge = await loadBridge({
    wasm: path.join(built.outDir, "add.wasm"),
    interface: path.join(built.outDir, "add.interface.json"),
  });
  assert.equal(bridge.exports.add(2, 3), 5);
  assert.equal(built.interface.layouts.source, "compiler");
});

test("compiler probes record Mixed field offsets from the pinned compiler", { skip: !available }, async () => {
  const source = path.resolve(import.meta.dirname, "..", "examples", "mixed");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wasmbridge-mixed-"));
  fs.cpSync(source, dir, { recursive: true });
  const built = await buildProject(dir);
  const layout = built.interface.types.Mixed.layout;
  assert.equal(layout.source, "compiler");
  assert.equal(layout.size, 8);
  assert.equal(layout.align, 4);
  const offsets = Object.fromEntries(layout.fields.map((field) => [field.name, field.offset]));
  assert.equal(offsets.b, 0);
  assert.equal(offsets.a, 4);
  assert.equal(offsets.c, 5);
  const bridge = await loadBridge({
    wasm: path.join(built.outDir, "mixed.wasm"),
    interface: path.join(built.outDir, "mixed.interface.json"),
  });
  assert.equal(bridge.exports.code({ a: 1, b: 2, c: 3 }), 123);
  assert.deepEqual(bridge.exports.make_mixed(), { a: 1, b: 2, c: 3 });
  assert.deepEqual(bridge.exports.bump({ a: 1, b: 2, c: 3 }), { a: 1, b: 3, c: 3 });
});

test("returned String and Vec match the compiled owned example", { skip: !available }, async () => {
  const source = path.resolve(import.meta.dirname, "..", "examples", "owned");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wasmbridge-owned-"));
  fs.cpSync(source, dir, { recursive: true });
  const built = await buildProject(dir);
  const bridge = await loadBridge({
    wasm: path.join(built.outDir, "owned.wasm"),
    interface: path.join(built.outDir, "owned.interface.json"),
  });
  assert.equal(bridge.exports.greet("world"), "hello, world");
  assert.deepEqual(bridge.exports.numbers(), [1, 2, 3]);
  assert.equal(bridge.exports.echo("wasm"), "wasm");
});

test("slices other than i32 marshal through the bytes example", { skip: !available }, async () => {
  const source = path.resolve(import.meta.dirname, "..", "examples", "bytes");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wasmbridge-bytes-"));
  fs.cpSync(source, dir, { recursive: true });
  const built = await buildProject(dir);
  const bridge = await loadBridge({
    wasm: path.join(built.outDir, "bytes.wasm"),
    interface: path.join(built.outDir, "bytes.interface.json"),
  });
  assert.equal(bridge.exports.sum_u8([1, 2, 3, 4]), 10);
  assert.equal(bridge.exports.sum_i64([1n, 2n, 3n]), 6n);
  assert.equal(bridge.exports.first_u16([9, 8]), 9);
});

test("rattle interpret agrees with the bridge for add(2, 3)", { skip: !available }, async () => {
  const root = path.resolve(import.meta.dirname, "..", "examples", "add");
  const source = fs.readFileSync(path.join(root, "src", "lib.rt"), "utf8");
  const parsed = parseRattle(source);
  const selected = parsed.functions.filter((fn) => fn.name === "add");
  const tools = findTools();
  const comparison = compareWithInterpreter({
    source,
    parsed,
    selected,
    tools,
    samples: { add: { args: [2, 3] } },
  });
  assert.equal(comparison[0].interpreted, 5);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wasmbridge-add-compare-"));
  fs.cpSync(root, dir, { recursive: true });
  const built = await buildProject(dir);
  const bridge = await loadBridge({
    wasm: path.join(built.outDir, "add.wasm"),
    interface: path.join(built.outDir, "add.interface.json"),
  });
  assert.equal(bridge.exports.add(2, 3), comparison[0].interpreted);
});
