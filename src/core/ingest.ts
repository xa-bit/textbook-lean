import fs from "node:fs";
import path from "node:path";
import type { AppConfig } from "./config.js";
import type { TextbookDb } from "./db.js";
import { shortHash, sha256, portableId, nowIso, ensureDir } from "./ids.js";
import {
  extractUnits,
  extractVariableTokens,
  extractedSurroundingText,
  normalizeLatexExpression,
  parseBookStructure,
  parseSectionBlocks,
  splitEquationBlock,
  isStructuralFragment,
} from "./source.js";
import type {
  Book,
  Equation,
  EquationCategory,
  SourcePassage,
} from "./schemas.js";
import { SCHEMA_VERSION } from "./schemas.js";
import { readPdfAsMarkdown } from "./pdf.js";
import {
  EXPLICIT_REFERENCE_METHOD,
  extractExplicitReferenceCandidates,
  type ExtractedChainCandidate,
} from "./derivation-chain.js";
import {
  LLM_PARENT_SELECTION_METHOD,
  applyChainProposalFile,
  loadChainProposalFile,
  type AppliedChainProposalSummary,
} from "./chain-proposals.js";
import {
  adaptLatexSource,
  adaptPlainTextSource,
  deriveSourceTitle,
} from "./adapters.js";

export interface BookSelection {
  chapters?: string[];
  sections?: string[];
}

export interface BookRunInput {
  title?: string;
  sourcePath: string;
  bookSlug?: string;
  selection?: BookSelection | null;
  formalizationsPath?: string;
  /** Optional recorded LLM chain-proposal JSON, validated against this source. */
  chainProposalsPath?: string;
}

export interface IngestResult {
  book: Book;
  equations: Equation[];
  passages: SourcePassage[];
  selectedSections: string[];
  chapterRows: number;
  sectionRows: number;
  bookDir: string;
  sourceText: string;
  format: Book["sourceFormat"];
}

const MIME_FORMATS: Record<string, Book["sourceFormat"]> = {
  ".md": "markdown",
  ".markdown": "markdown",
  ".tex": "latex",
  ".latex": "latex",
  ".txt": "text",
  ".pdf": "pdf",
  ".docx": "docx",
};

export function detectSourceFormat(sourcePath: string): Book["sourceFormat"] {
  const ext = path.extname(sourcePath).toLowerCase();
  const format = MIME_FORMATS[ext];
  if (!format) {
    throw new Error(
      `Unsupported source format for ${sourcePath}. Supported extensions: ${Object.keys(MIME_FORMATS).join(", ")}`,
    );
  }
  return format;
}

function chapterIdFor(bookId: string, chapterNumber: string): string {
  return `${bookId}-ch${chapterNumber.padStart(2, "0")}`;
}

function sectionIdFor(bookId: string, chapterNumber: string, sectionNumber: string): string {
  return `${chapterIdFor(bookId, chapterNumber)}-sec${sectionNumber}`;
}

function classifyEquation(raw: string, context: string): EquationCategory {
  const expression = raw.replace(/\s+/g, " ");
  const lower = `${context}\n${expression}`.toLowerCase();
  if (/equation of state/.test(lower)) return "physical_model_equation";
  if (/\bconservation\b|\bbudget\b|\bconstitutive\b|\bbalance law\b|\bphysical law\b/.test(lower)) {
    return "physical_model_equation";
  }
  if (/\bapproximately\b|\bapproximation\b|\blineariz|\bneglect|\bassum(?:e|ed|ing) that\b/.test(lower) &&
      /small|first order|leading order|higher order|omitt/.test(lower)) {
    return "approximation";
  }
  if (/\\partial\b|\bfrac\s*\{\s*d\s*\}/.test(expression)) {
    return "differential_or_integral_equation";
  }
  if (/\bwe define\b|\bis defined as\b|\bdefinition\b/.test(lower)) return "definition";
  if (/\btheorem\b|\blemma\b|\bproposition\b/.test(lower)) return "lemma_or_proposition";
  return "unknown";
}

function extractionConfidence(
  labelStyle: "tag" | "inline_label" | "none",
  format: Book["sourceFormat"],
): number {
  let base = format === "pdf" ? 0.62
    : format === "text" ? 0.52
      : format === "latex" ? 0.88
        : 0.9;
  if (labelStyle === "tag") base += 0.05;
  else if (labelStyle === "inline_label") base += 0.02;
  else base -= 0.08;
  return Number(Math.max(0.1, Math.min(0.99, base)).toFixed(2));
}

