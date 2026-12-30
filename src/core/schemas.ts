import { z } from "zod";

export const SCHEMA_VERSION = "1.0.0" as const;

const SchemaVersion = z.literal(SCHEMA_VERSION);
const Id = z.string().min(1).regex(/^[A-Za-z0-9][A-Za-z0-9._:-]*$/, "stable ID");
const DateTime = z.string().datetime({ offset: true });
const SourceRef = z.object({
  sourceFile: z.string().min(1),
  page: z.number().int().positive().nullable(),
  section: z.string().nullable(),
  equationNumber: z.string().nullable(),
  lineStart: z.number().int().positive().nullable(),
  lineEnd: z.number().int().positive().nullable(),
});

export const EquationCategorySchema = z.enum([
  "definition",
  "algebraic_identity",
  "mathematical_theorem",
  "lemma_or_proposition",
  "mathematical_derivation",
  "differential_or_integral_equation",
  "boundary_or_initial_condition",
  "physical_model_equation",
  "empirical_relationship",
  "approximation",
  "asymptotic_expression",
  "numerical_method",
  "numerical_or_experimental_result",
  "unknown",
]);

export const FormalizationStatusSchema = z.enum([
  "not_started",
  "extracted",
  "needs_disambiguation",
  "derivation_reconstructed",
  "formalization_pending",
  "lean_compiled",
  "kernel_verified",
  "semantic_review_pending",
  "semantic_reviewed",
  "human_approved",
  "blocked",
  "not_formalizable_from_available_information",
  "empirical_or_assumed",
  "verification_failed",
]);

export const SemanticStatusSchema = z.enum([
  "not_started",
  "review_pending",
  "reviewed",
  "changes_requested",
  "blocked",
]);

export const BookSchema = z.object({
  schemaVersion: SchemaVersion,
  id: Id,
  title: z.string().min(1),
  sourcePath: z.string().min(1),
  sourceSha256: z.string().regex(/^[a-f0-9]{64}$/),
  sourceFormat: z.enum(["markdown", "latex", "text", "pdf", "docx"]),
  selection: z.record(z.array(z.string())).nullable(),
  createdAt: DateTime,
});

export const ChapterSchema = z.object({
  schemaVersion: SchemaVersion,
  id: Id,
  bookId: Id,
  number: z.string().min(1),
  title: z.string(),
  ordinal: z.number().int().nonnegative(),
});

