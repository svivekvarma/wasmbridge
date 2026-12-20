import path from "node:path";
import { loadBridge } from "../packages/runtime/src/index.js";
import { bindBook } from "../fixtures/book/book.js";
import { bindAdler } from "../fixtures/adler/adler.js";
import { bindVoxel } from "../fixtures/voxel/voxel.js";
import { bindMatvec } from "../fixtures/matvec/matvec.js";
import { bindFinancePricing } from "../fixtures/finance-pricing/finance_pricing.js";
import { bindOrderbookQuantity } from "../fixtures/orderbook-quantity/orderbook_quantity.js";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

async function open(dir, crate) {
  return loadBridge({
    wasm: path.join(root, "fixtures", dir, `${crate}.wasm`),
    interface: path.join(root, "fixtures", dir, `${crate}.interface.json`),
  });
}

const book = bindBook(await open("book", "book"));
const adler = bindAdler(await open("adler", "adler"));
const voxel = bindVoxel(await open("voxel", "voxel"));
const matvec = bindMatvec(await open("matvec", "matvec"));
const finance = bindFinancePricing(await open("finance-pricing", "finance_pricing"));
const quantity = bindOrderbookQuantity(await open("orderbook-quantity", "orderbook_quantity"));

const prices = [100n, 101n];
const quantities = [2n, 2n];
const wikipedia = Array.from(Buffer.from("Wikipedia"));
const heights = [10, 20, 30, 40];
const matrix = [1, 2, 3, 4];
const vector = [5, 6];

const lines = [
  `walk_buy([100, 101], [2, 2], 3) = ${book.walk_buy(prices, quantities, 3n)}`,
  `filled_buy([100, 101], [2, 2], 3) = ${book.filled_buy(prices, quantities, 3n)}`,
  `adler32("Wikipedia") = 0x${adler.adler32(wikipedia).toString(16)}`,
  `march_hits([10, 20, 30, 40], 2, 2, 4) = ${voxel.march_hits(heights, 2, 2, 4)}`,
  `matvec_checksum([[1, 2], [3, 4]], [5, 6], 2, 2) = ${matvec.matvec_checksum(matrix, vector, 2, 2)}`,
  `spread(100, 105) = ${finance.spread(100n, 105n)}`,
  `midpoint(100, 105) = ${finance.midpoint(100n, 105n)}`,
  `fee(100000000, 10) = ${finance.fee(100000000n, 10n)}`,
  `take_quantity(3, 5) = ${quantity.take_quantity(3n, 5n)}`,
];

process.stdout.write(lines.join("\n") + "\n");
