import { isOwnedString, isOwnedVec, layoutOf, scalarInfo } from "@wasmbridge/runtime/layout";
import { VAL } from "@wasmbridge/runtime/wasm";

export function inferAbi(fn, wasm, types) {
  const params = [];
  let cursor = 0;
  let returnVia = "none";
  if (fn.result !== "()") {
    const scalar = scalarInfo(fn.result);
    if (scalar && wasm.results.length === 1 && wasm.results[0] === codeOf(scalar.wasm)) {
      returnVia = "scalar";
    } else if ((isOwnedString(fn.result) || isOwnedVec(fn.result)) && wasm.results.length === 3 && wasm.results.every((item) => item === VAL.i64)) {
      returnVia = "owned";
    } else if (wasm.results.length > 1) {
      returnVia = "leaves";
    } else if (wasm.results.length === 0 && wasm.params[0] === VAL.i32) {
      returnVia = "pointer";
      cursor = 1;
    } else if (wasm.results.length === 1) {
      returnVia = "scalar";
    } else {
      throw new Error(`cannot infer return ABI for ${fn.name}`);
    }
  }
  for (const param of fn.params) {
    if (param.type === "&str" || (param.type.startsWith("&[") && param.type.endsWith("]"))) {
      if (wasm.params[cursor] !== VAL.i64 || wasm.params[cursor + 1] !== VAL.i64) {
        throw new Error(`${fn.name} parameter ${param.name} is not a pointer-and-length pair`);
      }
      params.push({ pass: "slice" });
      cursor += 2;
      continue;
    }
    if (isOwnedString(param.type) || isOwnedVec(param.type)) {
      if (wasm.params[cursor] === VAL.i64 && wasm.params[cursor + 1] === VAL.i64 && wasm.params[cursor + 2] === VAL.i64) {
        params.push({ pass: "owned" });
        cursor += 3;
        continue;
      }
    }
    const scalar = scalarInfo(param.type);
    if (scalar) {
      params.push({ pass: "scalar" });
      cursor += 1;
      continue;
    }
    const layout = layoutOf(param.type, types);
    const leaves = flatten(layout);
    if (leaves.length > 0 && leaves.every((leaf, index) => wasm.params[cursor + index] === codeOf(leaf))) {
      params.push({ pass: "leaves" });
      cursor += leaves.length;
      continue;
    }
    if (wasm.params[cursor] === VAL.i32) {
      params.push({ pass: "pointer" });
      cursor += 1;
      continue;
    }
    throw new Error(`cannot infer ABI for ${fn.name} parameter ${param.name}`);
  }
  return { returnVia, params };
}

function flatten(layout) {
  if (layout.kind === "scalar") return [layout.wasm];
  if (layout.kind === "struct") return layout.fields.flatMap((field) => flatten(field.layout));
  return [];
}

function codeOf(name) {
  return VAL[name];
}
