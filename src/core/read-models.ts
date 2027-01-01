import type { TextbookDb } from "./db.js";
import type { EquationComparisonContent, NarrativeContent } from "./schemas.js";
import { SCHEMA_VERSION } from "./schemas.js";
import { getEquationById, getLeanDeclaration } from "./lean-codegen.js";
import { getLatestSemanticReview, getLatestVerification } from "./semantic.js";

export function mapBookRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    title: String(row.title),
    sourcePath: String(row.source_path),
    sourceSha256: String(row.source_sha256),
    sourceFormat: String(row.source_format),
    selection: JSON.parse(String(row.selection_json ?? "null")),
    formalizationsPath: (row.formalizations_path as string | null) ?? null,
    status: String(row.status),
    createdAt: String(row.created_at),
  };
}

export function getBookRow(db: TextbookDb, bookId: string) {
  const row = db.get<Record<string, unknown>>(`SELECT * FROM books WHERE id = ?`, bookId);
  return row ? mapBookRow(row) : undefined;
}

export function listBookRows(db: TextbookDb) {
  return db.all<Record<string, unknown>>(`SELECT * FROM books ORDER BY created_at DESC`).map(mapBookRow);
}

export function mapAssumptionRow(row: Record<string, unknown>) {
  return {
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
    kind: String(row.kind),
    equationIds: JSON.parse(String(row.equation_ids_json)) as string[],
    necessaryForTheorem: Boolean(row.necessary_for_theorem),
    leanRepresentation: (row.lean_representation as string | null) ?? null,
    introducedDuringFormalization: Boolean(row.introduced_during_formalization),
  };
}

export function mapSymbolRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    bookId: String(row.book_id),
    chapterId: (row.chapter_id as string | null) ?? null,
    scope: String(row.scope),
    notation: String(row.notation),
    name: String(row.name),
    description: String(row.description),
    mathType: (row.math_type as string | null) ?? null,
    domain: (row.domain as string | null) ?? null,
    units: (row.units as string | null) ?? null,
    physicalMeaning: (row.physical_meaning as string | null) ?? null,
    objectKind: String(row.object_kind),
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
  };
}

export function mapDerivationRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    bookId: String(row.book_id),
    targetEquationId: String(row.target_equation_id),
    title: String(row.title),
    summary: String(row.summary),
    status: String(row.status),
    sourceEquationIds: JSON.parse(String(row.source_equation_ids_json)) as string[],
    dependsOnDerivationIds: JSON.parse(String(row.depends_on_derivation_ids_json)) as string[],
    stepIds: JSON.parse(String(row.step_ids_json)) as string[],
    provenance: String(row.provenance),
    model: (row.model as string | null) ?? null,
    promptVersion: (row.prompt_version as string | null) ?? null,
    inputHash: (row.input_hash as string | null) ?? null,
    unresolvedQuestions: JSON.parse(String(row.unresolved_questions_json)) as string[],
    createdAt: String(row.created_at),
  };
}

export function mapStepRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    derivationId: String(row.derivation_id),
    ordinal: Number(row.ordinal),
    previousExpression: String(row.previous_expression),
    resultExpression: String(row.result_expression),
    operation: String(row.operation),
    explanation: String(row.explanation),
    validity: String(row.validity),
    assumptionIds: JSON.parse(String(row.assumption_ids_json)) as string[],
    definitionsUsed: JSON.parse(String(row.definitions_used_json)) as string[],
    sourceRefs: JSON.parse(String(row.source_refs_json)) as string[],
    leanDeclarationId: (row.lean_declaration_id as string | null) ?? null,
    leanHelperNames: JSON.parse(String(row.lean_helper_names_json ?? "[]")) as string[],
    provenance: String(row.provenance),
    verificationStatus: String(row.verification_status),
  };
}

export function mapVerificationRow(row: Record<string, unknown>) {
  return {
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

export function mapSemanticReviewRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    equationId: String(row.equation_id),
    declarationId: (row.declaration_id as string | null) ?? null,
    reviewMethod: String(row.review_method),
    reviewerRole: String(row.reviewer_role),
    reviewerProvider: String(row.reviewer_provider),
    reviewerModel: String(row.reviewer_model),
    promptVersion: String(row.prompt_version),
    status: String(row.status),
    checks: JSON.parse(String(row.checks_json)) as Record<string, boolean | null>,
    findings: JSON.parse(String(row.findings_json)) as string[],
    additionalAssumptions: JSON.parse(String(row.additional_assumptions_json)) as string[],
    recommendation: String(row.recommendation),
    sourceSha256: String(row.source_sha256),
    declarationInputHash: (row.declaration_input_hash as string | null) ?? null,
    inputHash: String(row.input_hash),
    createdAt: String(row.created_at),
  };
}

export function mapHumanReviewRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    equationId: String(row.equation_id),
    derivationId: (row.derivation_id as string | null) ?? null,
    scope: String(row.scope),
    decision: String(row.decision),
    reviewer: String(row.reviewer),
    comment: String(row.comment),
    previousValue: (row.previous_value as string | null) ?? null,
    newValue: (row.new_value as string | null) ?? null,
    createdAt: String(row.created_at),
  };
}

export function mapTaskRow(row: Record<string, unknown>) {
  return {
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
  };
}

