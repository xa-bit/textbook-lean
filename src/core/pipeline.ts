import fs from "node:fs";
import path from "node:path";
import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import type { AppConfig } from "./config.js";
import { roleConfig } from "./config.js";
import type { TextbookDb } from "./db.js";
import type {
  Book,
  Derivation,
  Equation,
  VerificationResult,
} from "./schemas.js";
import { SCHEMA_VERSION } from "./schemas.js";
import { nowIso, portableId, sha256 } from "./ids.js";
import {
  ingestBook,
  type BookRunInput,
  type IngestResult,
} from "./ingest.js";
import {
  applyFormalizationFile,
  loadFormalizationFile,
} from "./specs.js";
import {
  generateLeanForSpec,
  getEquationById,
  getLeanDeclaration,
  getSpecRows,
  type SpecRow,
} from "./lean-codegen.js";
import { LeanVerifier } from "./verification.js";
import { auditSemantics, getLatestVerification, SEMANTIC_RULE_AUDIT_VERSION } from "./semantic.js";
import { compileWithBoundedRepair } from "./proof-repair.js";
import { PROMPT_VERSIONS } from "./models.js";
import { loadSymbolsForBook } from "./specs.js";

export type PausePhase = "prepare" | "generate" | "compile";

export interface RunBookRequest {
  input?: BookRunInput;
  resumeBookId?: string;
  pauseAfter?: PausePhase;
  retryFailed?: boolean;
  useLeanCache?: boolean;
}

export interface RunBookResult {
  bookId: string;
  status: "completed" | "paused" | "completed_with_failures";
  taskCounts: Record<string, number>;
}

class TerminalTaskError extends Error {}

interface TaskRow {
  id: string;
  bookId: string;
  kind: string;
  targetId: string;
  dependsOn: string[];
  status: string;
  attempts: number;
  maxAttempts: number;
  error: string | null;
  inputHash: string | null;
  outputRef: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  updatedAt: string;
}

function getBook(db: TextbookDb, bookId: string): Book {
  const row = db.get<Record<string, unknown>>(`SELECT * FROM books WHERE id = ?`, bookId);
  if (!row) throw new Error(`Book not found: ${bookId}`);
  return {
    schemaVersion: SCHEMA_VERSION,
    id: String(row.id),
    title: String(row.title),
    sourcePath: String(row.source_path),
    sourceSha256: String(row.source_sha256),
    sourceFormat: row.source_format as Book["sourceFormat"],
    selection: JSON.parse(String(row.selection_json ?? "null")) as Book["selection"],
    createdAt: String(row.created_at),
  };
}

function loadEquations(db: TextbookDb, bookId: string): Equation[] {
  const rows = db.all<Record<string, unknown>>(
    `SELECT id FROM equations WHERE book_id = ? ORDER BY chapter_id, line_start, id`,
    bookId,
  );
  return rows
    .map((row) => getEquationById(db, String(row.id)))
    .filter((value): value is Equation => Boolean(value));
}

function loadTaskRows(db: TextbookDb, bookId: string): TaskRow[] {
  return db.all<Record<string, unknown>>(
    `SELECT * FROM workflow_tasks WHERE book_id = ? ORDER BY id`,
    bookId,
  ).map((row) => ({
    id: String(row.id),
    bookId: String(row.book_id),
    kind: String(row.kind),
    targetId: String(row.target_id),
    dependsOn: JSON.parse(String(row.depends_on_json)) as string[],
    status: String(row.status),
    attempts: Number(row.attempts),
    maxAttempts: Number(row.max_attempts),
    error: (row.error as string | null) ?? null,
    inputHash: (row.input_hash as string | null) ?? null,
    outputRef: (row.output_ref as string | null) ?? null,
    startedAt: (row.started_at as string | null) ?? null,
    finishedAt: (row.finished_at as string | null) ?? null,
    updatedAt: String(row.updated_at),
  }));
}

function taskIdFor(bookId: string, kind: string, targetId: string): string {
  return `${bookId}::${kind}::${targetId}`;
}

function targetEquationIdForDerivation(db: TextbookDb, derivationId: string): string | undefined {
  const row = db.get<Record<string, unknown>>(
    `SELECT target_equation_id FROM derivations WHERE id = ?`,
    derivationId,
  );
  return (row?.target_equation_id as string | undefined) ?? undefined;
}

function loadTaskSpec(db: TextbookDb, bookId: string, derivationId: string): SpecRow | undefined {
  return getSpecRows(db, bookId).find((spec) => spec.derivationId === derivationId);
}

function generateTaskInputHash(
  db: TextbookDb,
  bookId: string,
  derivationId: string,
): string | null {
  const spec = loadTaskSpec(db, bookId, derivationId);
  if (!spec) return null;
  const sourceSha = String(
    db.get<Record<string, unknown>>(`SELECT source_sha256 FROM books WHERE id = ?`, bookId)?.source_sha256 ?? "",
  );
  return sha256([
    "generate-task-v1",
    sourceSha,
    spec.theoremName,
    spec.importEquationNumbers.join(","),
    spec.definitionsCode,
    spec.declarationCode,
  ].join("|"));
}

function compileTaskInputHash(declaration: { fullSource: string }, config: AppConfig): string {
  return sha256([
    "compile-task-v2",
    declaration.fullSource,
    config.lean.toolchain,
    config.lean.mathlibRevision,
  ].join("|"));
}

