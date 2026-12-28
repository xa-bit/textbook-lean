import fs from "node:fs";
import path from "node:path";
import { SCHEMA_VERSION } from "./schemas.js";
import type { TextbookDb } from "./db.js";
import type { ChainProposalFile, ChainProposalEdge } from "./chain-proposals.js";
import { buildChapterFormulaIr } from "./chapter-ir.js";
import { getLatestVerification } from "./semantic.js";

export type ReasoningStepMode = "assumption" | "derivation" | "unresolved";

export interface ReasoningStepEvidence {
  sourceEquationNumber: string;
  targetEquationNumber: string;
  relation: string;
  rationale: string;
  evidenceQuote: string;
  evidenceLineStart: number;
  evidenceLineEnd: number;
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
  mode: ReasoningStepMode;
  premiseEquationNumbers: string[];
  relationLabels: string[];
  rationale: string;
  evidence: ReasoningStepEvidence[];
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
  provenance: {
    origin: string;
    provider: string;
    model: string;
    promptVersion: string;
    throughEquationNumber: string;
  };
  summary: {
    steps: number;
    assumptions: number;
    derivations: number;
    unresolved: number;
    leanVerified: number;
  };
  steps: ReasoningChainStep[];
}

function unique<T>(items: T[]): T[] {
  return [...new Set(items)];
}

/**
 * Turn an ordered chapter sequence into a readable, source-anchored chain.
 * The mode is intentionally simple: roots are assumptions/starting points,
 * linked targets are derivations, and unlinked targets are visible gaps. The
 * `lean` block is the latest verification state of the target equation; it is
 * never inferred from the existence of a candidate edge.
 */
