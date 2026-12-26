import type { AppConfig } from "./config.js";
import type { TextbookDb } from "./db.js";
import type {
  Assumption,
  LeanDeclaration,
  SemanticReview,
  SymbolRecord,
  VerificationResult,
} from "./schemas.js";
import { SCHEMA_VERSION } from "./schemas.js";
import { makeId, nowIso, sha256 } from "./ids.js";
import { stripLeanCommentsAndStrings } from "./verification.js";
import {
  getEquationById,
  getLeanDeclaration,
  SemanticExpectationsSchema,
} from "./lean-codegen.js";
import { ModelClient, parseModelJson, semanticAuditMessages, SEMANTIC_CHECK_KEYS } from "./models.js";
import { z } from "zod";

export const SEMANTIC_RULE_AUDIT_VERSION = "semantic-rule-audit-v2";

export function getLatestVerification(db: TextbookDb, declarationId: string): VerificationResult | undefined {
  const row = db.get<Record<string, unknown>>(
    `SELECT * FROM verification_results WHERE declaration_id = ? ORDER BY checked_at DESC, rowid DESC LIMIT 1`,
    declarationId,
  );
  if (!row) return undefined;
  return {
    schemaVersion: SCHEMA_VERSION,
    id: String(row.id),
    declarationId: String(row.declaration_id),
    filePath: String(row.file_path),
    inputHash: String(row.input_hash),
    exitCode: (row.exit_code as number | null) ?? null,
    output: String(row.output),
    placeholdersFound: JSON.parse(String(row.placeholders_json)) as string[],
    theoremPresent: Boolean(row.theorem_present),
    axioms: JSON.parse(String(row.axioms_json)) as string[],
    customAxioms: JSON.parse(String(row.custom_axioms_json)) as string[],
    expectedLeanVersion: String(row.expected_lean_version),
    actualLeanVersion: (row.actual_lean_version as string | null) ?? null,
    expectedMathlibRevision: String(row.expected_mathlib_revision),
    actualMathlibRevision: (row.actual_mathlib_revision as string | null) ?? null,
    buildCommand: JSON.parse(String(row.build_command_json)) as string[],
    kernelVerified: Boolean(row.kernel_verified),
    cacheHit: Boolean(row.cache_hit),
    failureReason: (row.failure_reason as string | null) ?? null,
    fresh: Boolean(row.fresh),
    checkedAt: String(row.checked_at),
  };
}

export function getLatestSemanticReview(db: TextbookDb, equationId: string): SemanticReview | undefined {
  const row = db.get<Record<string, unknown>>(
    `SELECT * FROM semantic_reviews WHERE equation_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1`,
    equationId,
  );
  if (!row) return undefined;
  return {
    schemaVersion: SCHEMA_VERSION,
    id: String(row.id),
    equationId: String(row.equation_id),
    declarationId: (row.declaration_id as string | null) ?? null,
    reviewMethod: row.review_method as SemanticReview["reviewMethod"],
    reviewerRole: String(row.reviewer_role),
    reviewerProvider: String(row.reviewer_provider),
    reviewerModel: String(row.reviewer_model),
    promptVersion: String(row.prompt_version),
    status: row.status as SemanticReview["status"],
    checks: JSON.parse(String(row.checks_json)) as SemanticReview["checks"],
    findings: JSON.parse(String(row.findings_json)) as string[],
    additionalAssumptions: JSON.parse(String(row.additional_assumptions_json)) as string[],
    recommendation: row.recommendation as SemanticReview["recommendation"],
    sourceSha256: String(row.source_sha256),
    declarationInputHash: (row.declaration_input_hash as string | null) ?? null,
    inputHash: String(row.input_hash),
    createdAt: String(row.created_at),
  };
}

