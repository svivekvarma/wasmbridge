import { layoutOf, referent, scalarInfo } from "./layout.js";

export class MemoryArena {
  constructor(memory) {
    this.memory = memory;
    this.cursor = 0;
    this.base = 0;
  }

  reset(base) {
    this.base = base;
    this.cursor = base;
  }

  alloc(size, align = 8) {
    if (this.base === 0) this.growTo(Math.max(size + 16, 4096));
    const aligned = Math.ceil(this.cursor / align) * align;
    const end = aligned + Math.max(size, 1);
    if (end > this.memory.buffer.byteLength) this.growTo(end);
    this.cursor = end;
    return aligned;
  }

  growTo(end) {
    const pages = Math.ceil((end - this.memory.buffer.byteLength) / 65536);
    if (pages > 0) this.memory.grow(pages);
    if (this.base === 0) {
      this.base = this.memory.buffer.byteLength - (pages > 0 ? pages * 65536 : 0);
      if (this.cursor < this.base) this.cursor = this.base;
    }
  }

  bytes() {
    return new Uint8Array(this.memory.buffer);
  }

  view() {
    return new DataView(this.memory.buffer);
  }
}

export function checkRequires(requires, args) {
  for (const clause of requires ?? []) {
    const text = clause.trim();
    if (!text) continue;
    if (!evaluateRequires(text, args)) {
      const error = new Error(`requires failed: ${text}`);
      error.code = "REQUIRES";
      throw error;
    }
  }
}

function evaluateRequires(text, args) {
  const simple = text.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*(==|!=|<=|>=|<|>)\s*(-?\d+)$/);
  if (simple) {
    const left = Number(args[simple[1]]);
    const right = Number(simple[3]);
    return compare(left, simple[2], right);
  }
  const sum = text.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*\+\s*([A-Za-z_][A-Za-z0-9_]*)\s*<\s*(-?\d+)$/);
  if (sum) return Number(args[sum[1]]) + Number(args[sum[2]]) < Number(sum[3]);
  return true;
}

function compare(left, op, right) {
  if (op === "==") return left === right;
  if (op === "!=") return left !== right;
  if (op === "<") return left < right;
  if (op === "<=") return left <= right;
  if (op === ">") return left > right;
  if (op === ">=") return left >= right;
  return false;
}

export function prepareCall(fn, values, arena, types, check) {
  if (check !== false) {
    const named = {};
    fn.params.forEach((param, index) => {
      named[param.name] = values[index];
    });
    checkRequires(fn.requires, named);
  }
  const wasmArgs = [];
  let returnPointer = null;
  if (fn.abi.returnVia === "pointer") {
    const layout = layoutOf(fn.result, types);
    returnPointer = arena.alloc(layout.size, layout.align);
    wasmArgs.push(returnPointer);
  }
  fn.params.forEach((param, index) => {
    pushArgument(wasmArgs, param.type, values[index], arena, types, fn.abi.params[index]);
  });
  return { wasmArgs, returnPointer };
}

function pushArgument(wasmArgs, type, value, arena, types, abi) {
  if (abi.pass === "scalar") {
    wasmArgs.push(toWasmScalar(type, value));
    return;
  }
  if (abi.pass === "leaves") {
    const layout = layoutOf(type, types);
    for (const leaf of leafValues(layout, value)) wasmArgs.push(leaf);
    return;
  }
  if (abi.pass === "slice") {
    const written = writeSlice(type, value, arena, types);
    wasmArgs.push(BigInt(written.pointer), BigInt(written.length));
    return;
  }
  if (abi.pass === "pointer") {
    const pointer = writeValue(type, value, arena, types);
    wasmArgs.push(pointer);
    return;
  }
  throw new Error(`unsupported passing mode ${abi.pass}`);
}

export function readReturn(fn, raw, arena, types, returnPointer) {
  if (fn.result === "()" || fn.abi.returnVia === "none") return undefined;
  if (fn.abi.returnVia === "pointer") return readValue(fn.result, returnPointer, arena, types);
  if (fn.abi.returnVia === "leaves") {
    const layout = layoutOf(fn.result, types);
    return readLeaves(layout, Array.isArray(raw) ? raw : [raw]);
  }
  return fromWasmScalar(fn.result, raw);
}

function toWasmScalar(type, value) {
  const info = scalarInfo(type);
  if (!info) throw new Error(`cannot pass ${type} as a scalar`);
  if (info.wasm === "i64") return BigInt(value);
  if (type === "bool") return value ? 1 : 0;
  return value;
}

function fromWasmScalar(type, value) {
  if (type === "bool") return Boolean(value);
  if (type === "usize" || type === "u64" || type === "i64" || type === "isize") return BigInt(value);
  return value;
}

function leafValues(layout, value) {
  if (layout.kind === "scalar") return [toWasmScalar(layout.name, value)];
  if (layout.kind === "struct") {
    const leaves = [];
    for (const field of layout.fields) leaves.push(...leafValues(field.layout, value[field.name]));
    return leaves;
  }
  throw new Error(`cannot flatten ${layout.kind} into leaves`);
}

function readLeaves(layout, leaves) {
  let index = 0;
  const take = () => leaves[index++];
  const read = (item) => {
    if (item.kind === "scalar") return fromWasmScalar(item.name, take());
    const object = {};
    for (const field of item.fields) object[field.name] = read(field.layout);
    return object;
  };
  return read(layout);
}

