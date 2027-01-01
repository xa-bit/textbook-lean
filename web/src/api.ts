import { useCallback, useEffect, useState } from "react";

export interface SourceLocation {
  sourceFile: string;
  page: number | null;
  section: string | null;
  equationNumber: string | null;
  lineStart: number | null;
  lineEnd: number | null;
}

export interface BookSummary {
  id: string;
  title: string;
  sourcePath: string;
  sourceSha256: string;
  sourceFormat: string;
  selection: { sections?: string[]; chapters?: string[] } | null;
  formalizationsPath: string | null;
  status: string;
  createdAt: string;
  counts?: Record<string, number>;
  taskCounts?: Record<string, number>;
}

export interface Equation {
  id: string;
  bookId: string;
  chapterId: string;
  sectionId: string | null;
  source: SourceLocation;
  raw: string;
  rawLatex: string | null;
  normalized: string;
  notationOrigin: string;
  surroundingText: string;
  variables: string[];
  units: string[];
  category: string;
  extractionConfidence: number;
  extractionNotes: string | null;
  formalizationStatus: string;
  semanticStatus: string;
  assumptionIds: string[];
  symbolIds: string[];
  relatedEquationIds: string[];
  derivationId: string | null;
  leanDeclarationId: string | null;
  notFormalizedReason: string | null;
  createdAt: string;
}

export interface NarrativeSection {
  premises: string[];
  derivation: string[];
  result: string[];
  conditions: string[];
  difference: string[];
}

export interface NarrativeContent {
  en: NarrativeSection;
  zh: NarrativeSection;
}

export interface EquationNarrative {
  visible: boolean;
  reason: "verified" | "missing_narrative" | "verification_failed" | "not_verified";
  provenance: string | null;
  model: string | null;
  promptVersion: string | null;
  content: NarrativeContent | null;
}

export interface ComparisonCorrection {
  original: string;
  corrected: string;
  reason: string;
}

export interface ComparisonSource {
  description: string;
  prerequisites: string[];
  correction: ComparisonCorrection | null;
}

export interface ComparisonLean {
  formula: string[];
  prerequisites: string[];
}

export interface EquationComparison {
  source: { en: ComparisonSource; zh: ComparisonSource } | null;
  lean: { en: ComparisonLean; zh: ComparisonLean } | null;
  verified: boolean;
  reason: "verified" | "missing_comparison" | "verification_failed" | "not_verified";
  provenance: string | null;
}

export interface SymbolRecord {
  id: string;
  scope: string;
  notation: string;
  name: string;
  description: string;
  mathType: string | null;
  domain: string | null;
  units: string | null;
  physicalMeaning: string | null;
  objectKind: string;
  coordinateSystem: string | null;
  sourceLocation: SourceLocation;
  restrictions: string[];
  equations?: Array<{ id: string; equationNumber: string | null; raw: string }>;
}

export interface AssumptionRecord {
  id: string;
  statement: string;
  explanation: string;
  sourceLocation: SourceLocation;
  explicitInSource: boolean;
  kind: string;
  equationIds: string[];
  necessaryForTheorem: boolean;
  leanRepresentation: string | null;
  introducedDuringFormalization: boolean;
  equations?: Array<{
    id: string;
    equationNumber: string | null;
    raw: string;
    category: string;
    formalizationStatus: string;
    semanticStatus: string;
  }>;
}

export interface DerivationStep {
  id: string;
  derivationId: string;
  ordinal: number;
  previousExpression: string;
  resultExpression: string;
  operation: string;
  explanation: string;
  validity: string;
  assumptionIds: string[];
  definitionsUsed: string[];
  sourceRefs: string[];
  leanDeclarationId: string | null;
  leanHelperNames: string[];
  provenance: string;
  verificationStatus: string;
}

export interface Derivation {
  id: string;
  bookId: string;
  targetEquationId: string;
  title: string;
  summary: string;
  status: string;
  sourceEquationIds: string[];
  sourceEquations?: Array<{ id: string; equationNumber: string | null; raw: string; formalizationStatus: string; semanticStatus: string }>;
  dependsOnDerivationIds: string[];
  stepIds: string[];
  provenance: string;
  model: string | null;
  promptVersion: string | null;
  unresolvedQuestions: string[];
  steps?: DerivationStep[];
  target?: { id: string; equationNumber: string | null; raw: string; category: string; formalizationStatus: string; semanticStatus: string } | null;
  upstream?: Array<{ id: string; title: string; status: string; targetEquationId: string }>;
  leanDeclarationId?: string | null;
  leanDeclarationName?: string | null;
}

