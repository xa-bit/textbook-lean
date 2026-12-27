import fs from "node:fs";
import path from "node:path";
import type { TextbookDb } from "./db.js";
import { EXPLICIT_REFERENCE_METHOD } from "./derivation-chain.js";
import { LLM_PARENT_SELECTION_METHOD } from "./chain-proposals.js";

export interface ChainCandidateArtifactRow {
  id: string;
  targetEquationId: string;
  sourceEquationId: string;
  method: string;
  origin: string;
  relation: string;
  rationale: string;
  referenceText: string;
  evidenceText: string;
  evidenceLineStart: number;
  evidenceLineEnd: number;
  status: string;
  model: string | null;
  promptVersion: string | null;
  createdAt: string;
}

export function loadChainCandidateArtifactRows(db: TextbookDb, bookId: string): ChainCandidateArtifactRow[] {
  return db.all<Record<string, unknown>>(
    `SELECT id, target_equation_id, source_equation_id, method, origin, relation, rationale,
            reference_text, evidence_text, evidence_line_start, evidence_line_end,
            status, model, prompt_version, created_at
     FROM derivation_chain_candidates WHERE book_id = ?
     ORDER BY evidence_line_start, evidence_line_end, target_equation_id, source_equation_id, id`,
    bookId,
  ).map((row) => ({
    id: String(row.id),
    targetEquationId: String(row.target_equation_id),
    sourceEquationId: String(row.source_equation_id),
    method: String(row.method),
    origin: String(row.origin),
    relation: String(row.relation),
    rationale: String(row.rationale),
    referenceText: String(row.reference_text),
    evidenceText: String(row.evidence_text),
    evidenceLineStart: Number(row.evidence_line_start),
    evidenceLineEnd: Number(row.evidence_line_end),
    status: String(row.status),
    model: (row.model as string | null) ?? null,
    promptVersion: (row.prompt_version as string | null) ?? null,
    createdAt: String(row.created_at),
  }));
}

export function writeChainCandidateArtifact(
  db: TextbookDb,
  bookDir: string,
  bookId: string,
  generatedAt: string,
): number {
  const links = loadChainCandidateArtifactRows(db, bookId);
  const selectedSections = db.all<{ number: string }>(
    `SELECT number FROM sections WHERE book_id = ? AND selected = 1 ORDER BY number`,
    bookId,
  ).map((row) => row.number);
  const target = path.join(bookDir, "chains", "candidates.json");
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, JSON.stringify({
    schemaVersion: "1.0.0",
    bookId,
    generatedAt,
    status: "experimental_candidates",
    methods: [EXPLICIT_REFERENCE_METHOD, LLM_PARENT_SELECTION_METHOD],
    note: "Explicit citations and LLM-proposed parent links are unverified candidates, not Lean-checked derivation steps.",
    selectedSections,
    total: links.length,
    links,
  }, null, 2) + "\n");
  return links.length;
}
