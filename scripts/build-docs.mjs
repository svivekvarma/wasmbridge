import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const site = path.join(root, "site");
fs.rmSync(site, { recursive: true, force: true });
fs.mkdirSync(site, { recursive: true });

const pages = fs.readdirSync(path.join(root, "docs")).filter((name) => /\.(html|css|js|json|svg)$/.test(name) || name === "_headers");
for (const name of pages) fs.copyFileSync(path.join(root, "docs", name), path.join(site, name));

copyDir(path.join(root, "packages", "runtime", "src"), path.join(site, "runtime"));
copyDir(path.join(root, "fixtures"), path.join(site, "fixtures"));
fs.writeFileSync(path.join(site, "CNAME"), "wasmbridge.com\n");
process.stdout.write(`built ${site}\n`);

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const source = path.join(from, entry.name);
    const dest = path.join(to, entry.name);
    if (entry.isDirectory()) copyDir(source, dest);
    else fs.copyFileSync(source, dest);
  }
}