export function buildChapterReasoningChain(args: {
  db: TextbookDb;
  bookId: string;
  chapterNumber: string;
  sequenceFile: ChainProposalFile;
  generatedAt?: string;
}): ChapterReasoningChain {
  const { db, bookId, chapterNumber, sequenceFile } = args;
  if (!sequenceFile.sequence) throw new Error("The reasoning chain needs a chain-sequence proposal with sequence steps.");
  if (sequenceFile.bookId && sequenceFile.bookId !== bookId) throw new Error("The sequence file belongs to a different book.");
  if (sequenceFile.sequence.chapterNumber !== chapterNumber) throw new Error("The sequence file belongs to a different chapter.");

  const bundle = buildChapterFormulaIr(db, bookId, chapterNumber);
  const byNumber = new Map(bundle.formulas.filter((formula) => formula.number !== null).map((formula) => [formula.number as string, formula]));
  const sectionTitle = new Map(bundle.sections.map((section) => [section.id, section.title]));
  const theoremRows = db.all<{ id: string; name: string }>(
    `SELECT id, name FROM lean_declarations WHERE book_id = ?`,
    bookId,
  );
  const theoremName = new Map(theoremRows.map((row) => [row.id, row.name]));

  const steps = sequenceFile.sequence.steps.map((step, index) => {
    const formula = byNumber.get(step.targetEquationNumber);
    if (!formula) throw new Error(`Sequence target not found in chapter ${chapterNumber}: ${step.targetEquationNumber}`);
    const resolution = step.resolution;
    const graphEvidence = sequenceFile.edges
      .filter((edge: ChainProposalEdge) => edge.targetEquationNumber === step.targetEquationNumber
        && step.parentEquationNumbers.includes(edge.sourceEquationNumber))
      .map((edge) => ({
        sourceEquationNumber: edge.sourceEquationNumber,
        targetEquationNumber: edge.targetEquationNumber,
        relation: edge.relation,
        rationale: edge.rationale,
        evidenceQuote: edge.evidenceQuote,
        evidenceLineStart: edge.evidenceLineStart,
        evidenceLineEnd: edge.evidenceLineEnd,
      }));
    const resolutionEvidence = resolution ? [{
      sourceEquationNumber: resolution.sourceEquationNumber,
      targetEquationNumber: step.targetEquationNumber,
      relation: resolution.relation ?? "specialize_source_model",
      rationale: resolution.explanation,
      evidenceQuote: resolution.sourceQuote,
      evidenceLineStart: resolution.sourceLineStart,
      evidenceLineEnd: resolution.sourceLineEnd,
    }] : [];
    const evidence = resolution ? resolutionEvidence : graphEvidence;
    const verification = formula.leanDeclarationId ? getLatestVerification(db, formula.leanDeclarationId) : undefined;
    const mode: ReasoningStepMode = resolution
      ? "derivation"
      : step.outcome === "root"
        ? "assumption"
        : step.outcome === "linked"
          ? "derivation"
          : "unresolved";
    const rationale = resolution
      ? resolution.explanation
      : step.outcome === "root"
        ? step.rootRationale ?? "The ordered extraction marked this equation as a new chain starting point."
        : evidence.length > 0
          ? unique(evidence.map((item) => item.rationale)).join(" ")
          : step.unresolved.join(" ");
    return {
      index: index + 1,
      targetEquationId: formula.id,
      targetEquationNumber: step.targetEquationNumber,
      equationLabel: `(${step.targetEquationNumber})`,
      targetLatex: formula.rawLatex,
      sectionNumber: formula.sectionNumber,
      sectionTitle: sectionTitle.get(formula.sectionId) ?? "",
      sourceLineStart: formula.lineStart,
      sourceLineEnd: formula.lineEnd,
      outcome: resolution ? "linked" : step.outcome,
      mode,
      premiseEquationNumbers: resolution ? [resolution.sourceEquationNumber] : step.parentEquationNumbers,
      relationLabels: unique(evidence.map((item) => item.relation)),
      rationale,
      evidence,
      unresolved: resolution ? [] : step.unresolved,
      lean: {
        kernelVerified: Boolean(verification?.kernelVerified),
        formalizationStatus: formula.formalizationStatus,
        semanticStatus: formula.semanticStatus,
        declarationId: formula.leanDeclarationId,
        theoremName: formula.leanDeclarationId ? theoremName.get(formula.leanDeclarationId) ?? null : null,
        checkedAt: verification?.checkedAt ?? null,
      },
    };
  });

  return {
    schemaVersion: SCHEMA_VERSION,
    kind: "chapter-reasoning-chain",
    generatedAt: args.generatedAt ?? new Date().toISOString(),
    bookId,
    chapterNumber,
    chapterTitle: bundle.chapter.title,
    note: "Source-grounded ordered argument. Assumptions are stated, links are candidate source readings, and the lean block reports only the latest kernel-verification state of the target equation. A linked step is not a Lean proof of the implication.",
    provenance: {
      origin: sequenceFile.provenance.origin,
      provider: sequenceFile.provenance.provider,
      model: sequenceFile.provenance.model,
      promptVersion: sequenceFile.provenance.promptVersion,
      throughEquationNumber: sequenceFile.sequence.throughEquationNumber,
    },
    summary: {
      steps: steps.length,
      assumptions: steps.filter((step) => step.mode === "assumption").length,
      derivations: steps.filter((step) => step.mode === "derivation").length,
      unresolved: steps.filter((step) => step.mode === "unresolved").length,
      leanVerified: steps.filter((step) => step.lean.kernelVerified).length,
    },
    steps,
  };
}

export function chapterReasoningChainPath(workspacePath: string, bookId: string, chapterNumber: string): string {
  return path.join(workspacePath, "books", bookId, "chapters", `chapter-${chapterNumber}-reasoning-chain.json`);
}

export function loadChapterReasoningChain(workspacePath: string, db: TextbookDb, chapterId: string): ChapterReasoningChain | undefined {
  const row = db.get<{ book_id: string; number: string }>(
    `SELECT book_id, number FROM chapters WHERE id = ?`,
    chapterId,
  );
  if (!row) return undefined;
  const file = chapterReasoningChainPath(workspacePath, row.book_id, row.number);
  if (!fs.existsSync(file)) return undefined;
  const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as ChapterReasoningChain;
  if (parsed.kind !== "chapter-reasoning-chain") return undefined;
  return parsed;
}