function equationSummary(equation: NonNullable<ReturnType<typeof getEquationById>>) {
  return {
    id: equation.id,
    equationNumber: equation.source.equationNumber,
    section: equation.source.section,
    raw: equation.raw,
    category: equation.category,
    formalizationStatus: equation.formalizationStatus,
    semanticStatus: equation.semanticStatus,
  };
}

export function getAssumptionsForEquation(db: TextbookDb, equationId: string) {
  return db.all<Record<string, unknown>>(
    `SELECT a.*, 1 AS direct_link FROM assumptions a
     JOIN equation_assumptions ea ON ea.assumption_id = a.id
     WHERE ea.equation_id = ? ORDER BY a.id`,
    equationId,
  ).map(mapAssumptionRow);
}

export function getSymbolsForEquation(db: TextbookDb, equationId: string) {
  return db.all<Record<string, unknown>>(
    `SELECT s.* FROM symbols s
     JOIN equation_symbols es ON es.symbol_id = s.id
     WHERE es.equation_id = ? ORDER BY s.id`,
    equationId,
  ).map(mapSymbolRow);
}

export function getDerivationById(db: TextbookDb, derivationId: string) {
  const row = db.get<Record<string, unknown>>(`SELECT * FROM derivations WHERE id = ?`, derivationId);
  if (!row) return undefined;
  const derivation = mapDerivationRow(row);
  const sourceEquations = derivation.sourceEquationIds.flatMap((id) => {
    const eq = getEquationById(db, id);
    if (!eq) return [];
    return [{
      id: eq.id,
      equationNumber: eq.source.equationNumber,
      raw: eq.raw,
      formalizationStatus: eq.formalizationStatus,
      semanticStatus: eq.semanticStatus,
    }];
  });
  const steps = db.all<Record<string, unknown>>(
    `SELECT * FROM derivation_steps WHERE derivation_id = ? ORDER BY ordinal`,
    derivationId,
  ).map(mapStepRow);
  const target = getEquationById(db, derivation.targetEquationId);
  const upstream = derivation.dependsOnDerivationIds
    .map((id) => db.get<Record<string, unknown>>(`SELECT id, title, status, target_equation_id FROM derivations WHERE id = ?`, id))
    .filter(Boolean)
    .map((item) => ({
      id: String(item!.id),
      title: String(item!.title),
      status: String(item!.status),
      targetEquationId: String(item!.target_equation_id),
    }));
  const lean = target?.leanDeclarationId ? getLeanDeclaration(db, target.leanDeclarationId) : undefined;
  return {
    ...derivation,
    steps,
    sourceEquations,
    target: target ? equationSummary(target) : null,
    upstream,
    leanDeclarationId: target?.leanDeclarationId ?? null,
    leanDeclarationName: lean?.name ?? null,
  };
}

export function getLeanDetail(db: TextbookDb, declarationId: string) {
  const declaration = getLeanDeclaration(db, declarationId);
  if (!declaration) return undefined;
  const verification = getLatestVerification(db, declarationId);
  const history = db.all<Record<string, unknown>>(
    `SELECT * FROM verification_results WHERE declaration_id = ? ORDER BY checked_at DESC`,
    declarationId,
  ).map(mapVerificationRow);
  const attempts = db.all<Record<string, unknown>>(
    `SELECT * FROM proof_attempts WHERE declaration_id = ? ORDER BY attempt`,
    declarationId,
  ).map((row) => ({
    id: String(row.id),
    declarationId: String(row.declaration_id),
    attempt: Number(row.attempt),
    strategy: String(row.strategy),
    model: (row.model as string | null) ?? null,
    promptVersion: (row.prompt_version as string | null) ?? null,
    success: Boolean(row.success),
    exitCode: (row.exit_code as number | null) ?? null,
    output: String(row.output),
    errorSummary: (row.error_summary as string | null) ?? null,
    inputHash: String(row.input_hash),
    durationMs: Number(row.duration_ms),
    createdAt: String(row.created_at),
  }));
  const semanticReviews = db.all<Record<string, unknown>>(
    `SELECT * FROM semantic_reviews WHERE declaration_id = ? ORDER BY created_at DESC`,
    declarationId,
  ).map(mapSemanticReviewRow);
  const equation = getEquationById(db, declaration.equationId);
  return {
    declaration,
    latestVerification: verification ?? null,
    verificationHistory: history,
    attempts,
    semanticReviews,
    equation: equation ? equationSummary(equation) : null,
  };
}

export type NarrativeGate = "verified" | "missing_narrative" | "verification_failed" | "not_verified";

export function getEquationNarrative(
  db: TextbookDb,
  equationId: string,
  verification: { kernelVerified: boolean } | null | undefined,
) {
  const row = db.get<Record<string, unknown>>(
    `SELECT * FROM equation_narratives WHERE equation_id = ?`,
    equationId,
  );
  const verified = Boolean(verification?.kernelVerified);
  const reason: NarrativeGate = verified
    ? row ? "verified" : "missing_narrative"
    : verification ? "verification_failed" : "not_verified";
  return {
    visible: Boolean(row) && verified,
    reason,
    provenance: row ? String(row.provenance) : null,
    model: row ? (row.model as string | null) ?? null : null,
    promptVersion: row ? (row.prompt_version as string | null) ?? null : null,
    content: row && verified
      ? JSON.parse(String(row.content_json)) as NarrativeContent
      : null,
  };
}

