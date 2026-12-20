import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildProject, findTools } from "../packages/cli/src/compile.js";
import { loadBridge } from "../packages/runtime/src/index.js";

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
  const built = buildProject(dir);
  const bridge = await loadBridge({
    wasm: path.join(built.outDir, "add.wasm"),
    interface: path.join(built.outDir, "add.interface.json"),
  });
  assert.equal(bridge.exports.add(2, 3), 5);
});