function writeJsonArtifact(bookDir: string, relPath: string, value: unknown): void {
  const target = path.join(bookDir, relPath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, JSON.stringify(value, null, 2) + "\n");
}

function writeJsonlArtifact(bookDir: string, relPath: string, rows: unknown[]): void {
  const target = path.join(bookDir, relPath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, rows.map((row) => JSON.stringify(row)).join("\n") + (rows.length ? "\n" : ""));
}

export function prepareBookDirectories(bookDir: string): void {
  for (const dir of [
    "source",
    "extracted",
    "catalog",
    "derivations",
    "chains",
    "assumptions",
    "symbols",
    "lean",
    "review",
    "reports",
  ]) {
    ensureDir(path.join(bookDir, dir));
  }
  const overview = path.join(bookDir, "overview.md");
  if (!fs.existsSync(overview)) {
    fs.writeFileSync(overview, "# Book overview\n\nProcessing has not completed yet.\n");
  }
}

export async function readBookSource(
  sourcePath: string,
  format: Book["sourceFormat"],
): Promise<{ text: string; extractionMethod: string }> {
  if (format === "docx") {
    throw new Error(
      "DOCX ingestion is not enabled in this release. Convert the source to Markdown, LaTeX, text, or PDF and retry.",
    );
  }
  if (format === "pdf") {
    const result = await readPdfAsMarkdown(sourcePath);
    return { text: result.markdown, extractionMethod: result.method };
  }
  return { text: fs.readFileSync(sourcePath, "utf8"), extractionMethod: "native-text" };
}

function selectionContains(
  selection: BookSelection | null | undefined,
  chapterNumber: string,
  sectionNumber: string,
): boolean {
  if (!selection) return true;
  const chapters = selection.chapters ?? [];
  const sections = selection.sections ?? [];
  if (chapters.length === 0 && sections.length === 0) return true;
  return chapters.includes(chapterNumber) || sections.includes(sectionNumber);
}