export interface LeanDeclaration {
  id: string;
  name: string;
  kind: string;
  moduleName: string;
  filePath: string;
  imports: string[];
  header: string;
  declarationCode: string;
  proofCode: string;
  fullSource: string;
  sourceEquationNumbers: string[];
  model: string | null;
  promptVersion: string | null;
  leanVersion: string | null;
  mathlibRevision: string | null;
}

export interface VerificationResult {
  id: string;
  declarationId: string;
  inputHash: string;
  exitCode: number | null;
  output: string;
  placeholdersFound: string[];
  theoremPresent: boolean;
  axioms: string[];
  customAxioms: string[];
  expectedLeanVersion: string;
  actualLeanVersion: string | null;
  expectedMathlibRevision: string;
  actualMathlibRevision: string | null;
  buildCommand: string[];
  kernelVerified: boolean;
  cacheHit: boolean;
  failureReason: string | null;
  checkedAt: string;
}

export interface SemanticReview {
  id: string;
  reviewMethod: string;
  reviewerRole: string;
  reviewerProvider: string;
  reviewerModel: string;
  promptVersion: string;
  status: string;
  recommendation: string;
  checks: Record<string, boolean | null>;
  findings: string[];
  additionalAssumptions: string[];
  createdAt: string;
}

export interface HumanReview {
  id: string;
  scope: string;
  decision: string;
  reviewer: string;
  comment: string;
  createdAt: string;
}

export interface ChainCandidateEndpoint {
  id: string;
  equationNumber: string | null;
  raw: string;
  lineStart: number | null;
}

