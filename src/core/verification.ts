import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import type { AppConfig } from "./config.js";
import type { TextbookDb } from "./db.js";
import type {
  LeanDeclaration,
  ProofAttempt,
  VerificationResult,
} from "./schemas.js";
import { SCHEMA_VERSION } from "./schemas.js";
import { makeId, nowIso, sha256 } from "./ids.js";
import { declarationSourceHash } from "./lean-codegen.js";

const FOUNDATION_AXIOMS = new Set(["propext", "Classical.choice", "Quot.sound"]);

interface ProcessOutput {
  code: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  durationMs: number;
}

export interface LeanEnvironment {
  lakeExecutable: string;
  actualLeanVersion: string | null;
  actualMathlibRevision: string | null;
  checkedAt: string;
}

function executablePath(config: AppConfig): string {
  const fromEnv = process.env.TEXTBOOK_LEAN_LAKE;
  if (fromEnv) return fromEnv;
  const elanLake = path.join(os.homedir(), ".elan", "bin", "lake");
  if (fs.existsSync(elanLake)) return elanLake;
  return "lake";
}

function runCommand(
  command: string,
  args: string[],
  options: { cwd: string; timeoutMs: number; env?: NodeJS.ProcessEnv },
): Promise<ProcessOutput> {
  return new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(command, args, {
      cwd: options.cwd,
      env: { ...process.env, ...options.env },
      shell: false,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, options.timeoutMs);
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      stderr += `\n${error.message}`;
      resolve({ code: null, stdout, stderr, timedOut, durationMs: Date.now() - started });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr, timedOut, durationMs: Date.now() - started });
    });
  });
}

function parseLeanVersion(output: string): string | null {
  const match = /version\s+(\d+\.\d+\.\d+)/i.exec(output);
  if (match) return match[1]!;
  const fallback = /v?(\d+\.\d+\.\d+)/.exec(output);
  return fallback?.[1] ?? null;
}

export function expectedLeanVersion(config: AppConfig): string {
  const afterToolchain = config.lean.toolchain.split(":").pop() ?? config.lean.toolchain;
  return afterToolchain.replace(/^v/, "");
}

function readMathlibRevision(leanProjectPath: string): string | null {
  const manifestPath = path.join(leanProjectPath, "lake-manifest.json");
  if (!fs.existsSync(manifestPath)) return null;
  try {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
      packages?: Array<{ name?: string; inputRev?: string; rev?: string }>;
    };
    const mathlib = manifest.packages?.find((pkg) => pkg.name === "mathlib");
    return mathlib?.inputRev ?? mathlib?.rev ?? null;
  } catch {
    return null;
  }
}

export async function inspectLeanEnvironment(config: AppConfig): Promise<LeanEnvironment> {
  const lakeExecutable = executablePath(config);
  const versionRun = await runCommand(lakeExecutable, ["env", "lean", "--version"], {
    cwd: config.leanProjectPath,
    timeoutMs: 120_000,
  });
  const combined = `${versionRun.stdout}\n${versionRun.stderr}`;
  const actualLeanVersion = versionRun.code === 0 ? parseLeanVersion(combined) : null;
  return {
    lakeExecutable,
    actualLeanVersion,
    actualMathlibRevision: readMathlibRevision(config.leanProjectPath),
    checkedAt: nowIso(),
  };
}

export function stripLeanCommentsAndStrings(source: string): string {
  let output = source;
  // Nested block comments are rare in generated code; loop to remove them.
  for (let i = 0; i < 20; i += 1) {
    const next = output.replace(/\/-[\s\S]*?-\//g, " ");
    if (next === output) break;
    output = next;
  }
  output = output.replace(/--[^\n]*/g, " ");
  output = output.replace(/"(?:[^"\\]|\\.)*"/g, '""');
  output = output.replace(/'(?:[^'\\]|\\.)+'/g, "''");
  return output;
}

