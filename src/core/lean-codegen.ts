import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { AppConfig } from "./config.js";
import type { TextbookDb } from "./db.js";
import type { Equation, LeanDeclaration } from "./schemas.js";
import { SCHEMA_VERSION } from "./schemas.js";
import { nowIso, portableId, sha256 } from "./ids.js";

export const SemanticExpectationsSchema = z.object({
  expectedParameters: z.array(z.string()).default([]),
  expectedPatterns: z.array(z.object({
    pattern: z.string(),
    description: z.string().default(""),
  })).default([]),
  quantifierMode: z.string().default("universal_over_parameters"),
  requiresExactNotApproximate: z.boolean().default(true),
  physicalModelAssumption: z.boolean().default(false),
  limitations: z.array(z.string()).default([]),
  fidelityGaps: z.array(z.string()).default([]),
});

export type SemanticExpectations = z.infer<typeof SemanticExpectationsSchema>;

export interface SpecRow {
  equationId: string;
  derivationId: string | null;
  theoremName: string;
  importEquationNumbers: string[];
  definitionsCode: string;
  declarationCode: string;
  expectations: SemanticExpectations;
  limitations: string[];
  additionalAssumptionKeys: string[];
  provenance: string;
  promptVersion: string | null;
  inputHash: string | null;
  equation: Equation;
}

export function pascalCase(value: string): string {
  return value
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
}

export function bookModuleSegment(bookId: string): string {
  const match = /^book_(.+)_[0-9a-f]{8}$/.exec(bookId);
  const raw = match?.[1] ?? bookId.replace(/^book_/, "");
  return pascalCase(raw) || "Book";
}

export function chapterModuleSegment(chapterNumber: string): string {
  const numeric = Number.parseInt(chapterNumber, 10);
  if (Number.isFinite(numeric)) return `Chapter${String(numeric).padStart(2, "0")}`;
  return `Chapter${pascalCase(chapterNumber) || "Unknown"}`;
}

export function equationModuleSegment(equationNumber: string | null, fallback: string): string {
  if (equationNumber) {
    const sanitized = equationNumber.replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
    if (sanitized) return `Eq_${sanitized}`;
  }
  return `Eq_${portableId(fallback, 24).replace(/-/g, "_")}_${sha256(fallback).slice(0, 8)}`;
}

export function moduleForEquation(
  bookId: string,
  chapterNumber: string,
  equationNumber: string | null,
  equationId: string,
): { moduleName: string; modulePath: string } {
  const moduleName = [
    "Books",
    bookModuleSegment(bookId),
    chapterModuleSegment(chapterNumber),
    equationModuleSegment(equationNumber, equationId),
  ].join(".");
  return {
    moduleName,
    modulePath: moduleName.split(".").join("/") + ".lean",
  };
}

export function declarationIdFor(equationId: string): string {
  return `${equationId}-lean`;
}

export function getSpecRows(db: TextbookDb, bookId: string): SpecRow[] {
  const rows = db.all<Record<string, unknown>>(
    `SELECT s.*, e.id AS equation_id, e.book_id, e.chapter_id, e.source_section,
            e.equation_number, e.source_file, e.source_page, e.line_start, e.line_end,
            c.number AS chapter_number
     FROM formalization_specs s
     JOIN equations e ON e.id = s.equation_id
     JOIN chapters c ON c.id = e.chapter_id
     WHERE e.book_id = ?
     ORDER BY e.line_start, s.equation_id`,
    bookId,
  );
  return rows.map((row) => {
    const equation = getEquationById(db, String(row.equation_id))!;
    return {
      equationId: String(row.equation_id),
      derivationId: (row.derivation_id as string | null) ?? null,
      theoremName: String(row.theorem_name),
      importEquationNumbers: JSON.parse(String(row.lean_import_equation_numbers_json)) as string[],
      definitionsCode: String(row.definitions_code ?? ""),
      declarationCode: String(row.declaration_code ?? ""),
      expectations: SemanticExpectationsSchema.parse(
        JSON.parse(String(row.semantic_expectations_json)),
      ),
      limitations: JSON.parse(String(row.limitations_json)) as string[],
      additionalAssumptionKeys: JSON.parse(String(row.additional_assumption_keys_json)) as string[],
      provenance: String(row.provenance),
      promptVersion: (row.prompt_version as string | null) ?? null,
      inputHash: (row.input_hash as string | null) ?? null,
      equation,
    };
  });
}

