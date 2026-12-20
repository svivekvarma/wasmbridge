import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { loadBridge } from "../packages/runtime/src/index.js";
import { createHost } from "../packages/runtime/src/host/host.mjs";
import { bindAdler } from "../fixtures/adler/adler.js";
import { bindBook } from "../fixtures/book/book.js";
import { bindVoxel } from "../fixtures/voxel/voxel.js";
import { bindMatvec } from "../fixtures/matvec/matvec.js";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const WARMUP = 4;
const RUNS = 11;
const REPEATS = 25;

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function timeCalls(fn, warmup = WARMUP, runs = RUNS) {
  for (let i = 0; i < warmup; i += 1) fn();
  const samples = [];
  for (let i = 0; i < runs; i += 1) {
    const start = performance.now();
    fn();
    samples.push(performance.now() - start);
  }
  return {
    medianMs: median(samples),
    minMs: Math.min(...samples),
  };
}

async function open(dir, crate) {
  return loadBridge({
    wasm: path.join(root, "fixtures", dir, `${crate}.wasm`),
    interface: path.join(root, "fixtures", dir, `${crate}.interface.json`),
  });
}

async function instantiateDirect(dir, crate) {
  const wasmBytes = fs.readFileSync(path.join(root, "fixtures", dir, `${crate}.wasm`));
  const module = await WebAssembly.compile(wasmBytes);
  const host = createHost({ stderr() {}, stdout() {} });
  const instance = await WebAssembly.instantiate(module, host.imports(module));
  host.bind(instance);
  return instance;
}

function ensureMemory(memory, end) {
  if (end <= memory.buffer.byteLength) return;
  memory.grow(Math.ceil((end - memory.buffer.byteLength) / 65536));
}

function jsAdler32(bytes) {
  let s1 = 1;
  let s2 = 0;
  for (let i = 0; i < bytes.length; i += 1) {
    s1 = (s1 + bytes[i]) % 65521;
    s2 = (s2 + s1) % 65521;
  }
  return ((s2 << 16) | s1) >>> 0;
}

function jsWalkBuy(prices, quantities, requested) {
  let filled = 0n;
  let weighted = 0n;
  for (let i = 0; i < prices.length; i += 1) {
    const remaining = requested - filled;
    if (remaining === 0n) break;
    const quantity = remaining < quantities[i] ? remaining : quantities[i];
    filled += quantity;
    weighted += prices[i] * quantity;
  }
  return filled === 0n ? 0n : weighted / filled;
}

function jsMarchHits(heights, width, depth, rays) {
  let hits = 0;
  for (let ray = 0; ray < rays; ray += 1) {
    const x = ray % width;
    const z = Math.floor(ray / width) % depth;
    const height = heights[z * width + x];
    for (let y = 64; y > 0; y -= 1) {
      if (y <= height) {
        hits += 1;
        break;
      }
    }
  }
  return hits;
}

function jsMatvecChecksum(matrix, vector, rows, cols) {
  let checksum = 0;
  for (let r = 0; r < rows; r += 1) {
    let sum = 0;
    for (let c = 0; c < cols; c += 1) {
      sum += matrix[r * cols + c] * vector[c];
    }
    checksum = (checksum + sum) | 0;
  }
  return checksum;
}

function same(left, right) {
  return left === right || String(left) === String(right);
}

function recordFailure(failures, item) {
  failures.push(item);
}

const adlerBridge = bindAdler(await open("adler", "adler"));
const bookBridge = bindBook(await open("book", "book"));
const voxelBridge = bindVoxel(await open("voxel", "voxel"));
const matvecBridge = bindMatvec(await open("matvec", "matvec"));
const adlerDirect = await instantiateDirect("adler", "adler");
const bookDirect = await instantiateDirect("book", "book");
const voxelDirect = await instantiateDirect("voxel", "voxel");
const matvecDirect = await instantiateDirect("matvec", "matvec");

function directAdler(input) {
  const pointer = 65536;
  ensureMemory(adlerDirect.exports.memory, pointer + input.length);
  new Uint8Array(adlerDirect.exports.memory.buffer).set(input, pointer);
  return adlerDirect.exports.adler32(BigInt(pointer), BigInt(input.length)) >>> 0;
}

function directBook(prices, quantities, requested) {
  const pricePtr = 65536;
  const qtyPtr = pricePtr + prices.length * 8;
  ensureMemory(bookDirect.exports.memory, qtyPtr + quantities.length * 8);
  const view = new DataView(bookDirect.exports.memory.buffer);
  prices.forEach((value, index) => view.setBigInt64(pricePtr + index * 8, BigInt(value), true));
  quantities.forEach((value, index) => view.setBigInt64(qtyPtr + index * 8, BigInt(value), true));
  return bookDirect.exports.walk_buy(
    BigInt(pricePtr),
    BigInt(prices.length),
    BigInt(qtyPtr),
    BigInt(quantities.length),
    requested,
  );
}

