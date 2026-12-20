const MAGIC = [0x00, 0x61, 0x73, 0x6d];

export function readWasm(bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (data.length < 8 || MAGIC.some((value, index) => data[index] !== value)) {
    throw new Error("not a WebAssembly module");
  }
  const sections = [];
  let offset = 8;
  while (offset < data.length) {
    const id = data[offset];
    offset += 1;
    const size = readLeb(data, offset);
    offset = size.next;
    sections.push({ id, body: data.subarray(offset, offset + size.value) });
    offset += size.value;
  }
  return { data, sections, ...inspect(sections) };
}

function inspect(sections) {
  const types = [];
  const functions = [];
  const names = new Map();
  let functionImports = 0;
  for (const section of sections) {
    if (section.id === 1) readTypes(section.body, types);
    if (section.id === 2) functionImports = countFunctionImports(section.body);
    if (section.id === 3) readFunctions(section.body, functions);
    if (section.id === 0) readNames(section.body, names);
  }
  return { types, functions, names, functionImports };
}

function readTypes(body, types) {
  let offset = 0;
  const count = readLeb(body, offset);
  offset = count.next;
  for (let index = 0; index < count.value; index += 1) {
    if (body[offset] !== 0x60) throw new Error("unsupported function type");
    offset += 1;
    const params = readVecBytes(body, offset);
    offset = params.next;
    const results = readVecBytes(body, offset);
    offset = results.next;
    types.push({ params: params.value, results: results.value });
  }
}

function countFunctionImports(body) {
  let offset = 0;
  const count = readLeb(body, offset);
  offset = count.next;
  let functions = 0;
  for (let index = 0; index < count.value; index += 1) {
    const moduleName = readName(body, offset);
    offset = moduleName.next;
    const field = readName(body, offset);
    offset = field.next;
    const kind = body[offset];
    offset += 1;
    if (kind === 0) {
      const typeIndex = readLeb(body, offset);
      offset = typeIndex.next;
      functions += 1;
    } else if (kind === 1) {
      offset += 1;
      const limits = readLimits(body, offset);
      offset = limits;
    } else if (kind === 2) {
      offset = readLimits(body, offset);
    } else if (kind === 3) {
      offset += 2;
    } else {
      throw new Error(`unsupported import kind ${kind}`);
    }
  }
  return functions;
}

function readFunctions(body, functions) {
  let offset = 0;
  const count = readLeb(body, offset);
  offset = count.next;
  for (let index = 0; index < count.value; index += 1) {
    const typeIndex = readLeb(body, offset);
    offset = typeIndex.next;
    functions.push(typeIndex.value);
  }
}

function readNames(body, names) {
  let offset = 0;
  const sectionName = readName(body, offset);
  offset = sectionName.next;
  if (sectionName.value !== "name") return;
  while (offset < body.length) {
    const subsection = body[offset];
    offset += 1;
    const size = readLeb(body, offset);
    offset = size.next;
    const end = offset + size.value;
    if (subsection === 1) {
      const count = readLeb(body, offset);
      offset = count.next;
      for (let index = 0; index < count.value; index += 1) {
        const functionIndex = readLeb(body, offset);
        offset = functionIndex.next;
        const name = readName(body, offset);
        offset = name.next;
        names.set(functionIndex.value, name.value);
      }
    }
    offset = end;
  }
}

export function functionSignature(module, exportName, crateName) {
  const qualified = `${crateName}::${exportName}`;
  for (const [index, name] of module.names) {
    if (name === qualified || name === exportName) {
      const defined = index - module.functionImports;
      if (defined < 0 || defined >= module.functions.length) {
        throw new Error(`function ${name} is an import`);
      }
      const type = module.types[module.functions[defined]];
      return { index, name, params: type.params, results: type.results };
    }
  }
  return null;
}

export function addFunctionExports(bytes, exports) {
  const module = readWasm(bytes);
  const exportSection = module.sections.find((section) => section.id === 7);
  if (!exportSection) throw new Error("module has no export section");
  const existing = readExports(exportSection.body);
  const additions = [];
  for (const item of exports) {
    if (existing.some((entry) => entry.name === item.name)) continue;
    additions.push(item);
  }
  if (additions.length === 0) return bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const body = [];
  writeLeb(body, existing.length + additions.length);
  for (const entry of existing) writeExport(body, entry);
  for (const entry of additions) writeExport(body, { name: entry.name, kind: 0, index: entry.index });
  const rebuilt = [];
  rebuilt.push(0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00);
  let replaced = false;
  for (const section of module.sections) {
    if (section.id === 7 && !replaced) {
      writeSection(rebuilt, 7, body);
      replaced = true;
    } else {
      writeSection(rebuilt, section.id, section.body);
    }
  }
  return Uint8Array.from(rebuilt);
}

function readExports(body) {
  const entries = [];
  let offset = 0;
  const count = readLeb(body, offset);
  offset = count.next;
  for (let index = 0; index < count.value; index += 1) {
    const name = readName(body, offset);
    offset = name.next;
    const kind = body[offset];
    offset += 1;
    const item = readLeb(body, offset);
    offset = item.next;
    entries.push({ name: name.value, kind, index: item.value });
  }
  return entries;
}

function writeExport(out, entry) {
  writeName(out, entry.name);
  out.push(entry.kind);
  writeLeb(out, entry.index);
}

function writeSection(out, id, body) {
  out.push(id);
  writeLeb(out, body.length);
  for (const byte of body) out.push(byte);
}

function readLimits(body, offset) {
  const flags = body[offset];
  offset += 1;
  const min = readLeb(body, offset);
  offset = min.next;
  if (flags & 1) {
    const max = readLeb(body, offset);
    offset = max.next;
  }
  return offset;
}

function readVecBytes(body, offset) {
  const count = readLeb(body, offset);
  offset = count.next;
  const value = Array.from(body.subarray(offset, offset + count.value));
  return { value, next: offset + count.value };
}

function readName(body, offset) {
  const length = readLeb(body, offset);
  offset = length.next;
  const value = new TextDecoder().decode(body.subarray(offset, offset + length.value));
  return { value, next: offset + length.value };
}

function readLeb(body, offset) {
  let value = 0;
  let shift = 0;
  while (true) {
    const byte = body[offset];
    offset += 1;
    value |= (byte & 0x7f) << shift;
    if ((byte & 0x80) === 0) return { value, next: offset };
    shift += 7;
  }
}

function writeLeb(out, value) {
  let current = value;
  while (true) {
    const byte = current & 0x7f;
    current >>>= 7;
    if (current) out.push(byte | 0x80);
    else {
      out.push(byte);
      return;
    }
  }
}

function writeName(out, name) {
  const bytes = new TextEncoder().encode(name);
  writeLeb(out, bytes.length);
  for (const byte of bytes) out.push(byte);
}

export const VAL = { i32: 0x7f, i64: 0x7e, f32: 0x7d, f64: 0x7c };

export function valName(code) {
  if (code === VAL.i32) return "i32";
  if (code === VAL.i64) return "i64";
  if (code === VAL.f32) return "f32";
  if (code === VAL.f64) return "f64";
  return `unknown(${code})`;
}
