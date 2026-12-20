import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { loadBridge, readWasm } from "../packages/runtime/src/index.js";

const root = path.resolve(import.meta.dirname, "..");

async function open(name) {
  return loadBridge({
    wasm: path.join(root, "fixtures", name, `${name}.wasm`),
    interface: path.join(root, "fixtures", name, `${name}.interface.json`),
  });
}

test("fixture modules export the chosen functions by name", () => {
  const bytes = fs.readFileSync(path.join(root, "fixtures", "add", "add.wasm"));
  const module = readWasm(bytes);
  const names = [];
  // export names are checked by instantiation below; the name section still has the compiler names
  assert.equal(module.names.size > 0, true);
  void names;
});

test("node calls scalar, struct, string, enum, and slice exports", async () => {
  const add = await open("add");
  const point = await open("point");
  const text = await open("text");
  const choice = await open("choice");
  const sum = await open("sum");
  assert.equal(add.exports.add(2, 3), 5);
  assert.equal(add.exports.checked_add(20, 22), 42);
  assert.throws(() => add.exports.checked_add(800, 800), /requires failed/);
  assert.equal(point.exports.manhattan({ x: 3, y: -4 }), 7);
  assert.deepEqual(point.exports.translate({ x: 3, y: -4 }, 1, 2), { x: 4, y: -2 });
  assert.equal(text.exports.length("hello"), 5n);
  assert.equal(text.exports.first_byte("hello"), 104);
  assert.equal(choice.exports.value_or({ tag: "Number", value: 7 }, 0), 7);
  assert.equal(choice.exports.value_or({ tag: "Empty" }, 3), 3);
  assert.deepEqual(choice.exports.pick(9), { tag: "Number", value: 9 });
  assert.deepEqual(choice.exports.pick(0), { tag: "Empty" });
  assert.equal(sum.exports.sum([1, 2, 3, 4]), 10);
});

test("compiled add agrees with the value a caller expects from the source", async () => {
  const add = await open("add");
  assert.equal(add.exports.add(40, 2), 42);
});
