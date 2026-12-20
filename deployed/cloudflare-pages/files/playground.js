import { loadBridge } from "./runtime/index.js";

const examples = {
  add: { crate: "add", fn: "add", args: "2, 3" },
  point: { crate: "point", fn: "manhattan", args: '{"x":3,"y":-4}' },
  text: { crate: "text", fn: "length", args: '"hello"' },
  choice: { crate: "choice", fn: "pick", args: "9" },
  sum: { crate: "sum", fn: "sum", args: "[1,2,3,4]" },
  greet: { crate: "greet", fn: "greet", args: '"Ada"' },
  bytes: { crate: "bytes", fn: "byte_sum", args: "new Uint8Array([1,2,3,250])" },
  mixed: { crate: "mixed", fn: "mix_sum", args: '{"a":1,"b":20,"c":3}' },
};

const example = document.querySelector("#example");
const fn = document.querySelector("#function");
const args = document.querySelector("#args");
const result = document.querySelector("#result");
let bridge = null;
let iface = null;

example.addEventListener("change", () => loadExample());
document.querySelector("#run").addEventListener("click", () => run());

await loadExample();

async function loadExample() {
  const chosen = examples[example.value];
  const base = `./fixtures/${example.value}/${chosen.crate}`;
  iface = await (await fetch(`${base}.interface.json`)).json();
  bridge = await loadBridge({ wasm: `${base}.wasm`, interface: iface });
  fn.innerHTML = iface.functions.map((item) => `<option>${item.name}</option>`).join("");
  fn.value = chosen.fn;
  args.value = chosen.args;
  result.textContent = `Loaded ${example.value}. This module was compiled from Rattle and is called here.`;
}

async function run() {
  try {
    const values = parseArgs(args.value);
    const value = bridge.exports[fn.value](...values);
    result.textContent = format(value);
  } catch (error) {
    result.textContent = error.message;
  }
}

function parseArgs(text) {
  const trimmed = text.trim();
  if (!trimmed) return [];
  return Function(`"use strict"; return [${trimmed}];`)();
}

function format(value) {
  if (typeof value === "bigint") return `${value}n`;
  return JSON.stringify(value, null, 2);
}