export function getEquationById(db: TextbookDb, equationId: string): Equation | undefined {
  const row = db.get<Record<string, unknown>>(`SELECT * FROM equations WHERE id = ?`, equationId);
  if (!row) return undefined;
  return {
    schemaVersion: SCHEMA_VERSION,
    id: String(row.id),
    bookId: String(row.book_id),
    chapterId: String(row.chapter_id),
    sectionId: (row.section_id as string | null) ?? null,
    source: {
      sourceFile: String(row.source_file),
      page: (row.source_page as number | null) ?? null,
      section: (row.source_section as string | null) ?? null,
      equationNumber: (row.equation_number as string | null) ?? null,
      lineStart: Number(row.line_start),
      lineEnd: Number(row.line_end),
    },
    raw: String(row.raw),
    rawLatex: (row.raw_latex as string | null) ?? null,
    normalized: String(row.normalized),
    notationOrigin: row.notation_origin as Equation["notationOrigin"],
    surroundingText: String(row.surrounding_text),
    variables: JSON.parse(String(row.variables_json)) as string[],
    units: JSON.parse(String(row.units_json)) as string[],
    category: row.category as Equation["category"],
    extractionConfidence: Number(row.extraction_confidence),
    extractionNotes: (row.extraction_notes as string | null) ?? null,
    formalizationStatus: row.formalization_status as Equation["formalizationStatus"],
    semanticStatus: row.semantic_status as Equation["semanticStatus"],
    assumptionIds: JSON.parse(String(row.assumption_ids_json)) as string[],
    symbolIds: JSON.parse(String(row.symbol_ids_json)) as string[],
    relatedEquationIds: JSON.parse(String(row.related_equation_ids_json)) as string[],
    derivationId: (row.derivation_id as string | null) ?? null,
    leanDeclarationId: (row.lean_declaration_id as string | null) ?? null,
    notFormalizedReason: (row.not_formalized_reason as string | null) ?? null,
    createdAt: String(row.created_at),
  };
}

function headerFor(
  spec: SpecRow,
  chapterNumber: string,
  derivationSourceNumbers: string[],
  imports: string[],
  schemaVersion: string,
): string {
  const lines = [
    "Generated by textbook-lean. The database, not this file, is the source of truth.",
    `Schema: ${schemaVersion}`,
    `Book: ${spec.equation.bookId}`,
    `Source: ${spec.equation.source.sourceFile}`,
    `Section: ${spec.equation.source.section ?? "unknown"} (chapter ${chapterNumber})`,
    `Target equation: (${spec.equation.source.equationNumber ?? "unnumbered"})`,
    `Source equations used: ${derivationSourceNumbers.map((n) => `(${n})`).join(", ") || "none"}`,
    `Formalization provenance: ${spec.provenance}`,
    `Theorem: ${spec.theoremName}`,
    `Imports: ${imports.length ? imports.join(", ") : "Mathlib"}`,
    "Mathematical review is separate from Lean kernel acceptance.",
  ];
  return `/-!\n${lines.join("\n")}\n-/`;
}

function findTargetByEquationNumber(db: TextbookDb, bookId: string, number: string): Equation {
  const row = db.get<Record<string, unknown>>(
    `SELECT id FROM equations WHERE book_id = ? AND equation_number = ? LIMIT 2`,
    bookId,
    number,
  );
  if (!row) {
    throw new Error(`Lean import references equation (${number}), which is absent from the database.`);
  }
  const matches = db.all<Record<string, unknown>>(
    `SELECT id FROM equations WHERE book_id = ? AND equation_number = ?`,
    bookId,
    number,
  );
  if (matches.length !== 1) {
    throw new Error(`Lean import reference (${number}) is ambiguous in the database.`);
  }
  return getEquationById(db, String(row.id))!;
}

