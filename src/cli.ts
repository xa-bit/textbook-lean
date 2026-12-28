#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { loadConfig, writeDefaultConfig } from "./core/config.js";
import { openDb } from "./core/db.js";
import { runBook, type PausePhase } from "./core/pipeline.js";
import { checkLeanProject, inspectLeanEnvironment } from "./core/verification.js";
import type { BookRunInput } from "./core/ingest.js";
import { SCHEMA_VERSION } from "./core/schemas.js";
import { extractChainProposalsWithModel, readBookSourceLines } from "./core/chain-llm.js";
import { extractOrderedChainSequenceWithModel } from "./core/chain-sequence.js";
import { applyChainProposalFile, loadChainProposalFile } from "./core/chain-proposals.js";
import { writeChainCandidateArtifact } from "./core/chain-artifacts.js";
import { verifyOrderedChainSequence } from "./core/chain-verification.js";
import { buildChapterFormulaIr } from "./core/chapter-ir.js";
import { buildChapterReasoningChain } from "./core/reasoning-chain.js";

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

  chain-extract --book-id <book_id> --targets 2.8a,2.8b [--out chain-proposals.json]
      Ask a configured chain_extractor model for immediate source premises.
      Writes an unverified proposal file that can be attached through
      chainProposalsPath in a book-run JSON file.

  chain-apply --book-id <book_id> --file chain-proposals.json
      Validate a proposal file against the current book and add its edges to
      the candidate graph without re-ingesting or rerunning Lean.

  chain-sequence --book-id <book_id> --chapter 2 --through 2.4 \
                 [--from 2.1] [--out chain-sequence.json]
      Extract formulas in formula order, giving the model only the previously
      accepted chain. Each target must link to that chain or declare itself a
      new starting point. Writes an unverified sequence proposal file.

  chain-verify --book-id <book_id> --sequence chain-sequence.json [--out report.json]
      Check each extracted target against at least one candidate root-to-target
      path whose equation nodes all have a latest kernel-verified Lean theorem.
      This is node coverage, not a proof that the edge operations are implications.

  chapter-ir --book-id <book_id> --chapter 15 [--out chapter-15-formulas.json]
      Export the chapter's ordered formula records, source passages, and
      candidate citation relations as a standalone formula-information bundle.

  reasoning-chain --book-id <book_id> --chapter 15 --sequence chain-sequence.json [--out reasoning-chain.json]
      Build a source-grounded, ordered "assume / from ... derive ..." chain
      with (15.*) labels, evidence and latest Lean status at every node.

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
    chainProposalsPath?: string;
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
    chainProposalsPath: parsed.chainProposalsPath
      ? (path.isAbsolute(parsed.chainProposalsPath)
        ? parsed.chainProposalsPath
        : path.resolve(base, parsed.chainProposalsPath))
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
    if (args.command === "chain-extract") {
      const bookId = flagString(args.flags, "book-id");
      const targetText = flagString(args.flags, "targets") ?? flagString(args.flags, "target");
      const out = flagString(args.flags, "out") ?? "chain-proposals.json";
      if (!bookId) throw new Error("chain-extract requires --book-id <book_id>.");
      if (!targetText) throw new Error("chain-extract requires --targets <2.8a,2.8b>.");
      const targets = targetText.split(",").map((item) => item.trim()).filter(Boolean);
      if (targets.length === 0) throw new Error("chain-extract requires at least one target equation.");
      const proposalFile = await extractChainProposalsWithModel({ db, config, bookId, targets });
      const outputPath = path.resolve(out);
      fs.mkdirSync(path.dirname(outputPath), { recursive: true });
      fs.writeFileSync(outputPath, JSON.stringify(proposalFile, null, 2) + "\n");
      console.log(JSON.stringify({
        out: outputPath,
        bookId,
        targets,
        edges: proposalFile.edges.length,
        unresolved: proposalFile.unresolved.length,
        model: proposalFile.provenance.model,
        promptVersion: proposalFile.provenance.promptVersion,
      }, null, 2));
      return;
    }
    if (args.command === "chain-sequence") {
      const bookId = flagString(args.flags, "book-id");
      const chapterNumber = flagString(args.flags, "chapter");
      const throughEquationNumber = flagString(args.flags, "through");
      const fromEquationNumber = flagString(args.flags, "from");
      const out = flagString(args.flags, "out") ?? "chain-sequence.json";
      if (!bookId) throw new Error("chain-sequence requires --book-id <book_id>.");
      if (!chapterNumber) throw new Error("chain-sequence requires --chapter <number>.");
      if (!throughEquationNumber) throw new Error("chain-sequence requires --through <equation number>.");
      const proposalFile = await extractOrderedChainSequenceWithModel({
        db,
        config,
        bookId,
        chapterNumber,
        fromEquationNumber,
        throughEquationNumber,
      });
      const outputPath = path.resolve(out);
      fs.mkdirSync(path.dirname(outputPath), { recursive: true });
      fs.writeFileSync(outputPath, JSON.stringify(proposalFile, null, 2) + "\n");
      const steps = proposalFile.sequence?.steps ?? [];
      console.log(JSON.stringify({
        out: outputPath,
        bookId,
        chapterNumber,
        throughEquationNumber,
        steps: steps.length,
        linked: steps.filter((step) => step.outcome === "linked").length,
        roots: steps.filter((step) => step.outcome === "root").length,
        unlinked: steps.filter((step) => step.outcome === "unlinked").length,
        edges: proposalFile.edges.length,
        unresolved: proposalFile.unresolved.length,
        model: proposalFile.provenance.model,
        promptVersion: proposalFile.provenance.promptVersion,
      }, null, 2));
      return;
    }
    if (args.command === "chain-apply") {
      const bookId = flagString(args.flags, "book-id");
      const file = flagString(args.flags, "file");
      if (!bookId) throw new Error("chain-apply requires --book-id <book_id>.");
      if (!file) throw new Error("chain-apply requires --file <chain-proposals.json>.");
      const proposalPath = path.resolve(file);
      const proposalFile = loadChainProposalFile(proposalPath);
      const lines = readBookSourceLines(config, db, bookId);
      const generatedAt = new Date().toISOString();
      const summary = applyChainProposalFile({ db, bookId, proposalFile, lines, now: generatedAt });
      const bookDir = path.join(config.workspacePath, "books", bookId);
      const candidateCount = writeChainCandidateArtifact(db, bookDir, bookId, generatedAt);
      const summaryPath = path.join(bookDir, "chains", `${path.basename(proposalPath, ".json")}-applied.json`);
      fs.mkdirSync(path.dirname(summaryPath), { recursive: true });
      fs.writeFileSync(summaryPath, JSON.stringify({
        schemaVersion: SCHEMA_VERSION,
        bookId,
        generatedAt,
        sourceFile: path.basename(proposalPath),
        candidateCount,
        ...summary,
      }, null, 2) + "\n");
      console.log(JSON.stringify({
        bookId,
        file: proposalPath,
        candidateCount,
        ...summary,
        summaryPath,
      }, null, 2));
      return;
    }
    if (args.command === "reasoning-chain") {
      const bookId = flagString(args.flags, "book-id");
      const chapterNumber = flagString(args.flags, "chapter");
      const sequence = flagString(args.flags, "sequence");
      if (!bookId) throw new Error("reasoning-chain requires --book-id <book_id>.");
      if (!chapterNumber) throw new Error("reasoning-chain requires --chapter <number>.");
      if (!sequence) throw new Error("reasoning-chain requires --sequence <chain-sequence.json>.");
      const sequenceFile = loadChainProposalFile(path.resolve(sequence));
      const chain = buildChapterReasoningChain({
        db,
        bookId,
        chapterNumber,
        sequenceFile,
        generatedAt: new Date().toISOString(),
      });
      const outputPath = path.resolve(flagString(args.flags, "out") ?? `chapter-${chapterNumber}-reasoning-chain.json`);
      fs.mkdirSync(path.dirname(outputPath), { recursive: true });
      fs.writeFileSync(outputPath, JSON.stringify(chain, null, 2) + "\n");
      console.log(JSON.stringify({ out: outputPath, bookId, chapterNumber, ...chain.summary }, null, 2));
      return;
    }
    if (args.command === "chain-verify") {
      const bookId = flagString(args.flags, "book-id");
      const sequencePathArg = flagString(args.flags, "sequence") ?? flagString(args.flags, "file");
      if (!bookId) throw new Error("chain-verify requires --book-id <book_id>.");
      if (!sequencePathArg) throw new Error("chain-verify requires --sequence <chain-sequence.json>.");
      const sequencePath = path.resolve(sequencePathArg);
      const sequenceFile = loadChainProposalFile(sequencePath);
      const generatedAt = new Date().toISOString();
      const report = verifyOrderedChainSequence({ db, bookId, sequenceFile, generatedAt });
      const outputPath = path.resolve(flagString(args.flags, "out") ?? "chain-verification.json");
      fs.mkdirSync(path.dirname(outputPath), { recursive: true });
      fs.writeFileSync(outputPath, JSON.stringify(report, null, 2) + "\n");
      console.log(JSON.stringify({
        out: outputPath,
        bookId,
        ...report.totals,
        verificationLevel: report.verificationLevel,
        stepImplicationsVerified: report.stepImplicationsVerified,
      }, null, 2));
      return;
    }
    if (args.command === "chapter-ir") {
      const bookId = flagString(args.flags, "book-id");
      const chapterNumber = flagString(args.flags, "chapter");
      if (!bookId) throw new Error("chapter-ir requires --book-id <book_id>.");
      if (!chapterNumber) throw new Error("chapter-ir requires --chapter <number>.");
      const bundle = buildChapterFormulaIr(db, bookId, chapterNumber);
      const outputPath = path.resolve(flagString(args.flags, "out") ?? `chapter-${chapterNumber}-formulas.json`);
      fs.mkdirSync(path.dirname(outputPath), { recursive: true });
      fs.writeFileSync(outputPath, JSON.stringify(bundle, null, 2) + "\n");
      console.log(JSON.stringify({ out: outputPath, bookId, chapterNumber, ...bundle.summary }, null, 2));
      return;
    }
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
