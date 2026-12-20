import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { addFunctionExports, functionSignature, readWasm } from "@wasmbridge/runtime/wasm";
import { createHost } from "@wasmbridge/runtime/host";
import { isOwnedString, isOwnedVec, vecElement } from "@wasmbridge/runtime/layout";

const LIBRARY = ["core", "os", "access", "global", "alloc", "heap", "std"];

export async function probeLayouts(source, parsed, tools) {
  const probes = collectProbes(parsed);
  if (probes.functions.length === 0) return { types: parsed.types, layouts: {} };
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "wasmbridge-layout-"));
  const crate = "wasmbridge_layout";
  const input = path.join(work, `${crate}.rt`);
  fs.writeFileSync(input, probeSource(source, probes));
  const mir = path.join(work, `${crate}.rtm`);
  const rawWasm = path.join(work, `${crate}.wasm`);
  compileMir(tools, crate, input, mir);
  compileWasm(tools, crate, mir, rawWasm);
  const raw = new Uint8Array(fs.readFileSync(rawWasm));
  const module = readWasm(raw);
  const exports = [];
  for (const probe of probes.functions) {
    const signature = functionSignature(module, probe.name, crate);
    if (!signature) throw new Error(`layout probe ${probe.name} was not compiled`);
    exports.push({ name: probe.name, index: signature.index });
  }
  const exported = addFunctionExports(raw, exports);
  const values = await callProbes(exported, probes.functions.map((probe) => probe.name));
  return applyProbeValues(parsed, probes, values);
}

function collectProbes(parsed) {
  const functions = [];
  const add = (name, body) => functions.push({ name, body });
  for (const type of Object.values(parsed.types)) {
    add(`wasmbridge_size_${type.name}`, `core::mem::size_of::<${type.name}>()`);
    add(`wasmbridge_align_${type.name}`, `core::mem::align_of::<${type.name}>()`);
    if (type.kind === "struct") {
      for (const field of type.fields) {
        add(`wasmbridge_off_${type.name}_${field.name}`, `core::mem::offset_of!(${type.name}, ${field.name})`);
      }
    }
    if (type.kind === "enum") {
      for (const variant of type.variants) {
        variant.fields.forEach((field, index) => {
          add(`wasmbridge_eoff_${type.name}_${variant.name}_${field.name ?? index}`, enumOffsetProbe(type, variant, field, index));
        });
      }
    }
  }
  const owned = [...ownedTypes(parsed)];
  const ownedMap = {};
  if (owned.includes("String") || owned.some((name) => name === "String")) {
    add("wasmbridge_size_String", "core::mem::size_of::<String>()");
    add("wasmbridge_align_String", "core::mem::align_of::<String>()");
  }
  for (const name of owned) {
    if (!isOwnedVec(name)) continue;
    const ident = sanitize(name);
    ownedMap[ident] = name;
    add(`wasmbridge_size_${ident}`, `core::mem::size_of::<${name}>()`);
    add(`wasmbridge_align_${ident}`, `core::mem::align_of::<${name}>()`);
  }
  return { functions, ownedMap };
}

function ownedTypes(parsed) {
  const names = new Set();
  for (const fn of parsed.functions) {
    for (const type of [fn.result, ...fn.params.map((param) => param.type)]) {
      if (isOwnedString(type) || isOwnedVec(type)) names.add(type);
      const element = vecElement(type);
      if (element && (isOwnedString(element) || isOwnedVec(element))) names.add(element);
    }
  }
  for (const type of Object.values(parsed.types)) {
    const fields = type.kind === "struct" ? type.fields : type.variants.flatMap((variant) => variant.fields);
    for (const field of fields) {
      if (isOwnedString(field.type) || isOwnedVec(field.type)) names.add(field.type);
    }
  }
  return names;
}