export function findProofPlaceholders(source: string): string[] {
  const stripped = stripLeanCommentsAndStrings(source);
  const found: string[] = [];
  if (/\bsorry\b/.test(stripped)) found.push("sorry");
  if (/\badmit\b/.test(stripped)) found.push("admit");
  for (const match of stripped.matchAll(/\baxiom\s+([A-Za-z_][A-Za-z0-9_]*)/g)) {
    found.push(`axiom ${match[1]}`);
  }
  return found;
}

export function extractAxiomNames(output: string): { names: string[]; reported: boolean } {
  if (/does not depend on any axioms/i.test(output)) {
    return { names: [], reported: true };
  }
  const match = /depends on axioms:\s*\[([\s\S]*?)\]/i.exec(output);
  if (!match) return { names: [], reported: false };
  const names = match[1]!
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean);
  return { names, reported: true };
}

function includeTheoremSourceCheck(declaration: LeanDeclaration): boolean {
  return new RegExp(`\\btheorem\\s+${declaration.name}\\b`).test(declaration.fullSource);
}

function versionMatches(expected: string, actual: string | null): boolean {
  if (!actual) return false;
  return expected === actual || expected.endsWith(actual) || actual.endsWith(`v${expected}`);
}

export interface VerificationOptions {
  useCache?: boolean;
  force?: boolean;
  commandTimeoutOverrideMs?: number;
}

export class LeanVerifier {
  readonly db: TextbookDb;
  readonly config: AppConfig;
  private environment: LeanEnvironment | null = null;

  constructor(db: TextbookDb, config: AppConfig) {
    this.db = db;
    this.config = config;
  }

  async getEnvironment(): Promise<LeanEnvironment> {
    if (!this.environment) this.environment = await inspectLeanEnvironment(this.config);
    return this.environment;
  }

