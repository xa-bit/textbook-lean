import fs from "node:fs";
import { z } from "zod";
import type { AppConfig } from "./config.js";
import type { TextbookDb } from "./db.js";
import type {
  Assumption,
  Book,
  DerivationStep,
  Equation,
  EquationCategory,
  SymbolRecord,
} from "./schemas.js";
import { EquationComparisonContentSchema, NarrativeContentSchema, SCHEMA_VERSION } from "./schemas.js";
import { nowIso, portableId, sha256 } from "./ids.js";

const Provenance = z.enum(["explicit", "reconstructed", "inferred", "ambiguous"]);
const StepVerification = z.enum(["not_started", "proved", "failed", "not_applicable"]);

const SymbolFixtureSchema = z.object({
  key: z.string().regex(/^[A-Za-z0-9_]+$/),
  notation: z.string().min(1),
  name: z.string().min(1),
  description: z.string().default(""),
  mathType: z.string().nullable().default(null),
  domain: z.string().nullable().default(null),
  units: z.string().nullable().default(null),
  physicalMeaning: z.string().nullable().default(null),
  objectKind: z.enum([
    "scalar", "vector", "matrix", "tensor", "function", "operator", "set", "other", "unknown",
  ]).default("unknown"),
  coordinateSystem: z.string().nullable().default(null),
  sourceEquationNumber: z.string().nullable().default(null),
  restrictions: z.array(z.string()).default([]),
});

const AssumptionFixtureSchema = z.object({
  key: z.string().regex(/^[A-Za-z0-9_]+$/),
  statement: z.string().min(1),
  explanation: z.string().default(""),
  explicitInSource: z.boolean(),
  kind: z.enum(["mathematical", "physical", "empirical", "computational", "definitional", "approximation", "discretization", "source-premise", "first-principle"]),
  necessaryForTheorem: z.boolean().default(true),
  leanRepresentation: z.string().nullable().default(null),
  introducedDuringFormalization: z.boolean().default(false),
  sourceEquationNumber: z.string().nullable().default(null),
  equations: z.array(z.string()).default([]),
});

const DerivationStepFixtureSchema = z.object({
  previousExpression: z.string(),
  resultExpression: z.string().min(1),
  operation: z.string().min(1),
  explanation: z.string().default(""),
  validity: z.string().default(""),
  assumptionKeys: z.array(z.string()).default([]),
  definitionsUsed: z.array(z.string()).default([]),
  sourceRefs: z.array(z.string()).default([]),
  leanHelperNames: z.array(z.string()).default([]),
  provenance: Provenance,
  verificationStatus: StepVerification.default("not_started"),
});

const LeanFixtureSchema = z.object({
  theoremName: z.string().regex(/^[A-Za-z_][A-Za-z0-9_]*$/),
  imports: z.array(z.string()).default([]),
  definitionsCode: z.string().default(""),
  declarationCode: z.string().min(1),
  additionalAssumptionKeys: z.array(z.string()).default([]),
});

const SemanticFixtureSchema = z.object({
  expectedParameters: z.array(z.string()).default([]),
  expectedPatterns: z.array(z.object({
    pattern: z.string().min(1),
    description: z.string().default(""),
  })).default([]),
  quantifierMode: z.enum(["universal_over_parameters"]).default("universal_over_parameters"),
  requiresExactNotApproximate: z.boolean().default(true),
  physicalModelAssumption: z.boolean().default(false),
  limitations: z.array(z.string()).default([]),
  fidelityGaps: z.array(z.string()).default([]),
});

