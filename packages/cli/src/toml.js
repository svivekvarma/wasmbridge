export function parseToml(text) {
  const root = {};
  let table = root;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    if (!line) continue;
    const header = line.match(/^\[([A-Za-z0-9_.-]+)\]$/);
    if (header) {
      table = root;
      for (const part of header[1].split(".")) {
        table[part] ??= {};
        table = table[part];
      }
      continue;
    }
    const pair = line.match(/^([A-Za-z0-9_.-]+)\s*=\s*(.+)$/);
    if (!pair) throw new Error(`cannot parse wasmbridge.toml line: ${raw}`);
    table[pair[1]] = parseValue(pair[2].trim());
  }
  return root;
}

function parseValue(text) {
  if (text === "true") return true;
  if (text === "false") return false;
  if (/^-?\d+$/.test(text)) return Number(text);
  if (text.startsWith('"') && text.endsWith('"')) return text.slice(1, -1);
  if (text.startsWith("[") && text.endsWith("]")) {
    const inner = text.slice(1, -1).trim();
    if (!inner) return [];
    return inner.split(",").map((item) => parseValue(item.trim()));
  }
  throw new Error(`unsupported toml value ${text}`);
}
