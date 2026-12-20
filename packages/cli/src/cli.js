#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { loadBridge } from "../../runtime/src/index.js";
import { buildProject } from "./compile.js";

const [command, ...rest] = process.argv.slice(2);

if (command === "build") {
  const dir = path.resolve(rest[0] ?? ".");
  const built = buildProject(dir);
  process.stdout.write(`wrote ${built.outDir}\n`);
} else if (command === "call") {
  const wasm = rest[0];
  const iface = rest[1];
  const name = rest[2];
  const args = rest.slice(3).map(parseArg);
  const bridge = await loadBridge({ wasm, interface: iface });
  const result = bridge.exports[name](...args);
  process.stdout.write(`${format(result)}\n`);
} else {
  process.stdout.write(`wasmbridge build [DIR]
wasmbridge call MODULE.wasm INTERFACE.json FUNCTION [ARGS...]
`);
  process.exit(command ? 1 : 0);
}

function parseArg(text) {
  if (text === "true") return true;
  if (text === "false") return false;
  if (/^-?\d+n$/.test(text)) return BigInt(text.slice(0, -1));
  if (/^-?\d+$/.test(text)) return Number(text);
  if (text.startsWith("[") || text.startsWith("{")) return JSON.parse(text);
  return text;
}

function format(value) {
  if (typeof value === "bigint") return `${value}n`;
  if (value === undefined) return "undefined";
  return JSON.stringify(value);
}

void fs;
