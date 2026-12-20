import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { isOwnedString, isOwnedVec, scalarInfo, vecElement } from "@wasmbridge/runtime/layout";

const LIBRARY = ["core", "os", "access", "global", "alloc", "heap", "std"];

export function compareWithInterpreter(options) {
  const { source, parsed, selected, tools, samples } = options;
  const results = [];
  for (const fn of selected) {
    const sample = samples?.[fn.name] ?? defaultSample(fn);
    if (!sample) {
      results.push({ name: fn.name, skipped: true, reason: "no sample arguments" });
      continue;
    }
    const interpreted = interpretCall(source, fn, sample.args, tools);
    results.push({
      name: fn.name,
      args: sample.args,
      interpreted: interpreted.value,
      printed: interpreted.printed,
      status: interpreted.status,
    });
  }
  return results;
}

export function interpretCall(source, fn, args, tools) {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "wasmbridge-interpret-"));
  const crate = "wasmbridge_interpret";
  const input = path.join(work, `${crate}.rt`);
  fs.writeFileSync(input, driverSource(source, fn, args));
  const mir = path.join(work, `${crate}.rtm`);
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
  const output = path.join(work, `${crate}.interp`);
  const interpretArgs = ["interpret", "--crate-name", crate, "--output", output];
  for (const name of LIBRARY) interpretArgs.push(path.join(tools.wasmLib, `${name}.rtm`));
  interpretArgs.push(mir);
  const ran = spawnSync(tools.rattle, interpretArgs, { encoding: "utf8" });
  if (ran.status !== 0) {
    throw new Error(`rattle interpret failed for ${fn.name}\n${ran.stdout}\n${ran.stderr}`);
  }
  const printed = (ran.stdout ?? "").trim();
  const status = fs.existsSync(output) ? fs.readFileSync(output, "utf8").trim() : "";
  return { printed, status, value: parsePrinted(fn.result, printed) };
}

function driverSource(source, fn, args) {
  const withoutMain = source.replace(/\nfn main\s*\([\s\S]*$/, "\n");
  const rendered = fn.params.map((param, index) => rattleLiteral(param.type, args[index])).join(", ");
  return `${withoutMain.trim()}

use std::io::{self, Write};

fn main() -> u8 {
    let result = ${fn.name}(${rendered});
    ${printResult(fn.result)}
    0
}
`;
}

function printResult(type) {
  if (type === "()") return `let _ = io::stdout().write_all(b"()");`;
  if (scalarInfo(type) || type === "bool") {
    if (type === "bool") {
      return `let text = if result { "true" } else { "false" }; let _ = io::stdout().write_all(text.as_bytes());`;
    }
    return `let text = result.to_string(); let _ = io::stdout().write_all(text.as_bytes());`;
  }
  if (type === "&str" || isOwnedString(type)) {
    return `let _ = io::stdout().write_all(result.as_bytes());`;
  }
  if (isOwnedVec(type) || (typeof type === "string" && type.startsWith("&["))) {
    const element = isOwnedVec(type) ? vecElement(type) : type.slice(2, -1);
    return `let _ = io::stdout().write_all(b"[");
    let mut index = 0;
    while index < result.len() {
        if index > 0 { let _ = io::stdout().write_all(b","); }
        ${printElement(element, "result[index]")}
        index += 1;
    }
    let _ = io::stdout().write_all(b"]");`;
  }
  return `let _ = io::stdout().write_all(b"unsupported");`;
}

function printElement(type, expr) {
  if (type === "bool") return `let text = if ${expr} { "true" } else { "false" }; let _ = io::stdout().write_all(text.as_bytes());`;
  if (scalarInfo(type)) return `let text = (${expr}).to_string(); let _ = io::stdout().write_all(text.as_bytes());`;
  return `let _ = io::stdout().write_all(b"?");`;
}

function rattleLiteral(type, value) {
  if (type === "bool") return value ? "true" : "false";
  if (type === "&str") return JSON.stringify(String(value));
  if (type === "String") return `String::from(${JSON.stringify(String(value))})`;
  if (scalarInfo(type)) {
    if (type === "usize" || type === "u64" || type === "i64" || type === "isize") return `${BigInt(value)}${type}`;
    if (type === "u8" || type === "i8" || type === "u16" || type === "i16" || type === "u32" || type === "i32") return `${Number(value)}${type === "i32" ? "" : type}`;
    return String(value);
  }
  if (typeof type === "string" && type.startsWith("&[")) {
    const element = type.slice(2, -1);
    const items = Array.from(value).map((item) => rattleLiteral(element, item)).join(", ");
    return `&[${items}]`;
  }
  if (isOwnedVec(type)) {
    const element = vecElement(type);
    const items = Array.from(value).map((item) => rattleLiteral(element, item)).join(", ");
    return `Vec::from([${items}])`;
  }
  if (value && typeof value === "object" && value.tag) {
    if (value.value === undefined) return `${guessEnum(type)}::${value.tag}`;
    if (Array.isArray(value.value)) return `${guessEnum(type)}::${value.tag}(${value.value.join(", ")})`;
    if (typeof value.value === "object") {
      const fields = Object.entries(value.value).map(([name, item]) => `${name}: ${item}`).join(", ");
      return `${guessEnum(type)}::${value.tag} { ${fields} }`;
    }
    return `${guessEnum(type)}::${value.tag}(${rattleLiteral("i32", value.value)})`;
  }
  if (value && typeof value === "object") {
    const fields = Object.entries(value).map(([name, item]) => `${name}: ${typeof item === "string" ? JSON.stringify(item) : item}`).join(", ");
    return `${type} { ${fields} }`;
  }
  return String(value);
}

function guessEnum(type) {
  return type;
}

function defaultSample(fn) {
  try {
    return { args: fn.params.map((param) => defaultValue(param.type)) };
  } catch {
    return null;
  }
}

function defaultValue(type) {
  if (type === "bool") return true;
  if (type === "&str" || type === "String") return "hello";
  if (scalarInfo(type)) return type === "usize" || type === "u64" || type === "i64" || type === "isize" ? 2n : 2;
  if (typeof type === "string" && type.startsWith("&[")) return [1, 2, 3, 4];
  if (isOwnedVec(type)) return [1, 2, 3];
  throw new Error(`no default sample for ${type}`);
}

function parsePrinted(type, printed) {
  if (type === "bool") return printed === "true";
  if (type === "usize" || type === "u64" || type === "i64" || type === "isize") return BigInt(printed);
  if (scalarInfo(type)) return Number(printed);
  if (type === "&str" || type === "String") return printed;
  if (isOwnedVec(type) || (typeof type === "string" && type.startsWith("&["))) {
    const inner = printed.replace(/^\[/, "").replace(/\]$/, "");
    if (!inner) return [];
    const element = isOwnedVec(type) ? vecElement(type) : type.slice(2, -1);
    return inner.split(",").map((item) => parsePrinted(element, item.trim()));
  }
  return printed;
}

function run(command, args) {
  const result = spawnSync(command, args, { encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} failed\n${result.stdout}\n${result.stderr}`);
  }
}