function getAssumptions(db: TextbookDb, equationId: string): Assumption[] {
  const rows = db.all<Record<string, unknown>>(
    `SELECT a.* FROM assumptions a
     JOIN equation_assumptions ea ON ea.assumption_id = a.id
     WHERE ea.equation_id = ? ORDER BY a.id`,
    equationId,
  );
  return rows.map((row) => ({
    schemaVersion: SCHEMA_VERSION,
    id: String(row.id),
    bookId: String(row.book_id),
    chapterId: (row.chapter_id as string | null) ?? null,
    statement: String(row.statement),
    explanation: String(row.explanation),
    sourceLocation: {
      sourceFile: String(row.source_file),
      page: (row.source_page as number | null) ?? null,
      section: (row.source_section as string | null) ?? null,
      equationNumber: (row.equation_number as string | null) ?? null,
      lineStart: (row.line_start as number | null) ?? null,
      lineEnd: (row.line_end as number | null) ?? null,
    },
    explicitInSource: Boolean(row.explicit_in_source),
    kind: row.kind as Assumption["kind"],
    equationIds: JSON.parse(String(row.equation_ids_json)) as string[],
    necessaryForTheorem: Boolean(row.necessary_for_theorem),
    leanRepresentation: (row.lean_representation as string | null) ?? null,
    introducedDuringFormalization: Boolean(row.introduced_during_formalization),
  }));
}

export function getSymbolsForEquation(db: TextbookDb, equationId: string): SymbolRecord[] {
  const rows = db.all<Record<string, unknown>>(
    `SELECT s.* FROM symbols s
     JOIN equation_symbols es ON es.symbol_id = s.id
     WHERE es.equation_id = ? ORDER BY s.id`,
    equationId,
  );
  return rows.map((row) => ({
    schemaVersion: SCHEMA_VERSION,
    id: String(row.id),
    bookId: String(row.book_id),
    chapterId: (row.chapter_id as string | null) ?? null,
    scope: row.scope as SymbolRecord["scope"],
    notation: String(row.notation),
    name: String(row.name),
    description: String(row.description),
    mathType: (row.math_type as string | null) ?? null,
    domain: (row.domain as string | null) ?? null,
    units: (row.units as string | null) ?? null,
    physicalMeaning: (row.physical_meaning as string | null) ?? null,
    objectKind: row.object_kind as SymbolRecord["objectKind"],
    coordinateSystem: (row.coordinate_system as string | null) ?? null,
    sourceLocation: {
      sourceFile: String(row.source_file),
      page: (row.source_page as number | null) ?? null,
      section: (row.source_section as string | null) ?? null,
      equationNumber: (row.equation_number as string | null) ?? null,
      lineStart: (row.line_start as number | null) ?? null,
      lineEnd: (row.line_end as number | null) ?? null,
    },
    restrictions: JSON.parse(String(row.restrictions_json)) as string[],
    relatedEquationIds: JSON.parse(String(row.related_equation_ids_json)) as string[],
  }));
}

function compact(value: string): string {
  return value.replace(/\s+/g, "");
}

