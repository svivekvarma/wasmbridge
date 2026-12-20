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

export function layoutOf(type, types, layouts = {}) {
  if (typeof type === "string") {
    const scalar = scalarInfo(type);
    if (scalar) return { kind: "scalar", name: type, ...scalar };
    if (type === "String" || type.startsWith("Vec<")) return ownedLayout(type, layouts);
    if (type === "str" || type.startsWith("[") || type.startsWith("&")) {
      throw new Error(`layout of ${type} is a reference, not a stored value`);
    }
    if (layouts[type]) return layouts[type];
    const declared = types[type];
    if (!declared) throw new Error(`unknown type ${type}`);
    return layoutOf(declared, types, layouts);
  }
  if (type.layout) return type.layout;
  if (type.name && layouts[type.name]) return layouts[type.name];
  if (type.kind === "struct") return layoutStruct(type, types, layouts);
  if (type.kind === "enum") return layoutEnum(type, types, layouts);
  throw new Error(`unsupported type ${JSON.stringify(type)}`);
}

function ownedLayout(type, layouts) {
  if (layouts[type]) return layouts[type];
  return {
    kind: "owned",
    name: type,
    size: 24,
    align: 8,
    fields: [
      { name: "pointer", offset: 0, layout: { kind: "scalar", name: "usize", size: 8, align: 8, wasm: "i64" } },
      { name: "capacity", offset: 8, layout: { kind: "scalar", name: "usize", size: 8, align: 8, wasm: "i64" } },
      { name: "length", offset: 16, layout: { kind: "scalar", name: "usize", size: 8, align: 8, wasm: "i64" } },
    ],
    note: "String and Vec<T> were measured at 24 bytes by core::mem::size_of on the pinned compiler. The returned wasm leaves are pointer, capacity, and length.",
  };
}

function layoutStruct(type, types, layouts) {
  let offset = 0;
  let align = 1;
  const fields = [];
  for (const field of type.fields) {
    const layout = layoutOf(field.type, types, layouts);
    offset = alignUp(offset, layout.align);
    fields.push({ name: field.name, offset, layout });
    offset += layout.size;
    align = Math.max(align, layout.align);
  }
  return { kind: "struct", name: type.name, size: alignUp(offset, align), align, fields };
}

function layoutEnum(type, types, layouts) {
  let payloadSize = 0;
  let payloadAlign = 1;
  const variants = type.variants.map((variant, index) => {
    const fields = [];
    let offset = 0;
    let align = 1;
    for (const field of variant.fields) {
      const layout = layoutOf(field.type ?? field, types, layouts);
      offset = alignUp(offset, layout.align);
      fields.push({ name: field.name ?? String(fields.length), offset, layout });
      offset += layout.size;
      align = Math.max(align, layout.align);
    }
    const size = alignUp(offset, align);
    payloadSize = Math.max(payloadSize, size);
    payloadAlign = Math.max(payloadAlign, align);
    return { name: variant.name, index, fields, size };
  });
  const tag = { size: 4, align: 4 };
  const payloadOffset = alignUp(tag.size, payloadAlign);
  const align = Math.max(tag.align, payloadAlign);
  const size = alignUp(payloadOffset + payloadSize, align);
  return {
    kind: "enum",
    name: type.name,
    size,
    align,
    tag: { offset: 0, size: 4 },
    payloadOffset,
    variants,
    note: "Observed on rattle-wasm v0.1.0 for enums whose payload is at most one i32: tag is i32 at offset 0 and the payload follows at the payload alignment. Larger payloads use the same rule and are checked by the enum example only for this shape.",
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
