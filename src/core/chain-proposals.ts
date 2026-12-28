import fs from "node:fs";
import { z } from "zod";
import type { TextbookDb } from "./db.js";
import { shortHash } from "./ids.js";

/** A proposal produced by a configured LLM and written to a JSON file. */
export const LLM_PROPOSAL_ORIGIN = "llm_proposal" as const;
/** A recorded LLM proposal used when no live provider is available. */
export const RECORDED_LLM_PROPOSAL_ORIGIN = "recorded_llm_proposal" as const;
export const LLM_PARENT_SELECTION_METHOD = "llm_parent_selection" as const;

export const ChainProposalEdgeSchema = z.object({
  sourceEquationNumber: z.string().min(1),
  targetEquationNumber: z.string().min(1),
  relation: z.string().min(1),
  rationale: z.string().min(1),
  evidenceQuote: z.string().min(1),
  evidenceLineStart: z.number().int().positive(),
  evidenceLineEnd: z.number().int().positive(),
});

export const RejectedChainProposalSchema = z.object({
  sourceEquationNumber: z.string().min(1),
  targetEquationNumber: z.string().min(1),
  reason: z.string().min(1),
});

export const ChainGapResolutionSchema = z.object({
  status: z.literal("resolved"),
  sourceEquationNumber: z.string().min(1),
  sourceQuote: z.string().min(1),
  sourceLineStart: z.number().int().positive(),
  sourceLineEnd: z.number().int().positive(),
  relation: z.string().min(1).optional(),
  explanation: z.string().min(1),
  premises: z.array(z.string()).default([]),
  leanTheorem: z.string().min(1),
});

export const ChainSequenceStepSchema = z.object({
  targetEquationNumber: z.string().min(1),
  outcome: z.enum(["root", "linked", "unlinked"]),
  startsNewChain: z.boolean(),
  parentEquationNumbers: z.array(z.string()),
  rootRationale: z.string().optional(),
  unresolved: z.array(z.string()).default([]),
  /** A later checked resolution of an initially unlinked ordered step. The
   * original outcome stays recorded; this overlay is used only by the
   * reasoning-chain reader. */
  resolution: ChainGapResolutionSchema.optional(),
});


export const ChainSequenceSchema = z.object({
  mode: z.literal("ordered-chapter-chain"),
  chapterNumber: z.string().min(1),
  fromEquationNumber: z.string().optional(),
  throughEquationNumber: z.string().min(1),
  steps: z.array(ChainSequenceStepSchema),
});

export const ChainProposalFileSchema = z.object({
  schemaVersion: z.string().min(1),
  kind: z.literal("derivation-chain-llm-proposal"),
  bookId: z.string().optional(),
  provenance: z.object({
    origin: z.enum([LLM_PROPOSAL_ORIGIN, RECORDED_LLM_PROPOSAL_ORIGIN]),
    provider: z.string().min(1),
    model: z.string().min(1),
    promptVersion: z.string().min(1),
    note: z.string().optional(),
  }),
  edges: z.array(ChainProposalEdgeSchema),
  rejectedCandidates: z.array(RejectedChainProposalSchema).optional().default([]),
  unresolved: z.array(z.string()).optional().default([]),
  sequence: ChainSequenceSchema.optional(),
});

export type ChainProposalEdge = z.infer<typeof ChainProposalEdgeSchema>;
export type ChainSequenceStep = z.infer<typeof ChainSequenceStepSchema>;
export type ChainProposalFile = z.infer<typeof ChainProposalFileSchema>;

export function loadChainProposalFile(filePath: string): ChainProposalFile {
  const raw = JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
  const parsed = ChainProposalFileSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`Invalid chain proposal file ${filePath}: ${parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
      .join("; ")}`);
  }
  return parsed.data;
}

export interface ApplyChainProposalOptions {
  db: TextbookDb;
  bookId: string;
  proposalFile: ChainProposalFile;
  lines: string[];
  now: string;
}

export interface AppliedChainProposalSummary {
  inserted: number;
  skippedAsDuplicate: number;
  rejectedCandidates: number;
  unresolved: string[];
  origin: string;
  model: string;
  promptVersion: string;
}

function normalizeEvidenceText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

/**
 * Apply only after checking source anchors. A malformed edge aborts the whole
 * proposal file; it is never silently dropped or turned into a verified step.
 */
