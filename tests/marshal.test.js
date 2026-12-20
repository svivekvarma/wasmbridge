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
  assert.equal(tsType("bool"), "boolean");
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

test("abi inference treats a two-i32 struct as leaves", () => {
  const abi = inferAbi(
    { name: "manhattan", params: [{ name: "p", type: "Point" }], result: "i32" },
    { params: [0x7f, 0x7f], results: [0x7f] },
    { Point: { kind: "struct", name: "Point", fields: [{ name: "x", type: "i32" }, { name: "y", type: "i32" }] } },
  );
  assert.equal(abi.params[0].pass, "leaves");
  assert.equal(abi.returnVia, "scalar");
});