export const SourcePassageSchema = z.object({
  schemaVersion: SchemaVersion,
  id: Id,
  bookId: Id,
  chapterId: Id.nullable(),
  sectionId: Id.nullable(),
  kind: z.enum(["body", "equation", "heading", "figure_caption", "reference"]),
  text: z.string(),
  lineStart: z.number().int().positive(),
  lineEnd: z.number().int().positive(),
  page: z.number().int().positive().nullable(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
});

export const EquationSchema = z.object({
  schemaVersion: SchemaVersion,
  id: Id,
  bookId: Id,
  chapterId: Id,
  sectionId: Id.nullable(),
  source: SourceRef,
  raw: z.string().min(1),
  rawLatex: z.string().nullable(),
  normalized: z.string().min(1),
  notationOrigin: z.enum(["source_latex", "text_extraction", "ocr", "reconstructed"]),
  surroundingText: z.string(),
  variables: z.array(z.string()),
  units: z.array(z.string()),
  category: EquationCategorySchema,
  extractionConfidence: z.number().min(0).max(1),
  extractionNotes: z.string().nullable(),
  formalizationStatus: FormalizationStatusSchema,
  semanticStatus: SemanticStatusSchema,
  assumptionIds: z.array(Id),
  symbolIds: z.array(Id),
  relatedEquationIds: z.array(Id),
  derivationId: Id.nullable(),
  leanDeclarationId: Id.nullable(),
  notFormalizedReason: z.string().nullable(),
  createdAt: DateTime,
});

export const NarrativeSectionSchema = z.object({
  premises: z.array(z.string()),
  derivation: z.array(z.string()),
  result: z.array(z.string()),
  conditions: z.array(z.string()),
  difference: z.array(z.string()),
});

export const NarrativeContentSchema = z.object({
  en: NarrativeSectionSchema,
  zh: NarrativeSectionSchema,
});

export const EquationNarrativeSchema = z.object({
  schemaVersion: SchemaVersion,
  equationId: Id,
  content: NarrativeContentSchema,
  provenance: z.enum(["curated_fixture", "llm_revised", "human_authored"]),
  model: z.string().nullable(),
  promptVersion: z.string().nullable(),
  inputHash: z.string().nullable(),
  createdAt: DateTime,
});

export const ComparisonCorrectionSchema = z.object({
  original: z.string().min(1),
  corrected: z.string().min(1),
  reason: z.string(),
});

export const ComparisonLocalizedSchema = z.object({
  sourceDescription: z.string(),
  sourcePrerequisites: z.array(z.string()).default([]),
  correction: ComparisonCorrectionSchema.nullable().default(null),
  leanFormula: z.array(z.string()).default([]),
  leanPrerequisites: z.array(z.string()).default([]),
});

export const EquationComparisonContentSchema = z.object({
  en: ComparisonLocalizedSchema,
  zh: ComparisonLocalizedSchema,
});

export const EquationComparisonSchema = z.object({
  schemaVersion: SchemaVersion,
  equationId: Id,
  content: EquationComparisonContentSchema,
  provenance: z.enum(["curated_fixture", "llm_revised", "human_authored"]),
  model: z.string().nullable(),
  promptVersion: z.string().nullable(),
  inputHash: z.string().nullable(),
  createdAt: DateTime,
});

export const SymbolSchema = z.object({
  schemaVersion: SchemaVersion,
  id: Id,
  bookId: Id,
  chapterId: Id.nullable(),
  scope: z.enum(["book", "chapter", "local"]),
  notation: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  mathType: z.string().nullable(),
  domain: z.string().nullable(),
  units: z.string().nullable(),
  physicalMeaning: z.string().nullable(),
  objectKind: z.enum([
    "scalar",
    "vector",
    "matrix",
    "tensor",
    "function",
    "operator",
    "set",
    "other",
    "unknown",
  ]),
  coordinateSystem: z.string().nullable(),
  sourceLocation: SourceRef,
  restrictions: z.array(z.string()),
  relatedEquationIds: z.array(Id),
});

export const AssumptionSchema = z.object({
  schemaVersion: SchemaVersion,
  id: Id,
  bookId: Id,
  chapterId: Id.nullable(),
  statement: z.string().min(1),
  explanation: z.string(),
  sourceLocation: SourceRef,
  explicitInSource: z.boolean(),
  kind: z.enum(["mathematical", "physical", "empirical", "computational", "definitional", "approximation", "discretization", "source-premise", "first-principle"]),
  equationIds: z.array(Id),
  necessaryForTheorem: z.boolean(),
  leanRepresentation: z.string().nullable(),
  introducedDuringFormalization: z.boolean(),
});

export const DerivationStepSchema = z.object({
  schemaVersion: SchemaVersion,
  id: Id,
  derivationId: Id,
  ordinal: z.number().int().nonnegative(),
  previousExpression: z.string(),
  resultExpression: z.string(),
  operation: z.string().min(1),
  explanation: z.string(),
  validity: z.string(),
  assumptionIds: z.array(Id),
  definitionsUsed: z.array(z.string()),
  sourceRefs: z.array(z.string()),
  leanDeclarationId: Id.nullable(),
  leanHelperNames: z.array(z.string()),
  provenance: z.enum(["explicit", "reconstructed", "inferred", "ambiguous"]),
  verificationStatus: z.enum(["not_started", "proved", "failed", "not_applicable"]),
});

export const DerivationSchema = z.object({
  schemaVersion: SchemaVersion,
  id: Id,
  bookId: Id,
  targetEquationId: Id,
  title: z.string(),
  summary: z.string(),
  status: z.enum([
    "draft",
    "reconstructed",
    "needs_review",
    "formalized",
    "verified",
    "blocked",
  ]),
  sourceEquationIds: z.array(Id),
  dependsOnDerivationIds: z.array(Id),
  stepIds: z.array(Id),
  provenance: z.enum(["curated_fixture", "model_generated", "human_authored"]),
  model: z.string().nullable(),
  promptVersion: z.string().nullable(),
  inputHash: z.string().nullable(),
  unresolvedQuestions: z.array(z.string()),
  createdAt: DateTime,
});

export const LeanDeclarationSchema = z.object({
  schemaVersion: SchemaVersion,
  id: Id,
  bookId: Id,
  chapterId: Id,
  equationId: Id,
  derivationId: Id.nullable(),
  name: z.string().min(1),
  kind: z.enum(["def", "theorem", "lemma", "structure", "axiom"]),
  moduleName: z.string().min(1),
  filePath: z.string().min(1),
  imports: z.array(z.string()),
  header: z.string(),
  declarationCode: z.string(),
  proofCode: z.string(),
  fullSource: z.string(),
  sourceEquationNumbers: z.array(z.string()),
  model: z.string().nullable(),
  promptVersion: z.string().nullable(),
  leanVersion: z.string().nullable(),
  mathlibRevision: z.string().nullable(),
});

export const ProofAttemptSchema = z.object({
  schemaVersion: SchemaVersion,
  id: Id,
  declarationId: Id,
  attempt: z.number().int().positive(),
  strategy: z.enum(["initial", "llm_repair", "curated_fixture", "manual"]),
  model: z.string().nullable(),
  promptVersion: z.string().nullable(),
  success: z.boolean(),
  exitCode: z.number().int().nullable(),
  output: z.string(),
  errorSummary: z.string().nullable(),
  inputHash: z.string(),
  durationMs: z.number().int().nonnegative(),
  createdAt: DateTime,
});

export const VerificationResultSchema = z.object({
  schemaVersion: SchemaVersion,
  id: Id,
  declarationId: Id,
  filePath: z.string(),
  inputHash: z.string(),
  exitCode: z.number().int().nullable(),
  output: z.string(),
  placeholdersFound: z.array(z.string()),
  theoremPresent: z.boolean(),
  axioms: z.array(z.string()),
  customAxioms: z.array(z.string()),
  expectedLeanVersion: z.string(),
  actualLeanVersion: z.string().nullable(),
  expectedMathlibRevision: z.string(),
  actualMathlibRevision: z.string().nullable(),
  buildCommand: z.array(z.string()),
  kernelVerified: z.boolean(),
  cacheHit: z.boolean(),
  failureReason: z.string().nullable(),
  fresh: z.boolean(),
  checkedAt: DateTime,
});

export const SemanticReviewSchema = z.object({
  schemaVersion: SchemaVersion,
  id: Id,
  equationId: Id,
  declarationId: Id.nullable(),
  reviewMethod: z.enum(["human", "model", "rule_audit"]),
  reviewerRole: z.string(),
  reviewerProvider: z.string(),
  reviewerModel: z.string(),
  promptVersion: z.string(),
  status: z.enum(["pending", "passed", "changes_requested", "blocked"]),
  checks: z.record(z.boolean().nullable()),
  findings: z.array(z.string()),
  additionalAssumptions: z.array(Id),
  recommendation: z.enum(["approve", "revise", "block"]),
  sourceSha256: z.string(),
  declarationInputHash: z.string().nullable(),
  inputHash: z.string(),
  createdAt: DateTime,
});

export const HumanReviewSchema = z.object({
  schemaVersion: SchemaVersion,
  id: Id,
  equationId: Id,
  derivationId: Id.nullable(),
  scope: z.enum(["equation", "derivation", "semantic_review", "symbol", "assumption"]),
  decision: z.enum(["accept", "reject", "request_changes", "edit"]),
  reviewer: z.string().min(1),
  comment: z.string(),
  previousValue: z.string().nullable(),
  newValue: z.string().nullable(),
  createdAt: DateTime,
});

export const CoverageLedgerEntrySchema = z.object({
  schemaVersion: SchemaVersion,
  id: Id,
  bookId: Id,
  chapterId: Id.nullable(),
  selectedSection: z.string().nullable(),
  totalEquations: z.number().int().nonnegative(),
  extractedEquations: z.number().int().nonnegative(),
  categorizedEquations: z.number().int().nonnegative(),
  derivationReconstructed: z.number().int().nonnegative(),
  kernelVerified: z.number().int().nonnegative(),
  semanticReviewed: z.number().int().nonnegative(),
  notFormalized: z.number().int().nonnegative(),
  partialCoverage: z.boolean(),
  note: z.string(),
  updatedAt: DateTime,
});

export const WorkflowTaskSchema = z.object({
  schemaVersion: SchemaVersion,
  id: Id,
  bookId: Id,
  kind: z.enum([
    "ingest",
    "extract",
    "analyze",
    "derive",
    "generate_lean",
    "compile",
    "semantic_audit",
    "finalize",
  ]),
  targetId: Id,
  dependsOn: z.array(Id),
  status: z.enum(["pending", "running", "succeeded", "failed", "blocked", "stale", "cancelled"]),
  attempts: z.number().int().nonnegative(),
  maxAttempts: z.number().int().positive(),
  error: z.string().nullable(),
  inputHash: z.string().nullable(),
  outputRef: z.string().nullable(),
  startedAt: DateTime.nullable(),
  finishedAt: DateTime.nullable(),
  updatedAt: DateTime,
});

export const ModelRunSchema = z.object({
  schemaVersion: SchemaVersion,
  id: Id,
  role: z.string(),
  provider: z.string(),
  model: z.string(),
  promptVersion: z.string(),
  temperature: z.number().nullable(),
  maxTokens: z.number().int().nullable(),
  inputHash: z.string(),
  output: z.string(),
  attempts: z.number().int().positive(),
  durationMs: z.number().int().nonnegative(),
  cached: z.boolean(),
  createdAt: DateTime,
});

export type EquationCategory = z.infer<typeof EquationCategorySchema>;
export type FormalizationStatus = z.infer<typeof FormalizationStatusSchema>;
export type SemanticStatus = z.infer<typeof SemanticStatusSchema>;
export type SourceRef = z.infer<typeof SourceRef>;
export type Book = z.infer<typeof BookSchema>;
export type Chapter = z.infer<typeof ChapterSchema>;
export type SourcePassage = z.infer<typeof SourcePassageSchema>;
export type Equation = z.infer<typeof EquationSchema>;
export type NarrativeSection = z.infer<typeof NarrativeSectionSchema>;
export type NarrativeContent = z.infer<typeof NarrativeContentSchema>;
export type EquationNarrative = z.infer<typeof EquationNarrativeSchema>;
export type ComparisonCorrection = z.infer<typeof ComparisonCorrectionSchema>;
export type ComparisonLocalized = z.infer<typeof ComparisonLocalizedSchema>;
export type EquationComparisonContent = z.infer<typeof EquationComparisonContentSchema>;
export type EquationComparison = z.infer<typeof EquationComparisonSchema>;
export type SymbolRecord = z.infer<typeof SymbolSchema>;
export type Assumption = z.infer<typeof AssumptionSchema>;
export type DerivationStep = z.infer<typeof DerivationStepSchema>;
export type Derivation = z.infer<typeof DerivationSchema>;
export type LeanDeclaration = z.infer<typeof LeanDeclarationSchema>;
export type ProofAttempt = z.infer<typeof ProofAttemptSchema>;
export type VerificationResult = z.infer<typeof VerificationResultSchema>;
export type SemanticReview = z.infer<typeof SemanticReviewSchema>;
export type HumanReview = z.infer<typeof HumanReviewSchema>;
export type CoverageLedgerEntry = z.infer<typeof CoverageLedgerEntrySchema>;
export type WorkflowTask = z.infer<typeof WorkflowTaskSchema>;
export type ModelRun = z.infer<typeof ModelRunSchema>;