function semanticTaskInputHash(
  db: TextbookDb,
  config: AppConfig,
  declarationId: string,
  bookId: string,
): string | null {
  const declaration = getLeanDeclaration(db, declarationId);
  if (!declaration) return null;
  const verification = getLatestVerification(db, declaration.id);
  if (!verification?.kernelVerified) return null;
  const semanticRole = roleConfig(config, "semantic_auditor");
  const sourceSha = String(
    db.get<Record<string, unknown>>(`SELECT source_sha256 FROM books WHERE id = ?`, bookId)?.source_sha256 ?? "",
  );
  return sha256([
    "semantic-task-v1",
    declaration.id,
    sha256(declaration.fullSource),
    verification.inputHash,
    sourceSha,
    semanticRole.provider,
    semanticRole.model,
    semanticRole.baseUrl ?? "",
    PROMPT_VERSIONS.semantic_auditor,
    SEMANTIC_RULE_AUDIT_VERSION,
  ].join("|"));
}

function artifactExistsForTask(
  db: TextbookDb,
  config: AppConfig,
  bookId: string,
  task: TaskRow,
): boolean {
  const derivationId = task.targetId;
  if (task.kind === "generate_lean") {
    const equationId = targetEquationIdForDerivation(db, derivationId);
    if (!equationId) return false;
    const equation = getEquationById(db, equationId);
    if (!equation?.leanDeclarationId) return false;
    const declaration = getLeanDeclaration(db, equation.leanDeclarationId);
    if (!declaration) return false;
    const spec = loadTaskSpec(db, bookId, derivationId);
    if (!spec) return false;
    if (declaration.declarationCode !== spec.declarationCode) return false;
    const absolute = path.resolve(config.projectRoot, declaration.filePath);
    return fs.existsSync(absolute) && fs.readFileSync(absolute, "utf8").trim() === declaration.fullSource.trim();
  }
  if (task.kind === "compile") {
    const equationId = targetEquationIdForDerivation(db, derivationId);
    if (!equationId) return false;
    const equation = getEquationById(db, equationId);
    if (!equation?.leanDeclarationId) return false;
    const verification = getLatestVerification(db, equation.leanDeclarationId);
    if (!verification?.kernelVerified) return false;
    const declaration = getLeanDeclaration(db, equation.leanDeclarationId);
    return Boolean(declaration) && verification.inputHash === sha256(declaration!.fullSource);
  }
  if (task.kind === "semantic_audit") {
    const equationId = targetEquationIdForDerivation(db, derivationId);
    if (!equationId) return false;
    const equation = getEquationById(db, equationId);
    if (!equation?.leanDeclarationId) return false;
    const review = db.get<Record<string, unknown>>(
      `SELECT id FROM semantic_reviews WHERE declaration_id = ? ORDER BY created_at DESC LIMIT 1`,
      equation.leanDeclarationId,
    );
    return Boolean(review);
  }
  return true;
}

function expectedTaskHash(
  db: TextbookDb,
  config: AppConfig,
  bookId: string,
  task: TaskRow,
): string | null {
  if (task.kind === "generate_lean") return generateTaskInputHash(db, bookId, task.targetId);
  if (task.kind === "compile") {
    const equationId = targetEquationIdForDerivation(db, task.targetId);
    if (!equationId) return null;
    const equation = getEquationById(db, equationId);
    if (!equation?.leanDeclarationId) return null;
    const declaration = getLeanDeclaration(db, equation.leanDeclarationId);
    return declaration ? compileTaskInputHash(declaration, config) : null;
  }
  if (task.kind === "semantic_audit") {
    const equationId = targetEquationIdForDerivation(db, task.targetId);
    if (!equationId) return null;
    const equation = getEquationById(db, equationId);
    if (!equation?.leanDeclarationId) return null;
    return semanticTaskInputHash(db, config, equation.leanDeclarationId, bookId);
  }
  if (task.kind === "finalize") {
    return sha256(`finalize-v1|${bookId}|${getBook(db, bookId).sourceSha256}`);
  }
  return null;
}

function invalidateTaskAndDependents(
  db: TextbookDb,
  bookId: string,
  taskId: string,
  reason: string,
): void {
  const tasks = loadTaskRows(db, bookId);
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const dependents = new Map<string, string[]>();
  for (const task of tasks) {
    for (const dep of task.dependsOn) {
      const list = dependents.get(dep) ?? [];
      list.push(task.id);
      dependents.set(dep, list);
    }
  }
  const queue = [taskId];
  const seen = new Set<string>();
  while (queue.length > 0) {
    const current = queue.shift()!;
    if (seen.has(current)) continue;
    seen.add(current);
    const currentTask = byId.get(current);
    if (!currentTask) continue;
    if (currentTask.status === "running") continue;
    if (currentTask.status === "succeeded" ||
        (current === taskId && currentTask.status !== "pending")) {
      db.run(
        `UPDATE workflow_tasks SET status = 'pending', input_hash = NULL, output_ref = NULL,
           error = ?, started_at = NULL, finished_at = NULL, updated_at = ? WHERE id = ?`,
        reason,
        nowIso(),
        current,
      );
    }
    for (const child of dependents.get(current) ?? []) queue.push(child);
  }
}

function resetRunningTasks(db: TextbookDb, bookId: string, kind?: string): void {
  if (kind) {
    db.run(
      `UPDATE workflow_tasks SET status = 'pending', started_at = NULL, finished_at = NULL, updated_at = ?
       WHERE book_id = ? AND kind = ? AND status = 'running'`,
      nowIso(),
      bookId,
      kind,
    );
  } else {
    db.run(
      `UPDATE workflow_tasks SET status = 'pending', started_at = NULL, finished_at = NULL, updated_at = ?
       WHERE book_id = ? AND status = 'running'`,
      nowIso(),
      bookId,
    );
  }
}