export type ComparisonGate = "verified" | "missing_comparison" | "verification_failed" | "not_verified";

export function getEquationComparison(
  db: TextbookDb,
  equationId: string,
  verification: { kernelVerified: boolean } | null | undefined,
) {
  const row = db.get<Record<string, unknown>>(
    `SELECT * FROM equation_comparisons WHERE equation_id = ?`,
    equationId,
  );
  const content = row ? JSON.parse(String(row.content_json)) as EquationComparisonContent : null;
  const verified = Boolean(verification?.kernelVerified);
  const reason: ComparisonGate = verified
    ? content ? "verified" : "missing_comparison"
    : verification ? "verification_failed" : "not_verified";
  const source = (locale: "en" | "zh") => {
    if (!content) return null;
    const part = content[locale];
    return {
      description: part.sourceDescription,
      prerequisites: part.sourcePrerequisites,
      correction: part.correction,
    };
  };
  const lean = (locale: "en" | "zh") => {
    if (!content || !verified) return null;
    const part = content[locale];
    return { formula: part.leanFormula, prerequisites: part.leanPrerequisites };
  };
  return {
    source: content ? { en: source("en")!, zh: source("zh")! } : null,
    lean: verified && content ? { en: lean("en")!, zh: lean("zh")! } : null,
    verified,
    reason,
    provenance: row ? String(row.provenance) : null,
  };
}

export interface ChainCandidateEndpoint {
  id: string;
  equationNumber: string | null;
  raw: string;
  lineStart: number | null;
}

export interface ChainCandidateLink {
  id: string;
  method: string;
  origin: string;
  relation: string;
  rationale: string;
  model: string | null;
  promptVersion: string | null;
  referenceText: string;
  evidenceText: string;
  evidenceLineStart: number;
  evidenceLineEnd: number;
  status: string;
  source: ChainCandidateEndpoint;
  target: ChainCandidateEndpoint;
}

export interface ChainCandidatePath {
  id: string;
  edges: ChainCandidateLink[];
}

const CHAIN_CANDIDATE_SELECT = `SELECT c.id, c.method, c.origin, c.relation, c.rationale,
       c.model, c.prompt_version, c.reference_text, c.evidence_text,
       c.evidence_line_start, c.evidence_line_end, c.status,
       s.id AS source_id, s.equation_number AS source_number, s.raw AS source_raw,
       s.line_start AS source_line_start,
       t.id AS target_id, t.equation_number AS target_number, t.raw AS target_raw,
       t.line_start AS target_line_start
FROM derivation_chain_candidates c
JOIN equations s ON s.id = c.source_equation_id
JOIN equations t ON t.id = c.target_equation_id`;

function mapChainCandidateRow(row: Record<string, unknown>): ChainCandidateLink {
  return {
    id: String(row.id),
    method: String(row.method),
    origin: String(row.origin ?? "explicit_reference"),
    relation: String(row.relation ?? "explicit_citation"),
    rationale: String(row.rationale ?? ""),
    model: (row.model as string | null) ?? null,
    promptVersion: (row.prompt_version as string | null) ?? null,
    referenceText: String(row.reference_text),
    evidenceText: String(row.evidence_text),
    evidenceLineStart: Number(row.evidence_line_start),
    evidenceLineEnd: Number(row.evidence_line_end),
    status: String(row.status),
    source: {
      id: String(row.source_id),
      equationNumber: (row.source_number as string | null) ?? null,
      raw: String(row.source_raw),
      lineStart: row.source_line_start === null ? null : Number(row.source_line_start),
    },
    target: {
      id: String(row.target_id),
      equationNumber: (row.target_number as string | null) ?? null,
      raw: String(row.target_raw),
      lineStart: row.target_line_start === null ? null : Number(row.target_line_start),
    },
  };
}

export function loadDerivationChainLinks(db: TextbookDb, bookId: string): ChainCandidateLink[] {
  return db.all<Record<string, unknown>>(
    `${CHAIN_CANDIDATE_SELECT}
     WHERE c.book_id = ?
     ORDER BY c.evidence_line_start, c.evidence_line_end, c.target_equation_id, c.source_equation_id, c.id`,
    bookId,
  ).map(mapChainCandidateRow);
}

export function getDerivationChainCandidatesForEquation(db: TextbookDb, equationId: string) {
  const links = db.all<Record<string, unknown>>(
    `${CHAIN_CANDIDATE_SELECT}
     WHERE c.target_equation_id = ? OR c.source_equation_id = ?
     ORDER BY c.evidence_line_start, c.evidence_line_end, c.target_equation_id, c.source_equation_id, c.id`,
    equationId,
    equationId,
  ).map(mapChainCandidateRow);
  return {
    incoming: links.filter((link) => link.target.id === equationId),
    outgoing: links.filter((link) => link.source.id === equationId),
  };
}

/**
 * Enumerate simple backward paths from a candidate root to the requested
 * equation. These paths merely connect unverified edges; they do not assert a
 * proof or a fully resolved derivation.
 */