  async verify(
    declaration: LeanDeclaration,
    options: VerificationOptions = {},
  ): Promise<VerificationResult> {
    const environment = await this.getEnvironment();
    const expectedLean = expectedLeanVersion(this.config);
    const sourceHash = declarationSourceHash(declaration);
    const cacheKey = sha256([
      "lean-verify-v1",
      sourceHash,
      this.config.lean.toolchain,
      this.config.lean.mathlibRevision,
      declaration.moduleName,
      environment.actualLeanVersion ?? "unknown-lean",
      environment.actualMathlibRevision ?? "unknown-mathlib",
    ].join("|"));
    const useCache = (options.useCache ?? true) && !options.force;
    if (useCache) {
      const cached = this.db.get<Record<string, unknown>>(
        `SELECT output_json FROM artifact_cache WHERE key = ?`,
        cacheKey,
      );
      const versionsMatchCacheHit =
        versionMatches(expectedLean, environment.actualLeanVersion) &&
        environment.actualMathlibRevision === this.config.lean.mathlibRevision;
      if (cached && versionsMatchCacheHit) {
        const previous = JSON.parse(String(cached.output_json)) as VerificationResult;
        const result: VerificationResult = {
          ...previous,
          id: makeId("ver"),
          checkedAt: nowIso(),
          cacheHit: true,
          fresh: true,
          expectedLeanVersion: expectedLean,
          actualLeanVersion: environment.actualLeanVersion,
          actualMathlibRevision: environment.actualMathlibRevision,
          expectedMathlibRevision: this.config.lean.mathlibRevision,
        };
        this.insertResult(result);
        this.db.run(
          `UPDATE equations SET formalization_status = ?, not_formalized_reason = ?
           WHERE lean_declaration_id = ?`,
          result.kernelVerified ? "kernel_verified" : "verification_failed",
          result.kernelVerified ? null : result.failureReason,
          declaration.id,
        );
        this.db.event("info", "lean_verification_cache_hit", `Reused verified Lean result for ${declaration.name}`, {
          bookId: declaration.bookId,
          targetId: declaration.id,
          data: { cacheKey, sourceHash },
        });
        return result;
      }
    }

    const placeholders = findProofPlaceholders(declaration.fullSource);
    const theoremPresent = includeTheoremSourceCheck(declaration);
    const buildCommand = [environment.lakeExecutable, "build", declaration.moduleName];
    const timeoutMs = options.commandTimeoutOverrideMs ?? this.config.lean.buildTimeoutMs;
    let build = await runCommand(buildCommand[0]!, buildCommand.slice(1), {
      cwd: this.config.leanProjectPath,
      timeoutMs,
    });
    let output = `${build.stdout}\n${build.stderr}`.trim();
    let axioms: string[] = [];
    let axiomReported = false;
    let axiomError = "";
    if (build.code === 0 && !build.timedOut) {
      const checkDir = path.join(this.config.leanProjectPath, ".textbook-lean");
      fs.mkdirSync(checkDir, { recursive: true });
      const checkFile = path.join(checkDir, `${declaration.id}-${Date.now()}.lean`);
      fs.writeFileSync(
        checkFile,
        `import ${declaration.moduleName}\n\n#print axioms ${declaration.name}\n`,
      );
      try {
        const axiomRun = await runCommand(environment.lakeExecutable, ["env", "lean", checkFile], {
          cwd: this.config.leanProjectPath,
          timeoutMs: Math.min(timeoutMs, 300_000),
        });
        const axiomOutput = `${axiomRun.stdout}\n${axiomRun.stderr}`.trim();
        if (axiomRun.code === 0) {
          const parsed = extractAxiomNames(axiomOutput);
          axioms = parsed.names;
          axiomReported = parsed.reported;
          if (!axiomReported) axiomError = `Could not parse #print axioms output: ${axiomOutput}`;
        } else {
          axiomError = `#print axioms failed with exit code ${axiomRun.code}: ${axiomOutput}`;
        }
      } finally {
        fs.rmSync(checkFile, { force: true });
      }
    } else if (build.timedOut) {
      output += "\nLean build timed out.";
    }

    const customAxioms = axioms.filter((name) => !FOUNDATION_AXIOMS.has(name));
    const versionsMatch =
      versionMatches(expectedLean, environment.actualLeanVersion) &&
      environment.actualMathlibRevision === this.config.lean.mathlibRevision;
    const failures: string[] = [];
    if (placeholders.length > 0) failures.push(`Unresolved proof placeholder(s): ${placeholders.join(", ")}`);
    if (!theoremPresent) failures.push(`The theorem ${declaration.name} is not declared in the generated source.`);
    if (build.timedOut) failures.push("Lean build timed out.");
    if (build.code !== 0) failures.push(`Lean build exited with code ${build.code}.`);
    if (axiomError) failures.push(axiomError);
    if (build.code === 0 && !axiomReported) failures.push("Axiom dependency report was unavailable.");
    if (customAxioms.length > 0) {
      failures.push(`Theorem depends on non-foundational axioms: ${customAxioms.join(", ")}`);
    }
    if (!versionsMatch) {
      failures.push(
        `Toolchain/Mathlib versions did not match expected Lean ${expectedLean} and Mathlib ${this.config.lean.mathlibRevision}.`,
      );
    }
    if (declaration.fullSource.trim() !== fs.readFileSync(
      path.resolve(this.config.projectRoot, declaration.filePath),
      "utf8",
    ).trim()) {
      failures.push("The Lean file on disk differs from the database record.");
    }
    const kernelVerified = failures.length === 0;
    if (kernelVerified) {
      // Also prove that the module itself answers the axiom query (the #print
      // command above imports the olean produced by this exact successful build).
      const buildSucceeded = build.code === 0;
      if (!buildSucceeded) failures.push("Lean build did not succeed.");
    }

    const result: VerificationResult = {
      schemaVersion: SCHEMA_VERSION,
      id: makeId("ver"),
      declarationId: declaration.id,
      filePath: declaration.filePath,
      inputHash: sourceHash,
      exitCode: build.code,
      output,
      placeholdersFound: placeholders,
      theoremPresent,
      axioms,
      customAxioms,
      expectedLeanVersion: expectedLean,
      actualLeanVersion: environment.actualLeanVersion,
      expectedMathlibRevision: this.config.lean.mathlibRevision,
      actualMathlibRevision: environment.actualMathlibRevision,
      buildCommand,
      kernelVerified,
      cacheHit: false,
      failureReason: failures.length > 0 ? failures.join(" ") : null,
      fresh: true,
      checkedAt: nowIso(),
    };
    this.insertResult(result);
    if (kernelVerified) {
      this.db.run(
        `INSERT OR REPLACE INTO artifact_cache(key, kind, input_hash, output_json, created_at)
         VALUES (?, 'lean_verification', ?, ?, ?)`,
        cacheKey,
        sourceHash,
        JSON.stringify(result),
        nowIso(),
      );
    }
    this.db.run(
      `UPDATE equations SET formalization_status = ?, not_formalized_reason = ?
       WHERE lean_declaration_id = ?`,
      kernelVerified ? "kernel_verified" : "verification_failed",
      kernelVerified ? null : result.failureReason,
      declaration.id,
    );
    this.db.event(kernelVerified ? "info" : "error", "lean_verification", 
      kernelVerified
        ? `Lean kernel accepted ${declaration.name}`
        : `Lean verification failed for ${declaration.name}`,
      {
        bookId: declaration.bookId,
        targetId: declaration.id,
        data: { exitCode: build.code, placeholders, customAxioms, cacheKey },
      });
    return result;
  }

