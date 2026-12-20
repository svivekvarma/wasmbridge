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
const WARMUP = 8;
const RUNS = 21;

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function timeCalls(fn, warmup, runs) {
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
    maxMs: Math.max(...samples),
    samples,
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
  const pages = Math.ceil((end - memory.buffer.byteLength) / 65536);
  memory.grow(pages);
}

function writeU8Slice(memory, bytes, pointer) {
  ensureMemory(memory, pointer + bytes.length);
  new Uint8Array(memory.buffer).set(bytes, pointer);
}

function writeI32Slice(memory, values, pointer) {
  ensureMemory(memory, pointer + values.length * 4);
  const view = new DataView(memory.buffer);
  values.forEach((value, index) => view.setInt32(pointer + index * 4, value, true));
}

function writeI64Slice(memory, values, pointer) {
  ensureMemory(memory, pointer + values.length * 8);
  const view = new DataView(memory.buffer);
  values.forEach((value, index) => view.setBigInt64(pointer + index * 8, BigInt(value), true));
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

function countCallerLines(text) {
  return text.split("\n").filter((line) => line.trim() && !line.trim().startsWith("//")).length;
}

const adlerInput = Uint8Array.from({ length: 1_048_576 }, (_, i) => i & 255);
const adlerBytes = Array.from(adlerInput);
const bookLevels = 4096;
const bookPrices = Array.from({ length: bookLevels }, (_, i) => 100000000n + BigInt(i));
const bookQuantities = Array.from({ length: bookLevels }, () => 50000n);
const bookRequested = 80_000_000n;
const voxelWidth = 128;
const voxelDepth = 128;
const voxelRays = 16384;
const voxelHeights = Array.from({ length: voxelWidth * voxelDepth }, (_, i) => 8 + (i % 40));
const matvecN = 128;
const matvecMatrix = Array.from({ length: matvecN * matvecN }, (_, i) => (i % 7) - 3);
const matvecVector = Array.from({ length: matvecN }, (_, i) => (i % 5) - 2);

const adlerBridge = bindAdler(await open("adler", "adler"));
const bookBridge = bindBook(await open("book", "book"));
const voxelBridge = bindVoxel(await open("voxel", "voxel"));
const matvecBridge = bindMatvec(await open("matvec", "matvec"));

const adlerDirect = await instantiateDirect("adler", "adler");
const bookDirect = await instantiateDirect("book", "book");
const voxelDirect = await instantiateDirect("voxel", "voxel");
const matvecDirect = await instantiateDirect("matvec", "matvec");

function directAdler() {
  const pointer = 65536;
  writeU8Slice(adlerDirect.exports.memory, adlerInput, pointer);
  return adlerDirect.exports.adler32(BigInt(pointer), BigInt(adlerInput.length));
}

function directBook() {
  const pricePtr = 65536;
  const qtyPtr = pricePtr + bookPrices.length * 8;
  writeI64Slice(bookDirect.exports.memory, bookPrices, pricePtr);
  writeI64Slice(bookDirect.exports.memory, bookQuantities, qtyPtr);
  return bookDirect.exports.walk_buy(
    BigInt(pricePtr),
    BigInt(bookPrices.length),
    BigInt(qtyPtr),
    BigInt(bookQuantities.length),
    bookRequested,
  );
}

function directVoxel() {
  const pointer = 65536;
  writeI32Slice(voxelDirect.exports.memory, voxelHeights, pointer);
  return voxelDirect.exports.march_hits(BigInt(pointer), BigInt(voxelHeights.length), voxelWidth, voxelDepth, voxelRays);
}

function directMatvec() {
  const matrixPtr = 65536;
  const vectorPtr = matrixPtr + matvecMatrix.length * 4;
  writeI32Slice(matvecDirect.exports.memory, matvecMatrix, matrixPtr);
  writeI32Slice(matvecDirect.exports.memory, matvecVector, vectorPtr);
  return matvecDirect.exports.matvec_checksum(
    BigInt(matrixPtr),
    BigInt(matvecMatrix.length),
    BigInt(vectorPtr),
    BigInt(matvecVector.length),
    matvecN,
    matvecN,
  );
}

const expected = {
  adler: jsAdler32(adlerInput),
  book: jsWalkBuy(bookPrices, bookQuantities, bookRequested),
  voxel: jsMarchHits(voxelHeights, voxelWidth, voxelDepth, voxelRays),
  matvec: jsMatvecChecksum(matvecMatrix, matvecVector, matvecN, matvecN),
};

const observed = {
  adlerBridge: adlerBridge.adler32(adlerInput),
  adlerDirect: directAdler(),
  bookBridge: bookBridge.walk_buy(bookPrices, bookQuantities, bookRequested),
  bookDirect: directBook(),
  voxelBridge: voxelBridge.march_hits(voxelHeights, voxelWidth, voxelDepth, voxelRays),
  voxelDirect: directVoxel(),
  matvecBridge: matvecBridge.matvec_checksum(matvecMatrix, matvecVector, matvecN, matvecN),
  matvecDirect: directMatvec(),
};

if (observed.adlerBridge !== expected.adler || observed.adlerDirect !== expected.adler) {
  throw new Error(`adler mismatch ${JSON.stringify({ expected: expected.adler, observed })}`);
}
if (observed.bookBridge !== expected.book || observed.bookDirect !== expected.book) {
  throw new Error(`book mismatch ${JSON.stringify({ expected: String(expected.book), observed: String(observed.bookBridge) })}`);
}
if (observed.voxelBridge !== expected.voxel || observed.voxelDirect !== expected.voxel) {
  throw new Error(`voxel mismatch`);
}
if (observed.matvecBridge !== expected.matvec || observed.matvecDirect !== expected.matvec) {
  throw new Error(`matvec mismatch ${observed.matvecBridge} ${observed.matvecDirect} ${expected.matvec}`);
}

const workloads = [
  {
    id: "adler",
    title: "Adler-32 of a 1 MiB buffer",
    input: "1,048,576 bytes, values i & 255",
    result: expected.adler,
    wasmbridge: timeCalls(() => adlerBridge.adler32(adlerInput), WARMUP, RUNS),
    javascript: timeCalls(() => jsAdler32(adlerInput), WARMUP, RUNS),
    direct: timeCalls(() => directAdler(), WARMUP, RUNS),
  },
  {
    id: "book",
    title: "Buy-side book walk over 4,096 levels",
    input: "4,096 prices and quantities, requested 80,000,000 ticks",
    result: String(expected.book),
    wasmbridge: timeCalls(() => bookBridge.walk_buy(bookPrices, bookQuantities, bookRequested), WARMUP, RUNS),
    javascript: timeCalls(() => jsWalkBuy(bookPrices, bookQuantities, bookRequested), WARMUP, RUNS),
    direct: timeCalls(() => directBook(), WARMUP, RUNS),
  },
  {
    id: "voxel",
    title: "Voxel height-field march, 16,384 rays",
    input: "128 by 128 heights, 16,384 rays, 64 downward steps",
    result: expected.voxel,
    wasmbridge: timeCalls(() => voxelBridge.march_hits(voxelHeights, voxelWidth, voxelDepth, voxelRays), WARMUP, RUNS),
    javascript: timeCalls(() => jsMarchHits(voxelHeights, voxelWidth, voxelDepth, voxelRays), WARMUP, RUNS),
    direct: timeCalls(() => directVoxel(), WARMUP, RUNS),
  },
  {
    id: "matvec",
    title: "Integer matrix-vector checksum, 128 by 128",
    input: "128 by 128 matrix and length-128 vector of small integers",
    result: expected.matvec,
    wasmbridge: timeCalls(() => matvecBridge.matvec_checksum(matvecMatrix, matvecVector, matvecN, matvecN), WARMUP, RUNS),
    javascript: timeCalls(() => jsMatvecChecksum(matvecMatrix, matvecVector, matvecN, matvecN), WARMUP, RUNS),
    direct: timeCalls(() => directMatvec(), WARMUP, RUNS),
  },
];

const callerBridge = `import { loadBridge } from "@wasmbridge/runtime";
import { bindAdler } from "./adler.js";

const bridge = await loadBridge({ wasm: "adler.wasm", interface: "adler.interface.json" });
const adler = bindAdler(bridge);
const checksum = adler.adler32(bytes);`;

const callerHand = `import { createHost } from "@wasmbridge/runtime/host";

const bytes = new Uint8Array(await (await fetch("adler.wasm")).arrayBuffer());
const module = await WebAssembly.compile(bytes);
const host = createHost({ stderr() {}, stdout() {} });
const instance = await WebAssembly.instantiate(module, host.imports(module));
host.bind(instance);
const memory = instance.exports.memory;
const pointer = 65536;
if (pointer + input.length > memory.buffer.byteLength) {
  memory.grow(Math.ceil((pointer + input.length - memory.buffer.byteLength) / 65536));
}
new Uint8Array(memory.buffer).set(input, pointer);
const checksum = instance.exports.adler32(BigInt(pointer), BigInt(input.length));`;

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
    statistic: "median of per-call wall times from performance.now()",
    wasmbridge: "loadBridge, generated bind wrapper, then the typed export. Adler-32 is passed a Uint8Array.",
    javascript: "the same algorithm written in JavaScript",
    direct: "WebAssembly instantiate, host bind, manual slice marshal, raw export, no generated glue",
  },
  callerLines: {
    wasmbridge: countCallerLines(callerBridge),
    handWrittenWasm: countCallerLines(callerHand),
    wasmbridgeSource: callerBridge,
    handWrittenSource: callerHand,
  },
  workloads: workloads.map((item) => ({
    id: item.id,
    title: item.title,
    input: item.input,
    result: item.result,
    wasmbridgeMedianMs: item.wasmbridge.medianMs,
    javascriptMedianMs: item.javascript.medianMs,
    directMedianMs: item.direct.medianMs,
    wasmbridgeMinMs: item.wasmbridge.minMs,
    javascriptMinMs: item.javascript.minMs,
    directMinMs: item.direct.minMs,
  })),
};

const out = path.join(root, "docs", "workloads-measurements.json");
fs.writeFileSync(out, JSON.stringify(report, null, 2) + "\n");
process.stdout.write(JSON.stringify(report, null, 2) + "\n");