export function assembleDerivationChainPaths(
  links: ChainCandidateLink[],
  targetEquationId: string,
  limits: { maxDepth?: number; maxPaths?: number } = {},
): ChainCandidatePath[] {
  const maxDepth = limits.maxDepth ?? 12;
  const maxPaths = limits.maxPaths ?? 40;
  const incomingByTarget = new Map<string, ChainCandidateLink[]>();
  for (const link of links) {
    if (link.status === "rejected") continue;
    const bucket = incomingByTarget.get(link.target.id) ?? [];
    bucket.push(link);
    incomingByTarget.set(link.target.id, bucket);
  }

  const paths: ChainCandidatePath[] = [];
  const visit = (nodeId: string, reversed: ChainCandidateLink[], visited: Set<string>) => {
    if (paths.length >= maxPaths || reversed.length >= maxDepth) return;
    const incoming = incomingByTarget.get(nodeId) ?? [];
    if (incoming.length === 0) {
      if (reversed.length > 0) {
        const edges = reversed.slice().reverse();
        paths.push({ id: edges.map((edge) => edge.id).join(">"), edges });
      }
      return;
    }
    for (const edge of incoming) {
      if (visited.has(edge.source.id)) continue;
      const nextVisited = new Set(visited);
      nextVisited.add(edge.source.id);
      visit(edge.source.id, [...reversed, edge], nextVisited);
    }
  };
  visit(targetEquationId, [], new Set([targetEquationId]));
  paths.sort((a, b) => (
    (a.edges[0]?.source.lineStart ?? Number.MAX_SAFE_INTEGER) - (b.edges[0]?.source.lineStart ?? Number.MAX_SAFE_INTEGER)
    || a.edges.length - b.edges.length
    || a.id.localeCompare(b.id)
  ));
  return paths.slice(0, maxPaths);
}

export function getDerivationChainPaths(db: TextbookDb, bookId: string, targetEquationId: string) {
  return assembleDerivationChainPaths(loadDerivationChainLinks(db, bookId), targetEquationId);
}

/**
 * The minimal premise equations of a derivation closure.
 *
 * `getBaseDerivation.nodes` contains every prerequisite visited transitively
 * (including equations that are themselves derived from other prerequisites).
 * For the "derivation base" display we only want the leaves of that dependency
 * graph: nodes which do not depend on another prerequisite in the same closure.
 * For example, for 4.6 -> {4.1, 4.2} where 4.2 -> 4.1, the base is just 4.1.
 */
export function minimalBaseEquationIds(
  nodes: ReadonlyArray<{ equationId: string; sourceEquationIds: readonly string[] }>,
  targetEquationId: string,
): string[] {
  const prerequisiteIds = new Set(
    nodes.filter((node) => node.equationId !== targetEquationId).map((node) => node.equationId),
  );
  return nodes
    .filter((node) =>
      node.equationId !== targetEquationId
      && !node.sourceEquationIds.some((sourceId) => sourceId !== node.equationId && prerequisiteIds.has(sourceId)),
    )
    .map((node) => node.equationId);
}

export function getBaseDerivation(db: TextbookDb, equationId: string) {
  const nodes: Array<Record<string, unknown>> = [];
  const visited = new Set<string>();
  const visiting = new Set<string>();
  const visit = (id: string, depth: number) => {
    if (visited.has(id) || visiting.has(id)) return;
    visiting.add(id);
    const eq = getEquationById(db, id);
    if (!eq) {
      visiting.delete(id);
      return;
    }
    const row = db.get<Record<string, unknown>>(
      `SELECT * FROM derivations WHERE target_equation_id = ?`,
      id,
    );
    const sourceIds: string[] = row
      ? (JSON.parse(String(row.source_equation_ids_json)) as string[]).filter((item) => item !== id)
      : [];
    for (const sourceId of sourceIds) visit(sourceId, depth + 1);
    visiting.delete(id);
    visited.add(id);
    const assumptions = getAssumptionsForEquation(db, id).map((a) => ({
      id: a.id,
      statement: a.statement,
      kind: a.kind,
      explicitInSource: a.explicitInSource,
      introducedDuringFormalization: a.introducedDuringFormalization,
      necessaryForTheorem: a.necessaryForTheorem,
      leanRepresentation: a.leanRepresentation,
    }));
    let kernelVerified: boolean | null = null;
    let theoremName: string | null = null;
    if (eq.leanDeclarationId) {
      const last = db.get<Record<string, unknown>>(
        `SELECT kernel_verified FROM verification_results WHERE declaration_id = ? ORDER BY checked_at DESC LIMIT 1`,
        eq.leanDeclarationId,
      );
      if (last) kernelVerified = Boolean(last.kernel_verified);
      const declaration = db.get<Record<string, unknown>>(
        `SELECT name FROM lean_declarations WHERE id = ?`,
        eq.leanDeclarationId,
      );
      if (declaration) theoremName = String(declaration.name);
    }
    const steps = row
      ? db.all<Record<string, unknown>>(
        `SELECT * FROM derivation_steps WHERE derivation_id = ? ORDER BY ordinal`,
        String(row.id),
      ).map(mapStepRow).map((step) => ({
        ordinal: step.ordinal,
        operation: step.operation,
        explanation: step.explanation,
        validity: step.validity,
        previousExpression: step.previousExpression,
        resultExpression: step.resultExpression,
      }))
      : [];
    nodes.push({
      equationId: id,
      equationNumber: eq.source.equationNumber,
      raw: eq.raw,
      derivationId: row ? String(row.id) : null,
      derivationTitle: row ? String(row.title) : null,
      derivationSummary: row ? String(row.summary) : null,
      theoremName,
      formalizationStatus: eq.formalizationStatus,
      semanticStatus: eq.semanticStatus,
      kernelVerified,
      isBase: sourceIds.length === 0 && assumptions.length === 0 && steps.length <= 1,
      depth,
      assumptions,
      sourceEquationIds: sourceIds,
      sourceEquationNumbers: sourceIds
        .map((sourceId) => getEquationById(db, sourceId)?.source.equationNumber ?? null)
        .filter((value): value is string => Boolean(value)),
      steps,
    });
  };
  visit(equationId, 0);
  const verified = nodes.filter((node) => node.kernelVerified === true).length;
  return {
    nodes,
    total: nodes.length,
    kernelVerifiedCount: verified,
    complete: nodes.length > 0 && nodes.every((node) => node.kernelVerified === true),
    minimalBaseIds: minimalBaseEquationIds(
      nodes as Array<{ equationId: string; sourceEquationIds: string[] }>,
      equationId,
    ),
    roots: nodes
      .filter((node) => node.isBase === true)
      .map((node) => ({ equationId: node.equationId, equationNumber: node.equationNumber })),
  };
}

