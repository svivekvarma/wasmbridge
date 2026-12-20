import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const root = path.resolve(import.meta.dirname, "..");

test("upstream check records heads and does not change pins", () => {
  const matrixBefore = fs.readFileSync(path.join(root, "compat", "matrix.json"), "utf8");
  const ran = spawnSync(process.execPath, ["scripts/check-upstream.mjs"], {
    cwd: root,
    encoding: "utf8",
    env: {
      ...process.env,
      WASM_BRIDGE_UPSTREAM_DRY_RUN: "1",
      UPSTREAM_RATTLE: "3237c1496bb7566637d2bacf51c67d8c984d4e56",
      UPSTREAM_RATTLE_WASM: "eddf482896cb6552ec5566c951a60f856d181f8c",
      UPSTREAM_OPENRATTLE: "c8517a9a5791e2d5b31cd0b4e5c8c9bcfa983dcd",
    },
  });
  assert.equal(ran.status, 0, ran.stderr);
  assert.match(ran.stdout, /Pins are unchanged/);
  const latest = fs.readFileSync(path.join(root, "compat", "upstream-heads.latest.txt"), "utf8");
  assert.match(latest, /rattle=3237c1496bb7566637d2bacf51c67d8c984d4e56/);
  assert.equal(fs.readFileSync(path.join(root, "compat", "matrix.json"), "utf8"), matrixBefore);
});

test("upstream check reports a moved head without changing the pin", () => {
  const ran = spawnSync(process.execPath, ["scripts/check-upstream.mjs"], {
    cwd: root,
    encoding: "utf8",
    env: {
      ...process.env,
      WASM_BRIDGE_UPSTREAM_DRY_RUN: "1",
      UPSTREAM_RATTLE: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      UPSTREAM_RATTLE_WASM: "eddf482896cb6552ec5566c951a60f856d181f8c",
      UPSTREAM_OPENRATTLE: "c8517a9a5791e2d5b31cd0b4e5c8c9bcfa983dcd",
    },
  });
  assert.equal(ran.status, 0, ran.stderr);
  assert.match(ran.stdout, /Upstream heads changed/);
  assert.match(ran.stdout, /rattle: 3237c1496bb7566637d2bacf51c67d8c984d4e56 -> aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/);
  const matrix = JSON.parse(fs.readFileSync(path.join(root, "compat", "matrix.json"), "utf8"));
  assert.equal(matrix.rows[0].rattle, "3237c1496bb7566637d2bacf51c67d8c984d4e56");
});

test("upstream issue filing searches closed issues and does not open an unlabeled fallback", () => {
  const source = fs.readFileSync(path.join(root, "scripts", "check-upstream.mjs"), "utf8");
  assert.match(source, /--state", "all"/);
  assert.doesNotMatch(source, /issue", "create", "--title", title, "--body", body\]/);
});