function probeSource(source, probes) {
  const withoutMain = source.replace(/\nfn main\s*\([\s\S]*$/, "\n");
  const lines = [withoutMain.trim(), ""];
  for (const probe of probes.functions) {
    lines.push(`pub fn ${probe.name}() -> usize { ${probe.body} }`);
  }
  lines.push("fn main() -> u8 {");
  for (const probe of probes.functions) {
    lines.push(`    let _keep_${probe.name} = ${probe.name} as fn() -> usize;`);
    lines.push(`    let _ = _keep_${probe.name};`);
  }
  lines.push("    0");
  lines.push("}");
  return `${lines.join("\n")}\n`;
}

function enumOffsetProbe(type, variant, field, index) {
  const binders = variant.fields.map((item, itemIndex) => (itemIndex === index ? "ref field" : "_"));
  const pattern = variant.fields.length === 1 && !variant.fields[0].name?.match(/^[A-Za-z_]/)
    ? `${type.name}::${variant.name}(ref field)`
    : `${type.name}::${variant.name}(${binders.join(", ")})`;
  if (variant.fields.length === 1 && (field.name === "0" || field.name === undefined || /^\d+$/.test(field.name))) {
    return `{
        let value = ${type.name}::${variant.name}(${dummy(field.type ?? field)});
        match value {
            ${type.name}::${variant.name}(ref field) => (&raw const *field as usize) - (&raw const value as usize),
            _ => 0,
        }
    }`;
  }
  return `{
        let value = ${type.name}::${constructVariant(variant)};
        match value {
            ${pattern} => (&raw const *field as usize) - (&raw const value as usize),
            _ => 0,
        }
    }`;
}

function constructVariant(variant) {
  if (!variant.fields.length) return variant.name;
  const values = variant.fields.map((field) => dummy(field.type ?? field)).join(", ");
  if (variant.fields.every((field) => field.name === undefined || /^\d+$/.test(field.name))) {
    return `${variant.name}(${values})`;
  }
  const named = variant.fields.map((field) => `${field.name}: ${dummy(field.type)}`).join(", ");
  return `${variant.name} { ${named} }`;
}

function dummy(type) {
  if (type === "bool") return "false";
  if (type === "&str" || type === "String") return "\"\"";
  if (typeof type === "string" && type.startsWith("Vec<")) return "Vec::new()";
  return "0";
}

function sanitize(name) {
  return name.replace(/[^A-Za-z0-9_]/g, "_");
}

function compileMir(tools, crate, input, mir) {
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
}

function compileWasm(tools, crate, mir, rawWasm) {
  const wasmArgs = ["--crate-name", crate, "--output", rawWasm];
  for (const name of LIBRARY) wasmArgs.push(path.join(tools.wasmLib, `${name}.rtm`));
  wasmArgs.push(mir);
  run(tools.rattleWasm, wasmArgs);
}

async function callProbes(bytes, names) {
  const module = await WebAssembly.compile(bytes);
  const host = createHost({ stderr() {}, stdout() {} });
  const instance = await WebAssembly.instantiate(module, host.imports(module));
  host.bind(instance);
  const values = {};
  for (const name of names) {
    const result = instance.exports[name]();
    values[name] = typeof result === "bigint" ? Number(result) : result;
  }
  return values;
}

function applyProbeValues(parsed, probes, values) {
  const types = structuredClone(parsed.types);
  for (const type of Object.values(types)) {
    const layout = {
      source: "compiler",
      size: values[`wasmbridge_size_${type.name}`],
      align: values[`wasmbridge_align_${type.name}`],
    };
    if (type.kind === "struct") {
      layout.fields = type.fields.map((field) => ({
        name: field.name,
        offset: values[`wasmbridge_off_${type.name}_${field.name}`],
      }));
    }
    if (type.kind === "enum") {
      const absolutes = type.variants.flatMap((variant) => variant.fields.map((field, index) => values[`wasmbridge_eoff_${type.name}_${variant.name}_${field.name ?? index}`]));
      layout.tagOffset = 0;
      layout.payloadOffset = absolutes.length ? Math.min(...absolutes) : 4;
      layout.variants = type.variants.map((variant) => ({
        name: variant.name,
        fields: variant.fields.map((field, index) => {
          const absolute = values[`wasmbridge_eoff_${type.name}_${variant.name}_${field.name ?? index}`];
          return { name: field.name ?? String(index), offset: absolute - layout.payloadOffset };
        }),
      }));
    }
    type.layout = layout;
  }
  if (values.wasmbridge_size_String !== undefined) {
    types.String = {
      kind: "string",
      name: "String",
      layout: {
        source: "compiler",
        size: values.wasmbridge_size_String,
        align: values.wasmbridge_align_String,
        bytesOffset: 0,
      },
    };
  }
  for (const [ident, typeName] of Object.entries(probes.ownedMap ?? {})) {
    types[typeName] = {
      kind: "vec",
      name: typeName,
      layout: {
        source: "compiler",
        size: values[`wasmbridge_size_${ident}`],
        align: values[`wasmbridge_align_${ident}`],
        pointerOffset: 0,
        capacityOffset: 8,
        lengthOffset: 16,
      },
    };
  }
  return { types, values };
}

function run(command, args) {
  const result = spawnSync(command, args, { encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} failed\n${result.stdout}\n${result.stderr}`);
  }
}