export function applyChainProposalFile(options: ApplyChainProposalOptions): AppliedChainProposalSummary {
  const { db, bookId, proposalFile, lines, now } = options;
  if (proposalFile.bookId && proposalFile.bookId !== bookId) {
    throw new Error(`Chain proposal targets book ${proposalFile.bookId}, not ${bookId}.`);
  }

  const equations = db.all<{ id: string; equation_number: string | null; line_start: number }>(
    `SELECT id, equation_number, line_start FROM equations WHERE book_id = ? AND equation_number IS NOT NULL`,
    bookId,
  );
  const byNumber = new Map<string, Array<{ id: string; lineStart: number }>>();
  for (const equation of equations) {
    if (!equation.equation_number) continue;
    const bucket = byNumber.get(equation.equation_number) ?? [];
    bucket.push({ id: equation.id, lineStart: Number(equation.line_start) });
    byNumber.set(equation.equation_number, bucket);
  }

  const existing = new Set(
    db.all<{ source_equation_id: string; target_equation_id: string }>(
      `SELECT source_equation_id, target_equation_id FROM derivation_chain_candidates WHERE book_id = ?`,
      bookId,
    ).map((row) => `${row.source_equation_id}|${row.target_equation_id}`),
  );

  let inserted = 0;
  let skippedAsDuplicate = 0;

  for (const [index, edge] of proposalFile.edges.entries()) {
    const sources = byNumber.get(edge.sourceEquationNumber);
    const targets = byNumber.get(edge.targetEquationNumber);
    if (!sources || sources.length !== 1) {
      throw new Error(`Proposal edge ${index + 1}: source (${edge.sourceEquationNumber}) is not a unique numbered equation.`);
    }
    if (!targets || targets.length !== 1) {
      throw new Error(`Proposal edge ${index + 1}: target (${edge.targetEquationNumber}) is not a unique numbered equation.`);
    }
    const source = sources[0]!;
    const target = targets[0]!;
    const sameBlockEarlier = source.lineStart === target.lineStart && source.id.localeCompare(target.id) < 0;
    const backward = source.lineStart < target.lineStart || sameBlockEarlier;
    if (source.id === target.id || !backward) {
      throw new Error(`Proposal edge ${index + 1}: ${edge.sourceEquationNumber} -> ${edge.targetEquationNumber} is not an earlier source relation.`);
    }
    if (
      edge.evidenceLineStart < 1
      || edge.evidenceLineEnd < edge.evidenceLineStart
      || edge.evidenceLineEnd > lines.length
    ) {
      throw new Error(`Proposal edge ${index + 1}: evidence line range ${edge.evidenceLineStart}-${edge.evidenceLineEnd} is outside the source.`);
    }
    const evidenceScope = lines.slice(edge.evidenceLineStart - 1, edge.evidenceLineEnd).join("\n");
    if (!normalizeEvidenceText(evidenceScope).includes(normalizeEvidenceText(edge.evidenceQuote))) {
      throw new Error(
        `Proposal edge ${index + 1}: quoted evidence was not found at lines ${edge.evidenceLineStart}-${edge.evidenceLineEnd} for ${edge.sourceEquationNumber} -> ${edge.targetEquationNumber}.`,
      );
    }

    const pair = `${source.id}|${target.id}`;
    if (existing.has(pair)) {
      skippedAsDuplicate += 1;
      continue;
    }
    existing.add(pair);

    const id = `${bookId}-chain-${shortHash([
      source.id,
      target.id,
      proposalFile.provenance.origin,
      edge.relation,
      edge.evidenceLineStart,
      edge.evidenceLineEnd,
      edge.evidenceQuote,
      edge.rationale,
    ].join("|"), 16)}`;

    db.run(
      `INSERT INTO derivation_chain_candidates(
         id, book_id, target_equation_id, source_equation_id, method,
         reference_text, evidence_text, evidence_line_start, evidence_line_end,
         status, origin, relation, rationale, model, prompt_version, created_at
       ) VALUES (?, ?, ?, ?, ?, '', ?, ?, ?, 'candidate', ?, ?, ?, ?, ?, ?)`,
      id,
      bookId,
      target.id,
      source.id,
      LLM_PARENT_SELECTION_METHOD,
      edge.evidenceQuote,
      edge.evidenceLineStart,
      edge.evidenceLineEnd,
      proposalFile.provenance.origin,
      edge.relation,
      edge.rationale,
      proposalFile.provenance.model,
      proposalFile.provenance.promptVersion,
      now,
    );
    inserted += 1;
  }

  return {
    inserted,
    skippedAsDuplicate,
    rejectedCandidates: proposalFile.rejectedCandidates?.length ?? 0,
    unresolved: proposalFile.unresolved ?? [],
    origin: proposalFile.provenance.origin,
    model: proposalFile.provenance.model,
    promptVersion: proposalFile.provenance.promptVersion,
  };
}