export function getEquationDetail(db: TextbookDb, equationId: string) {
  const equation = getEquationById(db, equationId);
  if (!equation) return undefined;
  const book = getBookRow(db, equation.bookId);
  const symbols = getSymbolsForEquation(db, equationId);
  const assumptions = getAssumptionsForEquation(db, equationId);
  const derivation = equation.derivationId ? getDerivationById(db, equation.derivationId) : undefined;
  const lean = equation.leanDeclarationId ? getLeanDetail(db, equation.leanDeclarationId) : undefined;
  const narrative = getEquationNarrative(db, equationId, lean?.latestVerification);
  const comparison = getEquationComparison(db, equationId, lean?.latestVerification);
  const related = equation.relatedEquationIds
    .map((id) => getEquationById(db, id))
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
    .map(equationSummary);
  const specRow = db.get<Record<string, unknown>>(
    `SELECT semantic_expectations_json, limitations_json, provenance, theorem_name, prompt_version
     FROM formalization_specs WHERE equation_id = ?`,
    equationId,
  );
  const semanticReviews = db.all<Record<string, unknown>>(
    `SELECT * FROM semantic_reviews WHERE equation_id = ? ORDER BY created_at DESC, CASE WHEN review_method = 'rule_audit' THEN 1 ELSE 0 END, id DESC`,
    equationId,
  ).map(mapSemanticReviewRow);
  const humanReviews = db.all<Record<string, unknown>>(
    `SELECT * FROM human_reviews WHERE equation_id = ? ORDER BY created_at DESC`,
    equationId,
  ).map(mapHumanReviewRow);
  const verificationHistory = equation.leanDeclarationId
    ? db.all<Record<string, unknown>>(
      `SELECT * FROM verification_results WHERE declaration_id = ? ORDER BY checked_at DESC`,
      equation.leanDeclarationId,
    ).map(mapVerificationRow)
    : [];
  const tasks = db.all<Record<string, unknown>>(
    `SELECT * FROM workflow_tasks WHERE book_id = ? AND (
       target_id = ? OR target_id = ? OR target_id = ?
     ) ORDER BY id`,
    equation.bookId,
    equation.derivationId ?? "",
    equation.derivationId ?? "",
    equation.id,
  ).map(mapTaskRow);
  const section = equation.sectionId
    ? db.get<Record<string, unknown>>(
      `SELECT id, number, title, line_start, line_end, selected FROM sections WHERE id = ?`,
      equation.sectionId,
    )
    : undefined;
  const chapter = db.get<Record<string, unknown>>(
    `SELECT id, number, title, ordinal FROM chapters WHERE id = ?`,
    equation.chapterId,
  );
  const derivationGraph = derivation
    ? [
      ...(derivation.upstream ?? []).map((item) => ({ ...item, relation: "depends_on" })),
      {
        id: derivation.id,
        title: derivation.title,
        status: derivation.status,
        targetEquationId: derivation.targetEquationId,
        relation: "self",
      },
    ]
    : [];
  return {
    equation,
    book,
    chapter: chapter ? {
      id: String(chapter.id),
      number: String(chapter.number),
      title: String(chapter.title),
      ordinal: Number(chapter.ordinal),
    } : null,
    section: section ? {
      id: String(section.id),
      number: String(section.number),
      title: String(section.title),
      selected: Boolean(section.selected),
      lineStart: Number(section.line_start),
      lineEnd: Number(section.line_end),
    } : null,
    symbols,
    assumptions,
    derivation: derivation ?? null,
    derivationGraph,
    derivationChainCandidates: getDerivationChainCandidatesForEquation(db, equationId),
    derivationChainPaths: getDerivationChainPaths(db, equation.bookId, equationId),
    baseDerivation: getBaseDerivation(db, equationId),
    lean: lean ?? null,
    narrative,
    comparison,
    verificationHistory,
    semanticReviews,
    humanReviews,
    tasks,
    relatedEquations: related,
    formalizationSpec: specRow ? {
      theoremName: String(specRow.theorem_name),
      provenance: String(specRow.provenance),
      promptVersion: (specRow.prompt_version as string | null) ?? null,
      expectations: JSON.parse(String(specRow.semantic_expectations_json)),
      limitations: JSON.parse(String(specRow.limitations_json)) as string[],
    } : null,
  };
}

