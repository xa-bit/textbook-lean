import { z } from "zod";
import type { AppConfig } from "./config.js";
import type { TextbookDb } from "./db.js";
import type { LeanDeclaration, VerificationResult } from "./schemas.js";
import { ModelClient, parseModelJson, proofRepairMessages } from "./models.js";
import {
  generateLeanForSpec,
  getEquationById,
  getLeanDeclaration,
  getSpecRows,
  type SpecRow,
} from "./lean-codegen.js";
import {
  recordProofAttempt,
  stripLeanCommentsAndStrings,
  type LeanVerifier,
} from "./verification.js";
import { sha256 } from "./ids.js";

const ProofRepairResponseSchema = z.object({
  definitionsCode: z.string(),
  declarationCode: z.string(),
});

function compact(value: string): string {
  return value.replace(/\s+/g, "");
}

export function theoremStatement(code: string, theoremName: string): string {
  const match = new RegExp(`theorem\\s+${theoremName}\\b`).exec(code);
  if (!match) return "";
  const start = match.index;
  const proofStart = code.indexOf(":=", start);
  return compact(code.slice(start, proofStart >= 0 ? proofStart : undefined));
}

function latestAttemptNumber(db: TextbookDb, declarationId: string): number {
  const row = db.get<Record<string, unknown>>(
    `SELECT COALESCE(MAX(attempt), 0) AS attempt FROM proof_attempts WHERE declaration_id = ?`,
    declarationId,
  );
  return Number(row?.attempt ?? 0);
}

function declaresName(source: string, name: string): boolean {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(
    `(?:^|\\n)\\s*(?:private\\s+|protected\\s+|noncomputable\\s+)*(?:theorem|lemma|def|abbrev|structure|class|instance|opaque|axiom)\\s+${escaped}\\b`,
  ).test(source);
}

