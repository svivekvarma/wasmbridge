import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const root = path.resolve(import.meta.dirname, "..");

function read(rel) {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

test("playground and examples match the committed fixtures on main", () => {
  const playground = read("docs/playground.js");
  const playgroundHtml = read("docs/playground.html");
  const examplesHtml = read("docs/examples.html");

  assert.match(playground, /owned: \{ crate: "owned", fn: "greet"/);
  assert.match(playground, /bytes: \{ crate: "bytes", fn: "sum_u8"/);
  assert.match(playground, /mixed: \{ crate: "mixed", fn: "code"/);
  assert.doesNotMatch(playground, /crate: "greet"/);
  assert.doesNotMatch(playground, /fn: "byte_sum"/);
  assert.doesNotMatch(playground, /fn: "mix_sum"/);

  assert.match(playgroundHtml, /value="owned"/);
  assert.doesNotMatch(playgroundHtml, /value="greet"/);
  assert.match(examplesHtml, /sum_u8\(\[1, 2, 3, 4\]\)/);
  assert.match(examplesHtml, /code\(\{ a: 1, b: 2, c: 3 \}\)/);
  assert.doesNotMatch(examplesHtml, /byte_sum/);
  assert.doesNotMatch(examplesHtml, /mix_sum/);

  for (const name of ["add", "point", "text", "choice", "sum", "owned", "bytes", "mixed"]) {
    assert.equal(fs.existsSync(path.join(root, "examples", name, "src", "lib.rt")), true);
    assert.equal(fs.existsSync(path.join(root, "fixtures", name, `${name}.wasm`)), true);
  }
  assert.equal(fs.existsSync(path.join(root, "examples", "greet")), false);
});

test("docs footers and package metadata stay on published 0.1.0", () => {
  const pkg = JSON.parse(read("package.json"));
  assert.equal(pkg.version, "0.1.0");
  for (const name of fs.readdirSync(path.join(root, "docs"))) {
    if (!name.endsWith(".html")) continue;
    const html = read(path.join("docs", name));
    assert.match(html, /<footer>WasmBridge 0\.1\.0<\/footer>/);
    assert.doesNotMatch(html, /WasmBridge 0\.2\.0/);
  }
});

test("status page inserts status.json items as text", () => {
  const statusHtml = read("docs/status.html");
  const status = JSON.parse(read("docs/status.json"));
  assert.match(statusHtml, /li\.textContent = item/);
  assert.doesNotMatch(statusHtml, /innerHTML = status\[key\]/);
  const items = ["working", "partial", "unsupported"].flatMap((key) => status[key]);
  assert.equal(items.some((item) => item.includes("<")), true);
});

test("docs build copies main runtime and fixtures, including owned and requires.js", () => {
  const built = spawnSync(process.execPath, ["scripts/build-docs.mjs"], {
    cwd: root,
    encoding: "utf8",
  });
  assert.equal(built.status, 0, built.stderr);
  const site = path.join(root, "site");
  assert.equal(fs.existsSync(path.join(site, "fixtures", "owned", "owned.wasm")), true);
  assert.equal(fs.existsSync(path.join(site, "runtime", "requires.js")), true);
  assert.equal(fs.existsSync(path.join(site, "404.html")), true);
  assert.match(fs.readFileSync(path.join(site, "404.html"), "utf8"), /<base href="\/">/);
  assert.equal(fs.existsSync(path.join(site, "_headers")), true);
  assert.equal(fs.existsSync(path.join(site, "workloads.html")), true);
  assert.equal(fs.existsSync(path.join(site, "fixtures", "greet", "greet.wasm")), false);
  const owned = fs.readFileSync(path.join(site, "fixtures", "owned", "owned.wasm"));
  assert.equal(owned.subarray(0, 4).toString("binary"), "\0asm");
  const playground = fs.readFileSync(path.join(site, "playground.js"), "utf8");
  assert.match(playground, /crate: "owned"/);
});

test("changelog, snapshot notice, and upstream workflow record merged work", () => {
  const changelog = read("CHANGELOG.md");
  assert.match(changelog, /pull request #6/i);
  assert.match(changelog, /pull request #16/i);
  assert.match(changelog, /issues\/31/);
  assert.match(read("docs/REVIEW_GUIDELINES.md"), /Every merged change and every published release/);
  assert.match(read(".github/pull_request_template.md"), /CHANGELOG\.md/);
  assert.match(read("deployed/cloudflare-pages/NOTICE"), /rattle-wasm v0\.1\.0/);
  assert.match(read("deployed/cloudflare-pages/README.md"), /Apache-2\.0/);
  assert.equal(fs.existsSync(path.join(root, "deployed", "cloudflare-pages", "NOTICE.rattle-wasm")), true);
  const compat = read(".github/workflows/compat.yml");
  assert.match(compat, /issues: write/);
  assert.match(compat, /scripts\/check-upstream\.mjs/);
  assert.match(read("compat/upstream-heads.txt"), /rattle=3237c1496bb7566637d2bacf51c67d8c984d4e56/);
  assert.match(read("docs/roadmap.html"), /Implemented on this branch/);
});

test("live Cloudflare snapshot is recorded and is not the docs build source", () => {
  const snapshot = path.join(root, "deployed", "cloudflare-pages", "files");
  const manifest = JSON.parse(read("deployed/cloudflare-pages/MANIFEST.json"));
  assert.equal(manifest.pagesProject, "wasmbridge");
  assert.equal(fs.existsSync(path.join(snapshot, "index.html")), true);
  assert.equal(fs.existsSync(path.join(snapshot, "fixtures", "greet", "greet.wasm")), true);
  assert.equal(fs.existsSync(path.join(snapshot, "fixtures", "owned", "owned.wasm")), false);
  const greet = fs.readFileSync(path.join(snapshot, "fixtures", "greet", "greet.wasm"));
  assert.equal(greet.subarray(0, 4).toString("binary"), "\0asm");
  const livePlayground = fs.readFileSync(path.join(snapshot, "playground.js"), "utf8");
  assert.match(livePlayground, /crate: "greet"/);
  assert.match(read("docs/playground.js"), /crate: "owned"/);
});

test("workloads page keeps the example justifications and the measured comparison", () => {
  const html = read("docs/workloads.html");
  assert.match(html, /Why WasmBridge fits/);
  assert.match(html, /walk_buy/);
  assert.match(html, /adler32/);
  assert.match(html, /march_hits/);
  assert.match(html, /matvec_checksum/);
  assert.match(html, /No measured case was faster than JavaScript/);
  assert.doesNotMatch(html, /speed benefit/);
  assert.doesNotMatch(html, /measured benefit/);
  assert.match(html, /examples\/stress-workloads\.mjs/);
  assert.doesNotMatch(html, /lanternwold/i);
  assert.doesNotMatch(html, /MoteR/);
  assert.doesNotMatch(html, /dalangdalang934/);
  assert.doesNotMatch(html, /rattle-finance/);
  assert.doesNotMatch(html, /rattle-orderbook/);
  assert.doesNotMatch(html, /examples\/zlib/);
  assert.doesNotMatch(html, /ray_tracer/);
  assert.match(html, /<footer>WasmBridge 0\.1\.0<\/footer>/);
  const measurements = JSON.parse(read("docs/workloads-measurements.json"));
  assert.equal(measurements.workloads.length, 4);
  assert.equal(measurements.method.runs, 21);
  const stress = JSON.parse(read("docs/workloads-stress.json"));
  assert.equal(stress.failures.length, 0);
  assert.equal(stress.anyWasmBridgeFasterThanJavascript, false);
  assert.equal(stress.cases.length, 12);
  assert.match(html, /No measured stress case was faster than JavaScript/);
});

test("copied third-party finance examples and their public recommendations are gone", () => {
  for (const name of ["book", "adler", "voxel", "matvec"]) {
    assert.equal(fs.existsSync(path.join(root, "examples", name, "src", "lib.rt")), true);
    assert.equal(fs.existsSync(path.join(root, "fixtures", name, `${name}.wasm`)), true);
  }
  assert.equal(fs.existsSync(path.join(root, "examples", "finance-pricing")), false);
  assert.equal(fs.existsSync(path.join(root, "examples", "orderbook-quantity")), false);
  assert.equal(fs.existsSync(path.join(root, "fixtures", "finance-pricing")), false);
  assert.equal(fs.existsSync(path.join(root, "fixtures", "orderbook-quantity")), false);

  const forbidden = [
    "dalangdalang934/rattle-finance",
    "dalangdalang934/rattle-orderbook",
    "rattle-finance",
    "rattle-orderbook",
    "finance-pricing",
    "orderbook-quantity",
  ];
  const files = [
    "docs/workloads.html",
    "docs/status.json",
    "CHANGELOG.md",
    "examples/book/NOTICE",
    "examples/book/src/lib.rt",
    "examples/run-workloads.mjs",
    "tests/workloads.test.js",
    "tests/snapshot.test.js",
    "scripts/build-fixtures.mjs",
  ];
  for (const file of files) {
    const text = read(file);
    for (const needle of forbidden) {
      assert.equal(text.includes(needle), false, `${file} still mentions ${needle}`);
    }
  }
});

test("docs workflow deploys main to the existing Cloudflare Pages project", () => {
  const workflow = read(".github/workflows/pages.yml");
  assert.match(workflow, /pages deploy site --project-name=wasmbridge --branch=main/);
  assert.match(workflow, /secrets\.CLOUDFLARE_API_TOKEN/);
  assert.match(workflow, /secrets\.CLOUDFLARE_ACCOUNT_ID/);
  assert.match(workflow, /github\.ref == 'refs\/heads\/main'/);
  assert.match(workflow, /cancel-in-progress: false/);
  assert.match(workflow, /group: docs-site-production/);
  assert.doesNotMatch(workflow, /actions\/deploy-pages/);
  assert.doesNotMatch(workflow, /actions\/upload-pages-artifact/);
  assert.doesNotMatch(workflow, /pull_request/);
  assert.doesNotMatch(workflow, /pages deploy .*--project-name=(?!wasmbridge)/);
});