export function listEquations(
  db: TextbookDb,
  filters: {
    bookId?: string;
    chapterId?: string;
    sectionId?: string;
    query?: string;
    category?: string;
    leanStatus?: string;
    semanticStatus?: string;
    limit?: number;
    offset?: number;
  },
) {
  const where: string[] = [];
  const params: unknown[] = [];
  if (filters.bookId) {
    where.push("book_id = ?");
    params.push(filters.bookId);
  }
  if (filters.chapterId) {
    where.push("chapter_id = ?");
    params.push(filters.chapterId);
  }
  if (filters.sectionId) {
    where.push("section_id = ?");
    params.push(filters.sectionId);
  }
  if (filters.category) {
    where.push("category = ?");
    params.push(filters.category);
  }
  if (filters.leanStatus) {
    where.push("formalization_status = ?");
    params.push(filters.leanStatus);
  }
  if (filters.semanticStatus) {
    where.push("semantic_status = ?");
    params.push(filters.semanticStatus);
  }
  if (filters.query) {
    where.push("(raw LIKE ? OR normalized LIKE ? OR surrounding_text LIKE ? OR equation_number LIKE ?)");
    const needle = `%${filters.query}%`;
    params.push(needle, needle, needle, needle);
  }
  const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const limit = Math.min(500, Math.max(1, filters.limit ?? 200));
  const offset = Math.max(0, filters.offset ?? 0);
  const total = db.get<Record<string, unknown>>(
    `SELECT COUNT(*) AS count FROM equations ${clause}`,
    ...params,
  );
  const rows = db.all<Record<string, unknown>>(
    `SELECT id FROM equations ${clause} ORDER BY book_id, chapter_id, line_start, id LIMIT ? OFFSET ?`,
    ...params,
    limit,
    offset,
  );
  const items = rows
    .map((row) => getEquationById(db, String(row.id)))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));
  return {
    total: Number(total?.count ?? 0),
    limit,
    offset,
    items,
  };
}

export function listAssumptions(
  db: TextbookDb,
  filters: {
    bookId?: string;
    equationId?: string;
    kind?: string;
    explicit?: string;
    introduced?: string;
    necessary?: string;
    query?: string;
  },
) {
  const where: string[] = [];
  const params: unknown[] = [];
  if (filters.bookId) {
    where.push("a.book_id = ?");
    params.push(filters.bookId);
  }
  if (filters.equationId) {
    where.push("EXISTS (SELECT 1 FROM equation_assumptions ea WHERE ea.assumption_id = a.id AND ea.equation_id = ?)");
    params.push(filters.equationId);
  }
  if (filters.kind) {
    where.push("a.kind = ?");
    params.push(filters.kind);
  }
  if (filters.explicit === "true" || filters.explicit === "false") {
    where.push("a.explicit_in_source = ?");
    params.push(filters.explicit === "true" ? 1 : 0);
  }
  if (filters.introduced === "true" || filters.introduced === "false") {
    where.push("a.introduced_during_formalization = ?");
    params.push(filters.introduced === "true" ? 1 : 0);
  }
  if (filters.necessary === "true" || filters.necessary === "false") {
    where.push("a.necessary_for_theorem = ?");
    params.push(filters.necessary === "true" ? 1 : 0);
  }
  if (filters.query) {
    where.push("(a.statement LIKE ? OR a.explanation LIKE ?)");
    const needle = `%${filters.query}%`;
    params.push(needle, needle);
  }
  const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const rows = db.all<Record<string, unknown>>(
    `SELECT a.* FROM assumptions a ${clause} ORDER BY a.id`,
    ...params,
  );
  return rows.map((row) => {
    const assumption = mapAssumptionRow(row);
    const equations = assumption.equationIds
      .map((id) => getEquationById(db, id))
      .filter((item): item is NonNullable<typeof item> => Boolean(item))
      .map(equationSummary);
    return { ...assumption, equations };
  });
}

export function listSymbols(
  db: TextbookDb,
  filters: { bookId?: string; equationId?: string; query?: string },
) {
  const where: string[] = [];
  const params: unknown[] = [];
  if (filters.bookId) {
    where.push("s.book_id = ?");
    params.push(filters.bookId);
  }
  if (filters.equationId) {
    where.push("EXISTS (SELECT 1 FROM equation_symbols es WHERE es.symbol_id = s.id AND es.equation_id = ?)");
    params.push(filters.equationId);
  }
  if (filters.query) {
    where.push("(s.notation LIKE ? OR s.name LIKE ? OR s.description LIKE ?)");
    const needle = `%${filters.query}%`;
    params.push(needle, needle, needle);
  }
  const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const rows = db.all<Record<string, unknown>>(`SELECT s.* FROM symbols s ${clause} ORDER BY s.id`, ...params);
  return rows.map((row) => {
    const symbol = mapSymbolRow(row);
    const equations = symbol.relatedEquationIds
      .map((id) => getEquationById(db, id))
      .filter((item): item is NonNullable<typeof item> => Boolean(item))
      .map(equationSummary);
    return { ...symbol, equations };
  });
}

