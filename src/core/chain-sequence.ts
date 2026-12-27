import type { AppConfig } from "./config.js";
import type { TextbookDb } from "./db.js";
import { ModelClient } from "./models.js";
import {
  ChainProposalFileSchema,
  LLM_PROPOSAL_ORIGIN,
  type ChainProposalFile,
  type ChainSequenceStep,
} from "./chain-proposals.js";
import {
  buildChainExtractorMessages,
  locateEvidenceLines,
  parseChainExtractorResponse,
  readBookSourceLines,
  type ChainExtractorEquationContext,
} from "./chain-llm.js";

interface LabelParts {
  chapter: number;
  number: number;
  suffix: string;
}

function parseLabel(label: string): LabelParts | null {
  const match = /^(\d+)\.(\d+)([a-z]*)$/i.exec(label.trim());
  return match ? {
    chapter: Number(match[1]),
    number: Number(match[2]),
    suffix: (match[3] ?? "").toLowerCase(),
  } : null;
}

function compareBase(a: LabelParts, b: LabelParts): number {
  return a.chapter - b.chapter || a.number - b.number;
}

function inRange(label: LabelParts, from: LabelParts | null, through: LabelParts | null): boolean {
  if (from) {
    const base = compareBase(label, from);
    if (base < 0) return false;
    if (base === 0 && (label.suffix || "") < (from.suffix || "")) return false;
  }
  if (through) {
    const base = compareBase(label, through);
    if (base > 0) return false;
    if (base === 0 && through.suffix && label.suffix > through.suffix) return false;
  }
  return true;
}

interface SequenceRow extends ChainExtractorEquationContext {
  id: string;
  equationNumber: string;
  raw: string;
  lineStart: number;
  lineEnd: number;
  surroundingText: string;
}

function loadSequenceRows(db: TextbookDb, bookId: string, chapterNumber: string): SequenceRow[] {
  return db.all<Record<string, unknown>>(
    `SELECT id, equation_number, raw, line_start, line_end, surrounding_text
     FROM equations WHERE book_id = ? AND equation_number IS NOT NULL
     ORDER BY line_start, id`,
    bookId,
  ).map((row) => ({
    id: String(row.id),
    equationNumber: String(row.equation_number),
    raw: String(row.raw),
    lineStart: Number(row.line_start),
    lineEnd: Number(row.line_end),
    surroundingText: String(row.surrounding_text ?? ""),
  })).filter((row) => parseLabel(row.equationNumber)?.chapter === Number(chapterNumber));
}

export interface ChainSequenceOptions {
  db: TextbookDb;
  config: AppConfig;
  bookId: string;
  chapterNumber: string;
  fromEquationNumber?: string;
  throughEquationNumber: string;
}

/**
 * Process the equations in a chapter in natural formula order. Each model call
 * sees only equations already accepted as connected (linked or declared root),
 * and also receives the accepted graph built so far. This makes a failed link
 * visible and prevents later formulas from being proposed as isolated islands.
 */
