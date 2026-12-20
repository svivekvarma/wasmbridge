export function parseRattle(source) {
  const text = stripComments(source);
  const types = {};
  const functions = [];
  const structPattern = /(?:pub\s+)?struct\s+([A-Za-z_][A-Za-z0-9_]*)\s*\{([^}]*)\}/g;
  for (const match of text.matchAll(structPattern)) {
    types[match[1]] = {
      kind: "struct",
      name: match[1],
      fields: splitFields(match[2]).map((field) => {
        const parts = field.replace(/^pub\s+/, "").split(":");
        return { name: parts[0].trim(), type: parts[1].trim() };
      }),
    };
  }
  const enumPattern = /(?:pub\s+)?enum\s+([A-Za-z_][A-Za-z0-9_]*)\s*\{([^}]*)\}/g;
  for (const match of text.matchAll(enumPattern)) {
    types[match[1]] = {
      kind: "enum",
      name: match[1],
      variants: splitFields(match[2]).map((variant) => parseVariant(variant)),
    };
  }
  const fnPattern = /(?:pub\s+)?fn\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]*)\)\s*(?:->\s*([^{\n]+?))?\s*((?:requires(?:\s+[A-Za-z_][A-Za-z0-9_]*)?\s*\{[\s\S]*?\}\s*)*)\s*((?:ensures(?:\s+[A-Za-z_][A-Za-z0-9_]*)?\s*\{[\s\S]*?\}\s*)*)\s*\{/g;
  for (const match of text.matchAll(fnPattern)) {
    functions.push({
      name: match[1],
      params: parseParams(match[2]),
      result: (match[3] ?? "()").trim(),
      requires: clauses(match[4]),
      ensures: clauses(match[5]),
      public: match[0].trimStart().startsWith("pub "),
    });
  }
  return { types, functions };
}

function parseVariant(text) {
  const tuple = text.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*\((.*)\)$/);
  if (tuple) {
    const fields = tuple[2].trim() ? tuple[2].split(",").map((item, index) => ({ name: String(index), type: item.trim() })) : [];
    return { name: tuple[1], fields };
  }
  const named = text.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*\{(.*)\}$/);
  if (named) {
    return {
      name: named[1],
      fields: splitFields(named[2]).map((field) => {
        const parts = field.split(":");
        return { name: parts[0].trim(), type: parts[1].trim() };
      }),
    };
  }
  return { name: text.trim(), fields: [] };
}

function parseParams(text) {
  if (!text.trim()) return [];
  return splitFields(text).map((param) => {
    const parts = param.split(":");
    return { name: parts[0].trim(), type: parts[1].trim() };
  });
}

function clauses(block) {
  if (!block) return [];
  const found = [];
  const pattern = /(?:requires|ensures)(?:\s+[A-Za-z_][A-Za-z0-9_]*)?\s*\{([\s\S]*?)\}/g;
  for (const match of block.matchAll(pattern)) {
    const inner = match[1].trim();
    if (!inner) continue;
    found.push(...inner.split(/\n|;/).map((line) => line.trim()).filter(Boolean));
  }
  return found;
}

function splitFields(text) {
  return text.split(",").map((item) => item.trim()).filter(Boolean);
}

function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
}

export function keepAliveMain(functions) {
  const lines = ["fn main() -> u8 {"];
  for (const fn of functions) {
    const args = fn.params.map((param) => dummyValue(param.type)).join(", ");
    lines.push(`    let _keep_${fn.name} = ${fn.name} as fn(${fn.params.map((param) => param.type).join(", ")}) -> ${fn.result};`);
    lines.push(`    let _ = _keep_${fn.name};`);
    void args;
  }
  lines.push("    0");
  lines.push("}");
  return lines.join("\n");
}

function dummyValue(type) {
  if (type === "bool") return "false";
  if (type === "&str" || type === "String") return "\"\"";
  if (typeof type === "string" && (type.startsWith("&[") || type.startsWith("Vec<"))) return "[]";
  return "0";
}
