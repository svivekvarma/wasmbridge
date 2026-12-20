import test from "node:test";
import assert from "node:assert/strict";
import { checkRequires } from "../packages/runtime/src/marshal.js";
import { layoutOf } from "../packages/runtime/src/layout.js";
import { tsType } from "../packages/codegen/src/index.js";
import { parseRattle } from "../packages/cli/src/parse.js";
import { inferAbi } from "../packages/cli/src/abi.js";

test("requires checker accepts a satisfied sum bound and rejects a failed one", () => {
  checkRequires(["a + b < 1000"], { a: 20, b: 22 });
  assert.throws(() => checkRequires(["a + b < 1000"], { a: 800, b: 800 }), /requires failed/);
});

test("requires checker evaluates comparisons, field access, length, and boolean combinations", () => {
  checkRequires(["a > 0 && b != 3"], { a: 2, b: 4 });
  checkRequires(["p.x >= 0 || p.y == -4"], { p: { x: 3, y: -4 } });
  checkRequires(["text.len() == 5"], { text: "hello" });
  checkRequires(["values.len() > 0"], { values: [1, 2] });
  assert.throws(() => checkRequires(["a > 0 && b != 3"], { a: 0, b: 4 }), /requires failed/);
});

test("point layout is two i32 fields", () => {
  const layout = layoutOf("Point", {
    Point: { kind: "struct", name: "Point", fields: [{ name: "x", type: "i32" }, { name: "y", type: "i32" }] },
  });
  assert.equal(layout.size, 8);
  assert.equal(layout.fields[1].offset, 4);
});

test("choice layout matches the observed tag and payload offsets", () => {
  const layout = layoutOf("Choice", {
    Choice: {
      kind: "enum",
      name: "Choice",
      variants: [
        { name: "Empty", fields: [] },
        { name: "Number", fields: [{ name: "0", type: "i32" }] },
      ],
    },
  });
  assert.equal(layout.tag.offset, 0);
  assert.equal(layout.payloadOffset, 4);
  assert.equal(layout.size, 8);
});

test("type mapping sends integers, strings, and slices to TypeScript", () => {
  assert.equal(tsType("i32"), "number");
  assert.equal(tsType("usize"), "bigint");
  assert.equal(tsType("&str"), "string");
  assert.equal(tsType("&[i32]"), "number[]");
  assert.equal(tsType("&[u8]"), "number[]");
  assert.equal(tsType("&[i64]"), "bigint[]");
  assert.equal(tsType("String"), "string");
  assert.equal(tsType("Vec<i32>"), "number[]");
  assert.equal(tsType("bool"), "boolean");
});

test("compiler layout offsets override the observed field order", () => {
  const layout = layoutOf("Mixed", {
    Mixed: {
      kind: "struct",
      name: "Mixed",
      fields: [
        { name: "a", type: "u8" },
        { name: "b", type: "i32" },
        { name: "c", type: "u8" },
      ],
      layout: {
        source: "compiler",
        size: 8,
        align: 4,
        fields: [
          { name: "a", offset: 4 },
          { name: "b", offset: 0 },
          { name: "c", offset: 5 },
        ],
      },
    },
  });
  assert.equal(layout.size, 8);
  assert.equal(layout.fields.find((field) => field.name === "b").offset, 0);
  assert.equal(layout.fields.find((field) => field.name === "a").offset, 4);
});

test("string and vector layouts are 24 bytes", () => {
  assert.equal(layoutOf("String", {}).size, 24);
  assert.equal(layoutOf("Vec<i32>", {}).size, 24);
  assert.equal(layoutOf("Vec<i32>", {}).lengthOffset, 16);
});

test("parser reads structs, enums, and contracts", () => {
  const parsed = parseRattle(`
    pub struct Point { pub x: i32, pub y: i32 }
    pub enum Choice { Empty, Number(i32) }
    pub fn checked_add(a: i32, b: i32) -> i32
        requires { a + b < 1000 }
    { a + b }
  `);
  assert.equal(parsed.types.Point.fields.length, 2);
  assert.equal(parsed.types.Choice.variants[1].name, "Number");
  assert.deepEqual(parsed.functions[0].requires, ["a + b < 1000"]);
});

test("parser reads functions with named ensures clauses", () => {
  const parsed = parseRattle(`
    pub fn block_index(x: u32, y: u32, z: u32) -> usize
        ensures inside { result < 24576 }
        ensures exact { x < 16 }
    { 0 }
  `);
  assert.equal(parsed.functions.length, 1);
  assert.equal(parsed.functions[0].name, "block_index");
  assert.deepEqual(parsed.functions[0].ensures, ["result < 24576", "x < 16"]);
});

test("abi inference treats a two-i32 struct as leaves", () => {
  const abi = inferAbi(
    { name: "manhattan", params: [{ name: "p", type: "Point" }], result: "i32" },
    { params: [0x7f, 0x7f], results: [0x7f] },
    { Point: { kind: "struct", name: "Point", fields: [{ name: "x", type: "i32" }, { name: "y", type: "i32" }] } },
  );
  assert.equal(abi.params[0].pass, "leaves");
  assert.equal(abi.returnVia, "scalar");
});
