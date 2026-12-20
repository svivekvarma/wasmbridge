import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { generateBindings } from "../packages/codegen/src/index.js";

const root = path.resolve(import.meta.dirname, "..");

test("generated declarations match the committed fixtures", () => {
  for (const name of ["add", "point", "text", "choice", "sum", "owned", "bytes", "mixed"]) {
    const iface = JSON.parse(fs.readFileSync(path.join(root, "fixtures", name, `${name}.interface.json`), "utf8"));
    const generated = generateBindings(iface);
    const dts = fs.readFileSync(path.join(root, "fixtures", name, `${name}.d.ts`), "utf8");
    const js = fs.readFileSync(path.join(root, "fixtures", name, `${name}.js`), "utf8");
    assert.equal(generated.dts, dts);
    assert.equal(generated.js, js);
  }
});