export function getDashboard(db: TextbookDb) {
  const books = listBookRows(db);
  const equations = db.all<Record<string, unknown>>(`SELECT id FROM equations`).map((row) => getEquationById(db, String(row.id)))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));
  const derivations = db.all<Record<string, unknown>>(`SELECT * FROM derivations`).map(mapDerivationRow);
  let leanVerifiedTheorems = 0;
  for (const equation of equations) {
    if (!equation.leanDeclarationId) continue;
    const verification = getLatestVerification(db, equation.leanDeclarationId);
    if (verification?.kernelVerified) leanVerifiedTheorems += 1;
  }
  const semanticReviewed = equations.filter((equation) => equation.semanticStatus === "reviewed").length;
  const semanticPending = equations.filter((equation) => equation.semanticStatus === "review_pending").length;
  const semanticChangesRequested = equations.filter((equation) => equation.semanticStatus === "changes_requested").length;
  const failedVerification = equations.filter((equation) => equation.formalizationStatus === "verification_failed").length;
  const taskRows = db.all<Record<string, unknown>>(`SELECT status, COUNT(*) AS count FROM workflow_tasks GROUP BY status`);
  const taskCounts = Object.fromEntries(taskRows.map((row) => [String(row.status), Number(row.count)]));
  const bookCards = books.map((book) => {
    const bookEquations = equations.filter((equation) => equation.bookId === book.id);
    const bookDerivations = derivations.filter((derivation) => derivation.bookId === book.id);
    let verified = 0;
    for (const equation of bookEquations) {
      if (!equation.leanDeclarationId) continue;
      if (getLatestVerification(db, equation.leanDeclarationId)?.kernelVerified) verified += 1;
    }
    const sections = db.get<Record<string, unknown>>(
      `SELECT COUNT(*) AS count FROM sections WHERE book_id = ?`,
      book.id,
    );
    const selectedSections = db.get<Record<string, unknown>>(
      `SELECT COUNT(*) AS count FROM sections WHERE book_id = ? AND selected = 1`,
      book.id,
    );
    const tasks = db.all<Record<string, unknown>>(
      `SELECT status, COUNT(*) AS count FROM workflow_tasks WHERE book_id = ? GROUP BY status`,
      book.id,
    );
    return {
      ...book,
      counts: {
        sectionCount: Number(sections?.count ?? 0),
        selectedSectionCount: Number(selectedSections?.count ?? 0),
        equations: bookEquations.length,
        derivations: bookDerivations.length,
        leanVerifiedTheorems: verified,
        semanticReviewed: bookEquations.filter((equation) => equation.semanticStatus === "reviewed").length,
        semanticPending: bookEquations.filter((equation) => equation.semanticStatus === "review_pending").length,
        semanticChangesRequested: bookEquations.filter((equation) => equation.semanticStatus === "changes_requested").length,
        verificationFailed: bookEquations.filter((equation) => equation.formalizationStatus === "verification_failed").length,
      },
      taskCounts: Object.fromEntries(tasks.map((row) => [String(row.status), Number(row.count)])),
    };
  });
  const chapterRows = db.all<Record<string, unknown>>(
    `SELECT c.id, c.book_id, c.number, c.title, c.ordinal,
       (SELECT COUNT(*) FROM sections s WHERE s.chapter_id = c.id AND s.selected = 1) AS selected_sections,
       (SELECT COUNT(*) FROM equations e WHERE e.chapter_id = c.id) AS equations
     FROM chapters c ORDER BY c.book_id, c.ordinal`,
  ).map((row) => {
    const chapterEquations = equations.filter((equation) => equation.chapterId === String(row.id));
    return {
      id: String(row.id),
      bookId: String(row.book_id),
      number: String(row.number),
      title: String(row.title),
      ordinal: Number(row.ordinal),
      selectedSections: Number(row.selected_sections),
      equations: Number(row.equations),
      kernelVerified: chapterEquations.filter((equation) => {
        if (!equation.leanDeclarationId) return false;
        return Boolean(getLatestVerification(db, equation.leanDeclarationId)?.kernelVerified);
      }).length,
      derivations: derivations.filter((derivation) => {
        const target = equations.find((equation) => equation.id === derivation.targetEquationId);
        return target?.chapterId === String(row.id);
      }).length,
    };
  });
  const chapterCount = db.get<Record<string, unknown>>(`SELECT COUNT(*) AS count FROM chapters`);
  return {
    totals: {
      books: books.length,
      chapters: Number(chapterCount?.count ?? 0),
      extractedEquations: equations.length,
      reconstructedDerivations: derivations.length,
      leanVerifiedTheorems,
      semanticReviewedResults: semanticReviewed,
      semanticReviewPending: semanticPending,
      semanticChangesRequested,
      failedVerification,
      workflowTaskCounts: taskCounts,
    },
    books: bookCards,
    chapters: chapterRows,
    generatedAt: new Date().toISOString(),
  };
}

