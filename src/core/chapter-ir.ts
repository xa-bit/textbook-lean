import { SCHEMA_VERSION } from "./schemas.js";
import type { TextbookDb } from "./db.js";

/**
 * A chapter-scoped, read-only bundle of the extracted formulas and their
 * source context. It deliberately contains no proof claims: it is the input
 * layer for later formalization attempts.
 */
export function buildChapterFormulaIr(db: TextbookDb, bookId: string, chapterNumber: string) {
  const book = db.get<any>(
    `SELECT id, title, source_path, source_sha256 FROM books WHERE id = ?`,
    bookId,
  );
  if (!book) throw new Error(`Book not found: ${bookId}`);
  const chapter = db.get<any>(
    `SELECT id, number, title, ordinal FROM chapters
     WHERE book_id = ? AND number = ? ORDER BY ordinal LIMIT 1`,
    bookId,
    chapterNumber,
  );
  if (!chapter) throw new Error(`Chapter not found for book ${bookId}: ${chapterNumber}`);

  const sections = db.all<any>(
    `SELECT id, number, title, line_start AS lineStart, line_end AS lineEnd, selected
     FROM sections WHERE chapter_id = ? ORDER BY line_start, id`,
    chapter.id,
  ).map((row) => ({
    id: String(row.id),
    number: String(row.number),
    title: String(row.title),
    lineStart: Number(row.lineStart),
    lineEnd: Number(row.lineEnd),
    selected: Boolean(row.selected),
  }));

  const formulaRows = db.all<any>(
    `SELECT id, equation_number, section_id, source_section, line_start, line_end,
            raw_latex, normalized, surrounding_text, variables_json, units_json,
            category, extraction_confidence, formalization_status, semantic_status,
            derivation_id, lean_declaration_id
     FROM equations WHERE chapter_id = ? ORDER BY line_start, id`,
    chapter.id,
  );
  const formulas = formulaRows.map((row, index) => ({
    id: String(row.id),
    number: (row.equation_number as string | null) ?? null,
    orderInChapter: index + 1,
    sectionId: String(row.section_id),
    sectionNumber: String(row.source_section),
    lineStart: Number(row.line_start),
    lineEnd: Number(row.line_end),
    rawLatex: String(row.raw_latex),
    normalized: String(row.normalized),
    surroundingText: String(row.surrounding_text),
    variables: JSON.parse(String(row.variables_json || "[]")),
    units: JSON.parse(String(row.units_json || "[]")),
    category: String(row.category),
    extractionConfidence: Number(row.extraction_confidence),
    formalizationStatus: String(row.formalization_status),
    semanticStatus: String(row.semantic_status),
    derivationId: (row.derivation_id as string | null) ?? null,
    leanDeclarationId: (row.lean_declaration_id as string | null) ?? null,
  }));

  const passages = db.all<any>(
    `SELECT id, section_id, kind, text, line_start, line_end, page
     FROM source_passages WHERE chapter_id = ? ORDER BY line_start, id`,
    chapter.id,
  ).map((row) => ({
    id: String(row.id),
    sectionId: String(row.section_id),
    kind: String(row.kind),
    text: String(row.text),
    lineStart: Number(row.line_start),
    lineEnd: Number(row.line_end),
    page: (row.page as number | null) ?? null,
  }));

  const relations = db.all<any>(
    `SELECT c.id, c.relation, c.rationale, c.method, c.origin, c.model,
            c.prompt_version, c.evidence_text, c.reference_text, c.status,
            c.evidence_line_start, c.evidence_line_end,
            s.id AS source_id, s.equation_number AS source_number, s.line_start AS source_line,
            t.id AS target_id, t.equation_number AS target_number, t.line_start AS target_line
     FROM derivation_chain_candidates c
     JOIN equations s ON s.id = c.source_equation_id
     JOIN equations t ON t.id = c.target_equation_id
     WHERE c.book_id = ? AND (s.chapter_id = ? OR t.chapter_id = ?)
     ORDER BY t.line_start, t.id, c.id`,
    bookId,
    chapter.id,
    chapter.id,
  ).map((row) => ({
    id: String(row.id),
    sourceEquationId: String(row.source_id),
    sourceEquationNumber: (row.source_number as string | null) ?? null,
    targetEquationId: String(row.target_id),
    targetEquationNumber: (row.target_number as string | null) ?? null,
    relation: String(row.relation),
    rationale: String(row.rationale),
    method: String(row.method),
    origin: String(row.origin),
    model: (row.model as string | null) ?? null,
    promptVersion: (row.prompt_version as string | null) ?? null,
    evidenceQuote: String(row.evidence_text),
    referenceText: String(row.reference_text),
    evidenceLineStart: Number(row.evidence_line_start),
    evidenceLineEnd: Number(row.evidence_line_end),
    status: String(row.status),
  }));

  const numbered = formulas.filter((formula) => formula.number !== null);
  return {
    schemaVersion: SCHEMA_VERSION,
    kind: "chapter-formula-ir",
    generatedAt: new Date().toISOString(),
    book: {
      id: String(book.id),
      title: String(book.title),
      sourcePath: String(book.source_path),
      sourceSha256: String(book.source_sha256),
    },
    chapter: {
      id: String(chapter.id),
      number: String(chapter.number),
      title: String(chapter.title),
      ordinal: Number(chapter.ordinal),
    },
    summary: {
      sections: sections.length,
      formulas: formulas.length,
      numberedFormulas: numbered.length,
      unnumberedFormulas: formulas.length - numbered.length,
      passages: passages.length,
      relationCandidates: relations.length,
      relationTargets: new Set(relations.map((relation) => relation.targetEquationId)).size,
    },
    sections,
    formulas,
    passages,
    relations,
  };
}

/**
 * Look up a chapter by stable id and export its formula bundle. The chapter id
 * already includes the book id, so callers need only one route parameter.
 */
export function getChapterFormulaIrById(db: TextbookDb, chapterId: string) {
  const row = db.get<{ book_id: string; number: string }>(
    `SELECT book_id, number FROM chapters WHERE id = ?`,
    chapterId,
  );
  if (!row) return undefined;
  return buildChapterFormulaIr(db, row.book_id, row.number);
}
