#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { loadConfig, writeDefaultConfig } from "./core/config.js";
import { openDb } from "./core/db.js";
import { runBook, type PausePhase } from "./core/pipeline.js";
import { checkLeanProject, inspectLeanEnvironment } from "./core/verification.js";
import type { BookRunInput } from "./core/ingest.js";
import { SCHEMA_VERSION } from "./core/schemas.js";

try {
  if (fs.existsSync(".env")) process.loadEnvFile?.(".env");
} catch {
  // A malformed optional .env file should not prevent deterministic commands.
}

interface ParsedArgs {
  command: string;
  positionals: string[];
  flags: Map<string, string | boolean>;
}

function parseCli(argv: string[]): ParsedArgs {
  const command = argv[0] ?? "help";
  const positionals: string[] = [];
  const flags = new Map<string, string | boolean>();
  for (let i = 1; i < argv.length; i += 1) {
    const arg = argv[i]!;
    if (arg.startsWith("--")) {
      const [key, inline] = arg.slice(2).split("=", 2);
      if (inline !== undefined) {
        flags.set(key!, inline);
      } else {
        const next = argv[i + 1];
        if (next && !next.startsWith("--")) {
          flags.set(key!, next);
          i += 1;
        } else {
          flags.set(key!, true);
        }
      }
    } else {
      positionals.push(arg);
    }
  }
  return { command, positionals, flags };
}

function flagString(flags: Map<string, string | boolean>, key: string): string | undefined {
  const value = flags.get(key);
  return typeof value === "string" ? value : undefined;
}

function printHelp(): void {
  console.log(`textbook-lean ${SCHEMA_VERSION}

Commands:
  init [--config textbook-lean.config.json]
      Write a default configuration file.

  run --book examples/gfd-selection.json [--stop-after prepare|generate|compile] [--no-cache]
      Ingest a source, apply its reviewed formalization fixtures, generate Lean,
      verify with Lean, run semantic audits, and write reports.

  resume --book-id <book_id> [--stop-after prepare|generate|compile] [--retry-failed] [--no-cache]
      Resume from durable workflow task records. Already-succeeded tasks whose
      inputs still match are not re-executed.

  lean-check
      Inspect the pinned Lean environment and build the Books.Basic bootstrap module.

  list-books
  show --book-id <book_id>
  web [--port 4317] [--host 127.0.0.1]
  help
`);
}

function readBookRequest(bookFile: string): BookRunInput {
  const absolute = path.resolve(bookFile);
  const parsed = JSON.parse(fs.readFileSync(absolute, "utf8")) as BookRunInput & {
    sourcePath?: string;
    formalizationsPath?: string;
  };
  if (!parsed.sourcePath) throw new Error(`The book file ${absolute} must contain sourcePath.`);
  const base = path.dirname(absolute);
  return {
    ...parsed,
    sourcePath: path.isAbsolute(parsed.sourcePath)
      ? parsed.sourcePath
      : path.resolve(base, parsed.sourcePath),
    formalizationsPath: parsed.formalizationsPath
      ? (path.isAbsolute(parsed.formalizationsPath)
        ? parsed.formalizationsPath
        : path.resolve(base, parsed.formalizationsPath))
      : undefined,
  };
}

function parsePause(value: string | undefined): PausePhase | undefined {
  if (!value) return undefined;
  if (value === "prepare" || value === "generate" || value === "compile") return value;
  throw new Error(`--stop-after must be prepare, generate, or compile (received '${value}').`);
}

async function main(): Promise<void> {
  const args = parseCli(process.argv.slice(2));
  const configPath = flagString(args.flags, "config");
  const workspace = flagString(args.flags, "workspace");
  if (args.command === "help" || args.command === "--help" || args.command === "-h") {
    printHelp();
    return;
  }
  if (args.command === "init") {
    const target = configPath ?? "textbook-lean.config.json";
    if (fs.existsSync(target)) {
      console.log(`Configuration already exists at ${target}; leaving it unchanged.`);
      return;
    }
    writeDefaultConfig(target);
    console.log(`Wrote ${target}`);
    return;
  }
  const config = loadConfig({ configPath, workspace });

  if (args.command === "lean-check") {
    const environment = await inspectLeanEnvironment(config);
    console.log(JSON.stringify(environment, null, 2));
    if (!environment.actualLeanVersion) {
      console.error("Lean is not available. Install elan and run 'lake update' in the Lean project.");
      process.exitCode = 2;
      return;
    }
    const build = await checkLeanProject(config);
    console.log(`Books.Basic build exit code: ${build.build.code}`);
    if (build.build.code !== 0) {
      console.error(`${build.build.stdout}\n${build.build.stderr}`);
      process.exitCode = 1;
    }
    return;
  }

  if (args.command === "web") {
    const { startServer } = await import("./server.js");
    await startServer(config, {
      host: flagString(args.flags, "host"),
      port: flagString(args.flags, "port") ? Number(flagString(args.flags, "port")) : undefined,
    });
    return;
  }

  const db = openDb(config.workspacePath);
  try {
    if (args.command === "run") {
      const bookFile = flagString(args.flags, "book") ?? args.positionals[0];
      if (!bookFile) throw new Error("run requires --book <file> or a positional book JSON file.");
      const input = readBookRequest(bookFile);
      const result = await runBook(db, config, {
        input,
        pauseAfter: parsePause(flagString(args.flags, "stop-after")),
        useLeanCache: !args.flags.has("no-cache"),
      });
      console.log(JSON.stringify(result, null, 2));
      return;
    }
    if (args.command === "resume") {
      const bookId = flagString(args.flags, "book-id") ?? args.positionals[0];
      if (!bookId) throw new Error("resume requires --book-id <book_id>.");
      const result = await runBook(db, config, {
        resumeBookId: bookId,
        pauseAfter: parsePause(flagString(args.flags, "stop-after")),
        retryFailed: args.flags.has("retry-failed"),
        useLeanCache: !args.flags.has("no-cache"),
      });
      console.log(JSON.stringify(result, null, 2));
      return;
    }
    if (args.command === "list-books") {
      const rows = db.all<Record<string, unknown>>(
        `SELECT id, title, source_format, status, created_at,
           (SELECT COUNT(*) FROM equations e WHERE e.book_id = b.id) AS equations
         FROM books b ORDER BY created_at DESC`,
      );
      if (rows.length === 0) console.log("No books in this workspace yet.");
      for (const row of rows) {
        console.log(`${row.id}\t${row.title}\t${row.equations} equations\t${row.status}`);
      }
      return;
    }
    if (args.command === "show") {
      const bookId = flagString(args.flags, "book-id") ?? args.positionals[0];
      if (!bookId) throw new Error("show requires --book-id <book_id>.");
      const book = db.get<Record<string, unknown>>(`SELECT * FROM books WHERE id = ?`, bookId);
      if (!book) throw new Error(`Book not found: ${bookId}`);
      console.log(JSON.stringify(book, null, 2));
      return;
    }
    if (args.command === "export-schemas") {
      console.log("Use 'npm run schemas' to regenerate JSON Schemas.");
      return;
    }
    printHelp();
  } finally {
    db.close();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
});