export function generateLeanForSpec(
  db: TextbookDb,
  config: AppConfig,
  spec: SpecRow,
): LeanDeclaration {
  const equation = spec.equation;
  const chapterRow = db.get<Record<string, unknown>>(
    `SELECT number FROM chapters WHERE id = ?`,
    equation.chapterId,
  );
  const chapterNumber = String(chapterRow?.number ?? "0");
  // A few source equations share an equation number (for example the two
  // 9.95b rows in chapter 9). Give each occurrence a distinct module name by
  // falling back to the equation-id-based name whenever the number is shared.
  const moduleNumberFor = (eq: Equation): string | null => {
    if (!eq.source.equationNumber) return null;
    const count = Number(db.get<Record<string, unknown>>(
      `SELECT COUNT(*) AS count FROM equations WHERE book_id = ? AND equation_number = ?`,
      eq.bookId,
      eq.source.equationNumber,
    )?.count ?? 0);
    return count > 1 ? null : eq.source.equationNumber;
  };
  const moduleInfo = moduleForEquation(
    equation.bookId,
    chapterNumber,
    moduleNumberFor(equation),
    equation.id,
  );

  const importModules = spec.importEquationNumbers.map((number) => {
    const imported = findTargetByEquationNumber(db, equation.bookId, number);
    const importedChapter = db.get<Record<string, unknown>>(
      `SELECT number FROM chapters WHERE id = ?`,
      imported.chapterId,
    );
    return moduleForEquation(
      equation.bookId,
      String(importedChapter?.number ?? "0"),
      moduleNumberFor(imported),
      imported.id,
    ).moduleName;
  });
  const allImports = ["Mathlib", ...importModules];
  const derivation = spec.derivationId
    ? db.get<Record<string, unknown>>(`SELECT source_equation_ids_json FROM derivations WHERE id = ?`, spec.derivationId)
    : undefined;
  const sourceEquationIds = derivation
    ? (JSON.parse(String(derivation.source_equation_ids_json)) as string[])
    : [equation.id];
  const sourceEquationNumbers = sourceEquationIds
    .map((id) => getEquationById(db, id)?.source.equationNumber)
    .filter((value): value is string => Boolean(value));

  const header = headerFor(spec, chapterNumber, sourceEquationNumbers, allImports, SCHEMA_VERSION);
  const fullSource = [
    ...allImports.map((name) => `import ${name}`),
    "",
    header,
    "",
    "set_option autoImplicit false",
    "",
    spec.definitionsCode.trim(),
    spec.definitionsCode.trim() ? "" : null,
    spec.declarationCode.trim(),
    "",
  ]
    .filter((line): line is string => line !== null)
    .join("\n");

  if (!new RegExp(`\\btheorem\\s+${spec.theoremName}\\b`).test(spec.declarationCode)) {
    throw new Error(
      `The Lean fixture for (${equation.source.equationNumber}) does not declare theorem ${spec.theoremName}.`,
    );
  }

  const leanProjectFile = path.join(config.leanProjectPath, ...moduleInfo.modulePath.split("/"));
  fs.mkdirSync(path.dirname(leanProjectFile), { recursive: true });
  fs.writeFileSync(leanProjectFile, fullSource);

  const bookRow = db.get<Record<string, unknown>>(`SELECT title FROM books WHERE id = ?`, equation.bookId);
  const bookDir = path.join(config.workspacePath, "books", equation.bookId);
  const artifactFile = path.join(bookDir, "lean", moduleInfo.modulePath);
  fs.mkdirSync(path.dirname(artifactFile), { recursive: true });
  fs.writeFileSync(artifactFile, fullSource);

  const declarationId = declarationIdFor(equation.id);
  const relativeProjectFile = path.relative(config.projectRoot, leanProjectFile);
  const declaration: LeanDeclaration = {
    schemaVersion: SCHEMA_VERSION,
    id: declarationId,
    bookId: equation.bookId,
    chapterId: equation.chapterId,
    equationId: equation.id,
    derivationId: spec.derivationId,
    name: spec.theoremName,
    kind: "theorem",
    moduleName: moduleInfo.moduleName,
    filePath: relativeProjectFile,
    imports: allImports,
    header,
    declarationCode: spec.declarationCode.trim(),
    proofCode: spec.declarationCode.trim(),
    fullSource,
    sourceEquationNumbers,
    model: spec.provenance === "model_generated" ? "configured_model" : null,
    promptVersion: spec.promptVersion,
    leanVersion: config.lean.toolchain,
    mathlibRevision: config.lean.mathlibRevision,
  };
  db.run(
    `INSERT INTO lean_declarations(
      id, book_id, chapter_id, equation_id, derivation_id, name, kind, module_name, file_path,
      imports_json, header, declaration_code, proof_code, full_source,
      source_equation_numbers_json, model, prompt_version, lean_version, mathlib_revision
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      book_id=excluded.book_id, chapter_id=excluded.chapter_id, equation_id=excluded.equation_id,
      derivation_id=excluded.derivation_id, name=excluded.name, kind=excluded.kind,
      module_name=excluded.module_name, file_path=excluded.file_path,
      imports_json=excluded.imports_json, header=excluded.header,
      declaration_code=excluded.declaration_code, proof_code=excluded.proof_code,
      full_source=excluded.full_source, source_equation_numbers_json=excluded.source_equation_numbers_json,
      model=excluded.model, prompt_version=excluded.prompt_version,
      lean_version=excluded.lean_version, mathlib_revision=excluded.mathlib_revision`,
    declaration.id,
    declaration.bookId,
    declaration.chapterId,
    declaration.equationId,
    declaration.derivationId,
    declaration.name,
    declaration.kind,
    declaration.moduleName,
    declaration.filePath,
    JSON.stringify(declaration.imports),
    declaration.header,
    declaration.declarationCode,
    declaration.proofCode,
    declaration.fullSource,
    JSON.stringify(declaration.sourceEquationNumbers),
    declaration.model,
    declaration.promptVersion,
    declaration.leanVersion,
    declaration.mathlibRevision,
  );
  db.run(
    `UPDATE equations SET lean_declaration_id = ?, formalization_status = 'formalization_pending',
       semantic_status = 'not_started', not_formalized_reason = NULL WHERE id = ?`,
    declaration.id,
    equation.id,
  );
  db.run(
    `UPDATE derivation_steps SET lean_declaration_id = ? WHERE derivation_id = ?`,
    declaration.id,
    spec.derivationId,
  );
  db.event("info", "lean_generated", `Generated Lean module ${moduleInfo.moduleName}`, {
    bookId: equation.bookId,
    targetId: declaration.id,
    data: { theoremName: declaration.name, file: relativeProjectFile },
  });
  return declaration;
}