function containsLeanToken(haystack: string, token: string): boolean {
  const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^A-Za-z0-9_])${escaped}([^A-Za-z0-9_]|$)`).test(haystack);
}

function statementHeader(declarationCode: string): string {
  const marker = declarationCode.search(/:=/);
  return marker >= 0 ? declarationCode.slice(0, marker) : declarationCode;
}

function bracketPairsFor(open: string): string {
  return open === "(" ? ")" : open === "{" ? "}" : open === "[" ? "]" : "⦄";
}

/**
 * Extracts explicit binder names introduced by a theorem before its type
 * colon. This is intentionally conservative: it is used only to expose
 * hypotheses that are present in Lean code but absent from the recorded
 * source/assumption ledger. It does not attempt to parse arbitrary Lean syntax.
 */
export function theoremBinderNames(declarationCode: string, theoremName: string): string[] {
  const namePattern = new RegExp(`\\btheorem\\s+${theoremName}\\b`);
  const match = namePattern.exec(declarationCode);
  if (!match) return [];
  let index = (match.index ?? 0) + match[0].length;
  const names: string[] = [];
  while (index < declarationCode.length) {
    while (/\s/.test(declarationCode[index] ?? "")) index += 1;
    const char = declarationCode[index];
    if (!char) break;
    if (char === ":") break;
    if (char === "(" || char === "{" || char === "[" || char === "⦃") {
      const close = bracketPairsFor(char);
      let depth = 0;
      const start = index;
      while (index < declarationCode.length) {
        const current = declarationCode[index];
        if (current === char) depth += 1;
        if (current === close) depth -= 1;
        index += 1;
        if (depth === 0) break;
      }
      const group = declarationCode.slice(start + 1, index - 1);
      let groupDepth = 0;
      let colon = -1;
      for (let i = 0; i < group.length; i += 1) {
        const ch = group[i];
        if ("([{⦃".includes(ch ?? "")) groupDepth += 1;
        if (")]}⦄".includes(ch ?? "")) groupDepth -= 1;
        if (ch === ":" && groupDepth === 0) {
          colon = i;
          break;
        }
      }
      if (colon > 0) {
        const lhs = group.slice(0, colon);
        for (const token of lhs.split(/\s+/)) {
          if (/^[A-Za-z_\u00A0-\uFFFF][A-Za-z0-9_'\u00A0-\uFFFF]*$/u.test(token)) names.push(token);
        }
      }
      continue;
    }
    // Unbracketed universe or binder syntax is not part of the parameter
    // checks used by the reviewed fixtures. Skip one token without guessing.
    while (index < declarationCode.length && !/\s/.test(declarationCode[index] ?? "")) index += 1;
  }
  return names;
}

export function representationBinderName(representation: string): string | null {
  // Lean binder names may be Unicode (for example hΩ). Extract the identifier
  // before the first type colon rather than restricting to ASCII.
  const match = /^([^\s:]+)\s*:/.exec(representation.trim());
  return match?.[1] ?? null;
}

function representationBinderNames(assumptions: Assumption[]): string[] {
  const names: string[] = [];
  for (const assumption of assumptions) {
    if (!assumption.leanRepresentation) continue;
    const name = representationBinderName(assumption.leanRepresentation);
    if (name) names.push(name);
  }
  return names;
}

function ruleAudit(input: {
  equationId: string;
  equationNumber: string | null;
  category: string;
  declaration: LeanDeclaration;
  verification: VerificationResult;
  expectations: z.infer<typeof SemanticExpectationsSchema>;
  assumptions: Assumption[];
  symbols: SymbolRecord[];
  sourceText: string;
}): {
  checks: Record<string, boolean | null>;
  findings: string[];
  recommendation: SemanticReview["recommendation"];
  additionalAssumptionIds: string[];
} {
  const { declaration, verification, expectations, assumptions, category } = input;
  const declarationCode = declaration.declarationCode;
  const header = statementHeader(declarationCode);
  const binders = theoremBinderNames(declarationCode, declaration.name);
  const allowedAssumptionBinders = representationBinderNames(assumptions);
  const expectedBinders = [...expectations.expectedParameters, ...allowedAssumptionBinders];
  const extraBinders = binders.filter((name) => !expectedBinders.includes(name));
  const normalizedCode = compact(stripLeanCommentsAndStrings(declaration.fullSource));
  const findings: string[] = [];
  const checks: Record<string, boolean | null> = {};

  const patternsPresent = expectations.expectedPatterns.length > 0 &&
    expectations.expectedPatterns.every((item) => normalizedCode.includes(compact(item.pattern)));
  checks.statement_contains_original_statement = patternsPresent;
  if (!patternsPresent) {
    const missing = expectations.expectedPatterns
      .filter((item) => !normalizedCode.includes(compact(item.pattern)))
      .map((item) => item.description || item.pattern);
    findings.push(
      expectations.expectedPatterns.length === 0
        ? "No source-derived statement requirements were supplied; the rule audit cannot check statement correspondence."
        : `Lean statement is missing required source-derived fragment(s): ${missing.join("; ")}`,
    );
  }

  const missingParameters = expectations.expectedParameters.filter(
    (parameter) => !binders.includes(parameter),
  );
  checks.variables_represented = missingParameters.length === 0 && expectations.expectedParameters.length > 0;
  if (checks.variables_represented === false) {
    findings.push(
      expectations.expectedParameters.length === 0
        ? "No expected parameters were supplied; variable coverage cannot be mechanically confirmed."
        : `Expected source parameters are not explicit Lean binders: ${missingParameters.join(", ")}`,
    );
  }

  const quantifiersPreserved = expectations.expectedParameters.length > 0 &&
    expectations.expectedParameters.every((parameter) => binders.includes(parameter));
  checks.quantifiers_preserved = quantifiersPreserved;
  if (!quantifiersPreserved) {
    findings.push("At least one expected parameter is not visibly universally bound by the theorem header.");
  }

  const necessaryAssumptions = assumptions.filter((assumption) => assumption.necessaryForTheorem);
  const missingRestrictions = necessaryAssumptions.filter((assumption) => {
    if (!assumption.leanRepresentation) return true;
    return !compact(stripLeanCommentsAndStrings(declaration.fullSource)).includes(compact(assumption.leanRepresentation));
  });
  checks.domain_restrictions_preserved = missingRestrictions.length === 0;
  if (missingRestrictions.length > 0) {
    findings.push(
      `Necessary assumption(s) lack a matching Lean representation: ${missingRestrictions
        .map((assumption) => `${assumption.id} (${assumption.statement})`)
        .join("; ")}`,
    );
  }
  checks.necessary_assumptions_present = necessaryAssumptions.every(
    (assumption) =>
      Boolean(assumption.leanRepresentation) &&
      compact(stripLeanCommentsAndStrings(declaration.fullSource)).includes(compact(assumption.leanRepresentation ?? "")),
  );
  if (!checks.necessary_assumptions_present) {
    findings.push("An assumption recorded as necessary is not represented in the Lean theorem.");
  }

  const introducedAssumptions = assumptions.filter((assumption) => assumption.introducedDuringFormalization);
  const undisclosed = introducedAssumptions.filter(
    (assumption) => !assumption.leanRepresentation ||
      !compact(stripLeanCommentsAndStrings(declaration.fullSource)).includes(compact(assumption.leanRepresentation)),
  );
  checks.no_undisclosed_extra_assumptions = undisclosed.length === 0 && extraBinders.length === 0;
  if (undisclosed.length > 0) {
    findings.push(
      `Assumption(s) introduced during formalization are not visible in the Lean statement: ${undisclosed
        .map((assumption) => assumption.id)
        .join(", ")}`,
    );
  }
  if (extraBinders.length > 0) {
    findings.push(
      `Lean theorem introduces binder(s) with no recorded source or assumption ledger entry: ${extraBinders.join(", ")}.`,
    );
  }

  // The mechanical fragment check does not prove general logical equivalence.
  // It establishes that the explicitly reviewed shapes are present. A negative
  // result is decisive; a positive result remains pending independent review.
  checks.conclusion_not_weakened = patternsPresent;
  if (!patternsPresent) findings.push("The source-derived conclusion shape is not visibly present in the Lean declaration.");
  if (expectations.fidelityGaps.length > 0) {
    checks.statement_contains_original_statement = false;
    checks.conclusion_not_weakened = false;
    for (const gap of expectations.fidelityGaps) findings.push(`KNOWN FIDELITY GAP: ${gap}`);
  }

  const approximateCategory = ["approximation", "empirical_relationship", "asymptotic_expression"].includes(category);
  checks.approximation_not_treated_as_exact = !approximateCategory;
  if (approximateCategory) {
    findings.push(
      `Catalog category '${category}' was formalized as an exact theorem. This requires an explicit approximation/error-bound specification and review.`,
    );
  }

  const physicalCategory = category === "physical_model_equation";
  checks.physical_assumption_not_treated_as_theorem = !physicalCategory || expectations.physicalModelAssumption;
  if (physicalCategory && !expectations.physicalModelAssumption) {
    findings.push("A physical model equation was treated as a mathematical theorem without an explicit model-assumption flag.");
  }

  const targetLinked = input.equationNumber !== null
    ? declaration.sourceEquationNumbers.includes(input.equationNumber)
    : declaration.equationId === input.equationId;
  const sourceLinked = targetLinked &&
    verification.kernelVerified &&
    verification.theoremPresent;
  checks.target_matches_referenced_source_expression = sourceLinked && patternsPresent;
  if (!sourceLinked) {
    findings.push(input.equationNumber !== null
      ? "The Lean declaration is not traceably linked to the target equation number in the database."
      : "The Lean declaration is not traceably linked to the target unnumbered equation in the database.");
  }

  const allFalse = Object.values(checks).some((value) => value === false);
  const recommendation: SemanticReview["recommendation"] = allFalse ? "revise" : "approve";
  if (!allFalse) {
    findings.push(
      "Rule-audit checks passed. This is an independent mechanical pre-audit, not a proof of semantic equivalence; " +
      "a model or human semantic review is still required before semantic_reviewed.",
    );
  }
  findings.push(
    `Rule audit input source hash: ${sha256(input.sourceText).slice(0, 16)}…; kernel verification: ${verification.kernelVerified ? "yes" : "no"}.`,
  );
  return {
    checks,
    findings,
    recommendation,
    additionalAssumptionIds: introducedAssumptions.map((assumption) => assumption.id),
  };
}

function storeReview(
  db: TextbookDb,
  review: Omit<SemanticReview, "id" | "createdAt">,
): SemanticReview {
  const record: SemanticReview = {
    ...review,
    id: makeId("semrev"),
    createdAt: nowIso(),
  };
  db.run(
    `INSERT INTO semantic_reviews(
      id, equation_id, declaration_id, review_method, reviewer_role, reviewer_provider,
      reviewer_model, prompt_version, status, checks_json, findings_json,
      additional_assumptions_json, recommendation, source_sha256, declaration_input_hash,
      input_hash, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    record.id,
    record.equationId,
    record.declarationId,
    record.reviewMethod,
    record.reviewerRole,
    record.reviewerProvider,
    record.reviewerModel,
    record.promptVersion,
    record.status,
    JSON.stringify(record.checks),
    JSON.stringify(record.findings),
    JSON.stringify(record.additionalAssumptions),
    record.recommendation,
    record.sourceSha256,
    record.declarationInputHash,
    record.inputHash,
    record.createdAt,
  );
  return record;
}

