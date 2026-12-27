import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { SCHEMA_VERSION } from "./schemas.js";

const SCHEMA_SQL = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = OFF;

CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS books (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  source_path TEXT NOT NULL,
  source_sha256 TEXT NOT NULL,
  source_format TEXT NOT NULL,
  selection_json TEXT,
  formalizations_path TEXT,
  status TEXT NOT NULL DEFAULT 'ingested',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS chapters (
  id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL,
  number TEXT NOT NULL,
  title TEXT NOT NULL,
  ordinal INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_chapters_book ON chapters(book_id);

CREATE TABLE IF NOT EXISTS sections (
  id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL,
  chapter_id TEXT NOT NULL,
  number TEXT NOT NULL,
  title TEXT NOT NULL,
  line_start INTEGER,
  line_end INTEGER,
  selected INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_sections_chapter ON sections(chapter_id);

CREATE TABLE IF NOT EXISTS source_passages (
  id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL,
  chapter_id TEXT,
  section_id TEXT,
  kind TEXT NOT NULL,
  text TEXT NOT NULL,
  line_start INTEGER NOT NULL,
  line_end INTEGER NOT NULL,
  page INTEGER,
  sha256 TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_passages_book ON source_passages(book_id);

CREATE TABLE IF NOT EXISTS equations (
  id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL,
  chapter_id TEXT NOT NULL,
  section_id TEXT,
  source_file TEXT NOT NULL,
  source_page INTEGER,
  source_section TEXT,
  equation_number TEXT,
  line_start INTEGER NOT NULL,
  line_end INTEGER NOT NULL,
  raw TEXT NOT NULL,
  raw_latex TEXT,
  normalized TEXT NOT NULL,
  notation_origin TEXT NOT NULL,
  surrounding_text TEXT NOT NULL,
  variables_json TEXT NOT NULL,
  units_json TEXT NOT NULL,
  category TEXT NOT NULL,
  extraction_confidence REAL NOT NULL,
  extraction_notes TEXT,
  formalization_status TEXT NOT NULL,
  semantic_status TEXT NOT NULL,
  assumption_ids_json TEXT NOT NULL,
  symbol_ids_json TEXT NOT NULL,
  related_equation_ids_json TEXT NOT NULL,
  derivation_id TEXT,
  lean_declaration_id TEXT,
  not_formalized_reason TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_equations_book ON equations(book_id);
CREATE INDEX IF NOT EXISTS idx_equations_chapter ON equations(chapter_id);
CREATE INDEX IF NOT EXISTS idx_equations_section ON equations(section_id);
CREATE INDEX IF NOT EXISTS idx_equations_number ON equations(book_id, equation_number);
CREATE INDEX IF NOT EXISTS idx_equations_status ON equations(formalization_status);

CREATE TABLE IF NOT EXISTS symbols (
  id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL,
  chapter_id TEXT,
  scope TEXT NOT NULL,
  notation TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  math_type TEXT,
  domain TEXT,
  units TEXT,
  physical_meaning TEXT,
  object_kind TEXT NOT NULL,
  coordinate_system TEXT,
  source_file TEXT NOT NULL,
  source_page INTEGER,
  source_section TEXT,
  equation_number TEXT,
  line_start INTEGER,
  line_end INTEGER,
  restrictions_json TEXT NOT NULL,
  related_equation_ids_json TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_symbols_book ON symbols(book_id);
CREATE INDEX IF NOT EXISTS idx_symbols_notation ON symbols(book_id, notation);

CREATE TABLE IF NOT EXISTS equation_symbols (
  equation_id TEXT NOT NULL,
  symbol_id TEXT NOT NULL,
  PRIMARY KEY (equation_id, symbol_id)
);

CREATE TABLE IF NOT EXISTS assumptions (
  id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL,
  chapter_id TEXT,
  statement TEXT NOT NULL,
  explanation TEXT NOT NULL,
  source_file TEXT NOT NULL,
  source_page INTEGER,
  source_section TEXT,
  equation_number TEXT,
  line_start INTEGER,
  line_end INTEGER,
  explicit_in_source INTEGER NOT NULL,
  kind TEXT NOT NULL,
  equation_ids_json TEXT NOT NULL,
  necessary_for_theorem INTEGER NOT NULL,
  lean_representation TEXT,
  introduced_during_formalization INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_assumptions_book ON assumptions(book_id);

CREATE TABLE IF NOT EXISTS equation_assumptions (
  equation_id TEXT NOT NULL,
  assumption_id TEXT NOT NULL,
  PRIMARY KEY (equation_id, assumption_id)
);

CREATE TABLE IF NOT EXISTS derivations (
  id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL,
  target_equation_id TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  status TEXT NOT NULL,
  source_equation_ids_json TEXT NOT NULL,
  depends_on_derivation_ids_json TEXT NOT NULL,
  step_ids_json TEXT NOT NULL,
  provenance TEXT NOT NULL,
  model TEXT,
  prompt_version TEXT,
  input_hash TEXT,
  unresolved_questions_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_derivations_book ON derivations(book_id);
CREATE INDEX IF NOT EXISTS idx_derivations_target ON derivations(target_equation_id);

CREATE TABLE IF NOT EXISTS derivation_steps (
  id TEXT PRIMARY KEY,
  derivation_id TEXT NOT NULL,
  ordinal INTEGER NOT NULL,
  previous_expression TEXT NOT NULL,
  result_expression TEXT NOT NULL,
  operation TEXT NOT NULL,
  explanation TEXT NOT NULL,
  validity TEXT NOT NULL,
  assumption_ids_json TEXT NOT NULL,
  definitions_used_json TEXT NOT NULL,
  source_refs_json TEXT NOT NULL,
  lean_declaration_id TEXT,
  lean_helper_names_json TEXT NOT NULL DEFAULT '[]',
  provenance TEXT NOT NULL,
  verification_status TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_steps_derivation ON derivation_steps(derivation_id);

-- Partial, experimental extraction of candidate links between equations.
-- These rows are not verified derivation steps and never imply kernel proof.
CREATE TABLE IF NOT EXISTS derivation_chain_candidates (
  id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL,
  target_equation_id TEXT NOT NULL,
  source_equation_id TEXT NOT NULL,
  method TEXT NOT NULL,
  reference_text TEXT NOT NULL,
  evidence_text TEXT NOT NULL,
  evidence_line_start INTEGER NOT NULL,
  evidence_line_end INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'candidate',
  origin TEXT NOT NULL DEFAULT 'explicit_reference',
  relation TEXT NOT NULL DEFAULT 'explicit_citation',
  rationale TEXT NOT NULL DEFAULT '',
  model TEXT,
  prompt_version TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_chain_candidates_target ON derivation_chain_candidates(target_equation_id);
CREATE INDEX IF NOT EXISTS idx_chain_candidates_source ON derivation_chain_candidates(source_equation_id);
CREATE INDEX IF NOT EXISTS idx_chain_candidates_book ON derivation_chain_candidates(book_id);

CREATE TABLE IF NOT EXISTS lean_declarations (
  id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL,
  chapter_id TEXT NOT NULL,
  equation_id TEXT NOT NULL,
  derivation_id TEXT,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,
  module_name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  imports_json TEXT NOT NULL,
  header TEXT NOT NULL,
  declaration_code TEXT NOT NULL,
  proof_code TEXT NOT NULL,
  full_source TEXT NOT NULL,
  source_equation_numbers_json TEXT NOT NULL,
  model TEXT,
  prompt_version TEXT,
  lean_version TEXT,
  mathlib_revision TEXT
);
CREATE INDEX IF NOT EXISTS idx_lean_equation ON lean_declarations(equation_id);
CREATE INDEX IF NOT EXISTS idx_lean_book ON lean_declarations(book_id);

CREATE TABLE IF NOT EXISTS formalization_specs (
  equation_id TEXT PRIMARY KEY,
  derivation_id TEXT,
  theorem_name TEXT NOT NULL,
  lean_import_equation_numbers_json TEXT NOT NULL,
  definitions_code TEXT NOT NULL,
  declaration_code TEXT NOT NULL,
  semantic_expectations_json TEXT NOT NULL,
  limitations_json TEXT NOT NULL,
  additional_assumption_keys_json TEXT NOT NULL,
  provenance TEXT NOT NULL,
  prompt_version TEXT,
  input_hash TEXT
);

CREATE TABLE IF NOT EXISTS equation_narratives (
  equation_id TEXT PRIMARY KEY,
  content_json TEXT NOT NULL,
  provenance TEXT NOT NULL,
  model TEXT,
  prompt_version TEXT,
  input_hash TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS equation_comparisons (
  equation_id TEXT PRIMARY KEY,
  content_json TEXT NOT NULL,
  provenance TEXT NOT NULL,
  model TEXT,
  prompt_version TEXT,
  input_hash TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS proof_attempts (
  id TEXT PRIMARY KEY,
  declaration_id TEXT NOT NULL,
  attempt INTEGER NOT NULL,
  strategy TEXT NOT NULL,
  model TEXT,
  prompt_version TEXT,
  success INTEGER NOT NULL,
  exit_code INTEGER,
  output TEXT NOT NULL,
  error_summary TEXT,
  input_hash TEXT NOT NULL,
  duration_ms INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS verification_results (
  id TEXT PRIMARY KEY,
  declaration_id TEXT NOT NULL,
  file_path TEXT NOT NULL,
  input_hash TEXT NOT NULL,
  exit_code INTEGER,
  output TEXT NOT NULL,
  placeholders_json TEXT NOT NULL,
  theorem_present INTEGER NOT NULL,
  axioms_json TEXT NOT NULL,
  custom_axioms_json TEXT NOT NULL,
  expected_lean_version TEXT NOT NULL,
  actual_lean_version TEXT,
  expected_mathlib_revision TEXT NOT NULL,
  actual_mathlib_revision TEXT,
  build_command_json TEXT NOT NULL,
  kernel_verified INTEGER NOT NULL,
  cache_hit INTEGER NOT NULL DEFAULT 0,
  failure_reason TEXT,
  fresh INTEGER NOT NULL,
  checked_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_verification_decl ON verification_results(declaration_id);

CREATE TABLE IF NOT EXISTS semantic_reviews (
  id TEXT PRIMARY KEY,
  equation_id TEXT NOT NULL,
  declaration_id TEXT,
  review_method TEXT NOT NULL,
  reviewer_role TEXT NOT NULL,
  reviewer_provider TEXT NOT NULL,
  reviewer_model TEXT NOT NULL,
  prompt_version TEXT NOT NULL,
  status TEXT NOT NULL,
  checks_json TEXT NOT NULL,
  findings_json TEXT NOT NULL,
  additional_assumptions_json TEXT NOT NULL,
  recommendation TEXT NOT NULL,
  source_sha256 TEXT NOT NULL,
  declaration_input_hash TEXT,
  input_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_semantic_equation ON semantic_reviews(equation_id);

CREATE TABLE IF NOT EXISTS human_reviews (
  id TEXT PRIMARY KEY,
  equation_id TEXT NOT NULL,
  derivation_id TEXT,
  scope TEXT NOT NULL,
  decision TEXT NOT NULL,
  reviewer TEXT NOT NULL,
  comment TEXT NOT NULL,
  previous_value TEXT,
  new_value TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_human_equation ON human_reviews(equation_id);

CREATE TABLE IF NOT EXISTS workflow_tasks (
  id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  target_id TEXT NOT NULL,
  depends_on_json TEXT NOT NULL,
  status TEXT NOT NULL,
  attempts INTEGER NOT NULL,
  max_attempts INTEGER NOT NULL,
  error TEXT,
  input_hash TEXT,
  output_ref TEXT,
  started_at TEXT,
  finished_at TEXT,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tasks_book ON workflow_tasks(book_id);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON workflow_tasks(status);

CREATE TABLE IF NOT EXISTS model_runs (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  prompt_version TEXT NOT NULL,
  temperature REAL,
  max_tokens INTEGER,
  input_hash TEXT NOT NULL,
  output TEXT NOT NULL,
  attempts INTEGER NOT NULL,
  duration_ms INTEGER NOT NULL,
  cached INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS artifact_cache (
  key TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  input_hash TEXT NOT NULL,
  output_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS coverage_ledger (
  id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL,
  chapter_id TEXT,
  selected_section TEXT,
  total_equations INTEGER NOT NULL,
  extracted_equations INTEGER NOT NULL,
  categorized_equations INTEGER NOT NULL,
  derivation_reconstructed INTEGER NOT NULL,
  kernel_verified INTEGER NOT NULL,
  semantic_reviewed INTEGER NOT NULL,
  not_formalized INTEGER NOT NULL,
  partial_coverage INTEGER NOT NULL,
  note TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  level TEXT NOT NULL,
  kind TEXT NOT NULL,
  book_id TEXT,
  target_id TEXT,
  message TEXT NOT NULL,
  data_json TEXT
);
`;

export class TextbookDb {
  readonly path: string;
  readonly sqlite: DatabaseSync;

  constructor(dbPath: string) {
    this.path = dbPath;
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    this.sqlite = new DatabaseSync(dbPath);
    this.sqlite.exec(SCHEMA_SQL);
    this.ensureColumn("derivation_chain_candidates", "origin", "TEXT NOT NULL DEFAULT 'explicit_reference'");
    this.ensureColumn("derivation_chain_candidates", "relation", "TEXT NOT NULL DEFAULT 'explicit_citation'");
    this.ensureColumn("derivation_chain_candidates", "rationale", "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn("derivation_chain_candidates", "model", "TEXT");
    this.ensureColumn("derivation_chain_candidates", "prompt_version", "TEXT");
    this.sqlite.prepare("INSERT OR IGNORE INTO meta(key, value) VALUES ('schema_version', ?)").run(SCHEMA_VERSION);
  }

  private ensureColumn(table: string, column: string, definition: string): void {
    const columns = this.sqlite.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
    if (!columns.some((item) => item.name === column)) {
      this.sqlite.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
  }

  close(): void {
    this.sqlite.close();
  }

  // node:sqlite accepts SQLInputValue; callers use JSON-friendly primitives.
  run(sql: string, ...params: any[]): void {
    this.sqlite.prepare(sql).run(...params);
  }

  get<T = Record<string, unknown>>(sql: string, ...params: any[]): T | undefined {
    return this.sqlite.prepare(sql).get(...params) as T | undefined;
  }

  all<T = Record<string, unknown>>(sql: string, ...params: any[]): T[] {
    return this.sqlite.prepare(sql).all(...params) as T[];
  }

  transaction<T>(fn: () => T): T {
    this.sqlite.exec("BEGIN IMMEDIATE");
    try {
      const value = fn();
      this.sqlite.exec("COMMIT");
      return value;
    } catch (error) {
      this.sqlite.exec("ROLLBACK");
      throw error;
    }
  }

  event(level: string, kind: string, message: string, options: {
    bookId?: string | null;
    targetId?: string | null;
    data?: unknown;
  } = {}): void {
    this.run(
      `INSERT INTO events(at, level, kind, book_id, target_id, message, data_json) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      new Date().toISOString(),
      level,
      kind,
      options.bookId ?? null,
      options.targetId ?? null,
      message,
      options.data === undefined ? null : JSON.stringify(options.data),
    );
  }
}

export function openDb(workspacePath: string): TextbookDb {
  return new TextbookDb(path.join(workspacePath, "database", "textbook-lean.sqlite"));
}