  insertResult(result: VerificationResult): void {
    this.db.run(
      `INSERT INTO verification_results(
        id, declaration_id, file_path, input_hash, exit_code, output, placeholders_json,
        theorem_present, axioms_json, custom_axioms_json, expected_lean_version,
        actual_lean_version, expected_mathlib_revision, actual_mathlib_revision,
        build_command_json, kernel_verified, cache_hit, failure_reason, fresh, checked_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      result.id,
      result.declarationId,
      result.filePath,
      result.inputHash,
      result.exitCode,
      result.output,
      JSON.stringify(result.placeholdersFound),
      result.theoremPresent ? 1 : 0,
      JSON.stringify(result.axioms),
      JSON.stringify(result.customAxioms),
      result.expectedLeanVersion,
      result.actualLeanVersion,
      result.expectedMathlibRevision,
      result.actualMathlibRevision,
      JSON.stringify(result.buildCommand),
      result.kernelVerified ? 1 : 0,
      result.cacheHit ? 1 : 0,
      result.failureReason,
      result.fresh ? 1 : 0,
      result.checkedAt,
    );
  }
}

export function attemptId(): string {
  return makeId("attempt");
}

export function recordProofAttempt(
  db: TextbookDb,
  declarationId: string,
  attempt: number,
  strategy: ProofAttempt["strategy"],
  result: VerificationResult,
  options: { model?: string | null; promptVersion?: string | null } = {},
): ProofAttempt {
  const record: ProofAttempt = {
    schemaVersion: SCHEMA_VERSION,
    id: attemptId(),
    declarationId,
    attempt,
    strategy,
    model: options.model ?? null,
    promptVersion: options.promptVersion ?? null,
    success: result.kernelVerified,
    exitCode: result.exitCode,
    output: result.output,
    errorSummary: result.failureReason,
    inputHash: result.inputHash,
    durationMs: 0,
    createdAt: nowIso(),
  };
  db.run(
    `INSERT INTO proof_attempts(
      id, declaration_id, attempt, strategy, model, prompt_version, success, exit_code,
      output, error_summary, input_hash, duration_ms, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    record.id,
    record.declarationId,
    record.attempt,
    record.strategy,
    record.model,
    record.promptVersion,
    record.success ? 1 : 0,
    record.exitCode,
    record.output,
    record.errorSummary,
    record.inputHash,
    record.durationMs,
    record.createdAt,
  );
  return record;
}

export async function checkLeanProject(config: AppConfig): Promise<{
  environment: LeanEnvironment;
  build: ProcessOutput;
}> {
  const environment = await inspectLeanEnvironment(config);
  const build = await runCommand(
    environment.lakeExecutable,
    ["build", "Books.Basic"],
    { cwd: config.leanProjectPath, timeoutMs: config.lean.buildTimeoutMs },
  );
  return { environment, build };
}