function writeSlice(type, value, arena, types) {
  const inner = referent(type);
  if (inner === "str") {
    const bytes = new TextEncoder().encode(String(value));
    const pointer = arena.alloc(bytes.length || 1, 1);
    arena.bytes().set(bytes, pointer);
    return { pointer, length: bytes.length };
  }
  if (inner.startsWith("[") && inner.endsWith("]")) {
    const element = inner.slice(1, -1);
    const layout = layoutOf(element, types);
    const items = Array.from(value);
    const pointer = arena.alloc(layout.size * items.length || 1, layout.align);
    items.forEach((item, index) => writeAt(element, item, pointer + index * layout.size, arena, types));
    return { pointer, length: items.length };
  }
  throw new Error(`unsupported slice type ${type}`);
}

function writeValue(type, value, arena, types) {
  const stored = typeof type === "string" && type.startsWith("&") ? referent(type) : type;
  if (stored === "str" || (typeof stored === "string" && stored.startsWith("["))) {
    throw new Error("slice references are passed as pointer and length");
  }
  const layout = layoutOf(stored, types);
  const pointer = arena.alloc(layout.size, layout.align);
  writeAt(stored, value, pointer, arena, types);
  return pointer;
}

function writeAt(type, value, pointer, arena, types) {
  const layout = layoutOf(type, types);
  const view = arena.view();
  if (layout.kind === "scalar") {
    writeScalar(view, pointer, layout.name, value);
    return;
  }
  if (layout.kind === "struct") {
    for (const field of layout.fields) writeAt(field.layout.kind === "scalar" ? field.layout.name : fieldNameType(type, field.name, types), value[field.name], pointer + field.offset, arena, types);
    return;
  }
  if (layout.kind === "enum") {
    const variant = layout.variants.find((item) => item.name === value.tag || item.name === value.variant);
    if (!variant) throw new Error(`unknown variant ${value.tag ?? value.variant}`);
    view.setInt32(pointer + layout.tag.offset, variant.index, true);
    const payload = value.value;
    variant.fields.forEach((field, index) => {
      const fieldValue = variant.fields.length === 1 && !Array.isArray(payload) && (payload === null || typeof payload !== "object" || field.layout.kind === "scalar")
        ? payload
        : payload?.[field.name] ?? payload?.[index];
      const fieldType = field.layout.kind === "scalar" ? field.layout.name : field.layout.name;
      writeAt(fieldType, fieldValue, pointer + layout.payloadOffset + field.offset, arena, types);
    });
  }
}

function fieldNameType(type, fieldName, types) {
  const declared = typeof type === "string" ? types[type] : type;
  return declared.fields.find((field) => field.name === fieldName).type;
}

export function readValue(type, pointer, arena, types) {
  const layout = layoutOf(type, types);
  const view = arena.view();
  if (layout.kind === "scalar") return readScalar(view, pointer, layout.name);
  if (layout.kind === "struct") {
    const object = {};
    const declared = typeof type === "string" ? types[type] : type;
    for (const field of layout.fields) {
      const fieldType = declared.fields.find((item) => item.name === field.name).type;
      object[field.name] = readValue(fieldType, pointer + field.offset, arena, types);
    }
    return object;
  }
  const tag = view.getInt32(pointer + layout.tag.offset, true);
  const variant = layout.variants[tag];
  if (!variant) throw new Error(`enum tag ${tag} is out of range`);
  if (variant.fields.length === 0) return { tag: variant.name };
  const declared = typeof type === "string" ? types[type] : type;
  const declaredVariant = declared.variants[tag];
  if (variant.fields.length === 1) {
    const fieldType = declaredVariant.fields[0].type ?? declaredVariant.fields[0];
    return { tag: variant.name, value: readValue(fieldType, pointer + layout.payloadOffset + variant.fields[0].offset, arena, types) };
  }
  const value = {};
  variant.fields.forEach((field, index) => {
    const fieldType = declaredVariant.fields[index].type ?? declaredVariant.fields[index];
    value[field.name] = readValue(fieldType, pointer + layout.payloadOffset + field.offset, arena, types);
  });
  return { tag: variant.name, value };
}

function writeScalar(view, pointer, type, value) {
  if (type === "bool" || type === "u8") view.setUint8(pointer, type === "bool" ? (value ? 1 : 0) : Number(value));
  else if (type === "i8") view.setInt8(pointer, Number(value));
  else if (type === "i16") view.setInt16(pointer, Number(value), true);
  else if (type === "u16") view.setUint16(pointer, Number(value), true);
  else if (type === "i32") view.setInt32(pointer, Number(value), true);
  else if (type === "u32") view.setUint32(pointer, Number(value), true);
  else if (type === "f32") view.setFloat32(pointer, Number(value), true);
  else if (type === "f64") view.setFloat64(pointer, Number(value), true);
  else if (type === "i64" || type === "isize") view.setBigInt64(pointer, BigInt(value), true);
  else if (type === "u64" || type === "usize") view.setBigUint64(pointer, BigInt(value), true);
  else throw new Error(`cannot write scalar ${type}`);
}

function readScalar(view, pointer, type) {
  if (type === "bool") return view.getUint8(pointer) !== 0;
  if (type === "u8") return view.getUint8(pointer);
  if (type === "i8") return view.getInt8(pointer);
  if (type === "i16") return view.getInt16(pointer, true);
  if (type === "u16") return view.getUint16(pointer, true);
  if (type === "i32") return view.getInt32(pointer, true);
  if (type === "u32") return view.getUint32(pointer, true);
  if (type === "f32") return view.getFloat32(pointer, true);
  if (type === "f64") return view.getFloat64(pointer, true);
  if (type === "i64" || type === "isize") return view.getBigInt64(pointer, true);
  if (type === "u64" || type === "usize") return view.getBigUint64(pointer, true);
  throw new Error(`cannot read scalar ${type}`);
}