export async function extractOrderedChainSequenceWithModel(
  options: ChainSequenceOptions,
): Promise<ChainProposalFile> {
  const { db, config, bookId, chapterNumber, throughEquationNumber } = options;
  const client = new ModelClient(db, config);
  if (!client.isConfigured("chain_extractor")) {
    throw new Error("Role 'chain_extractor' is not configured; use models.default or configure the role.");
  }

  const allRows = loadSequenceRows(db, bookId, chapterNumber);
  const parsed = new Map<string, LabelParts>();
  for (const row of allRows) parsed.set(row.equationNumber, parseLabel(row.equationNumber)!);
  const fromLabel = options.fromEquationNumber ? parseLabel(options.fromEquationNumber) : null;
  const throughLabel = parseLabel(throughEquationNumber);
  if (!throughLabel) throw new Error(`Invalid through equation number: ${throughEquationNumber}`);
  if (options.fromEquationNumber && !fromLabel) throw new Error(`Invalid from equation number: ${options.fromEquationNumber}`);

  const rows = allRows
    .filter((row) => inRange(parsed.get(row.equationNumber)!, fromLabel, throughLabel))
    // Follow the original page/column order, not an invented label sort. In the
    // GFD source 2.1a and 2.2a share the first display block, then 2.1b/2.2b
    // share the next one; 2.2a cannot use a later block as its parent.
    .sort((a, b) => a.lineStart - b.lineStart || a.id.localeCompare(b.id));
  if (rows.length === 0) throw new Error(`No numbered equations in chapter ${chapterNumber} match the requested range.`);

  const lines = readBookSourceLines(config, db, bookId);
  const acceptedNumbers = new Set<string>();
  const roots: string[] = [];
  const previousEdges: Array<{ sourceEquationNumber: string; targetEquationNumber: string; relation: string }> = [];
  const steps: ChainSequenceStep[] = [];
  const outputEdges: NonNullable<ChainProposalFile["edges"]> = [];
  const unresolvedAll: string[] = [];
  let provider = "";
  let model = "";
  let promptVersion = "";

  for (let index = 0; index < rows.length; index += 1) {
    const target = rows[index]!;
    const candidates = rows.slice(0, index).filter((row) =>
      acceptedNumbers.has(row.equationNumber) && row.lineStart <= target.lineEnd);
    const context = {
      target,
      candidates,
      sequence: {
        chapterNumber,
        step: index + 1,
        totalSteps: rows.length,
        previousRoots: [...roots],
        previousEdges: [...previousEdges],
      },
    };
    const completion = await client.complete(
      "chain_extractor",
      buildChainExtractorMessages(context),
      JSON.stringify({ context, promptMode: "ordered-chapter-chain-v1" }),
    );
    provider = completion.provider;
    model = completion.model;
    promptVersion = completion.promptVersion;
    const response = parseChainExtractorResponse(completion.text);
    if (response.targetEquationNumber !== target.equationNumber) {
      throw new Error(`Model returned target ${response.targetEquationNumber}; expected ${target.equationNumber}.`);
    }
    const allowed = new Map(candidates.map((candidate) => [candidate.equationNumber, candidate]));
    const stepUnresolved = response.unresolved.map((item) => `(${target.equationNumber}) ${item}`);
    const stepEdges: NonNullable<ChainProposalFile["edges"]> = [];
    for (const parent of response.parents) {
      if (!allowed.has(parent.sourceEquationNumber)) {
        throw new Error(`Sequential step ${target.equationNumber}: model chose disallowed parent ${parent.sourceEquationNumber}.`);
      }
      const location = locateEvidenceLines(lines, parent.evidenceQuote, target.lineEnd);
      if (!location) {
        stepUnresolved.push(`Evidence quote for ${parent.sourceEquationNumber} -> ${target.equationNumber} was not found before the target; the edge was not accepted.`);
        continue;
      }
      stepEdges.push({
        sourceEquationNumber: parent.sourceEquationNumber,
        targetEquationNumber: target.equationNumber,
        relation: parent.relation,
        rationale: parent.rationale,
        evidenceQuote: parent.evidenceQuote,
        evidenceLineStart: location.lineStart,
        evidenceLineEnd: location.lineEnd,
      });
    }

    const parentNumbers = [...new Set(stepEdges.map((edge) => edge.sourceEquationNumber))];
    const isEmpty = parentNumbers.length === 0;
    const isRoot = isEmpty && (response.startsNewChain === true || (index === 0 && response.parents.length === 0));
    const outcome: ChainSequenceStep["outcome"] = !isEmpty ? "linked" : isRoot ? "root" : "unlinked";
    if (outcome === "root") {
      roots.push(target.equationNumber);
      acceptedNumbers.add(target.equationNumber);
    } else if (outcome === "linked") {
      acceptedNumbers.add(target.equationNumber);
      previousEdges.push(...stepEdges.map((edge) => ({
        sourceEquationNumber: edge.sourceEquationNumber,
        targetEquationNumber: edge.targetEquationNumber,
        relation: edge.relation,
      })));
    } else {
      stepUnresolved.push("No accepted parent linked this formula to the previously accepted chain; the model did not declare it a new starting point.");
    }
    outputEdges.push(...stepEdges);
    steps.push({
      targetEquationNumber: target.equationNumber,
      outcome,
      startsNewChain: outcome === "root",
      parentEquationNumbers: parentNumbers,
      ...(response.rootRationale ? { rootRationale: response.rootRationale } : {}),
      unresolved: stepUnresolved,
    });
    unresolvedAll.push(...stepUnresolved);
  }

  return ChainProposalFileSchema.parse({
    schemaVersion: "1.0.0",
    kind: "derivation-chain-llm-proposal",
    bookId,
    provenance: {
      origin: LLM_PROPOSAL_ORIGIN,
      provider,
      model,
      promptVersion,
      note: `Ordered chapter-chain extraction (ordered-chapter-chain-v1): chapter ${chapterNumber}, through ${throughEquationNumber}. Each step saw the accepted graph built by the earlier steps. All edges remain unverified candidates.`,
    },
    edges: outputEdges,
    rejectedCandidates: [],
    unresolved: unresolvedAll,
    sequence: {
      mode: "ordered-chapter-chain",
      chapterNumber,
      ...(options.fromEquationNumber ? { fromEquationNumber: options.fromEquationNumber } : {}),
      throughEquationNumber,
      steps,
    },
  });
}