export function getBookDetail(db: TextbookDb, bookId: string) {
  const book = getBookRow(db, bookId);
  if (!book) return undefined;
  const chapters = db.all<Record<string, unknown>>(
    `SELECT * FROM chapters WHERE book_id = ? ORDER BY ordinal`,
    bookId,
  ).map((row) => ({
    id: String(row.id),
    bookId: String(row.book_id),
    number: String(row.number),
    title: String(row.title),
    ordinal: Number(row.ordinal),
  }));
  const sectionEquationCounts = new Map<string, number>(
    db.all<Record<string, unknown>>(
      `SELECT section_id, COUNT(*) AS count FROM equations WHERE book_id = ? GROUP BY section_id`,
      bookId,
    ).map((row) => [String(row.section_id), Number(row.count)]),
  );
  const sections = db.all<Record<string, unknown>>(
    `SELECT * FROM sections WHERE book_id = ? ORDER BY line_start`,
    bookId,
  ).map((row) => ({
    id: String(row.id),
    bookId: String(row.book_id),
    chapterId: String(row.chapter_id),
    number: String(row.number),
    title: String(row.title),
    lineStart: Number(row.line_start),
    lineEnd: Number(row.line_end),
    selected: Boolean(row.selected),
    equationCount: sectionEquationCounts.get(String(row.id)) ?? 0,
  }));
  const coverage = db.all<Record<string, unknown>>(
    `SELECT * FROM coverage_ledger WHERE book_id = ? ORDER BY selected_section IS NULL, selected_section`,
    bookId,
  ).map((row) => ({
    id: String(row.id),
    bookId: String(row.book_id),
    chapterId: (row.chapter_id as string | null) ?? null,
    selectedSection: (row.selected_section as string | null) ?? null,
    totalEquations: Number(row.total_equations),
    extractedEquations: Number(row.extracted_equations),
    categorizedEquations: Number(row.categorized_equations),
    derivationReconstructed: Number(row.derivation_reconstructed),
    kernelVerified: Number(row.kernel_verified),
    semanticReviewed: Number(row.semantic_reviewed),
    notFormalized: Number(row.not_formalized),
    partialCoverage: Boolean(row.partial_coverage),
    note: String(row.note),
    updatedAt: String(row.updated_at),
  }));
  const tasks = db.all<Record<string, unknown>>(
    `SELECT * FROM workflow_tasks WHERE book_id = ? ORDER BY id`,
    bookId,
  ).map(mapTaskRow);
  const chapterStats = new Map<string, {
    sections: number;
    totalEquations: number;
    kernelVerified: number;
    semanticReviewed: number;
    notFormalized: number;
  }>();
  for (const chapter of chapters) {
    const chapterCoverage = coverage.filter((row) => row.chapterId === chapter.id && row.selectedSection !== null);
    chapterStats.set(chapter.id, {
      sections: sections.filter((section) => section.chapterId === chapter.id).length,
      totalEquations: chapterCoverage.reduce((sum, row) => sum + row.totalEquations, 0),
      kernelVerified: chapterCoverage.reduce((sum, row) => sum + row.kernelVerified, 0),
      semanticReviewed: chapterCoverage.reduce((sum, row) => sum + row.semanticReviewed, 0),
      notFormalized: chapterCoverage.reduce((sum, row) => sum + row.notFormalized, 0),
    });
  }
  const sectionsByChapter = chapters.map((chapter) => ({
    ...chapter,
    stats: chapterStats.get(chapter.id)!,
    sections: sections.filter((section) => section.chapterId === chapter.id),
  }));
  const events = db.all<Record<string, unknown>>(
    `SELECT * FROM events WHERE book_id = ? ORDER BY id DESC LIMIT 100`,
    bookId,
  ).map((row) => ({
    id: Number(row.id),
    at: String(row.at),
    level: String(row.level),
    kind: String(row.kind),
    targetId: (row.target_id as string | null) ?? null,
    message: String(row.message),
  }));
  return {
    ...book,
    chapters: sectionsByChapter,
    sections,
    coverage,
    tasks,
    events,
  };
}

export function getCoverage(db: TextbookDb, bookId?: string) {
  return db.all<Record<string, unknown>>(
    bookId
      ? `SELECT * FROM coverage_ledger WHERE book_id = ? ORDER BY selected_section IS NULL, selected_section`
      : `SELECT * FROM coverage_ledger ORDER BY book_id, selected_section IS NULL, selected_section`,
    ...(bookId ? [bookId] : []),
  ).map((row) => ({
    id: String(row.id),
    bookId: String(row.book_id),
    chapterId: (row.chapter_id as string | null) ?? null,
    selectedSection: (row.selected_section as string | null) ?? null,
    totalEquations: Number(row.total_equations),
    extractedEquations: Number(row.extracted_equations),
    categorizedEquations: Number(row.categorized_equations),
    derivationReconstructed: Number(row.derivation_reconstructed),
    kernelVerified: Number(row.kernel_verified),
    semanticReviewed: Number(row.semantic_reviewed),
    notFormalized: Number(row.not_formalized),
    partialCoverage: Boolean(row.partial_coverage),
    note: String(row.note),
    updatedAt: String(row.updated_at),
  }));
}