const ModelSemanticResponseSchema = z.object({
  checks: z.record(z.boolean().nullable()),
  findings: z.array(z.string()).default([]),
  additional_assumptions: z.array(z.string()).default([]),
  recommendation: z.enum(["approve", "revise", "block"]),
});

export interface SemanticAuditResult {
  review: SemanticReview;
  independentReviewPending: boolean;
  kernelVerified: boolean;
}

/**
 * Runs a mechanical pre-audit and, only if the semantic_auditor role is
 * configured with a real model provider, an independent model review. A rule
 * audit can never promote an equation to semantic_reviewed. That requires a
 * separate model/human review explicitly recorded in the database.
 */
export async function auditSemantics(
  db: TextbookDb,
  config: AppConfig,
  equationId: string,
): Promise<SemanticAuditResult> {
  const equation = getEquationById(db, equationId);
  if (!equation) throw new Error(`Equation not found: ${equationId}`);
  if (!equation.leanDeclarationId) {
    throw new Error(`Equation ${equationId} has no Lean declaration to audit.`);
  }
  const declaration = getLeanDeclaration(db, equation.leanDeclarationId);
  if (!declaration) throw new Error(`Lean declaration not found: ${equation.leanDeclarationId}`);
  const verification = getLatestVerification(db, declaration.id);
  if (!verification || !verification.kernelVerified) {
    throw new Error("Semantic audit refused: the latest Lean verification is absent or not kernel-verified.");
  }
  const specRow = db.get<Record<string, unknown>>(
    `SELECT semantic_expectations_json, limitations_json, provenance FROM formalization_specs WHERE equation_id = ?`,
    equationId,
  );
  if (!specRow) throw new Error(`No formalization specification exists for ${equationId}.`);
  const expectations = SemanticExpectationsSchema.parse(
    JSON.parse(String(specRow.semantic_expectations_json)),
  );
  const assumptions = getAssumptions(db, equationId);
  const symbols = getSymbolsForEquation(db, equationId);
  const book = db.get<Record<string, unknown>>(`SELECT source_sha256 FROM books WHERE id = ?`, equation.bookId);
  if (!book) throw new Error(`Book not found: ${equation.bookId}`);
  const sourceSha = String(book.source_sha256);

  const mechanical = ruleAudit({
    equationId,
    equationNumber: equation.source.equationNumber,
    category: equation.category,
    declaration,
    verification,
    expectations,
    assumptions,
    symbols,
    sourceText: equation.raw,
  });
  const mechanicalRecord = storeReview(db, {
    schemaVersion: SCHEMA_VERSION,
    equationId,
    declarationId: declaration.id,
    reviewMethod: "rule_audit",
    reviewerRole: "semantic_auditor",
    reviewerProvider: "textbook-lean",
    reviewerModel: "rule-audit-v1",
    promptVersion: SEMANTIC_RULE_AUDIT_VERSION,
    status: mechanical.recommendation === "approve" ? "passed" : "changes_requested",
    checks: mechanical.checks,
    findings: mechanical.findings,
    additionalAssumptions: mechanical.additionalAssumptionIds,
    recommendation: mechanical.recommendation,
    sourceSha256: sourceSha,
    declarationInputHash: verification.inputHash,
    inputHash: sha256([equationId, sourceSha, verification.inputHash, SEMANTIC_RULE_AUDIT_VERSION].join("|")),
  });

  const client = new ModelClient(db, config);
  let finalReview = mechanicalRecord;
  let independentReviewPending = true;
  if (mechanical.recommendation !== "approve") {
    db.run(
      `UPDATE equations SET semantic_status = 'changes_requested' WHERE id = ?`,
      equationId,
    );
  } else if (client.isConfigured("semantic_auditor")) {
    const auditInput = {
      equationNumber: equation.source.equationNumber,
      sourceLatex: equation.raw,
      sourceContext: equation.surroundingText,
      category: equation.category,
      assumptions: assumptions.map((assumption) => ({
        statement: assumption.statement,
        explicitInSource: assumption.explicitInSource,
        kind: assumption.kind,
        introduced: assumption.introducedDuringFormalization,
      })),
      symbols: symbols.map((symbol) => ({
        notation: symbol.notation,
        name: symbol.name,
        description: symbol.description,
        mathType: symbol.mathType,
        domain: symbol.domain,
      })),
      leanStatement: declaration.declarationCode,
      leanProof: "",
      limitations: JSON.parse(String(specRow.limitations_json)) as string[],
    };
    const completion = await client.complete(
      "semantic_auditor",
      semanticAuditMessages({
        equationNumber: auditInput.equationNumber,
        sourceLatex: auditInput.sourceLatex,
        sourceContext: auditInput.sourceContext,
        category: auditInput.category,
        assumptions: auditInput.assumptions,
        symbols: auditInput.symbols,
        leanStatement: auditInput.leanStatement,
        leanProof: auditInput.leanProof,
        limitations: auditInput.limitations,
      }),
      JSON.stringify(auditInput),
    );
    const parsed = parseModelJson(completion.text, (value) => ModelSemanticResponseSchema.parse(value));
    const checks: Record<string, boolean | null> = {};
    for (const key of SEMANTIC_CHECK_KEYS) {
      checks[key] = parsed.checks[key] ?? null;
    }
    const falseOrNull = Object.values(checks).some((value) => value !== true);
    const modelFindings = [...parsed.findings];
    if (falseOrNull) {
      modelFindings.push("At least one semantic fidelity check was not explicitly true; model review did not approve.");
    }
    finalReview = storeReview(db, {
      schemaVersion: SCHEMA_VERSION,
      equationId,
      declarationId: declaration.id,
      reviewMethod: "model",
      reviewerRole: "semantic_auditor",
      reviewerProvider: completion.provider,
      reviewerModel: completion.model,
      promptVersion: completion.promptVersion,
      status: parsed.recommendation === "approve" && !falseOrNull ? "passed" : parsed.recommendation === "block" ? "blocked" : "changes_requested",
      checks,
      findings: modelFindings,
      additionalAssumptions: parsed.additional_assumptions,
      recommendation: parsed.recommendation,
      sourceSha256: sourceSha,
      declarationInputHash: verification.inputHash,
      inputHash: sha256([equationId, sourceSha, verification.inputHash, completion.inputHash].join("|")),
    });
    independentReviewPending = finalReview.status !== "passed";
  }

  const kernelVerified = verification.kernelVerified;
  if (mechanical.recommendation === "approve") {
    if (finalReview.reviewMethod === "model" && finalReview.status === "passed") {
      db.run(
        `UPDATE equations SET formalization_status = 'semantic_reviewed',
           semantic_status = 'reviewed' WHERE id = ?`,
        equationId,
      );
      independentReviewPending = false;
    } else if (finalReview.reviewMethod === "model") {
      db.run(
        `UPDATE equations SET formalization_status = 'kernel_verified',
           semantic_status = 'changes_requested' WHERE id = ?`,
        equationId,
      );
    } else {
      db.run(
        `UPDATE equations SET formalization_status = 'semantic_review_pending',
           semantic_status = 'review_pending' WHERE id = ?`,
        equationId,
      );
    }
  } else {
    db.run(
      `UPDATE equations SET semantic_status = 'changes_requested' WHERE id = ?`,
      equationId,
    );
  }
  db.event(mechanical.recommendation === "approve" ? "info" : "warn", "semantic_audit",
    `Semantic audit ${finalReview.status} for ${equationId} (${finalReview.reviewMethod})`,
    {
      bookId: equation.bookId,
      targetId: equationId,
      data: {
        mechanicalRecommendation: mechanical.recommendation,
        finalStatus: finalReview.status,
        independentReviewPending,
        kernelVerified,
      },
    });
  return { review: finalReview, independentReviewPending, kernelVerified };
}