export function generateAllLean(db: TextbookDb, config: AppConfig, bookId: string): LeanDeclaration[] {
  const declarations: LeanDeclaration[] = [];
  for (const spec of getSpecRows(db, bookId)) {
    declarations.push(generateLeanForSpec(db, config, spec));
  }
  return declarations;
}

export function declarationSourceHash(declaration: LeanDeclaration): string {
  return sha256(declaration.fullSource);
}

export function getLeanDeclaration(db: TextbookDb, declarationId: string): LeanDeclaration | undefined {
  const row = db.get<Record<string, unknown>>(`SELECT * FROM lean_declarations WHERE id = ?`, declarationId);
  if (!row) return undefined;
  return {
    schemaVersion: SCHEMA_VERSION,
    id: String(row.id),
    bookId: String(row.book_id),
    chapterId: String(row.chapter_id),
    equationId: String(row.equation_id),
    derivationId: (row.derivation_id as string | null) ?? null,
    name: String(row.name),
    kind: row.kind as LeanDeclaration["kind"],
    moduleName: String(row.module_name),
    filePath: String(row.file_path),
    imports: JSON.parse(String(row.imports_json)) as string[],
    header: String(row.header),
    declarationCode: String(row.declaration_code),
    proofCode: String(row.proof_code),
    fullSource: String(row.full_source),
    sourceEquationNumbers: JSON.parse(String(row.source_equation_numbers_json)) as string[],
    model: (row.model as string | null) ?? null,
    promptVersion: (row.prompt_version as string | null) ?? null,
    leanVersion: (row.lean_version as string | null) ?? null,
    mathlibRevision: (row.mathlib_revision as string | null) ?? null,
  };
}

export function getLeanDeclarationsForBook(db: TextbookDb, bookId: string): LeanDeclaration[] {
  const rows = db.all<Record<string, unknown>>(
    `SELECT id FROM lean_declarations WHERE book_id = ? ORDER BY file_path`,
    bookId,
  );
  return rows
    .map((row) => getLeanDeclaration(db, String(row.id)))
    .filter((value): value is LeanDeclaration => Boolean(value));
}