function referencesName(source: string, name: string): boolean {
  const stripped = stripLeanCommentsAndStrings(source);
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^A-Za-z0-9_])${escaped}([^A-Za-z0-9_]|$)`).test(stripped);
}

function specForDerivation(db: TextbookDb, bookId: string, derivationId: string): SpecRow | undefined {
  return getSpecRows(db, bookId).find((spec) => spec.derivationId === derivationId);
}

function updateSpecCode(
  db: TextbookDb,
  spec: SpecRow,
  definitionsCode: string,
  declarationCode: string,
): void {
  const inputHash = sha256([spec.equation.raw, definitionsCode, declarationCode].join("|"));
  db.run(
    `UPDATE formalization_specs SET definitions_code = ?, declaration_code = ?,
       provenance = 'model_generated', prompt_version = ?, input_hash = ?
     WHERE equation_id = ?`,
    definitionsCode,
    declarationCode,
    "proof-repair-v1",
    inputHash,
    spec.equationId,
  );
  db.run(
    `UPDATE derivations SET status = 'needs_review', provenance = 'model_generated',
       prompt_version = ? WHERE target_equation_id = ?`,
    "proof-repair-v1",
    spec.equationId,
  );
  db.event("warn", "proof_code_repaired", `Proof code was replaced using model feedback for ${spec.equationId}`, {
    bookId: spec.equation.bookId,
    targetId: spec.equationId,
    data: { inputHash },
  });
}

export interface CompileTaskOutcome {
  declaration: LeanDeclaration;
  verification: VerificationResult;
  attempts: number;
  inputHash: string;
}

/**
 * Executes the initial Lean verification and a bounded repair loop. The theorem
 * statement and helper definitions are frozen: a repair may change only the
 * proof body. If a model proposes a different statement, the proposal is
 * rejected and the task fails. All compiler feedback comes from the real pinned
 * Lean toolchain.
 */
export async function compileWithBoundedRepair(
  db: TextbookDb,
  config: AppConfig,
  verifier: LeanVerifier,
  bookId: string,
  derivationId: string,
  options: { useCache?: boolean } = {},
): Promise<CompileTaskOutcome> {
  let spec = specForDerivation(db, bookId, derivationId);
  if (!spec) throw new Error(`No formalization specification found for derivation ${derivationId}.`);
  let declaration = getLeanDeclaration(db, `${spec.equationId}-lean`);
  if (!declaration) {
    declaration = generateLeanForSpec(db, config, spec);
  }
  const client = new ModelClient(db, config);
  const maxRepairAttempts = client.isConfigured("proof_repair")
    ? config.lean.maxProofRepairAttempts
    : 0;
  let attempts = 0;
  let lastVerification: VerificationResult | null = null;
  let attemptNumber = latestAttemptNumber(db, declaration.id);
  while (attempts <= maxRepairAttempts) {
    attempts += 1;
    attemptNumber += 1;
    const verification = await verifier.verify(declaration, {
      useCache: options.useCache ?? true,
    });
    lastVerification = verification;
    recordProofAttempt(
      db,
      declaration.id,
      attemptNumber,
      attempts === 1
        ? (spec.provenance === "curated_fixture" ? "curated_fixture" : "initial")
        : "llm_repair",
      verification,
      {
        model: attempts > 1 ? client.roleConfig("proof_repair").model : null,
        promptVersion: attempts > 1 ? "proof-repair-v1" : null,
      },
    );
    if (verification.kernelVerified) {
      db.run(
        `UPDATE derivations SET status = CASE WHEN status = 'needs_review' THEN 'needs_review' ELSE 'formalized' END
         WHERE id = ?`,
        derivationId,
      );
      const steps = db.all<Record<string, unknown>>(
        `SELECT id, lean_helper_names_json FROM derivation_steps WHERE derivation_id = ?`,
        derivationId,
      );
      for (const step of steps) {
        const helpers = JSON.parse(String(step.lean_helper_names_json ?? "[]")) as string[];
        if (helpers.length === 0) continue;
        const proved = helpers.every(
          (helper) =>
            declaresName(declaration!.fullSource, helper) ||
            referencesName(declaration!.fullSource, helper),
        );
        db.run(
          `UPDATE derivation_steps SET verification_status = ? WHERE id = ?`,
          proved ? "proved" : "failed",
          String(step.id),
        );
        if (!proved) {
          db.event("warning", "step_helper_missing", `A derivation step names a Lean helper absent from ${declaration!.moduleName}`, {
            bookId,
            targetId: derivationId,
            data: { stepId: step.id, helpers },
          });
        }
      }
      return {
        declaration,
        verification,
        attempts,
        inputHash: sha256(declaration.fullSource),
      };
    }
    if (attempts > maxRepairAttempts) break;
    if (verification.failureReason?.includes("Toolchain/Mathlib versions") ||
        verification.failureReason?.includes("file on disk differs") ||
        verification.failureReason?.includes("timed out")) {
      break;
    }

    try {
      const completion = await client.complete(
        "proof_repair",
        proofRepairMessages({
          theoremName: spec.theoremName,
          imports: declaration.imports,
          definitionsCode: spec.definitionsCode,
          declarationCode: spec.declarationCode,
          diagnostics: verification.output || verification.failureReason || "No diagnostics",
          sourceEquation: spec.equation.raw,
          sourceContext: spec.equation.surroundingText,
          assumptions: db.all<Record<string, unknown>>(
            `SELECT a.statement FROM assumptions a
             JOIN equation_assumptions ea ON ea.assumption_id = a.id
             WHERE ea.equation_id = ?`,
            spec.equationId,
          ).map((row) => String(row.statement)),
          previousAttempts: attempts,
          maxAttempts: maxRepairAttempts + 1,
        }),
        JSON.stringify({
          declarationCode: spec.declarationCode,
          definitionsCode: spec.definitionsCode,
          diagnostics: verification.output,
          theoremName: spec.theoremName,
        }),
      );
      const parsed = parseModelJson(completion.text, (value) => ProofRepairResponseSchema.parse(value));
      const oldStatement = theoremStatement(spec.declarationCode, spec.theoremName);
      const newStatement = theoremStatement(parsed.declarationCode, spec.theoremName);
      if (!parsed.declarationCode.includes(`theorem ${spec.theoremName}`)) {
        throw new Error("Repair response did not retain the required theorem.");
      }
      if (newStatement !== oldStatement) {
        throw new Error(
          "Repair response changed the theorem statement. textbook-lean rejected it instead of weakening the theorem.",
        );
      }
      if (compact(parsed.definitionsCode) !== compact(spec.definitionsCode)) {
        throw new Error(
          "Repair response changed shared definitions. textbook-lean froze definitions; only the proof may be repaired.",
        );
      }
      spec = {
        ...spec,
        declarationCode: parsed.declarationCode,
        definitionsCode: spec.definitionsCode,
      };
      updateSpecCode(db, spec, spec.definitionsCode, parsed.declarationCode);
      declaration = generateLeanForSpec(db, config, spec);
    } catch (error) {
      throw new Error(
        `Proof repair attempt ${attempts} failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  throw new Error(
    `Lean verification did not succeed for ${spec.theoremName} after ${attempts} bounded attempt(s). ` +
      (lastVerification?.failureReason ?? "No diagnostics."),
  );
}