function directVoxel(heights, width, depth, rays) {
  const pointer = 65536;
  ensureMemory(voxelDirect.exports.memory, pointer + heights.length * 4);
  const view = new DataView(voxelDirect.exports.memory.buffer);
  heights.forEach((value, index) => view.setInt32(pointer + index * 4, value, true));
  return voxelDirect.exports.march_hits(BigInt(pointer), BigInt(heights.length), width, depth, rays);
}

function directMatvec(matrix, vector, n) {
  const matrixPtr = 65536;
  const vectorPtr = matrixPtr + matrix.length * 4;
  ensureMemory(matvecDirect.exports.memory, vectorPtr + vector.length * 4);
  const view = new DataView(matvecDirect.exports.memory.buffer);
  matrix.forEach((value, index) => view.setInt32(matrixPtr + index * 4, value, true));
  vector.forEach((value, index) => view.setInt32(vectorPtr + index * 4, value, true));
  return matvecDirect.exports.matvec_checksum(
    BigInt(matrixPtr),
    BigInt(matrix.length),
    BigInt(vectorPtr),
    BigInt(vector.length),
    n,
    n,
  );
}

const cases = [];
const failures = [];

for (const size of [65_536, 1_048_576, 4_194_304]) {
  const input = Uint8Array.from({ length: size }, (_, i) => i & 255);
  const expected = jsAdler32(input);
  const observed = {
    wasmbridge: adlerBridge.adler32(input),
    javascript: expected,
    direct: directAdler(input),
  };
  if (!same(observed.wasmbridge, expected) || !same(observed.direct, expected)) {
    recordFailure(failures, { id: "adler", size, expected, observed });
  }
  let repeatsOk = true;
  for (let i = 0; i < REPEATS; i += 1) {
    if (!same(adlerBridge.adler32(input), expected)) repeatsOk = false;
  }
  if (!repeatsOk) recordFailure(failures, { id: "adler-repeat", size, expected });
  const wasmbridge = timeCalls(() => adlerBridge.adler32(input));
  const javascript = timeCalls(() => jsAdler32(input));
  const direct = timeCalls(() => directAdler(input));
  cases.push({
    id: "adler",
    title: `Adler-32 of ${size} bytes`,
    input: `${size} bytes, values i & 255`,
    size,
    result: expected,
    repeats: REPEATS,
    repeatsOk,
    wasmbridgeMedianMs: wasmbridge.medianMs,
    javascriptMedianMs: javascript.medianMs,
    directMedianMs: direct.medianMs,
    wasmbridgeFasterThanJavascript: wasmbridge.medianMs < javascript.medianMs,
  });
}

for (const levels of [256, 4096, 16384]) {
  const prices = Array.from({ length: levels }, (_, i) => 100000000n + BigInt(i));
  const quantities = Array.from({ length: levels }, () => 50000n);
  const requested = BigInt(levels) * 20000n;
  const expected = jsWalkBuy(prices, quantities, requested);
  const observed = {
    wasmbridge: bookBridge.walk_buy(prices, quantities, requested),
    javascript: expected,
    direct: directBook(prices, quantities, requested),
  };
  if (!same(observed.wasmbridge, expected) || !same(observed.direct, expected)) {
    recordFailure(failures, { id: "book", levels, expected: String(expected), observed: String(observed.wasmbridge) });
  }
  let repeatsOk = true;
  for (let i = 0; i < REPEATS; i += 1) {
    if (!same(bookBridge.walk_buy(prices, quantities, requested), expected)) repeatsOk = false;
  }
  if (!repeatsOk) recordFailure(failures, { id: "book-repeat", levels, expected: String(expected) });
  const wasmbridge = timeCalls(() => bookBridge.walk_buy(prices, quantities, requested));
  const javascript = timeCalls(() => jsWalkBuy(prices, quantities, requested));
  const direct = timeCalls(() => directBook(prices, quantities, requested));
  cases.push({
    id: "book",
    title: `Book walk over ${levels} levels`,
    input: `${levels} prices and quantities, requested ${requested} ticks`,
    size: levels,
    result: String(expected),
    repeats: REPEATS,
    repeatsOk,
    wasmbridgeMedianMs: wasmbridge.medianMs,
    javascriptMedianMs: javascript.medianMs,
    directMedianMs: direct.medianMs,
    wasmbridgeFasterThanJavascript: wasmbridge.medianMs < javascript.medianMs,
  });
}

