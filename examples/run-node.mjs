import path from "node:path";
import { loadBridge } from "../packages/runtime/src/index.js";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

async function open(name, crate) {
  return loadBridge({
    wasm: path.join(root, "fixtures", name, `${crate}.wasm`),
    interface: path.join(root, "fixtures", name, `${crate}.interface.json`),
  });
}

const add = await open("add", "add");
const point = await open("point", "point");
const text = await open("text", "text");
const choice = await open("choice", "choice");
const sum = await open("sum", "sum");
const owned = await open("owned", "owned");
const bytes = await open("bytes", "bytes");
const mixed = await open("mixed", "mixed");

const lines = [
  `add(2, 3) = ${add.exports.add(2, 3)}`,
  `checked_add(20, 22) = ${add.exports.checked_add(20, 22)}`,
  `manhattan({ x: 3, y: -4 }) = ${point.exports.manhattan({ x: 3, y: -4 })}`,
  `translate({ x: 3, y: -4 }, 1, 2) = ${JSON.stringify(point.exports.translate({ x: 3, y: -4 }, 1, 2))}`,
  `length("hello") = ${text.exports.length("hello")}`,
  `first_byte("hello") = ${text.exports.first_byte("hello")}`,
  `value_or(Number 7, 0) = ${choice.exports.value_or({ tag: "Number", value: 7 }, 0)}`,
  `value_or(Empty, 3) = ${choice.exports.value_or({ tag: "Empty" }, 3)}`,
  `pick(9) = ${JSON.stringify(choice.exports.pick(9))}`,
  `pick(0) = ${JSON.stringify(choice.exports.pick(0))}`,
  `sum([1, 2, 3, 4]) = ${sum.exports.sum([1, 2, 3, 4])}`,
  `greet("world") = ${owned.exports.greet("world")}`,
  `numbers() = ${JSON.stringify(owned.exports.numbers())}`,
  `sum_u8([1, 2, 3, 4]) = ${bytes.exports.sum_u8([1, 2, 3, 4])}`,
  `sum_i64([1n, 2n, 3n]) = ${bytes.exports.sum_i64([1n, 2n, 3n])}`,
  `code({ a: 1, b: 2, c: 3 }) = ${mixed.exports.code({ a: 1, b: 2, c: 3 })}`,
];

try {
  add.exports.checked_add(800, 800);
  lines.push("checked_add(800, 800) did not reject");
} catch (error) {
  lines.push(`checked_add(800, 800) rejected: ${error.message}`);
}

process.stdout.write(lines.join("\n") + "\n");
