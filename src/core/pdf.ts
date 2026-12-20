import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { PAGE_MARKER_PREFIX } from "./source.js";

interface ProcessResult {
  code: number | null;
  stdout: string;
  stderr: string;
}

function hasExecutable(name: string): boolean {
  const check = spawnSync(name, ["--version"], { encoding: "utf8", timeout: 10_000 });
  return !check.error;
}

function runProcess(command: string, args: string[], timeoutMs: number): Promise<ProcessResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      shell: false,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error(`${command} timed out after ${timeoutMs} ms`));
    }, timeoutMs);
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    });
  });
}

function pageCount(pdfPath: string): number | null {
  if (!hasExecutable("pdfinfo")) return null;
  const result = spawnSync("pdfinfo", [pdfPath], { encoding: "utf8", timeout: 30_000 });
  const match = /^Pages:\s+(\d+)/m.exec(result.stdout ?? "");
  return match ? Number.parseInt(match[1]!, 10) : null;
}

function lineLooksLikeDisplayFormula(line: string): boolean {
  const trimmed = line.trim();
  if (trimmed.length < 5 || trimmed.length > 240) return false;
  if (/^(Figure|Table|Chapter|Section|where\b|and\b|the\b|with\b|for\b|that\b|which\b)/i.test(trimmed)) {
    return false;
  }
  if (!/[=<>≈≤≥]/.test(trimmed)) return false;
  if (/[.!?]$/.test(trimmed)) return false;
  return /[A-Za-z0-9\u0370-\u03ff]\s*[=<>≈≤≥]|[=<>≈≤≥]\s*[A-Za-z0-9\u0370-\u03ff(]/.test(trimmed);
}

function convertPageToMarkdown(pageText: string, page: number): string {
  const out: string[] = [`${PAGE_MARKER_PREFIX}${page}-->`, ""];
  for (const rawLine of pageText.split(/\r?\n/)) {
    const line = rawLine.replace(/\s+$/g, "");
    const trimmed = line.trim();
    if (!trimmed) {
      out.push("");
      continue;
    }
    const chapter = /^(?:CHAPTER|Chapter)\s+(\d+)\b[:\-—]?\s*(.*)$/.exec(trimmed);
    if (chapter) {
      out.push(`# Chapter ${chapter[1]}`);
      const rest = (chapter[2] ?? "").trim();
      if (rest) out.push(`# ${rest}`);
      out.push("");
      continue;
    }
    if (/^\d+(\.\d+){0,2}\s+[A-Z][^.;]{0,120}$/.test(trimmed)) {
      const section = /^(\d+\.\d+(?:\.\d+)?)\s+(.+)$/.exec(trimmed);
      if (section) {
        out.push(`## ${section[1]} ${section[2]}`);
        out.push("");
        continue;
      }
    }
    if (lineLooksLikeDisplayFormula(line)) {
      // Preserve the line as extracted text, but do not synthesize LaTeX from
      // it. Downstream extraction records low confidence and flags review.
      out.push("$$", `\\text{${escapeTextMath(line.trim())}}`, "$$", "");
      continue;
    }
    out.push(line);
    out.push("");
  }
  return out.join("\n");
}

function escapeTextMath(value: string): string {
  return value.replace(/\\/g, "\\textbackslash{}").replace(/[{}]/g, (ch) => (ch === "{" ? "\\{" : "\\}"));
}

async function ocrPage(pdfPath: string, page: number, tempDir: string): Promise<string> {
  const imagePrefix = path.join(tempDir, `page-${page}`);
  const raster = await runProcess(
    "pdftoppm",
    ["-f", String(page), "-l", String(page), "-r", "300", "-png", pdfPath, imagePrefix],
    180_000,
  );
  if (raster.code !== 0) {
    throw new Error(`pdftoppm failed on page ${page}: ${raster.stderr.trim()}`);
  }
  const image = fs
    .readdirSync(tempDir)
    .find((name) => name.startsWith(`page-${page}-`) && name.endsWith(".png"));
  if (!image) throw new Error(`pdftoppm produced no image for page ${page}`);
  const ocr = await runProcess(
    "tesseract",
    [path.join(tempDir, image), "stdout", "-l", "eng", "--psm", "6"],
    180_000,
  );
  if (ocr.code !== 0) {
    throw new Error(`tesseract failed on page ${page}: ${ocr.stderr.trim()}`);
  }
  return ocr.stdout;
}

/**
 * PDF ingestion is deliberately conservative. `pdftotext` preserves page
 * boundaries; pages with no text fall back to rasterization + Tesseract OCR.
 * Extracted mathematical notation is never silently upgraded: equations become
 * \text{...} wrappers with low confidence and are marked for review.
 */
export async function readPdfAsMarkdown(pdfPath: string): Promise<{
  markdown: string;
  pageCount: number | null;
  method: string;
}> {
  if (!hasExecutable("pdftotext")) {
    throw new Error(
      "PDF extraction requires poppler's pdftotext on PATH. Install poppler-utils, or convert the PDF to Markdown with a reviewed mathematical extraction tool.",
    );
  }
  const extracted = await runProcess(
    "pdftotext",
    ["-layout", "-enc", "UTF-8", pdfPath, "-"],
    300_000,
  );
  if (extracted.code !== 0) {
    throw new Error(`pdftotext failed: ${extracted.stderr.trim()}`);
  }
  const pages = extracted.stdout.split("\f");
  if (pages.length > 0 && pages[pages.length - 1]!.trim() === "") pages.pop();
  const total = pageCount(pdfPath) ?? pages.length;
  const methods = new Set<string>(["pdftotext"]);
  let tempDir: string | null = null;
  const pageTexts: string[] = [];
  for (let i = 0; i < Math.max(pages.length, total); i += 1) {
    let pageText = pages[i] ?? "";
    if (pageText.replace(/\s+/g, "").length < 20) {
      if (!hasExecutable("pdftoppm") || !hasExecutable("tesseract")) {
        throw new Error(
          `Page ${i + 1} has no extractable text and the OCR fallback (pdftoppm + tesseract) is unavailable. Install poppler-utils and tesseract, or provide an OCR'd Markdown source.`,
        );
      }
      tempDir ??= fs.mkdtempSync(path.join(os.tmpdir(), "textbook-lean-pdf-"));
      pageText = await ocrPage(pdfPath, i + 1, tempDir);
      methods.add("tesseract-ocr");
      if (pageText.replace(/\s+/g, "").length < 20) {
        throw new Error(
          `Page ${i + 1} still has no extractable text after OCR. textbook-lean will not invent content for a blank page.`,
        );
      }
    }
    pageTexts.push(pageText);
  }
  if (tempDir) fs.rmSync(tempDir, { recursive: true, force: true });
  return {
    markdown: pageTexts.map((text, index) => convertPageToMarkdown(text, index + 1)).join("\n\n"),
    pageCount: total,
    method: [...methods].join("+"),
  };
}