function retryFailedTasks(db: TextbookDb, bookId: string): void {
  db.run(
    `UPDATE workflow_tasks SET status = 'pending', attempts = 0, error = NULL,
       started_at = NULL, finished_at = NULL, input_hash = NULL, output_ref = NULL, updated_at = ?
     WHERE book_id = ? AND status IN ('failed', 'blocked', 'cancelled')`,
    nowIso(),
    bookId,
  );
}

function allDependenciesSucceeded(task: TaskRow, all: Map<string, TaskRow>): boolean {
  return task.dependsOn.every((dep) => all.get(dep)?.status === "succeeded");
}

function anyDependencyFailed(task: TaskRow, all: Map<string, TaskRow>): boolean {
  return task.dependsOn.some((dep) => {
    const dependency = all.get(dep);
    if (!dependency) return true;
    return ["failed", "blocked", "cancelled"].includes(dependency.status);
  });
}

function markBlockedTasks(db: TextbookDb, bookId: string): void {
  const tasks = loadTaskRows(db, bookId);
  const all = new Map(tasks.map((task) => [task.id, task]));
  for (const task of tasks) {
    if (task.status !== "pending") continue;
    if (anyDependencyFailed(task, all)) {
      const bad = task.dependsOn.find((dep) => {
        const d = all.get(dep);
        return !d || ["failed", "blocked", "cancelled"].includes(d.status);
      });
      db.run(
        `UPDATE workflow_tasks SET status = 'blocked', error = ?, finished_at = ?, updated_at = ? WHERE id = ?`,
        `Blocked by prerequisite task ${bad ?? "unknown"}.`,
        nowIso(),
        nowIso(),
        task.id,
      );
    }
  }
}

interface TaskExecutionOutcome {
  inputHash: string;
  outputRef: string | null;
}

type TaskExecutor = (task: TaskRow) => Promise<TaskExecutionOutcome>;

async function runPhase(
  db: TextbookDb,
  config: AppConfig,
  bookId: string,
  kind: string,
  executor: TaskExecutor,
): Promise<void> {
  resetRunningTasks(db, bookId, kind);
  const initial = loadTaskRows(db, bookId).filter((task) => task.kind === kind);
  for (const task of initial) {
    if (task.status !== "succeeded") continue;
    const expected = expectedTaskHash(db, config, bookId, task);
    if (!expected || expected !== task.inputHash || !artifactExistsForTask(db, config, bookId, task)) {
      invalidateTaskAndDependents(
        db,
        bookId,
        task.id,
        "Upstream content or environment changed; task will be re-run.",
      );
    }
  }
  for (let round = 0; round < 10_000; round += 1) {
    markBlockedTasks(db, bookId);
    const allTasks = loadTaskRows(db, bookId);
    const all = new Map(allTasks.map((task) => [task.id, task]));
    const ready = allTasks.filter(
      (task) =>
        task.kind === kind &&
        task.status === "pending" &&
        allDependenciesSucceeded(task, all) &&
        task.attempts < task.maxAttempts,
    );
    if (ready.length === 0) return;
    const batch = ready.slice(0, config.workflow.maxConcurrency);
    await Promise.all(
      batch.map(async (task) => {
        const startedAt = nowIso();
        const attempts = task.attempts + 1;
        db.run(
          `UPDATE workflow_tasks SET status = 'running', attempts = ?, started_at = ?,
             finished_at = NULL, error = NULL, updated_at = ? WHERE id = ?`,
          attempts,
          startedAt,
          nowIso(),
          task.id,
        );
        try {
          const outcome = await executor(task);
          db.run(
            `UPDATE workflow_tasks SET status = 'succeeded', input_hash = ?, output_ref = ?,
               error = NULL, finished_at = ?, updated_at = ? WHERE id = ?`,
            outcome.inputHash,
            outcome.outputRef,
            nowIso(),
            nowIso(),
            task.id,
          );
          db.event("info", "workflow_task_succeeded", `Task ${task.kind} succeeded for ${task.targetId}`, {
            bookId,
            targetId: task.targetId,
            data: { taskId: task.id, attempts, outputRef: outcome.outputRef },
          });
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          const terminal = error instanceof TerminalTaskError || attempts >= task.maxAttempts;
          db.run(
            `UPDATE workflow_tasks SET status = ?, error = ?, finished_at = ?, updated_at = ? WHERE id = ?`,
            terminal ? "failed" : "pending",
            message,
            terminal ? nowIso() : null,
            nowIso(),
            task.id,
          );
          db.event(terminal ? "error" : "warning", "workflow_task_failed",
            `Task ${task.kind} ${terminal ? "failed" : "will retry"} for ${task.targetId}`,
            {
              bookId,
              targetId: task.targetId,
              data: { taskId: task.id, attempts, terminal, message },
            });
        }
      }),
    );
  }
  throw new Error(`Workflow task scheduler exceeded its safety bound for kind '${kind}'.`);
}

