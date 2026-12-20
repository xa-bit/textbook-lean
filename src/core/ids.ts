import crypto from "node:crypto";
import fs from "node:fs";

export function sha256(value: string | Buffer): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID()}`;
}

export function shortHash(value: string, length = 8): string {
  return sha256(value).slice(0, length);
}

export function portableId(value: string, maxLength = 32): string {
  const slug = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLength)
    .replace(/-+$/g, "");
  return slug || "item";
}

export function normalizeTag(raw: string): string {
  return raw
    .replace(/\\mathrm\s*\{([^{}]*)\}/g, "$1")
    .replace(/\\text\s*\{([^{}]*)\}/g, "$1")
    .replace(/[{}]/g, "")
    .replace(/\s+/g, "")
    .replace(/[，,;]+$/g, "");
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function truncate(value: string, length = 6000): string {
  return value.length <= length ? value : value.slice(0, length) + "\n…";
}

export function ensureDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
}