export interface DerivationChainCandidateLink {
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

export interface DerivationChainCandidates {
  incoming: DerivationChainCandidateLink[];
  outgoing: DerivationChainCandidateLink[];
}

export interface DerivationChainPath {
  id: string;
  edges: DerivationChainCandidateLink[];
}

export interface BaseDerivationNode {
  equationId: string;
  equationNumber: string | null;
  raw: string;
  derivationId: string | null;
  derivationTitle: string | null;
  derivationSummary: string | null;
  theoremName: string | null;
  formalizationStatus: string;
  semanticStatus: string;
  kernelVerified: boolean | null;
  isBase: boolean;
  depth: number;
  assumptions: Array<{ id: string; statement: string; kind: string; explicitInSource: boolean; introducedDuringFormalization: boolean; necessaryForTheorem: boolean; leanRepresentation: string | null }>;
  sourceEquationIds: string[];
  sourceEquationNumbers: string[];
  steps: Array<{ ordinal: number; operation: string; explanation: string; validity: string; previousExpression: string; resultExpression: string }>;
}

export interface BaseDerivation {
  nodes: BaseDerivationNode[];
  total: number;
  kernelVerifiedCount: number;
  complete: boolean;
  minimalBaseIds: string[];
  roots: Array<{ equationId: string; equationNumber: string | null }>;
}

export interface EquationDetail {
  equation: Equation;
  book: BookSummary | null;
  chapter: { id: string; number: string; title: string; ordinal: number } | null;
  section: { id: string; number: string; title: string; selected: boolean; lineStart: number; lineEnd: number } | null;
  symbols: SymbolRecord[];
  assumptions: AssumptionRecord[];
  derivation: Derivation | null;
  derivationGraph: Array<{ id: string; title: string; status: string; targetEquationId: string; relation: string }>;
  derivationChainCandidates: DerivationChainCandidates;
  derivationChainPaths: DerivationChainPath[];
  baseDerivation?: BaseDerivation;
  lean: {
    declaration: LeanDeclaration;
    latestVerification: VerificationResult | null;
    verificationHistory: VerificationResult[];
    attempts: Array<Record<string, unknown>>;
    semanticReviews: SemanticReview[];
    equation: { id: string; equationNumber: string | null; raw: string } | null;
  } | null;
  verificationHistory: VerificationResult[];
  semanticReviews: SemanticReview[];
  humanReviews: HumanReview[];
  tasks: Array<Record<string, unknown>>;
  narrative?: EquationNarrative;
  comparison?: EquationComparison;
  relatedEquations: Array<{ id: string; equationNumber: string | null; raw: string; category: string; formalizationStatus: string; semanticStatus: string }>;
  formalizationSpec: {
    theoremName: string;
    provenance: string;
    promptVersion: string | null;
    expectations: {
      expectedParameters?: string[];
      expectedPatterns?: Array<{ pattern: string; description: string }>;
      limitations?: string[];
      fidelityGaps?: string[];
    };
    limitations: string[];
  } | null;
}

export interface ChapterFormulaRecord {
  id: string;
  number: string | null;
  orderInChapter: number;
  sectionId: string;
  sectionNumber: string;
  lineStart: number;
  lineEnd: number;
  rawLatex: string;
  normalized: string;
  surroundingText: string;
  variables: string[];
  units: string[];
  category: string;
  extractionConfidence: number;
  formalizationStatus: string;
  semanticStatus: string;
  derivationId: string | null;
  leanDeclarationId: string | null;
}

export interface ChapterPassage {
  id: string;
  sectionId: string;
  kind: string;
  text: string;
  lineStart: number;
  lineEnd: number;
  page: number | null;
}

export interface ChapterRelation {
  id: string;
  sourceEquationId: string;
  sourceEquationNumber: string | null;
  targetEquationId: string;
  targetEquationNumber: string | null;
  relation: string;
  rationale: string;
  method: string;
  origin: string;
  model: string | null;
  promptVersion: string | null;
  evidenceQuote: string;
  referenceText: string;
  evidenceLineStart: number;
  evidenceLineEnd: number;
  status: string;
}

export interface ChapterFormulaIr {
  schemaVersion: string;
  kind: "chapter-formula-ir";
  generatedAt: string;
  book: { id: string; title: string; sourcePath: string; sourceSha256: string };
  chapter: { id: string; number: string; title: string; ordinal: number };
  summary: {
    sections: number;
    formulas: number;
    numberedFormulas: number;
    unnumberedFormulas: number;
    passages: number;
    relationCandidates: number;
    relationTargets: number;
  };
  sections: Array<{ id: string; number: string; title: string; lineStart: number; lineEnd: number; selected: boolean }>;
  formulas: ChapterFormulaRecord[];
  passages: ChapterPassage[];
  relations: ChapterRelation[];
}

export interface ReasoningChainStep {
  index: number;
  targetEquationId: string;
  targetEquationNumber: string;
  equationLabel: string;
  targetLatex: string;
  sectionNumber: string;
  sectionTitle: string;
  sourceLineStart: number;
  sourceLineEnd: number;
  outcome: "root" | "linked" | "unlinked";
  mode: "assumption" | "derivation" | "unresolved";
  premiseEquationNumbers: string[];
  relationLabels: string[];
  rationale: string;
  evidence: Array<{
    sourceEquationNumber: string;
    targetEquationNumber: string;
    relation: string;
    rationale: string;
    evidenceQuote: string;
    evidenceLineStart: number;
    evidenceLineEnd: number;
  }>;
  unresolved: string[];
  lean: {
    kernelVerified: boolean;
    formalizationStatus: string;
    semanticStatus: string;
    declarationId: string | null;
    theoremName: string | null;
    checkedAt: string | null;
  };
}

export interface ChapterReasoningChain {
  schemaVersion: string;
  kind: "chapter-reasoning-chain";
  generatedAt: string;
  bookId: string;
  chapterNumber: string;
  chapterTitle: string;
  note: string;
  provenance: { origin: string; provider: string; model: string; promptVersion: string; throughEquationNumber: string };
  summary: { steps: number; assumptions: number; derivations: number; unresolved: number; leanVerified: number };
  steps: ReasoningChainStep[];
}

export interface DashboardData {
  totals: Record<string, number | Record<string, number>>;
  books: BookSummary[];
  chapters: Array<Record<string, any>>;
  generatedAt: string;
}

function useApiInternal<T>(path: string | null): {
  data: T | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
} {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(Boolean(path));
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!path) {
      setData(null);
      setLoading(false);
      setError(null);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    fetch(path, { signal: controller.signal, headers: { accept: "application/json" } })
      .then(async (response) => {
        const text = await response.text();
        let parsed: unknown = null;
        try {
          parsed = text ? JSON.parse(text) : null;
        } catch {
          throw new Error(`Server returned non-JSON (${response.status}).`);
        }
        if (!response.ok) {
          const message = (parsed as { error?: string } | null)?.error ?? `Request failed with ${response.status}.`;
          throw new Error(message);
        }
        setData(parsed as T);
        setLoading(false);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setError(reason instanceof Error ? reason.message : String(reason));
        setLoading(false);
      });
    return () => controller.abort();
  }, [path, tick]);
  const reload = useCallback(() => setTick((value) => value + 1), []);
  return { data, loading, error, reload };
}

export const useApi = useApiInternal;

export async function postJson<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    throw new Error("Server returned non-JSON response.");
  }
  if (!response.ok) {
    const message = (parsed as { error?: string } | null)?.error ?? `Request failed with ${response.status}.`;
    throw new Error(message);
  }
  return parsed as T;
}

export function buildQuery(params: Record<string, string | null | undefined>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== null && value !== undefined && value !== "") query.set(key, value);
  }
  const text = query.toString();
  return text ? `?${text}` : "";
}