function createWorkflowTasksForBook(
  db: TextbookDb,
  config: AppConfig,
  bookId: string,
  reset: boolean,
): void {
  if (!reset) {
    const existing = db.get<Record<string, unknown>>(
      `SELECT COUNT(*) AS count FROM workflow_tasks WHERE book_id = ?`,
      bookId,
    );
    if (Number(existing?.count ?? 0) > 0) return;
  }
  if (reset) db.run(`DELETE FROM workflow_tasks WHERE book_id = ?`, bookId);
  const now = nowIso();
  const maxAttempts = config.workflow.maxTaskAttempts;
  const insert = (task: Omit<TaskRow, "updatedAt">) => {
    db.run(
      `INSERT INTO workflow_tasks(
        id, book_id, kind, target_id, depends_on_json, status, attempts, max_attempts,
        error, input_hash, output_ref, started_at, finished_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      task.id,
      task.bookId,
      task.kind,
      task.targetId,
      JSON.stringify(task.dependsOn),
      task.status,
      task.attempts,
      task.maxAttempts,
      task.error,
      task.inputHash,
      task.outputRef,
      task.startedAt,
      task.finishedAt,
      now,
    );
  };
  for (const kind of ["ingest", "extract", "analyze"]) {
    insert({
      id: taskIdFor(bookId, kind, bookId),
      bookId,
      kind,
      targetId: bookId,
      dependsOn: [],
      status: "succeeded",
      attempts: 1,
      maxAttempts,
      error: null,
      inputHash: getBook(db, bookId).sourceSha256,
      outputRef: null,
      startedAt: now,
      finishedAt: now,
    });
  }
  const specs = getSpecRows(db, bookId);
  const specByEquationNumber = new Map(
    specs
      .filter((spec) => spec.equation.source.equationNumber)
      .map((spec) => [spec.equation.source.equationNumber!, spec]),
  );
  const semanticTaskIds: string[] = [];
  for (const spec of specs) {
    const derivationId = spec.derivationId ?? spec.equationId;
    const generateId = taskIdFor(bookId, "generate_lean", derivationId);
    const compileId = taskIdFor(bookId, "compile", derivationId);
    const semanticId = taskIdFor(bookId, "semantic_audit", derivationId);
    const importTaskIds: string[] = [];
    for (const number of spec.importEquationNumbers) {
      const importedSpec = specByEquationNumber.get(number);
      if (!importedSpec) {
        throw new Error(
          `Lean module for (${spec.equation.source.equationNumber}) imports (${number}), but no formalization spec exists for that equation number.`,
        );
      }
      importTaskIds.push(taskIdFor(bookId, "compile", importedSpec.derivationId ?? importedSpec.equationId));
    }
    insert({
      id: generateId,
      bookId,
      kind: "generate_lean",
      targetId: derivationId,
      dependsOn: [],
      status: "pending",
      attempts: 0,
      maxAttempts,
      error: null,
      inputHash: null,
      outputRef: null,
      startedAt: null,
      finishedAt: null,
    });
    insert({
      id: compileId,
      bookId,
      kind: "compile",
      targetId: derivationId,
      dependsOn: [...new Set([generateId, ...importTaskIds])],
      status: "pending",
      attempts: 0,
      maxAttempts,
      error: null,
      inputHash: null,
      outputRef: null,
      startedAt: null,
      finishedAt: null,
    });
    insert({
      id: semanticId,
      bookId,
      kind: "semantic_audit",
      targetId: derivationId,
      dependsOn: [compileId],
      status: "pending",
      attempts: 0,
      maxAttempts,
      error: null,
      inputHash: null,
      outputRef: null,
      startedAt: null,
      finishedAt: null,
    });
    semanticTaskIds.push(semanticId);
  }
  insert({
    id: taskIdFor(bookId, "finalize", bookId),
    bookId,
    kind: "finalize",
    targetId: bookId,
    dependsOn: semanticTaskIds,
    status: "pending",
    attempts: 0,
    maxAttempts,
    error: null,
    inputHash: null,
    outputRef: null,
    startedAt: null,
    finishedAt: null,
  });
}

function writeJson(file: string, value: unknown): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + "\n");
}

function writeJsonl(file: string, values: unknown[]): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, values.map((value) => JSON.stringify(value)).join("\n") + (values.length ? "\n" : ""));
}

function loadAssumptionsForBook(db: TextbookDb, bookId: string): Array<Record<string, unknown>> {
  return db.all<Record<string, unknown>>(
    `SELECT * FROM assumptions WHERE book_id = ? ORDER BY id`,
    bookId,
  );
}

function loadDerivationsForBook(db: TextbookDb, bookId: string): Derivation[] {
  return db.all<Record<string, unknown>>(
    `SELECT * FROM derivations WHERE book_id = ? ORDER BY id`,
    bookId,
  ).map((row) => ({
    schemaVersion: SCHEMA_VERSION,
    id: String(row.id),
    bookId: String(row.book_id),
    targetEquationId: String(row.target_equation_id),
    title: String(row.title),
    summary: String(row.summary),
    status: row.status as Derivation["status"],
    sourceEquationIds: JSON.parse(String(row.source_equation_ids_json)) as string[],
    dependsOnDerivationIds: JSON.parse(String(row.depends_on_derivation_ids_json)) as string[],
    stepIds: JSON.parse(String(row.step_ids_json)) as string[],
    provenance: row.provenance as Derivation["provenance"],
    model: (row.model as string | null) ?? null,
    promptVersion: (row.prompt_version as string | null) ?? null,
    inputHash: (row.input_hash as string | null) ?? null,
    unresolvedQuestions: JSON.parse(String(row.unresolved_questions_json)) as string[],
    createdAt: String(row.created_at),
  }));
}

function loadLatestVerificationsForBook(db: TextbookDb, bookId: string): VerificationResult[] {
  const declarations = db.all<Record<string, unknown>>(
    `SELECT id FROM lean_declarations WHERE book_id = ? ORDER BY id`,
    bookId,
  );
  return declarations
    .map((row) => getLatestVerification(db, String(row.id)))
    .filter((value): value is VerificationResult => Boolean(value));
}

function buildOverview(
  book: Book,
  equations: Equation[],
  derivations: Derivation[],
  tasks: TaskRow[],
  verification: VerificationResult[],
  db: TextbookDb,
): string {
  const statusCounts = new Map<string, number>();
  for (const equation of equations) {
    statusCounts.set(equation.formalizationStatus, (statusCounts.get(equation.formalizationStatus) ?? 0) + 1);
  }
  const kernelVerified = verification.filter((item) => item.kernelVerified).length;
  const semanticReviewed = equations.filter((equation) => equation.semanticStatus === "reviewed").length;
  const kernelButNotSemantic = verification.filter((item) => item.kernelVerified).length - equations.filter(
    (equation) => equation.semanticStatus === "reviewed",
  ).length;
  const selections = book.selection?.sections?.join(", ") ?? book.selection?.chapters?.join(", ") ?? "all numbered sections";
  const rows = tasks.map((task) =>
    `| ${task.kind} | \`${task.targetId}\` | ${task.status} | ${task.attempts}/${task.maxAttempts} |`,
  );
  const derivRows = derivations.map((derivation) =>
    `| \`${derivation.id}\` | ${derivation.title} | ${derivation.status} | ${derivation.stepIds.length} |`,
  );
  return [
    `# ${book.title}`,
    "",
    `**Book ID:** \`${book.id}\``,
    `**Source:** \`${book.sourcePath}\``,
    `**Source SHA-256:** \`${book.sourceSha256}\``,
    `**Selected scope:** ${selections}`,
    `**Coverage:** partial-book coverage when the selection is a subset; see the coverage ledger.`,
    "",
    "## Independent status counts",
    "",
    `- Extracted equations: ${equations.length}`,
    `- Reconstructed derivations: ${derivations.length}`,
    `- Latest Lean results marked kernel-verified: ${kernelVerified}`,
    `- Equations semantically reviewed: ${semanticReviewed}`,
    `- Kernel-verified results still awaiting or failing semantic review: ${Math.max(0, kernelButNotSemantic)}`,
    "",
    "These are deliberately not collapsed into one completion percentage.",
    "",
    "## Formalization status distribution",
    "",
    ...[...statusCounts.entries()].sort().map(([status, count]) => `- \`${status}\`: ${count}`),
    "",
    "## Derivations",
    "",
    "| Derivation | Title | Status | Steps |",
    "|---|---|---|---|",
    ...(derivRows.length ? derivRows : ["| — | No derivations reconstructed in this run | — | — |"]),
    "",
    "## Workflow tasks",
    "",
    "| Kind | Target | Status | Attempts |",
    "|---|---|---|---|",
    ...rows,
    "",
    "## Interpretation",
    "",
    "Lean kernel acceptance is evidence only for the formal statement that Lean checked. " +
      "It is not evidence that the formal statement preserves the textbook's meaning. " +
      "The semantic status is tracked separately and is never promoted merely because compilation succeeded.",
    "",
    `Generated at ${nowIso()}.`,
    "",
  ].join("\n");
}

function writeReports(
  db: TextbookDb,
  config: AppConfig,
  bookId: string,
): { counts: Record<string, number>; status: RunBookResult["status"] } {
  const book = getBook(db, bookId);
  const bookDir = path.join(config.workspacePath, "books", bookId);
  const equations = loadEquations(db, bookId);
  const derivations = loadDerivationsForBook(db, bookId);
  const tasks = loadTaskRows(db, bookId);
  const verification = loadLatestVerificationsForBook(db, bookId);
  const symbols = loadSymbolsForBook(db, bookId);
  const assumptions = loadAssumptionsForBook(db, bookId);
  const humanReviews = db.all<Record<string, unknown>>(
    `SELECT * FROM human_reviews WHERE equation_id IN (SELECT id FROM equations WHERE book_id = ?) ORDER BY created_at`,
    bookId,
  );
  const semanticReviews = db.all<Record<string, unknown>>(
    `SELECT * FROM semantic_reviews WHERE equation_id IN (SELECT id FROM equations WHERE book_id = ?) ORDER BY created_at`,
    bookId,
  );
  const judgements = db.all<Record<string, unknown>>(
    `SELECT * FROM lean_declarations WHERE book_id = ? ORDER BY id`,
    bookId,
  );
  const derivationsWithSteps = derivations.map((derivation) => ({
    ...derivation,
    steps: db.all<Record<string, unknown>>(
      `SELECT * FROM derivation_steps WHERE derivation_id = ? ORDER BY ordinal`,
      derivation.id,
    ),
  }));

  writeJson(path.join(bookDir, "catalog", "equations.json"), {
    schemaVersion: SCHEMA_VERSION,
    bookId,
    equations,
  });
  writeJsonl(path.join(bookDir, "catalog", "equations.jsonl"), equations);
  writeJson(path.join(bookDir, "symbols", "symbols.json"), symbols);
  writeJson(path.join(bookDir, "assumptions", "assumptions.json"), assumptions);
  writeJson(path.join(bookDir, "derivations", "derivations.json"), derivationsWithSteps);
  writeJsonl(path.join(bookDir, "derivations", "derivations.jsonl"), derivationsWithSteps);
  writeJson(path.join(bookDir, "lean", "declarations.json"), judgements);
  writeJson(path.join(bookDir, "reports", "verification.json"), verification);
  writeJson(path.join(bookDir, "review", "semantic_reviews.json"), semanticReviews);
  writeJson(path.join(bookDir, "review", "human_reviews.json"), humanReviews);
  writeJson(path.join(bookDir, "reports", "workflow_tasks.json"), tasks);
  writeJson(path.join(bookDir, "reports", "lean_environment.json"), {
    expectedToolchain: config.lean.toolchain,
    expectedMathlibRevision: config.lean.mathlibRevision,
    capturedAt: nowIso(),
  });

  // Rebuild the coverage ledger from the authoritative records, preserving the
  // distinction between the selected scope and the whole book.
  const sectionRows = db.all<Record<string, unknown>>(
    `SELECT s.id, s.number, s.chapter_id, s.selected FROM sections s WHERE s.book_id = ? ORDER BY s.number`,
    bookId,
  );
  const derivationsByTarget = new Map(derivations.map((derivation) => [derivation.targetEquationId, derivation]));
  const kernelStatuses = new Set([
    "kernel_verified",
    "semantic_review_pending",
    "semantic_reviewed",
    "human_approved",
  ]);
  const notFormalizedStatuses = new Set([
    "extracted",
    "not_started",
    "needs_disambiguation",
    "empirical_or_assumed",
    "not_formalizable_from_available_information",
    "blocked",
  ]);
  const countsFor = (selectedEquations: Equation[]) => ({
    total: selectedEquations.length,
    extracted: selectedEquations.length,
    categorized: selectedEquations.filter((equation) => equation.category !== "unknown").length,
    derivationReconstructed: selectedEquations.filter((equation) => Boolean(derivationsByTarget.get(equation.id))).length,
    kernelVerified: selectedEquations.filter((equation) => kernelStatuses.has(equation.formalizationStatus)).length,
    semanticReviewed: selectedEquations.filter((equation) => equation.semanticStatus === "reviewed").length,
    notFormalized: selectedEquations.filter((equation) => notFormalizedStatuses.has(equation.formalizationStatus)).length,
  });
  db.run(`DELETE FROM coverage_ledger WHERE book_id = ?`, bookId);
  const selectedSectionRows = sectionRows.filter((row) => Boolean(row.selected));
  const partial = selectedSectionRows.length !== sectionRows.length;
  for (const section of selectedSectionRows) {
    const sectionEquations = equations.filter((equation) => equation.sectionId === String(section.id));
    const counts = countsFor(sectionEquations);
    db.run(
      `INSERT INTO coverage_ledger(
        id, book_id, chapter_id, selected_section, total_equations, extracted_equations,
        categorized_equations, derivation_reconstructed, kernel_verified, semantic_reviewed,
        not_formalized, partial_coverage, note, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      `${bookId}-coverage-${section.id}`,
      bookId,
      String(section.chapter_id),
      String(section.number),
      counts.total,
      counts.extracted,
      counts.categorized,
      counts.derivationReconstructed,
      counts.kernelVerified,
      counts.semanticReviewed,
      counts.notFormalized,
      "Counts cover named equations extracted from this selected section only.",
      nowIso(),
    );
  }
  const bookCounts = countsFor(equations);
  db.run(
    `INSERT INTO coverage_ledger(
      id, book_id, chapter_id, selected_section, total_equations, extracted_equations,
      categorized_equations, derivation_reconstructed, kernel_verified, semantic_reviewed,
      not_formalized, partial_coverage, note, updated_at
    ) VALUES (?, ?, NULL, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    `${bookId}-coverage-book`,
    bookId,
    bookCounts.total,
    bookCounts.extracted,
    bookCounts.categorized,
    bookCounts.derivationReconstructed,
    bookCounts.kernelVerified,
    bookCounts.semanticReviewed,
    bookCounts.notFormalized,
    partial ? 1 : 0,
    partial
      ? "PARTIAL BOOK COVERAGE: only selected sections were extracted and processed. Unselected sections are not counted."
      : "All numbered sections were selected for extraction.",
    nowIso(),
  );
  const coverage = db.all<Record<string, unknown>>(
    `SELECT * FROM coverage_ledger WHERE book_id = ? ORDER BY selected_section IS NULL, selected_section`,
    bookId,
  );
  writeJson(path.join(bookDir, "reports", "coverage.json"), coverage);

  const summary = {
    schemaVersion: SCHEMA_VERSION,
    bookId,
    generatedAt: nowIso(),
    naturalLanguageStatusCounts: {
      extractedEquations: equations.length,
      reconstructedDerivations: derivations.length,
      kernelVerifiedLeanDeclarations: verification.filter((item) => item.kernelVerified).length,
      semanticReviewedEquations: equations.filter((equation) => equation.semanticStatus === "reviewed").length,
      formalizationStatuses: Object.fromEntries(
        [...new Set(equations.map((equation) => equation.formalizationStatus))].map((status) => [
          status,
          equations.filter((equation) => equation.formalizationStatus === status).length,
        ]),
      ),
    },
    verificationCommands: verification.map((item) => ({
      declarationId: item.declarationId,
      buildCommand: item.buildCommand,
      exitCode: item.exitCode,
      kernelVerified: item.kernelVerified,
      cacheHit: item.cacheHit,
      checkedAt: item.checkedAt,
    })),
    workflowTaskCounts: tasks.reduce<Record<string, number>>((acc, task) => {
      acc[task.status] = (acc[task.status] ?? 0) + 1;
      return acc;
    }, {}),
  };
  writeJson(path.join(bookDir, "reports", "summary.json"), summary);
  fs.writeFileSync(
    path.join(bookDir, "overview.md"),
    buildOverview(book, equations, derivations, tasks, verification, db),
  );
  fs.writeFileSync(
    path.join(bookDir, "reports", "final_report.md"),
    [
      `# Verification report: ${book.title}`,
      "",
      `Run completed for book \`${bookId}\` at ${nowIso()}.`,
      "",
      "## Lean commands actually executed",
      "",
      ...verification.map((item) =>
        `- \`${item.buildCommand.join(" ")}\` → exit code ${item.exitCode ?? "null"}, kernel-verified: ${item.kernelVerified}, cache hit: ${item.cacheHit}`,
      ),
      "",
      "No result here is marked kernel-verified unless the command above exited successfully, " +
        "no proof placeholder was present, the theorem was declared, no non-foundational axioms were used, " +
        "and the recorded Lean/Mathlib versions matched the pinned environment.",
      "",
      "## Toolchain",
      "",
      `- Expected Lean: \`${config.lean.toolchain}\``,
      `- Expected Mathlib: \`${config.lean.mathlibRevision}\``,
      "",
      "## Coverage limitation",
      "",
      partial
        ? "This is a partial-book run. The selection is recorded in the database and overview. " +
          "Do not interpret these counts as whole-book coverage."
        : "All numbered sections of the source were selected.",
      "",
    ].join("\n"),
  );

  const finalize = tasks.find((task) => task.kind === "finalize");
  const finalizeBlocked = Boolean(finalize && finalize.status !== "succeeded" && finalize.status !== "running");
  const failedTasks = tasks.filter((task) =>
    ["failed", "blocked", "cancelled"].includes(task.status),
  );
  const status: RunBookResult["status"] =
    failedTasks.length > 0 || finalizeBlocked ? "completed_with_failures" : "completed";
  db.run(`UPDATE books SET status = ? WHERE id = ?`, status, bookId);
  return {
    counts: summary.workflowTaskCounts,
    status,
  };
}

function syncLeanRoot(db: TextbookDb, config: AppConfig): void {
  const verified = db.all<Record<string, unknown>>(
    `SELECT d.module_name FROM lean_declarations d
     WHERE EXISTS (
       SELECT 1 FROM verification_results v
       WHERE v.declaration_id = d.id AND v.kernel_verified = 1
       ORDER BY v.checked_at DESC LIMIT 1
     ) ORDER BY d.module_name`,
  );
  const names = new Set<string>(["Books.Basic"]);
  for (const row of verified) names.add(String(row.module_name));
  const content = [...names].map((name) => `import ${name}`).join("\n") + "\n";
  const target = path.join(config.leanProjectPath, "Books.lean");
  fs.writeFileSync(target, content);
}

const PipelineState = Annotation.Root({
  bookId: Annotation<string>(),
  stopAfter: Annotation<string | null>(),
});

export async function runBook(
  db: TextbookDb,
  config: AppConfig,
  request: RunBookRequest,
): Promise<RunBookResult> {
  if (!request.input && !request.resumeBookId) {
    throw new Error("runBook requires an input source or a resumeBookId.");
  }

  const prepared = { bookId: request.resumeBookId ?? "" };
  const verifier = new LeanVerifier(db, config);

  const prepareNode = async () => {
    let activeBookId = prepared.bookId;
    if (request.resumeBookId) {
      const book = getBook(db, request.resumeBookId);
      activeBookId = book.id;
      resetRunningTasks(db, activeBookId);
      if (request.retryFailed) retryFailedTasks(db, activeBookId);
      let existingTasks = loadTaskRows(db, activeBookId);
      if (existingTasks.length === 0) {
        // Recover a run interrupted after ingest but before workflow rows were
        // created, if the formalization file provenance is still available.
        const row = db.get<Record<string, unknown>>(
          `SELECT formalizations_path FROM books WHERE id = ?`,
          activeBookId,
        );
        const equations = loadEquations(db, activeBookId);
        if (Number(equations.length) === 0) {
          throw new Error("Cannot resume: no extracted equations exist for this book. Run a fresh ingestion.");
        }
        if (row?.formalizations_path) {
          const specs = db.get<Record<string, unknown>>(
            `SELECT COUNT(*) AS count FROM formalization_specs`,
          );
          if (Number(specs?.count ?? 0) === 0) {
            const file = loadFormalizationFile(String(row.formalizations_path));
            applyFormalizationFile(db, book, equations, file, String(row.formalizations_path));
          }
        }
        createWorkflowTasksForBook(db, config, activeBookId, true);
        existingTasks = loadTaskRows(db, activeBookId);
      }
      if (existingTasks.length === 0) {
        throw new Error("Cannot resume: workflow task records are missing and no formalization specs were available.");
      }
      prepared.bookId = activeBookId;
      return { bookId: activeBookId };
    }

    if (!request.input) throw new Error("Missing source input.");
    const ingest: IngestResult = await ingestBook(db, config, request.input);
    activeBookId = ingest.book.id;
    db.run(`DELETE FROM workflow_tasks WHERE book_id = ?`, activeBookId);
    if (request.input.formalizationsPath) {
      db.run(
        `UPDATE books SET formalizations_path = ? WHERE id = ?`,
        request.input.formalizationsPath,
        activeBookId,
      );
      const file = loadFormalizationFile(request.input.formalizationsPath);
      applyFormalizationFile(db, ingest.book, ingest.equations, file, request.input.formalizationsPath);
    }
    createWorkflowTasksForBook(db, config, activeBookId, false);
    prepared.bookId = activeBookId;
    return { bookId: activeBookId };
  };

  const generateNode = async (state: typeof PipelineState.State) => {
    const bookId = state.bookId || prepared.bookId;
    if (!bookId) throw new Error("No active book during Lean generation.");
    await runPhase(db, config, bookId, "generate_lean", async (task) => {
      const spec = loadTaskSpec(db, bookId, task.targetId);
      if (!spec) throw new TerminalTaskError(`No formalization spec for derivation ${task.targetId}.`);
      const declaration = generateLeanForSpec(db, config, spec);
      return {
        inputHash: generateTaskInputHash(db, bookId, task.targetId)!,
        outputRef: declaration.id,
      };
    });
    return { bookId };
  };

  const compileNode = async (state: typeof PipelineState.State) => {
    const bookId = state.bookId || prepared.bookId;
    if (!bookId) throw new Error("No active book during Lean compilation.");
    await runPhase(db, config, bookId, "compile", async (task) => {
      try {
        const outcome = await compileWithBoundedRepair(
          db,
          config,
          verifier,
          bookId,
          task.targetId,
          { useCache: request.useLeanCache ?? true },
        );
        // A model repair changes the stored specification. Keep the upstream
        // generation task's content hash consistent with the repaired spec so a
        // later resume does not needlessly regenerate and invalidate this chain.
        db.run(
          `UPDATE workflow_tasks SET input_hash = ?, updated_at = ?
           WHERE book_id = ? AND kind = 'generate_lean' AND target_id = ? AND status = 'succeeded'`,
          generateTaskInputHash(db, bookId, task.targetId),
          nowIso(),
          bookId,
          task.targetId,
        );
        return {
          inputHash: compileTaskInputHash(outcome.declaration, config),
          outputRef: outcome.declaration.id,
        };
      } catch (error) {
        throw new TerminalTaskError(error instanceof Error ? error.message : String(error));
      }
    });
    return { bookId };
  };

  const semanticNode = async (state: typeof PipelineState.State) => {
    const bookId = state.bookId || prepared.bookId;
    if (!bookId) throw new Error("No active book during semantic audit.");
    await runPhase(db, config, bookId, "semantic_audit", async (task) => {
      const equationId = targetEquationIdForDerivation(db, task.targetId);
      if (!equationId) throw new Error(`Derivation ${task.targetId} has no target equation.`);
      const audit = await auditSemantics(db, config, equationId);
      const equation = getEquationById(db, equationId);
      const expected = equation?.leanDeclarationId
        ? semanticTaskInputHash(db, config, equation.leanDeclarationId, bookId)
        : null;
      return {
        inputHash: expected ?? sha256(`${task.targetId}|semantic-completed`),
        outputRef: audit.review.id,
      };
    });
    return { bookId };
  };

  const reportNode = async (state: typeof PipelineState.State) => {
    const bookId = state.bookId || prepared.bookId;
    if (!bookId) throw new Error("No active book during report generation.");
    const tasks = loadTaskRows(db, bookId);
    const all = new Map(tasks.map((task) => [task.id, task]));
    const finalize = tasks.find((task) => task.kind === "finalize");
    if (finalize) {
      const depsReady = finalize.dependsOn.every((dep) => all.get(dep)?.status === "succeeded");
      if (depsReady) {
        db.run(
          `UPDATE workflow_tasks SET status = 'succeeded', attempts = attempts + 1,
             input_hash = ?, output_ref = ?, error = NULL, started_at = COALESCE(started_at, ?),
             finished_at = ?, updated_at = ? WHERE id = ?`,
          expectedTaskHash(db, config, bookId, finalize),
          path.join(config.workspacePath, "books", bookId, "reports"),
          nowIso(),
          nowIso(),
          nowIso(),
          finalize.id,
        );
      } else if (finalize.status !== "failed") {
        db.run(
          `UPDATE workflow_tasks SET status = 'blocked', error = ?, finished_at = ?, updated_at = ? WHERE id = ?`,
          "One or more semantic audit tasks did not succeed; reports were written with incomplete results.",
          nowIso(),
          nowIso(),
          finalize.id,
        );
      }
    }
    const result = writeReports(db, config, bookId);
    syncLeanRoot(db, config);
    const failed = result.status !== "completed";
    db.run(`UPDATE books SET status = ? WHERE id = ?`, failed ? "completed_with_failures" : "completed", bookId);
    return { bookId };
  };

  const state = await new StateGraph(PipelineState)
    .addNode("prepare", async () => prepareNode())
    .addNode("generate", generateNode)
    .addNode("compile", compileNode)
    .addNode("semantic", semanticNode)
    .addNode("report", reportNode)
    .addEdge(START, "prepare")
    .addConditionalEdges(
      "prepare",
      (current) => (current.stopAfter === "prepare" ? END : "generate"),
    )
    .addConditionalEdges(
      "generate",
      (current) => (current.stopAfter === "generate" ? END : "compile"),
    )
    .addConditionalEdges(
      "compile",
      (current) => (current.stopAfter === "compile" ? END : "semantic"),
    )
    .addEdge("semantic", "report")
    .addEdge("report", END)
    .compile()
    .invoke({
      bookId: request.resumeBookId ?? "",
      stopAfter: request.pauseAfter ?? null,
    });

  const bookId = state.bookId || prepared.bookId;
  if (!bookId) throw new Error("Workflow completed without an active book.");
  const reportWasRun = state.stopAfter !== "prepare" && state.stopAfter !== "generate" && state.stopAfter !== "compile";
  if (!reportWasRun) {
    db.run(`UPDATE books SET status = ? WHERE id = ?`, `paused_after_${state.stopAfter}`, bookId);
  }
  const storedBookStatus = String(
    db.get<Record<string, unknown>>(`SELECT status FROM books WHERE id = ?`, bookId)?.status ?? "",
  );
  return {
    bookId,
    status: reportWasRun
      ? (storedBookStatus === "completed" ? "completed" : "completed_with_failures")
      : "paused",
    taskCounts: loadTaskRows(db, bookId).reduce<Record<string, number>>((acc, task) => {
      acc[task.status] = (acc[task.status] ?? 0) + 1;
      return acc;
    }, {}),
  };
}