const FormalizationFixtureSchema = z.object({
  equationNumber: z.string().min(1).optional(),
  equationId: z.string().min(1).optional(),
  title: z.string().min(1),
  summary: z.string().default(""),
  category: z.enum([
    "definition", "algebraic_identity", "mathematical_theorem", "lemma_or_proposition",
    "mathematical_derivation", "differential_or_integral_equation",
    "boundary_or_initial_condition", "physical_model_equation", "empirical_relationship",
    "approximation", "asymptotic_expression", "numerical_method",
    "numerical_or_experimental_result", "unknown",
  ]),
  sourceEquationNumbers: z.array(z.string()).default([]),
  dependsOn: z.array(z.string()).default([]),
  symbols: z.array(SymbolFixtureSchema).default([]),
  assumptions: z.array(AssumptionFixtureSchema).default([]),
  derivation: z.object({
    summary: z.string().default(""),
    steps: z.array(DerivationStepFixtureSchema).min(1),
    unresolvedQuestions: z.array(z.string()).default([]),
    unresolved: z.boolean().default(false),
  }),
  lean: LeanFixtureSchema,
  semantic: SemanticFixtureSchema,
  narrative: NarrativeContentSchema.optional(),
  comparison: EquationComparisonContentSchema.optional(),
  provisional: z.boolean().default(false),
}).superRefine((fixture, ctx) => {
  if (!fixture.equationNumber && !fixture.equationId) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "A formalization fixture needs equationNumber or equationId." });
  }
  if (fixture.equationNumber && fixture.equationId) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Use either equationNumber or equationId, not both." });
  }
});

const EquationAnnotationSchema = z.object({
  equationNumber: z.string().min(1),
  category: z.enum([
    "definition", "algebraic_identity", "mathematical_theorem", "lemma_or_proposition",
    "mathematical_derivation", "differential_or_integral_equation",
    "boundary_or_initial_condition", "physical_model_equation", "empirical_relationship",
    "approximation", "asymptotic_expression", "numerical_method",
    "numerical_or_experimental_result", "unknown",
  ]),
  formalizationStatus: z.enum([
    "needs_disambiguation", "not_formalizable_from_available_information",
    "empirical_or_assumed", "blocked", "extracted",
  ]),
  reason: z.string().min(1),
  symbols: z.array(SymbolFixtureSchema).default([]),
  assumptions: z.array(AssumptionFixtureSchema).default([]),
});

export const FormalizationFileSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION).default(SCHEMA_VERSION),
  title: z.string().optional(),
  notes: z.string().default(""),
  formalizations: z.array(FormalizationFixtureSchema).default([]),
  annotations: z.array(EquationAnnotationSchema).default([]),
});

export type FormalizationFile = z.infer<typeof FormalizationFileSchema>;
export type FormalizationFixture = z.infer<typeof FormalizationFixtureSchema>;
export type EquationAnnotation = z.infer<typeof EquationAnnotationSchema>;

export function loadFormalizationFile(filePath: string): FormalizationFile {
  const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
  return FormalizationFileSchema.parse(parsed);
}

function equationByNumber(equations: Equation[], number: string): Equation {
  const matches = equations.filter((equation) => equation.source.equationNumber === number);
  if (matches.length === 0) {
    throw new Error(`Formalization references equation (${number}), but it was not extracted in the selected scope.`);
  }
  if (matches.length > 1) {
    throw new Error(`Equation number (${number}) is ambiguous; textbook-lean refuses to guess which occurrence is meant.`);
  }
  return matches[0]!;
}

function sourceLocationFor(equation: Equation, sourceEquationNumber: string | null, equations: Equation[]) {
  const source = sourceEquationNumber ? equationByNumber(equations, sourceEquationNumber) : equation;
  return {
    sourceFile: source.source.sourceFile,
    page: source.source.page,
    section: source.source.section,
    equationNumber: source.source.equationNumber,
    lineStart: source.source.lineStart,
    lineEnd: source.source.lineEnd,
  };
}

