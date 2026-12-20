import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { loadBridge } from "../packages/runtime/src/index.js";
import { bindBook } from "../fixtures/book/book.js";
import { bindAdler } from "../fixtures/adler/adler.js";
import { bindVoxel } from "../fixtures/voxel/voxel.js";
import { bindMatvec } from "../fixtures/matvec/matvec.js";

const root = path.resolve(import.meta.dirname, "..");

async function open(dir, crate) {
  return loadBridge({
    wasm: path.join(root, "fixtures", dir, `${crate}.wasm`),
    interface: path.join(root, "fixtures", dir, `${crate}.interface.json`),
  });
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

test("stress sizes and repeated calls keep original WasmBridge examples correct", async () => {
  const book = bindBook(await open("book", "book"));
  const adler = bindAdler(await open("adler", "adler"));
  const voxel = bindVoxel(await open("voxel", "voxel"));
  const matvec = bindMatvec(await open("matvec", "matvec"));

  for (const size of [1024, 65_536, 1_048_576, 4_194_304]) {
    const input = Uint8Array.from({ length: size }, (_, i) => i & 255);
    const expected = jsAdler32(input);
    assert.equal(adler.adler32(input), expected);
    for (let i = 0; i < 8; i += 1) assert.equal(adler.adler32(input), expected);
  }

  for (const levels of [16, 256, 4096]) {
    const prices = Array.from({ length: levels }, (_, i) => 100000000n + BigInt(i));
    const quantities = Array.from({ length: levels }, () => 50000n);
    const requested = BigInt(levels) * 20000n;
    const expected = jsWalkBuy(prices, quantities, requested);
    assert.equal(book.walk_buy(prices, quantities, requested), expected);
    for (let i = 0; i < 8; i += 1) assert.equal(book.walk_buy(prices, quantities, requested), expected);
  }

  for (const n of [8, 32, 128]) {
    const heights = Array.from({ length: n * n }, (_, i) => 8 + (i % 40));
    const expected = jsMarchHits(heights, n, n, n * n);
    assert.equal(voxel.march_hits(heights, n, n, n * n), expected);
    for (let i = 0; i < 8; i += 1) assert.equal(voxel.march_hits(heights, n, n, n * n), expected);
  }

  for (const n of [8, 32, 128]) {
    const matrix = Array.from({ length: n * n }, (_, i) => (i % 7) - 3);
    const vector = Array.from({ length: n }, (_, i) => (i % 5) - 2);
    const expected = jsMatvecChecksum(matrix, vector, n, n);
    assert.equal(matvec.matvec_checksum(matrix, vector, n, n), expected);
    for (let i = 0; i < 8; i += 1) assert.equal(matvec.matvec_checksum(matrix, vector, n, n), expected);
  }
});

test("u32 Adler-32 results above 2^31-1 stay unsigned", async () => {
  const adler = bindAdler(await open("adler", "adler"));
  const input = Uint8Array.from({ length: 4_194_304 }, (_, i) => i & 255);
  const expected = jsAdler32(input);
  assert.equal(expected > 0x7fffffff, true);
  assert.equal(adler.adler32(input), expected);
});
