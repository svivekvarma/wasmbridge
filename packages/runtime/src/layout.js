const SCALARS = {
  bool: { size: 1, align: 1, wasm: "i32", js: "boolean" },
  i8: { size: 1, align: 1, wasm: "i32", js: "number" },
  u8: { size: 1, align: 1, wasm: "i32", js: "number" },
  i16: { size: 2, align: 2, wasm: "i32", js: "number" },
  u16: { size: 2, align: 2, wasm: "i32", js: "number" },
  i32: { size: 4, align: 4, wasm: "i32", js: "number" },
  u32: { size: 4, align: 4, wasm: "i32", js: "number" },
  f32: { size: 4, align: 4, wasm: "f32", js: "number" },
  i64: { size: 8, align: 8, wasm: "i64", js: "bigint" },
  u64: { size: 8, align: 8, wasm: "i64", js: "bigint" },
  isize: { size: 8, align: 8, wasm: "i64", js: "bigint" },
  usize: { size: 8, align: 8, wasm: "i64", js: "bigint" },
  f64: { size: 8, align: 8, wasm: "f64", js: "number" },
};

export function scalarInfo(name) {
  return SCALARS[name] ?? null;
}

export function alignUp(value, align) {
  return Math.ceil(value / align) * align;
}

export function vecElement(type) {
  if (typeof type !== "string") return null;
  const match = type.match(/^Vec<(.+)>$/);
  return match ? match[1].trim() : null;
}

export function isOwnedString(type) {
  return type === "String";
}

export function isOwnedVec(type) {
  return vecElement(type) !== null;
}

export function layoutOf(type, types) {
  if (typeof type === "string") {
    const scalar = scalarInfo(type);
    if (scalar) return { kind: "scalar", name: type, ...scalar };
    if (isOwnedString(type)) return layoutString(types);
    const element = vecElement(type);
    if (element) return layoutVec(element, types);
    if (type === "str" || type.startsWith("[") || type.startsWith("&")) {
      throw new Error(`layout of ${type} is a reference, not a stored value`);
    }
    const declared = types[type];
    if (!declared) throw new Error(`unknown type ${type}`);
    return layoutOf(declared, types);
  }
  if (type.kind === "struct") return layoutStruct(type, types);
  if (type.kind === "enum") return layoutEnum(type, types);
  throw new Error(`unsupported type ${JSON.stringify(type)}`);
}

function compilerLayout(type) {
  return type?.layout?.source === "compiler" ? type.layout : null;
}

function layoutString(types) {
  const recorded = types?.String?.layout?.source === "compiler" ? types.String.layout : null;
  const vec = layoutVec("u8", types);
  return {
    kind: "string",
    name: "String",
    size: recorded?.size ?? vec.size,
    align: recorded?.align ?? vec.align,
    bytesOffset: recorded?.bytesOffset ?? 0,
    vec,
  };
}

function layoutVec(element, types) {
  const key = `Vec<${element}>`;
  const recorded = types?.[key]?.layout?.source === "compiler" ? types[key].layout : types?.Vec?.layout?.source === "compiler" ? types.Vec.layout : null;
  return {
    kind: "vec",
    name: key,
    element,
    size: recorded?.size ?? 24,
    align: recorded?.align ?? 8,
    pointerOffset: recorded?.pointerOffset ?? 0,
    capacityOffset: recorded?.capacityOffset ?? 8,
    lengthOffset: recorded?.lengthOffset ?? 16,
  };
}

function layoutStruct(type, types) {
  const recorded = compilerLayout(type);
  let offset = 0;
  let align = 1;
  const fields = [];
  for (const field of type.fields) {
    const layout = layoutOf(field.type, types);
    const recordedField = recorded?.fields?.find((item) => item.name === field.name);
    const fieldOffset = recordedField ? recordedField.offset : alignUp(offset, layout.align);
    fields.push({ name: field.name, offset: fieldOffset, layout });
    offset = Math.max(offset, fieldOffset + layout.size);
    align = Math.max(align, layout.align);
  }
  return {
    kind: "struct",
    name: type.name,
    size: recorded?.size ?? alignUp(offset, align),
    align: recorded?.align ?? align,
    fields,
    source: recorded ? "compiler" : "observed",
  };
}

function layoutEnum(type, types) {
  const recorded = compilerLayout(type);
  let payloadSize = 0;
  let payloadAlign = 1;
  const variants = type.variants.map((variant, index) => {
    const recordedVariant = recorded?.variants?.find((item) => item.name === variant.name);
    const fields = [];
    let offset = 0;
    let align = 1;
    for (const field of variant.fields) {
      const layout = layoutOf(field.type ?? field, types);
      const recordedField = recordedVariant?.fields?.find((item) => item.name === (field.name ?? String(fields.length)));
      const fieldOffset = recordedField ? recordedField.offset : alignUp(offset, layout.align);
      fields.push({ name: field.name ?? String(fields.length), offset: fieldOffset, layout });
      offset = Math.max(offset, fieldOffset + layout.size);
      align = Math.max(align, layout.align);
    }
    const size = recordedVariant?.size ?? alignUp(offset, align);
    payloadSize = Math.max(payloadSize, size);
    payloadAlign = Math.max(payloadAlign, align);
    return { name: variant.name, index, fields, size };
  });
  const tag = { size: 4, align: 4 };
  const payloadOffset = recorded?.payloadOffset ?? alignUp(tag.size, payloadAlign);
  const align = recorded?.align ?? Math.max(tag.align, payloadAlign);
  const size = recorded?.size ?? alignUp(payloadOffset + payloadSize, align);
  return {
    kind: "enum",
    name: type.name,
    size,
    align,
    tag: { offset: recorded?.tagOffset ?? 0, size: 4 },
    payloadOffset,
    variants,
    source: recorded ? "compiler" : "observed",
    note: recorded
      ? "Field offsets, size, and alignment were read from compiler probes compiled with the pinned Rattle toolchain."
      : "Observed on rattle-wasm v0.1.0 for enums whose payload is at most one i32: tag is i32 at offset 0 and the payload follows at the payload alignment. Larger payloads use the same rule and are checked by the enum example only for this shape.",
  };
}

export function isReference(type) {
  return typeof type === "string" && (type.startsWith("&") || type === "&str");
}

export function referent(type) {
  if (type === "&str") return "str";
  if (typeof type === "string" && type.startsWith("&")) return type.slice(1);
  return type;
}