function ensureSymbol(
  db: TextbookDb,
  bookId: string,
  chapterId: string,
  equationId: string,
  fixture: z.infer<typeof SymbolFixtureSchema>,
  sourceLocation: SymbolRecord["sourceLocation"],
): SymbolRecord {
  const id = `${bookId}-symbol-${fixture.key}`;
  const existing = db.get<Record<string, unknown>>(`SELECT * FROM symbols WHERE id = ?`, id);
  if (existing) {
    if (existing.notation !== fixture.notation) {
      throw new Error(
        `Symbol key '${fixture.key}' is reused with a different notation. Use a separate local key instead of merging symbols globally.`,
      );
    }
    const related = new Set(JSON.parse(String(existing.related_equation_ids_json)) as string[]);
    related.add(equationId);
    db.run(
      `UPDATE symbols SET related_equation_ids_json = ? WHERE id = ?`,
      JSON.stringify([...related]),
      id,
    );
    return {
      schemaVersion: SCHEMA_VERSION,
      id,
      bookId,
      chapterId: (existing.chapter_id as string | null) ?? chapterId,
      scope: "chapter",
      notation: fixture.notation,
      name: fixture.name,
      description: fixture.description,
      mathType: fixture.mathType,
      domain: fixture.domain,
      units: fixture.units,
      physicalMeaning: fixture.physicalMeaning,
      objectKind: fixture.objectKind,
      coordinateSystem: fixture.coordinateSystem,
      sourceLocation,
      restrictions: fixture.restrictions,
      relatedEquationIds: [...related],
    };
  }
  const symbol: SymbolRecord = {
    schemaVersion: SCHEMA_VERSION,
    id,
    bookId,
    chapterId,
    scope: "chapter",
    notation: fixture.notation,
    name: fixture.name,
    description: fixture.description,
    mathType: fixture.mathType,
    domain: fixture.domain,
    units: fixture.units,
    physicalMeaning: fixture.physicalMeaning,
    objectKind: fixture.objectKind,
    coordinateSystem: fixture.coordinateSystem,
    sourceLocation,
    restrictions: fixture.restrictions,
    relatedEquationIds: [equationId],
  };
  db.run(
    `INSERT INTO symbols(
      id, book_id, chapter_id, scope, notation, name, description, math_type, domain, units,
      physical_meaning, object_kind, coordinate_system, source_file, source_page, source_section,
      equation_number, line_start, line_end, restrictions_json, related_equation_ids_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    symbol.id,
    symbol.bookId,
    symbol.chapterId,
    symbol.scope,
    symbol.notation,
    symbol.name,
    symbol.description,
    symbol.mathType,
    symbol.domain,
    symbol.units,
    symbol.physicalMeaning,
    symbol.objectKind,
    symbol.coordinateSystem,
    symbol.sourceLocation.sourceFile,
    symbol.sourceLocation.page,
    symbol.sourceLocation.section,
    symbol.sourceLocation.equationNumber,
    symbol.sourceLocation.lineStart,
    symbol.sourceLocation.lineEnd,
    JSON.stringify(symbol.restrictions),
    JSON.stringify(symbol.relatedEquationIds),
  );
  return symbol;
}

function ensureAssumption(
  db: TextbookDb,
  bookId: string,
  chapterId: string,
  targetEquation: Equation,
  fixture: z.infer<typeof AssumptionFixtureSchema>,
  sourceLocation: Assumption["sourceLocation"],
  equations: Equation[],
  additionalEquationIds: string[],
): Assumption {
  const id = `${bookId}-assumption-${fixture.key}`;
  const linkedEquationIds = new Set<string>([targetEquation.id, ...additionalEquationIds]);
  for (const number of fixture.equations) {
    linkedEquationIds.add(equationByNumber(equations, number).id);
  }
  const existing = db.get<Record<string, unknown>>(`SELECT * FROM assumptions WHERE id = ?`, id);
  if (existing) {
    if (String(existing.statement) !== fixture.statement) {
      throw new Error(
        `Assumption key '${fixture.key}' is reused with a different statement. Use a separate key; assumptions are never merged silently.`,
      );
    }
    const oldIds = JSON.parse(String(existing.equation_ids_json)) as string[];
    linkedEquationIds.forEach((equationId) => oldIds.push(equationId));
    const unique = [...new Set(oldIds)];
    db.run(`UPDATE assumptions SET equation_ids_json = ? WHERE id = ?`, JSON.stringify(unique), id);
    return {
      schemaVersion: SCHEMA_VERSION,
      id,
      bookId,
      chapterId: (existing.chapter_id as string | null) ?? chapterId,
      statement: fixture.statement,
      explanation: fixture.explanation,
      sourceLocation,
      explicitInSource: fixture.explicitInSource,
      kind: fixture.kind,
      equationIds: unique,
      necessaryForTheorem: fixture.necessaryForTheorem,
      leanRepresentation: fixture.leanRepresentation,
      introducedDuringFormalization: fixture.introducedDuringFormalization,
    };
  }
  const assumption: Assumption = {
    schemaVersion: SCHEMA_VERSION,
    id,
    bookId,
    chapterId,
    statement: fixture.statement,
    explanation: fixture.explanation,
    sourceLocation,
    explicitInSource: fixture.explicitInSource,
    kind: fixture.kind,
    equationIds: [...linkedEquationIds],
    necessaryForTheorem: fixture.necessaryForTheorem,
    leanRepresentation: fixture.leanRepresentation,
    introducedDuringFormalization: fixture.introducedDuringFormalization,
  };
  db.run(
    `INSERT INTO assumptions(
      id, book_id, chapter_id, statement, explanation, source_file, source_page, source_section,
      equation_number, line_start, line_end, explicit_in_source, kind, equation_ids_json,
      necessary_for_theorem, lean_representation, introduced_during_formalization
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    assumption.id,
    assumption.bookId,
    assumption.chapterId,
    assumption.statement,
    assumption.explanation,
    assumption.sourceLocation.sourceFile,
    assumption.sourceLocation.page,
    assumption.sourceLocation.section,
    assumption.sourceLocation.equationNumber,
    assumption.sourceLocation.lineStart,
    assumption.sourceLocation.lineEnd,
    assumption.explicitInSource ? 1 : 0,
    assumption.kind,
    JSON.stringify(assumption.equationIds),
    assumption.necessaryForTheorem ? 1 : 0,
    assumption.leanRepresentation,
    assumption.introducedDuringFormalization ? 1 : 0,
  );
  return assumption;
}

function linkEquation(
  db: TextbookDb,
  equationId: string,
  symbolIds: string[],
  assumptionIds: string[],
): void {
  for (const symbolId of symbolIds) {
    db.run(
      `INSERT OR IGNORE INTO equation_symbols(equation_id, symbol_id) VALUES (?, ?)`,
      equationId,
      symbolId,
    );
  }
  for (const assumptionId of assumptionIds) {
    db.run(
      `INSERT OR IGNORE INTO equation_assumptions(equation_id, assumption_id) VALUES (?, ?)`,
      equationId,
      assumptionId,
    );
  }
}

function updateEquationLinks(
  db: TextbookDb,
  equation: Equation,
  symbolIds: string[],
  assumptionIds: string[],
  relatedIds: string[],
): void {
  const oldSymbols = JSON.parse(
    String(db.get<Record<string, unknown>>(`SELECT symbol_ids_json FROM equations WHERE id = ?`, equation.id)?.symbol_ids_json ?? "[]"),
  ) as string[];
  const oldAssumptions = JSON.parse(
    String(db.get<Record<string, unknown>>(`SELECT assumption_ids_json FROM equations WHERE id = ?`, equation.id)?.assumption_ids_json ?? "[]"),
  ) as string[];
  const oldRelated = JSON.parse(
    String(db.get<Record<string, unknown>>(`SELECT related_equation_ids_json FROM equations WHERE id = ?`, equation.id)?.related_equation_ids_json ?? "[]"),
  ) as string[];
  db.run(
    `UPDATE equations SET symbol_ids_json = ?, assumption_ids_json = ?, related_equation_ids_json = ? WHERE id = ?`,
    JSON.stringify([...new Set([...oldSymbols, ...symbolIds])]),
    JSON.stringify([...new Set([...oldAssumptions, ...assumptionIds])]),
    JSON.stringify([...new Set([...oldRelated, ...relatedIds])]),
    equation.id,
  );
  linkEquation(db, equation.id, symbolIds, assumptionIds);
}

/**
 * Applies human-authored formalization/annotation fixtures. These are explicit
 * reviewed inputs, not model output. Model-generated specifications use the same
 * downstream schema and are marked "model_generated" in the derivation record.
 */
export function applyFormalizationFile(
  db: TextbookDb,
  book: Book,
  equations: Equation[],
  file: FormalizationFile,
  sourceFile: string,
): { derivations: number; symbols: number; assumptions: number; annotations: number; narratives: number; comparisons: number } {
  const now = nowIso();
  const targetEquationByNumber = new Map(equations
    .filter((equation) => equation.source.equationNumber)
    .map((equation) => [equation.source.equationNumber!, equation]));

  const derivationIdFor = (equationNumber: string): string => {
    const target = targetEquationByNumber.get(equationNumber);
    if (!target) equationByNumber(equations, equationNumber);
    return `${book.id}-derivation-${portableId(equationNumber, 24)}`;
  };

  let symbolCount = 0;
  let assumptionCount = 0;
  let narrativeCount = 0;
  let comparisonCount = 0;

  db.transaction(() => {
    for (const annotation of file.annotations) {
      const equation = equationByNumber(equations, annotation.equationNumber);
      const symbolIds: string[] = [];
      for (const symbolFixture of annotation.symbols) {
        const symbol = ensureSymbol(
          db,
          book.id,
          equation.chapterId,
          equation.id,
          symbolFixture,
          sourceLocationFor(equation, symbolFixture.sourceEquationNumber, equations),
        );
        symbolIds.push(symbol.id);
        symbolCount += 1;
      }
      const assumptionIds: string[] = [];
      for (const assumptionFixture of annotation.assumptions) {
        const assumption = ensureAssumption(
          db,
          book.id,
          equation.chapterId,
          equation,
          assumptionFixture,
          sourceLocationFor(equation, assumptionFixture.sourceEquationNumber, equations),
          equations,
          [],
        );
        assumptionIds.push(assumption.id);
        assumptionCount += 1;
      }
      updateEquationLinks(db, equation, symbolIds, assumptionIds, []);
      db.run(
        `UPDATE equations SET category = ?, formalization_status = ?, semantic_status = 'not_started',
           not_formalized_reason = ?, extraction_notes = COALESCE(extraction_notes, '') || ? WHERE id = ?`,
        annotation.category,
        annotation.formalizationStatus,
        annotation.reason,
        ` Curated classification: ${annotation.reason}`,
        equation.id,
      );
    }

    for (const fixture of file.formalizations) {
      const fixtureKey = fixture.equationNumber ?? fixture.equationId ?? "unknown";
      const target = fixture.equationNumber
        ? equationByNumber(equations, fixture.equationNumber)
        : equations.find((equation) => equation.id === fixture.equationId);
      if (!target) {
        throw new Error(`Formalization fixture targets unknown equation id '${fixture.equationId}'.`);
      }
      const sourceNumbers = [...new Set([
        ...fixture.sourceEquationNumbers,
        ...(fixture.equationNumber ? [fixture.equationNumber] : []),
      ])];
      const sourceEquations = sourceNumbers.map((number) => equationByNumber(equations, number));
      if (!sourceEquations.some((equation) => equation.id === target.id)) {
        sourceEquations.push(target);
      }
      const sourceIds = sourceEquations.map((equation) => equation.id);
      const dependencyDerivationIds = fixture.dependsOn.map(derivationIdFor);
      const derivationId = fixture.equationNumber
        ? derivationIdFor(fixture.equationNumber)
        : `${book.id}-derivation-${portableId(fixtureKey, 64)}`;

      const symbolIds: string[] = [];
      for (const symbolFixture of fixture.symbols) {
        const symbol = ensureSymbol(
          db,
          book.id,
          target.chapterId,
          target.id,
          symbolFixture,
          sourceLocationFor(target, symbolFixture.sourceEquationNumber, equations),
        );
        symbolIds.push(symbol.id);
        symbolCount += 1;
      }
      const assumptionIds: string[] = [];
      for (const assumptionFixture of fixture.assumptions) {
        const linkedExtra = assumptionFixture.equations.flatMap((number) => {
          if (!sourceEquations.some((equation) => equation.source.equationNumber === number)) {
            return [];
          }
          return [equationByNumber(equations, number).id];
        });
        const assumption = ensureAssumption(
          db,
          book.id,
          target.chapterId,
          target,
          assumptionFixture,
          sourceLocationFor(target, assumptionFixture.sourceEquationNumber, equations),
          equations,
          linkedExtra,
        );
        assumptionIds.push(assumption.id);
        assumptionCount += 1;
      }

      // Every declared additional Lean assumption must be an explicitly recorded
      // assumption introduced during formalization. This prevents silent axioms.
      const declaredAdditional = new Set(fixture.lean.additionalAssumptionKeys);
      const recordedAdditional = new Set(
        fixture.assumptions
          .filter((assumption) => assumption.introducedDuringFormalization)
          .map((assumption) => assumption.key),
      );
      for (const key of declaredAdditional) {
        if (!recordedAdditional.has(key)) {
          throw new Error(
            `Lean specification for (${fixtureKey}) declares additional assumption '${key}' without recording it.`,
          );
        }
      }

      const extendsSource = sourceIds.length > 0;
      db.run(
        `INSERT INTO derivations(
          id, book_id, target_equation_id, title, summary, status, source_equation_ids_json,
          depends_on_derivation_ids_json, step_ids_json, provenance, model, prompt_version,
          input_hash, unresolved_questions_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, NULL, NULL, ?, ?, ?)`,
        derivationId,
        book.id,
        target.id,
        fixture.title,
        fixture.derivation.summary || fixture.summary,
        fixture.derivation.unresolved ? "needs_review" : "reconstructed",
        JSON.stringify(sourceIds),
        JSON.stringify(dependencyDerivationIds),
        "curated_fixture",
        sha256(JSON.stringify(fixture)),
        JSON.stringify(fixture.derivation.unresolvedQuestions),
        now,
      );

      const stepIds: string[] = [];
      for (let index = 0; index < fixture.derivation.steps.length; index += 1) {
        const stepFixture = fixture.derivation.steps[index]!;
        const stepId = `${derivationId}-step-${String(index + 1).padStart(2, "0")}`;
        stepIds.push(stepId);
        const step: DerivationStep = {
          schemaVersion: SCHEMA_VERSION,
          id: stepId,
          derivationId,
          ordinal: index,
          previousExpression: stepFixture.previousExpression,
          resultExpression: stepFixture.resultExpression,
          operation: stepFixture.operation,
          explanation: stepFixture.explanation,
          validity: stepFixture.validity,
          assumptionIds: stepFixture.assumptionKeys.map((key) => `${book.id}-assumption-${key}`),
          definitionsUsed: stepFixture.definitionsUsed,
          sourceRefs: stepFixture.sourceRefs,
          leanDeclarationId: null,
          leanHelperNames: stepFixture.leanHelperNames,
          provenance: stepFixture.provenance,
          verificationStatus: stepFixture.verificationStatus,
        };
        db.run(
          `INSERT INTO derivation_steps(
            id, derivation_id, ordinal, previous_expression, result_expression, operation,
            explanation, validity, assumption_ids_json, definitions_used_json, source_refs_json,
            lean_declaration_id, lean_helper_names_json, provenance, verification_status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          step.id,
          step.derivationId,
          step.ordinal,
          step.previousExpression,
          step.resultExpression,
          step.operation,
          step.explanation,
          step.validity,
          JSON.stringify(step.assumptionIds),
          JSON.stringify(step.definitionsUsed),
          JSON.stringify(step.sourceRefs),
          step.leanDeclarationId,
          JSON.stringify(step.leanHelperNames),
          step.provenance,
          step.verificationStatus,
        );
      }
      db.run(`UPDATE derivations SET step_ids_json = ? WHERE id = ?`, JSON.stringify(stepIds), derivationId);

      db.run(
        `INSERT INTO formalization_specs(
          equation_id, derivation_id, theorem_name, lean_import_equation_numbers_json,
          definitions_code, declaration_code, semantic_expectations_json, limitations_json,
          additional_assumption_keys_json, provenance, prompt_version, input_hash
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
        target.id,
        derivationId,
        fixture.lean.theoremName,
        JSON.stringify(fixture.lean.imports),
        fixture.lean.definitionsCode,
        fixture.lean.declarationCode,
        JSON.stringify({
          expectedParameters: fixture.semantic.expectedParameters,
          expectedPatterns: fixture.semantic.expectedPatterns,
          quantifierMode: fixture.semantic.quantifierMode,
          requiresExactNotApproximate: fixture.semantic.requiresExactNotApproximate,
          physicalModelAssumption: fixture.semantic.physicalModelAssumption,
          limitations: fixture.semantic.limitations,
          fidelityGaps: fixture.semantic.fidelityGaps,
        }),
        JSON.stringify(fixture.semantic.limitations),
        JSON.stringify(fixture.lean.additionalAssumptionKeys),
        "curated_fixture",
        sha256(JSON.stringify(fixture)),
      );

      if (fixture.narrative) {
        db.run(
          `INSERT OR REPLACE INTO equation_narratives(
            equation_id, content_json, provenance, model, prompt_version, input_hash, created_at
          ) VALUES (?, ?, ?, NULL, NULL, ?, ?)`,
          target.id,
          JSON.stringify(fixture.narrative),
          "curated_fixture",
          sha256(JSON.stringify(fixture.narrative)),
          now,
        );
        narrativeCount += 1;
      }

      if (fixture.comparison) {
        db.run(
          `INSERT OR REPLACE INTO equation_comparisons(
            equation_id, content_json, provenance, model, prompt_version, input_hash, created_at
          ) VALUES (?, ?, ?, NULL, NULL, ?, ?)`,
          target.id,
          JSON.stringify(fixture.comparison),
          "curated_fixture",
          sha256(JSON.stringify(fixture.comparison)),
          now,
        );
        comparisonCount += 1;
      }

      db.run(
        `UPDATE equations SET category = ?, formalization_status = 'derivation_reconstructed',
           semantic_status = 'not_started', derivation_id = ?, not_formalized_reason = NULL,
           extraction_notes = COALESCE(extraction_notes, '') || ? WHERE id = ?`,
        fixture.category as EquationCategory,
        derivationId,
        ` Formalization target of curated derivation ${derivationId} (${fixture.title}).`,
        target.id,
      );
      updateEquationLinks(db, target, symbolIds, assumptionIds, sourceIds);
      for (const sourceEquation of sourceEquations) {
        if (sourceEquation.id === target.id) continue;
        updateEquationLinks(db, sourceEquation, [], [], [target.id]);
      }
      db.event("info", "formalization_spec_applied", `Applied derived formalization for (${fixtureKey})`, {
        bookId: book.id,
        targetId: target.id,
        data: { derivationId, sourceFile, extendsSource },
      });
    }
  });

  return {
    derivations: file.formalizations.length,
    symbols: symbolCount,
    assumptions: assumptionCount,
    annotations: file.annotations.length,
    narratives: narrativeCount,
    comparisons: comparisonCount,
  };
}

export function loadAndApplyFormalizations(
  db: TextbookDb,
  book: Book,
  equations: Equation[],
  formalizationsPath: string,
): { file: FormalizationFile; counts: ReturnType<typeof applyFormalizationFile> } {
  const file = loadFormalizationFile(formalizationsPath);
  const counts = applyFormalizationFile(db, book, equations, file, formalizationsPath);
  return { file, counts };
}

export function loadSymbolsForBook(db: TextbookDb, bookId: string): SymbolRecord[] {
  const rows = db.all<Record<string, unknown>>(`SELECT * FROM symbols WHERE book_id = ? ORDER BY id`, bookId);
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
