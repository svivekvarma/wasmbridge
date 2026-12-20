import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const recordedPath = path.join(root, "compat", "upstream-heads.txt");
const latestPath = path.join(root, "compat", "upstream-heads.latest.txt");
const matrixPath = path.join(root, "compat", "matrix.json");

const sources = [
  {
    key: "rattle",
    name: "Anthropic Rattle",
    repository: "https://github.com/anthropics/rattle",
    remote: "https://github.com/anthropics/rattle.git",
  },
  {
    key: "rattle_wasm",
    name: "rattle-wasm",
    repository: "https://github.com/mikamika06/rattle-wasm",
    remote: "https://github.com/mikamika06/rattle-wasm.git",
  },
  {
    key: "openrattle",
    name: "OpenRattle",
    repository: "https://github.com/Tom-R-Main/OpenRattle",
    remote: "https://github.com/Tom-R-Main/OpenRattle.git",
  },
];

const recorded = readRecord(recordedPath);
const latest = {
  checked_at: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
};
for (const source of sources) {
  latest[source.key] = process.env[`UPSTREAM_${source.key.toUpperCase()}`] || readRemoteHead(source.remote);
}

fs.mkdirSync(path.dirname(latestPath), { recursive: true });
fs.writeFileSync(latestPath, formatRecord(latest));
process.stdout.write(formatRecord(latest));

const changes = sources.filter((source) => recorded[source.key] && recorded[source.key] !== latest[source.key]);
const matrix = JSON.parse(fs.readFileSync(matrixPath, "utf8"));
const pin = matrix.rows[0];

if (changes.length === 0) {
  process.stdout.write("Upstream heads match the recorded heads. Pins are unchanged.\n");
  process.exit(0);
}

process.stdout.write("Upstream heads changed. Pins stay the same unless compatibility tests pass.\n");
for (const source of changes) {
  process.stdout.write(`${source.key}: ${recorded[source.key]} -> ${latest[source.key]}\n`);
}

if (process.env.WASM_BRIDGE_UPSTREAM_DRY_RUN === "1") {
  process.exit(0);
}

ensureLabel();
for (const source of changes) {
  openIssue(source, recorded[source.key], latest[source.key], pin);
}

function readRemoteHead(remote) {
  const result = spawnSync("git", ["ls-remote", remote, "refs/heads/main"], { encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(`git ls-remote failed for ${remote}\n${result.stderr}`);
  }
  const sha = result.stdout.trim().split(/\s+/)[0];
  if (!/^[0-9a-f]{40}$/.test(sha)) {
    throw new Error(`no main head for ${remote}`);
  }
  return sha;
}

function readRecord(file) {
  if (!fs.existsSync(file)) return {};
  const record = {};
  for (const line of fs.readFileSync(file, "utf8").split(/\n/)) {
    const match = line.match(/^([a-z0-9_]+)=(.*)$/);
    if (match) record[match[1]] = match[2];
  }
  return record;
}

function formatRecord(record) {
  return [
    `checked_at=${record.checked_at}`,
    `rattle=${record.rattle}`,
    `rattle_wasm=${record.rattle_wasm}`,
    `openrattle=${record.openrattle}`,
    "",
  ].join("\n");
}

function ensureLabel() {
  const created = spawnSync("gh", ["label", "create", "upstream", "--color", "5319e7", "--description", "Change or tracking for Anthropic Rattle, rattle-wasm, or OpenRattle"], {
    encoding: "utf8",
  });
  if (created.status !== 0 && !/already exists/i.test(`${created.stderr}${created.stdout}`)) {
    throw new Error(`failed to ensure the upstream label\n${created.stderr}`);
  }
}

function openIssue(source, previous, current, pin) {
  const title = `[upstream] ${source.name} main moved from ${previous.slice(0, 12)} to ${current.slice(0, 12)}`;
  const existing = spawnSync("gh", ["issue", "list", "--state", "all", "--search", `${title} in:title`, "--json", "number,title,state"], {
    encoding: "utf8",
  });
  if (existing.status !== 0) {
    throw new Error(`failed to search existing upstream issues\n${existing.stderr}`);
  }
  const items = JSON.parse(existing.stdout || "[]");
  if (items.some((item) => item.title === title)) {
    process.stdout.write(`Issue already recorded for ${source.name} ${current}\n`);
    return;
  }
  const body = [
    `## Summary`,
    ``,
    `${source.name} \`main\` moved.`,
    ``,
    `- Repository: ${source.repository}`,
    `- Previous recorded head: \`${previous}\``,
    `- Current head: \`${current}\``,
    `- Checked at: ${latest.checked_at}`,
    ``,
    `Pinned support stays the pair in \`compat/matrix.json\`:`,
    ``,
    `- Rattle \`${pin.rattle}\``,
    `- rattle-wasm \`${pin.rattleWasm}\` (\`${pin.rattleWasmCommit}\`)`,
    `- OpenRattle: ${pin.openRattle}`,
    ``,
    `Do not change a pin unless compatibility tests pass and the compatibility matrix is updated.`,
    ``,
    `This issue was opened by \`.github/workflows/compat.yml\`.`,
  ].join("\n");
  const created = spawnSync("gh", ["issue", "create", "--title", title, "--body", body, "--label", "upstream", "--label", "github_actions"], {
    encoding: "utf8",
  });
  if (created.status !== 0) {
    throw new Error(`failed to open a labeled upstream issue for ${source.name}\n${created.stderr}`);
  }
  process.stdout.write(created.stdout);
}
