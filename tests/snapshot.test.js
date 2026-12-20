import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { generateBindings } from "../packages/codegen/src/index.js";

const root = path.resolve(import.meta.dirname, "..");

test("generated declarations match the committed fixtures", () => {
  const fixtures = [
    ["add", "add"],
    ["point", "point"],
    ["text", "text"],
    ["choice", "choice"],
    ["sum", "sum"],
    ["owned", "owned"],
    ["bytes", "bytes"],
    ["mixed", "mixed"],
    ["book", "book"],
    ["adler", "adler"],
    ["voxel", "voxel"],
    ["matvec", "matvec"],
    ["finance-pricing", "finance_pricing"],
    ["orderbook-quantity", "orderbook_quantity"],
  ];
  for (const [name, crate] of fixtures) {
    const iface = JSON.parse(fs.readFileSync(path.join(root, "fixtures", name, `${crate}.interface.json`), "utf8"));
    const generated = generateBindings(iface);
    const dts = fs.readFileSync(path.join(root, "fixtures", name, `${crate}.d.ts`), "utf8");
    const js = fs.readFileSync(path.join(root, "fixtures", name, `${crate}.js`), "utf8");
    assert.equal(generated.dts, dts);
    assert.equal(generated.js, js);
  }
});