export function recordHumanReview(
  db: TextbookDb,
  input: {
    equationId: string;
    reviewer: string;
    decision: "accept" | "reject" | "request_changes" | "edit";
    comment: string;
    scope?: "equation" | "derivation" | "semantic_review" | "symbol" | "assumption";
    derivationId?: string | null;
    previousValue?: string | null;
    newValue?: string | null;
  },
): { id: string } {
  const equation = getEquationById(db, input.equationId);
  if (!equation) throw new Error(`Equation not found: ${input.equationId}`);
  const scope = input.scope ?? "semantic_review";
  const latestVerification = equation.leanDeclarationId
    ? getLatestVerification(db, equation.leanDeclarationId)
    : undefined;
  const latestSemantic = getLatestSemanticReview(db, input.equationId);
  if (input.decision === "accept") {
    if (scope === "semantic_review") {
      if (!latestVerification?.kernelVerified) {
        throw new Error("Human semantic approval refused: Lean kernel verification is absent or failed.");
      }
      if (!latestSemantic || latestSemantic.status !== "passed") {
        throw new Error("Human semantic approval refused: no passing semantic audit record exists.");
      }
    }
  }
  const id = makeId("hrev");
  const createdAt = nowIso();
  db.run(
    `INSERT INTO human_reviews(
      id, equation_id, derivation_id, scope, decision, reviewer, comment, previous_value,
      new_value, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    input.equationId,
    input.derivationId ?? equation.derivationId,
    scope,
    input.decision,
    input.reviewer,
    input.comment,
    input.previousValue ?? null,
    input.newValue ?? null,
    createdAt,
  );
  if (scope === "semantic_review") {
    if (input.decision === "accept") {
      db.run(
        `UPDATE equations SET formalization_status = 'human_approved', semantic_status = 'reviewed' WHERE id = ?`,
        input.equationId,
      );
      db.run(
        `UPDATE derivations SET status = 'verified' WHERE target_equation_id = ?`,
        input.equationId,
      );
    } else if (input.decision === "reject" || input.decision === "request_changes") {
      db.run(
        `UPDATE equations SET semantic_status = 'changes_requested' WHERE id = ?`,
        input.equationId,
      );
      db.run(
        `UPDATE derivations SET status = 'needs_review' WHERE target_equation_id = ?`,
        input.equationId,
      );
    }
  }
  db.event("info", "human_review", `Human review '${input.decision}' recorded for ${input.equationId}`, {
    bookId: equation.bookId,
    targetId: input.equationId,
    data: { reviewer: input.reviewer, scope, comment: input.comment },
  });
  return { id };
}