export async function ingestBook(
  db: TextbookDb,
  config: AppConfig,
  input: BookRunInput,
): Promise<IngestResult> {
  const sourcePath = path.resolve(input.sourcePath);
  if (!fs.existsSync(sourcePath)) throw new Error(`Source file not found: ${sourcePath}`);
  const format = detectSourceFormat(sourcePath);
  const sourceBytes = fs.readFileSync(sourcePath);
  const sourceSha = sha256(sourceBytes);

  const { text: extractedText, extractionMethod } = await readBookSource(sourcePath, format);
  const text = format === "latex"
    ? adaptLatexSource(extractedText)
    : format === "text"
      ? adaptPlainTextSource(extractedText)
      : extractedText;
  const adaptationMethod = format === "latex"
    ? "line-preserving-latex-adapter"
    : format === "text"
      ? "line-preserving-plain-text-adapter"
      : null;
  const fullExtractionMethod = adaptationMethod
    ? `${extractionMethod}+${adaptationMethod}`
    : extractionMethod;
  const title = deriveSourceTitle(format, extractedText, sourcePath, input.title);
  const slug = portableId(input.bookSlug ?? title, 40);
  const bookId = `book_${slug}_${sourceSha.slice(0, 8)}`;
  const bookDir = path.join(config.workspacePath, "books", bookId);
  prepareBookDirectories(bookDir);

  const originalCopy = path.join(bookDir, "source", path.basename(sourcePath));
  if (!fs.existsSync(originalCopy) || sha256(fs.readFileSync(originalCopy)) !== sourceSha) {
    fs.copyFileSync(sourcePath, originalCopy);
  }
  if (format === "pdf") {
    fs.writeFileSync(path.join(bookDir, "source", "extracted.md"), text);
  }

  const structure = parseBookStructure(text);
  if (structure.chapters.length === 0) {
    throw new Error(
      "No '# Chapter N' headings were found. textbook-lean needs explicit chapter and numbered section headings; it refuses to invent structure.",
    );
  }
  const selectedSections = structure.sections.filter((section) =>
    selectionContains(input.selection, section.chapterNumber, section.number),
  );
  if (selectedSections.length === 0) {
    throw new Error(
      "The requested selection matched no numbered sections. No equations were extracted.",
    );
  }

  const now = nowIso();
  const lines = text.split(/\r?\n/);
  const equations: Equation[] = [];
  const passages: SourcePassage[] = [];
  const chapterEquationCounters = new Map<string, number>();
  let chainCandidates: Array<ExtractedChainCandidate & { id: string }> = [];
  let appliedChainProposals: AppliedChainProposalSummary | null = null;
  const docsBySection = new Map<string, { selected: boolean }>();
  for (const section of structure.sections) {
    docsBySection.set(
      `${section.chapterNumber}:${section.number}`,
      { selected: selectionContains(input.selection, section.chapterNumber, section.number) },
    );
  }

  db.transaction(() => {
    // Catalogue rows for a source are rebuilt deterministically. Human review
    // history is intentionally preserved: reviews are an audit trail and are not
    // silently discarded when a source is re-ingested.
    const deletes: Array<[string, number]> = [
      [`DELETE FROM equation_symbols WHERE equation_id IN (SELECT id FROM equations WHERE book_id = ?)`, 1],
      [`DELETE FROM equation_assumptions WHERE equation_id IN (SELECT id FROM equations WHERE book_id = ?)`, 1],
      [`DELETE FROM equation_narratives WHERE equation_id IN (SELECT id FROM equations WHERE book_id = ?)`, 1],
      [`DELETE FROM equation_comparisons WHERE equation_id IN (SELECT id FROM equations WHERE book_id = ?)`, 1],
      [`DELETE FROM semantic_reviews WHERE declaration_id IN (SELECT id FROM lean_declarations WHERE book_id = ?)
         OR equation_id IN (SELECT id FROM equations WHERE book_id = ?)`, 2],
      [`DELETE FROM proof_attempts WHERE declaration_id IN (SELECT id FROM lean_declarations WHERE book_id = ?)`, 1],
      [`DELETE FROM verification_results WHERE declaration_id IN (SELECT id FROM lean_declarations WHERE book_id = ?)`, 1],
      [`DELETE FROM derivation_steps WHERE derivation_id IN (SELECT id FROM derivations WHERE book_id = ?)`, 1],
      [`DELETE FROM derivation_chain_candidates WHERE book_id = ?`, 1],
      [`DELETE FROM formalization_specs WHERE equation_id IN (SELECT id FROM equations WHERE book_id = ?)`, 1],
      [`DELETE FROM lean_declarations WHERE book_id = ?`, 1],
      [`DELETE FROM derivations WHERE book_id = ?`, 1],
      [`DELETE FROM symbols WHERE book_id = ?`, 1],
      [`DELETE FROM assumptions WHERE book_id = ?`, 1],
      [`DELETE FROM equations WHERE book_id = ?`, 1],
      [`DELETE FROM source_passages WHERE book_id = ?`, 1],
      [`DELETE FROM sections WHERE book_id = ?`, 1],
      [`DELETE FROM chapters WHERE book_id = ?`, 1],
      [`DELETE FROM coverage_ledger WHERE book_id = ?`, 1],
    ];
    for (const [sql, count] of deletes) {
      db.run(sql, ...Array.from({ length: count }, () => bookId));
    }

    db.run(
      `INSERT INTO books(id, title, source_path, source_sha256, source_format, selection_json, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'ingested', ?)
       ON CONFLICT(id) DO UPDATE SET title=excluded.title, source_path=excluded.source_path,
         source_sha256=excluded.source_sha256, source_format=excluded.source_format,
         selection_json=excluded.selection_json, status='ingested'`,
      bookId,
      title,
      sourcePath,
      sourceSha,
      format,
      JSON.stringify(input.selection ?? null),
      now,
    );

    for (const chapter of structure.chapters) {
      db.run(
        `INSERT INTO chapters(id, book_id, number, title, ordinal) VALUES (?, ?, ?, ?, ?)`,
        chapterIdFor(bookId, chapter.number),
        bookId,
        chapter.number,
        chapter.title || `Chapter ${chapter.number}`,
        chapter.ordinal,
      );
    }

    for (const section of structure.sections) {
      const selected = docsBySection.get(`${section.chapterNumber}:${section.number}`)?.selected ?? false;
      db.run(
        `INSERT INTO sections(id, book_id, chapter_id, number, title, line_start, line_end, selected)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        sectionIdFor(bookId, section.chapterNumber, section.number),
        bookId,
        chapterIdFor(bookId, section.chapterNumber),
        section.number,
        section.title,
        section.lineStart,
        section.lineEnd,
        selected ? 1 : 0,
      );
    }

    for (const section of selectedSections) {
      const chapterId = chapterIdFor(bookId, section.chapterNumber);
      const sectionId = sectionIdFor(bookId, section.chapterNumber, section.number);
      const blocks = parseSectionBlocks(lines, section.lineStart, section.lineEnd);

      for (const block of blocks) {
        if (block.kind === "paragraph" || block.kind === "figure_caption") {
          const passage: SourcePassage = {
            schemaVersion: SCHEMA_VERSION,
            id: `${bookId}-${sectionId}-line${block.lineStart}-${shortHash(block.text, 6)}`,
            bookId,
            chapterId,
            sectionId,
            kind: block.kind === "figure_caption" ? "figure_caption" : "body",
            text: block.text,
            lineStart: block.lineStart,
            lineEnd: block.lineEnd,
            page: block.page,
            sha256: sha256(block.text),
          };
          passages.push(passage);
          db.run(
            `INSERT INTO source_passages(id, book_id, chapter_id, section_id, kind, text, line_start, line_end, page, sha256)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            passage.id,
            passage.bookId,
            passage.chapterId,
            passage.sectionId,
            passage.kind,
            passage.text,
            passage.lineStart,
            passage.lineEnd,
            passage.page,
            passage.sha256,
          );
        }
      }

      for (let blockIndex = 0; blockIndex < blocks.length; blockIndex += 1) {
        const block = blocks[blockIndex]!;
        if (block.kind !== "equation") continue;
        const surroundingText = extractedSurroundingText(blocks, blockIndex);
        const segments = splitEquationBlock(block.text).filter(
          (segment) => !isStructuralFragment(segment.latex),
        );
        for (const segment of segments) {
          const sequence = (chapterEquationCounters.get(section.chapterNumber) ?? 0) + 1;
          chapterEquationCounters.set(section.chapterNumber, sequence);
          const equationId = `${chapterId}-eq${String(sequence).padStart(3, "0")}`;
          const raw = segment.latex;
          const category = classifyEquation(raw, surroundingText);
          const notes: string[] = [];
          if (!segment.equationNumber) notes.push("No equation number was recoverable.");
          if (segment.labelStyle === "inline_label") notes.push("Equation label was embedded inline in OCR-style LaTeX.");
          if (segment.labelStyle === "tag") notes.push("Equation label recovered from LaTeX \\tag.");
          notes.push(
            block.page === null
              ? "Page number unavailable in the source extraction; line range is preserved."
              : `Page number preserved from source extraction (page ${block.page}).`,
          );
          if (format === "text") {
            notes.push("Plain-text extraction wraps formula-like lines without converting notation; raw text remains authoritative.");
          }
          if (format === "latex") {
            notes.push("LaTeX environments were mapped to display-math delimiters by a line-preserving adapter; original source remains authoritative.");
          }
          const equation: Equation = {
            schemaVersion: SCHEMA_VERSION,
            id: equationId,
            bookId,
            chapterId,
            sectionId,
            source: {
              sourceFile: sourcePath,
              page: block.page,
              section: section.number,
              equationNumber: segment.equationNumber,
              lineStart: block.lineStart,
              lineEnd: block.lineEnd,
            },
            raw,
            rawLatex: raw,
            normalized: normalizeLatexExpression(raw),
            notationOrigin: format === "pdf" || format === "text" ? "text_extraction" : "source_latex",
            surroundingText,
            variables: extractVariableTokens(raw),
            units: extractUnits(`${surroundingText}\n${raw}`),
            category,
            extractionConfidence: extractionConfidence(segment.labelStyle, format),
            extractionNotes: notes.join(" "),
            formalizationStatus: "extracted",
            semanticStatus: "not_started",
            assumptionIds: [],
            symbolIds: [],
            relatedEquationIds: [],
            derivationId: null,
            leanDeclarationId: null,
            notFormalizedReason: "No derivation or formalization has been attempted yet.",
            createdAt: now,
          };
          equations.push(equation);
          db.run(
            `INSERT INTO equations(
              id, book_id, chapter_id, section_id, source_file, source_page, source_section,
              equation_number, line_start, line_end, raw, raw_latex, normalized, notation_origin,
              surrounding_text, variables_json, units_json, category, extraction_confidence,
              extraction_notes, formalization_status, semantic_status, assumption_ids_json,
              symbol_ids_json, related_equation_ids_json, derivation_id, lean_declaration_id,
              not_formalized_reason, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            equation.id,
            equation.bookId,
            equation.chapterId,
            equation.sectionId,
            equation.source.sourceFile,
            equation.source.page,
            equation.source.section,
            equation.source.equationNumber,
            equation.source.lineStart,
            equation.source.lineEnd,
            equation.raw,
            equation.rawLatex,
            equation.normalized,
            equation.notationOrigin,
            equation.surroundingText,
            JSON.stringify(equation.variables),
            JSON.stringify(equation.units),
            equation.category,
            equation.extractionConfidence,
            equation.extractionNotes,
            equation.formalizationStatus,
            equation.semanticStatus,
            "[]",
            "[]",
            "[]",
            null,
            null,
            equation.notFormalizedReason,
            equation.createdAt,
          );
        }
      }

      const sectionEquations = equations.filter((equation) => equation.sectionId === sectionId);
      db.run(
        `INSERT INTO coverage_ledger(
          id, book_id, chapter_id, selected_section, total_equations, extracted_equations,
          categorized_equations, derivation_reconstructed, kernel_verified, semantic_reviewed,
          not_formalized, partial_coverage, note, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, 0, ?, 0, ?, ?)`,
        `${bookId}-coverage-${sectionId}`,
        bookId,
        chapterId,
        section.number,
        sectionEquations.length,
        sectionEquations.length,
        sectionEquations.filter((equation) => equation.category !== "unknown").length,
        sectionEquations.length,
        "Selected section. Unselected sections are not represented in this coverage row.",
        now,
      );
    }

    chainCandidates = extractExplicitReferenceCandidates(
      lines,
      selectedSections.map((section) => ({
        number: section.number,
        lineStart: section.lineStart,
        lineEnd: section.lineEnd,
      })),
      equations.map((equation) => ({
        id: equation.id,
        equationNumber: equation.source.equationNumber,
        lineStart: equation.source.lineStart ?? 0,
      })),
    ).map((candidate) => ({
      ...candidate,
      id: `${bookId}-chain-${shortHash([
        candidate.targetEquationId,
        candidate.sourceEquationId,
        candidate.evidenceLineStart,
        candidate.evidenceLineEnd,
      ].join("|"), 16)}`,
    }));
    for (const candidate of chainCandidates) {
      db.run(
        `INSERT INTO derivation_chain_candidates(
           id, book_id, target_equation_id, source_equation_id, method,
           reference_text, evidence_text, evidence_line_start, evidence_line_end,
           status, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'candidate', ?)`,
        candidate.id,
        bookId,
        candidate.targetEquationId,
        candidate.sourceEquationId,
        candidate.method,
        candidate.referenceText,
        candidate.evidenceText,
        candidate.evidenceLineStart,
        candidate.evidenceLineEnd,
        now,
      );
    }
    if (chainCandidates.length > 0) {
      db.event("info", "derivation_chain_candidates_extracted", `Extracted ${chainCandidates.length} candidate source derivation links`, {
        bookId,
        data: { method: EXPLICIT_REFERENCE_METHOD, count: chainCandidates.length },
      });
    }

    if (input.chainProposalsPath) {
      const proposalFile = loadChainProposalFile(path.resolve(input.chainProposalsPath));
      appliedChainProposals = applyChainProposalFile({
        db,
        bookId,
        proposalFile,
        lines,
        now,
      });
      db.event("info", "recorded_llm_chain_proposals_applied", `Applied ${appliedChainProposals.inserted} recorded LLM chain-proposal edges`, {
        bookId,
        data: {
          origin: appliedChainProposals.origin,
          model: appliedChainProposals.model,
          promptVersion: appliedChainProposals.promptVersion,
          inserted: appliedChainProposals.inserted,
          skippedAsDuplicate: appliedChainProposals.skippedAsDuplicate,
          rejectedCandidates: appliedChainProposals.rejectedCandidates,
          unresolved: appliedChainProposals.unresolved,
        },
      });
    }

    const partial = selectedSections.length !== structure.sections.length;
    db.run(
      `INSERT INTO coverage_ledger(
        id, book_id, chapter_id, selected_section, total_equations, extracted_equations,
        categorized_equations, derivation_reconstructed, kernel_verified, semantic_reviewed,
        not_formalized, partial_coverage, note, updated_at
      ) VALUES (?, ?, NULL, NULL, ?, ?, ?, 0, 0, 0, ?, ?, ?, ?)`,
      `${bookId}-coverage-book`,
      bookId,
      equations.length,
      equations.length,
      equations.filter((equation) => equation.category !== "unknown").length,
      equations.length,
      partial ? 1 : 0,
      partial
        ? "PARTIAL BOOK COVERAGE: only the selected sections were extracted. Unselected sections were not processed."
        : "All numbered sections of the source were selected for extraction.",
      now,
    );
  });

  const book: Book = {
    schemaVersion: SCHEMA_VERSION,
    id: bookId,
    title,
    sourcePath,
    sourceSha256: sourceSha,
    sourceFormat: format,
    selection: (input.selection ?? null) as Book["selection"],
    createdAt: now,
  };

  writeJsonArtifact(bookDir, "extracted/equations.json", {
    schemaVersion: SCHEMA_VERSION,
    fullExtractionMethod,
    equations,
  });
  writeJsonlArtifact(bookDir, "extracted/equations.jsonl", equations);
  writeJsonlArtifact(bookDir, "extracted/source_passages.jsonl", passages);
  writeJsonArtifact(bookDir, "catalog/equations.json", equations);
  writeJsonArtifact(bookDir, "extracted/coverage.json", {
    selectedSections: selectedSections.map((section) => section.number),
    selectedCount: selectedSections.length,
    totalSectionCount: structure.sections.length,
    partialCoverage: selectedSections.length !== structure.sections.length,
    fullExtractionMethod,
  });
  const storedChainCandidates = db.all<Record<string, unknown>>(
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
  writeJsonArtifact(bookDir, "chains/candidates.json", {
    schemaVersion: SCHEMA_VERSION,
    bookId,
    generatedAt: now,
    status: "experimental_candidates",
    methods: [EXPLICIT_REFERENCE_METHOD, LLM_PARENT_SELECTION_METHOD],
    note: "Explicit citations and LLM-proposed parent links are unverified candidates, not Lean-checked derivation steps.",
    selectedSections: selectedSections.map((section) => section.number),
    total: storedChainCandidates.length,
    links: storedChainCandidates,
  });
  const recordedProposalSummary = appliedChainProposals as AppliedChainProposalSummary | null;
  if (recordedProposalSummary) {
    writeJsonArtifact(bookDir, "chains/llm-proposal-summary.json", {
      schemaVersion: SCHEMA_VERSION,
      bookId,
      generatedAt: now,
      sourceFile: path.basename(input.chainProposalsPath ?? ""),
      ...recordedProposalSummary,
    });
  }
  fs.writeFileSync(
    path.join(bookDir, "extracted", "source.txt"),
    "Original source is preserved under source/. This file is a processing view only.\n",
  );
  const sourceMeta = {
    schemaVersion: SCHEMA_VERSION,
    originalSource: sourcePath,
    copiedSource: originalCopy,
    sourceSha256: sourceSha,
    format,
    fullExtractionMethod,
    selectedSections: selectedSections.map((section) => section.number),
  };
  writeJsonArtifact(bookDir, "extracted/source_meta.json", sourceMeta);
  db.event("info", "book_ingested", `Ingested ${equations.length} equations from ${selectedSections.length} selected sections`, {
    bookId,
    data: { format, fullExtractionMethod, sourceSha, selectedSections: selectedSections.map((s) => s.number) },
  });

  return {
    book,
    equations,
    passages,
    selectedSections: selectedSections.map((section) => section.number),
    chapterRows: structure.chapters.length,
    sectionRows: structure.sections.length,
    bookDir,
    sourceText: text,
    format,
  };
}
