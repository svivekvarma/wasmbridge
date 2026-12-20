import fs from "node:fs";
import path from "node:path";
import { buildProject } from "../packages/cli/src/compile.js";

const examples = [
  "add",
  "point",
  "text",
  "choice",
  "sum",
  "owned",
  "bytes",
  "mixed",
  "book",
  "adler",
  "voxel",
  "matvec",
  "finance-pricing",
  "orderbook-quantity",
];
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

for (const name of examples) {
  const dir = path.join(root, "examples", name);
  const built = await buildProject(dir);
  const fixture = path.join(root, "fixtures", name);
  fs.mkdirSync(fixture, { recursive: true });
  for (const file of fs.readdirSync(built.outDir)) {
    fs.copyFileSync(path.join(built.outDir, file), path.join(fixture, file));
  }
  process.stdout.write(`fixture ${name}\n`);
}
