import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { loadBridge } from "../packages/runtime/src/index.js";
import { bindBook } from "../fixtures/book/book.js";
import { bindAdler } from "../fixtures/adler/adler.js";
import { bindVoxel } from "../fixtures/voxel/voxel.js";
import { bindMatvec } from "../fixtures/matvec/matvec.js";
import { bindFinancePricing } from "../fixtures/finance-pricing/finance_pricing.js";
import { bindOrderbookQuantity } from "../fixtures/orderbook-quantity/orderbook_quantity.js";

const root = path.resolve(import.meta.dirname, "..");

async function open(dir, crate) {
  return loadBridge({
    wasm: path.join(root, "fixtures", dir, `${crate}.wasm`),
    interface: path.join(root, "fixtures", dir, `${crate}.interface.json`),
  });
}

test("real-world workload fixtures return the documented values", async () => {
  const book = bindBook(await open("book", "book"));
  const adler = bindAdler(await open("adler", "adler"));
  const voxel = bindVoxel(await open("voxel", "voxel"));
  const matvec = bindMatvec(await open("matvec", "matvec"));
  const finance = bindFinancePricing(await open("finance-pricing", "finance_pricing"));
  const quantity = bindOrderbookQuantity(await open("orderbook-quantity", "orderbook_quantity"));

  assert.equal(book.walk_buy([100n, 101n], [2n, 2n], 3n), 100n);
  assert.equal(book.filled_buy([100n, 101n], [2n, 2n], 3n), 3n);
  assert.equal(adler.adler32(Array.from(Buffer.from("Wikipedia"))), 0x11e60398);
  assert.equal(adler.adler32(Uint8Array.from(Buffer.from("Wikipedia"))), 0x11e60398);
  assert.equal(voxel.march_hits([10, 20, 30, 40], 2, 2, 4), 4);
  assert.equal(matvec.matvec_checksum([1, 2, 3, 4], [5, 6], 2, 2), 56);
  assert.equal(finance.spread(100n, 105n), 5n);
  assert.equal(finance.midpoint(100n, 105n), 102n);
  assert.equal(finance.fee(100000000n, 10n), 100000n);
  assert.equal(quantity.take_quantity(3n, 5n), 3n);
});
