import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { generateBindings } from "@wasmbridge/codegen";
import { addFunctionExports, functionSignature, readWasm } from "@wasmbridge/runtime/wasm";
import { inferAbi } from "./abi.js";
import { compareWithInterpreter } from "./interpret.js";
import { probeLayouts } from "./layouts.js";
import { keepAliveMain, parseRattle } from "./parse.js";
import { parseToml } from "./toml.js";

const LIBRARY = ["core", "os", "access", "global", "alloc", "heap", "std"];

export function loadConfig(dir) {
  const file = path.join(dir, "wasmbridge.toml");
  if (!fs.existsSync(file)) throw new Error(`missing ${file}`);
  return parseToml(fs.readFileSync(file, "utf8"));
}

export async function buildProject(dir, options = {}) {
  const config = loadConfig(dir);
  const crate = config.package?.crate;
  const sourcePath = path.resolve(dir, config.package?.source ?? "src/lib.rt");
  const names = config.exports?.functions ?? [];
  if (!crate || names.length === 0) throw new Error("wasmbridge.toml needs package.crate and exports.functions");
  const source = fs.readFileSync(sourcePath, "utf8");
  const parsed = parseRattle(source);
  const selected = names.map((name) => {
    const fn = parsed.functions.find((item) => item.name === name);
    if (!fn) throw new Error(`function ${name} was not found in ${sourcePath}`);
    return fn;
  });
  const tools = findTools(options);
  const probed = options.probeLayouts === false ? { types: parsed.types } : await probeLayouts(source, parsed, tools);
  const types = probed.types;
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "wasmbridge-"));
  const crateSource = prepareSource(source, selected);
  const input = path.join(work, `${crate}.rt`);
  fs.writeFileSync(input, crateSource);
  const mir = path.join(work, `${crate}.rtm`);
  const rawWasm = path.join(work, `${crate}.raw.wasm`);
  const mirArgs = [
    "mir",
    "--library-crates",
    "core,os,access,heap,global,alloc,std",
    "--crate-name",
    crate,
    "--output",
    mir,
  ];
  for (const name of LIBRARY) {
    mirArgs.push("--interface", path.join(tools.rattleHome, "lib", `${name}.rti`));
    mirArgs.push("--codegen-interface", path.join(tools.rattleHome, "lib", `${name}.rtc`));
  }
  mirArgs.push(input);
  run(tools.rattle, mirArgs);
  const wasmArgs = ["--crate-name", crate, "--output", rawWasm];
  for (const name of LIBRARY) wasmArgs.push(path.join(tools.wasmLib, `${name}.rtm`));
  wasmArgs.push(mir);
  run(tools.rattleWasm, wasmArgs);
  const raw = new Uint8Array(fs.readFileSync(rawWasm));
  const module = readWasm(raw);
  const functions = selected.map((fn) => {
    const signature = functionSignature(module, fn.name, crate);
    if (!signature) throw new Error(`compiled module has no function ${crate}::${fn.name}`);
    return {
      name: fn.name,
      params: fn.params,
      result: fn.result,
      requires: fn.requires,
      ensures: fn.ensures,
      wasm: { index: signature.index, params: signature.params, results: signature.results },
      abi: inferAbi(fn, signature, types),
    };
  });
  const exported = addFunctionExports(raw, functions.map((fn) => ({ name: fn.name, index: fn.wasm.index })));
  const outDir = path.resolve(dir, config.package?.out ?? "dist");
  fs.mkdirSync(outDir, { recursive: true });
  const iface = {
    wasmbridge: "0.1.0",
    moduleName: config.package?.name ?? crate,
    crate,
    source: path.relative(dir, sourcePath),
    upstream: {
      rattle: "3237c1496bb7566637d2bacf51c67d8c984d4e56",
      rattleWasm: "v0.1.0",
    },
    types,
    functions,
    helpers: {
      memory: "memory",
      mapPages: "rattle_map",
      alloc: "runtime",
      free: "runtime",
    },
    layouts: {
      source: options.probeLayouts === false ? "observed" : "compiler",
      probes: probed.values ?? {},
    },
  };
  fs.writeFileSync(path.join(outDir, `${crate}.wasm`), exported);
  fs.writeFileSync(path.join(outDir, `${crate}.interface.json`), JSON.stringify(iface, null, 2) + "\n");
  const bindings = generateBindings(iface);
  fs.writeFileSync(path.join(outDir, `${crate}.js`), bindings.js);
  fs.writeFileSync(path.join(outDir, `${crate}.d.ts`), bindings.dts);
  let comparison = null;
  if (options.compareInterpret) {
    comparison = compareWithInterpreter({ source, parsed, selected, tools, samples: options.samples });
  }
  return { outDir, interface: iface, comparison };
}

function prepareSource(source, selected) {
  const withoutMain = source.replace(/\nfn main\s*\([\s\S]*$/, "\n");
  return `${withoutMain.trim()}\n\n${keepAliveMain(selected)}\n`;
}

export function findTools(options = {}) {
  const rattleHome = resolveRattleHome(options);
  const wasmHome = options.rattleWasmHome ?? process.env.RATTLE_WASM_HOME ?? path.join(os.homedir(), "rattle-tools/rattle-wasm-v0.1.0-x86_64-linux");
  const rattle = path.join(rattleHome, "bin", "rattle");
  const rattleWasm = path.join(wasmHome, "bin", "rattle-wasm");
  if (!fs.existsSync(rattle)) throw new Error(`Rattle compiler not found at ${rattle}. Set RATTLE_HOME.`);
  if (!fs.existsSync(rattleWasm)) throw new Error(`rattle-wasm not found at ${rattleWasm}. Set RATTLE_WASM_HOME.`);
  return { rattleHome, wasmLib: path.join(wasmHome, "lib"), rattle, rattleWasm };
}

function resolveRattleHome(options) {
  if (options.rattleHome) return options.rattleHome;
  if (process.env.RATTLE_HOME) return process.env.RATTLE_HOME;
  const nested = path.join(os.homedir(), ".rattle/rattle-x86_64-linux");
  if (fs.existsSync(path.join(nested, "bin", "rattle"))) return nested;
  return path.join(os.homedir(), ".rattle");
}

function run(command, args) {
  const result = spawnSync(command, args, { encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} failed\n${result.stdout}\n${result.stderr}`);
  }
}
