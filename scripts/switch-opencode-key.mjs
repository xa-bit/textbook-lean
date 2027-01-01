#!/usr/bin/env node
// Safely swap the active OpenCode Go key with the standby key in .env.
// Usage: node scripts/switch-opencode-key.mjs [status|swap]
//        npm run key:status / npm run key:swap
//
// The script never prints the key value; it prints only a short SHA-256
// fingerprint and length so the active/standby state can be distinguished.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const envPath = path.resolve(process.env.TEXTBOOK_LEAN_ENV_FILE ?? ".env");
const ACTIVE = "OPENCODE_API_KEY";
const ALT = "OPENCODE_API_KEY_ALT";
const mode = process.argv[2] ?? "swap";

function readLines() {
  if (!fs.existsSync(envPath)) {
    throw new Error(`Missing ${envPath}. Nothing to switch.`);
  }
  return fs.readFileSync(envPath, "utf8").split(/\r?\n/);
}

function valueOf(lines, name) {
  const line = lines.find((l) => l.startsWith(`${name}=`));
  return line === undefined ? null : line.slice(name.length + 1).trim().replace(/^['"]|['"]$/g, "");
}

function setValue(lines, name, value) {
  let found = false;
  const out = lines.map((line) => {
    if (line.startsWith(`${name}=`)) {
      found = true;
      return `${name}=${value}`;
    }
    return line;
  });
  if (!found) out.push(`${name}=${value}`);
  return out;
}

function describe(name, value) {
  if (!value) return `${name}=<missing>`;
  const fingerprint = crypto.createHash("sha256").update(value).digest("hex").slice(0, 10);
  return `${name}=present (len=${value.length}, sha256:${fingerprint})`;
}

const lines = readLines();
const active = valueOf(lines, ACTIVE);
const alt = valueOf(lines, ALT);

if (mode === "status") {
  console.log(describe(ACTIVE, active));
  console.log(describe(ALT, alt));
  process.exit(0);
}

if (mode !== "swap") {
  console.error("Usage: node scripts/switch-opencode-key.mjs [status|swap]");
  process.exit(2);
}

if (!active || !alt) {
  console.error(`${ACTIVE} and ${ALT} must both be present in ${envPath} to swap.`);
  process.exit(1);
}

const next = setValue(setValue(lines, ACTIVE, alt), ALT, active);
fs.writeFileSync(envPath, `${next.join("\n").replace(/\n+$/, "")}\n`);
try {
  fs.chmodSync(envPath, 0o600);
} catch {
  // best effort only
}
console.log("swapped active/standby OpenCode keys in .env (values not shown).");
console.log(describe(ACTIVE, alt));
console.log(describe(ALT, active));