for (const n of [32, 128, 256]) {
  const heights = Array.from({ length: n * n }, (_, i) => 8 + (i % 40));
  const rays = n * n;
  const expected = jsMarchHits(heights, n, n, rays);
  const observed = {
    wasmbridge: voxelBridge.march_hits(heights, n, n, rays),
    javascript: expected,
    direct: directVoxel(heights, n, n, rays),
  };
  if (!same(observed.wasmbridge, expected) || !same(observed.direct, expected)) {
    recordFailure(failures, { id: "voxel", n, expected, observed });
  }
  let repeatsOk = true;
  for (let i = 0; i < REPEATS; i += 1) {
    if (!same(voxelBridge.march_hits(heights, n, n, rays), expected)) repeatsOk = false;
  }
  if (!repeatsOk) recordFailure(failures, { id: "voxel-repeat", n, expected });
  const wasmbridge = timeCalls(() => voxelBridge.march_hits(heights, n, n, rays));
  const javascript = timeCalls(() => jsMarchHits(heights, n, n, rays));
  const direct = timeCalls(() => directVoxel(heights, n, n, rays));
  cases.push({
    id: "voxel",
    title: `Voxel march, ${rays} rays on ${n}×${n} heights`,
    input: `${n} by ${n} heights, ${rays} rays, 64 downward steps`,
    size: n,
    result: expected,
    repeats: REPEATS,
    repeatsOk,
    wasmbridgeMedianMs: wasmbridge.medianMs,
    javascriptMedianMs: javascript.medianMs,
    directMedianMs: direct.medianMs,
    wasmbridgeFasterThanJavascript: wasmbridge.medianMs < javascript.medianMs,
  });
}

for (const n of [32, 128, 256]) {
  const matrix = Array.from({ length: n * n }, (_, i) => (i % 7) - 3);
  const vector = Array.from({ length: n }, (_, i) => (i % 5) - 2);
  const expected = jsMatvecChecksum(matrix, vector, n, n);
  const observed = {
    wasmbridge: matvecBridge.matvec_checksum(matrix, vector, n, n),
    javascript: expected,
    direct: directMatvec(matrix, vector, n),
  };
  if (!same(observed.wasmbridge, expected) || !same(observed.direct, expected)) {
    recordFailure(failures, { id: "matvec", n, expected, observed });
  }
  let repeatsOk = true;
  for (let i = 0; i < REPEATS; i += 1) {
    if (!same(matvecBridge.matvec_checksum(matrix, vector, n, n), expected)) repeatsOk = false;
  }
  if (!repeatsOk) recordFailure(failures, { id: "matvec-repeat", n, expected });
  const wasmbridge = timeCalls(() => matvecBridge.matvec_checksum(matrix, vector, n, n));
  const javascript = timeCalls(() => jsMatvecChecksum(matrix, vector, n, n));
  const direct = timeCalls(() => directMatvec(matrix, vector, n));
  cases.push({
    id: "matvec",
    title: `Matrix-vector checksum, ${n}×${n}`,
    input: `${n} by ${n} matrix and length-${n} vector of small integers`,
    size: n,
    result: expected,
    repeats: REPEATS,
    repeatsOk,
    wasmbridgeMedianMs: wasmbridge.medianMs,
    javascriptMedianMs: javascript.medianMs,
    directMedianMs: direct.medianMs,
    wasmbridgeFasterThanJavascript: wasmbridge.medianMs < javascript.medianMs,
  });
}

const anyFaster = cases.some((item) => item.wasmbridgeFasterThanJavascript);
const report = {
  measuredAt: new Date().toISOString(),
  machine: {
    platform: `${os.type()} ${os.release()}`,
    arch: os.arch(),
    cpu: os.cpus()[0]?.model ?? "unknown",
    cores: os.cpus().length,
    node: process.version,
  },
  method: {
    warmup: WARMUP,
    runs: RUNS,
    repeats: REPEATS,
    statistic: "median of per-call wall times from performance.now()",
    wasmbridge: "loadBridge, generated bind wrapper, then the typed export",
    javascript: "the same algorithm written in JavaScript",
    direct: "WebAssembly instantiate, host bind, manual slice marshal, raw export, no generated glue",
    workloads: "original WasmBridge examples only: Adler-32, book walk, voxel march, matrix-vector",
  },
  anyWasmBridgeFasterThanJavascript: anyFaster,
  failures,
  cases,
};

const out = path.join(root, "docs", "workloads-stress.json");
fs.writeFileSync(out, JSON.stringify(report, null, 2) + "\n");
process.stdout.write(JSON.stringify(report, null, 2) + "\n");
if (failures.length) {
  process.stderr.write(`stress failures: ${failures.length}\n`);
  process.exitCode = 1;
}
