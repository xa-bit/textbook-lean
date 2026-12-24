import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadConfig, type AppConfig } from "../src/core/config.js";
import { openDb, type TextbookDb } from "../src/core/db.js";
import { runBook } from "../src/core/pipeline.js";
import { getEquationDetail } from "../src/core/read-models.js";
import { getLatestVerification, recordHumanReview } from "../src/core/semantic.js";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const SOURCE = path.join(ROOT, "tests", "fixtures", "mini-book.md");
const FORMALIZATIONS = path.join(ROOT, "tests", "fixtures", "mini-formalizations.json");
const REPO_LEAN = path.join(ROOT, "lean");
const GENERATED_MINI_DIR = path.join(REPO_LEAN, "Books", "Mini");
const ROOT_MODULE = path.join(REPO_LEAN, "Books.lean");

describe("mini-book end-to-end formalization", () => {
  let tempDir = "";
  let config: AppConfig;
  let db: TextbookDb;
  let bookId = "";
  let originalRootFile = "";

  beforeAll(async () => {
    expect(fs.existsSync(SOURCE), `Missing mini source: ${SOURCE}`).toBe(true);
    expect(fs.existsSync(path.join(REPO_LEAN, "lake-manifest.json")), "Run 'lake update' in lean/ before the end-to-end test.").toBe(true);
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "textbook-lean-test-"));
    const configPath = path.join(tempDir, "config.json");
    fs.writeFileSync(configPath, JSON.stringify({
      workspace: path.join(tempDir, "workspace"),
      server: { host: "127.0.0.1", port: 4317 },
      lean: {
        projectDir: REPO_LEAN,
        toolchain: "leanprover/lean4:v4.37.1",
        mathlibRevision: "v4.37.1",
        buildTimeoutMs: 1_200_000,
        maxProofRepairAttempts: 2,
        requireMathlibCache: true,
      },
      workflow: { maxConcurrency: 2, maxTaskAttempts: 2, pauseBetweenPhases: false },
      models: { roles: {} },
    }, null, 2));
    config = loadConfig({ configPath });
    db = openDb(config.workspacePath);
    originalRootFile = fs.existsSync(ROOT_MODULE) ? fs.readFileSync(ROOT_MODULE, "utf8") : "";
    const result = await runBook(db, config, {
      input: {
        title: "A Mini Textbook for Formalization Tests",
        bookSlug: "mini",
        sourcePath: SOURCE,
        formalizationsPath: FORMALIZATIONS,
      },
    });
    bookId = result.bookId;
    expect(result.status).not.toBe("paused");
  }, 1_200_000);

  afterAll(() => {
    if (db) db.close();
    if (fs.existsSync(ROOT_MODULE)) fs.writeFileSync(ROOT_MODULE, originalRootFile);
    if (fs.existsSync(GENERATED_MINI_DIR)) fs.rmSync(GENERATED_MINI_DIR, { recursive: true, force: true });
    if (tempDir) fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("extracts and catalogs all equations with source line references", () => {
    const equations = db.all<Record<string, unknown>>(
      `SELECT id, equation_number, source_section, line_start, line_end FROM equations WHERE book_id = ? ORDER BY line_start`,
      bookId,
    );
    const numbers = equations.map((row) => String(row.equation_number));
    expect(numbers).toEqual(expect.arrayContaining(["1.1", "1.2", "1.3", "1.4", "1.5", "1.6", "1.7", "1.8", "1.9"]));
    for (const equation of equations) {
      expect(Number(equation.line_start)).toBeGreaterThan(0);
      expect(Number(equation.line_end)).toBeGreaterThanOrEqual(Number(equation.line_start));
      expect(String(equation.source_section)).toMatch(/^1\.\d$/);
    }
  });

  it("distinguishes a physical model equation and an approximation from proved theorems", () => {
    const physical = db.get<Record<string, unknown>>(
      `SELECT * FROM equations WHERE book_id = ? AND equation_number = '1.6'`,
      bookId,
    );
    const approximate = db.get<Record<string, unknown>>(
      `SELECT * FROM equations WHERE book_id = ? AND equation_number = '1.7'`,
      bookId,
    );
    expect(physical?.category).toBe("physical_model_equation");
    expect(physical?.formalization_status).toBe("empirical_or_assumed");
    expect(physical?.lean_declaration_id).toBeNull();
    expect(approximate?.category).toBe("approximation");
    expect(approximate?.formalization_status).toBe("not_formalizable_from_available_information");
    expect(approximate?.lean_declaration_id).toBeNull();
    const assumption = db.get<Record<string, unknown>>(
      `SELECT * FROM assumptions WHERE book_id = ? AND statement LIKE '%density is taken%'`,
      bookId,
    );
    expect(assumption?.kind).toBe("physical");
    expect(Boolean(assumption?.explicit_in_source)).toBe(true);
  });

  it("records symbol scopes, assumptions, and reconstructed steps", () => {
    const eq12 = db.get<Record<string, unknown>>(
      `SELECT * FROM equations WHERE book_id = ? AND equation_number = '1.2'`,
      bookId,
    );
    const symbols = db.all<Record<string, unknown>>(
      `SELECT * FROM symbols WHERE id IN (SELECT symbol_id FROM equation_symbols WHERE equation_id = ?)`,
      eq12?.id,
    );
    const assumptions = db.all<Record<string, unknown>>(
      `SELECT * FROM assumptions WHERE id IN (SELECT assumption_id FROM equation_assumptions WHERE equation_id = ?)`,
      eq12?.id,
    );
    expect(symbols.length).toBeGreaterThan(0);
    expect(assumptions.some((row) => String(row.statement).includes("x ≠ 0"))).toBe(true);
    const deriv = db.get<Record<string, unknown>>(
      `SELECT * FROM derivations WHERE book_id = ? AND target_equation_id = ?`,
      bookId,
      eq12?.id,
    );
    const steps = db.all<Record<string, unknown>>(
      `SELECT * FROM derivation_steps WHERE derivation_id = ? ORDER BY ordinal`,
      deriv?.id,
    );
    expect(steps.length).toBeGreaterThan(0);
    expect(steps.every((step) => Boolean(step.provenance))).toBe(true);
    const missingStep = db.get<Record<string, unknown>>(
      `SELECT * FROM equations WHERE book_id = ? AND equation_number = '1.8'`,
      bookId,
    );
    const missingDeriv = db.get<Record<string, unknown>>(
      `SELECT * FROM derivations WHERE target_equation_id = ?`,
      missingStep?.id,
    );
    const missingSteps = db.all<Record<string, unknown>>(
      `SELECT * FROM derivation_steps WHERE derivation_id = ? ORDER BY ordinal`,
      missingDeriv?.id,
    );
    expect(missingSteps.length).toBeGreaterThanOrEqual(2);
    expect(missingSteps.filter((step) => step.provenance === "reconstructed").length).toBeGreaterThanOrEqual(2);
  });

  it("runs real Lean compilation and rejects unresolved proofs from weak evidence", () => {
    const rows = db.all<Record<string, unknown>>(
      `SELECT e.equation_number, e.id, e.formalization_status, e.semantic_status, e.lean_declaration_id,
              v.kernel_verified, v.exit_code, v.placeholders_json, v.custom_axioms_json, v.build_command_json
       FROM equations e
       LEFT JOIN verification_results v ON v.declaration_id = e.lean_declaration_id
       WHERE e.book_id = ? AND e.lean_declaration_id IS NOT NULL
       ORDER BY e.source_section, e.line_start`,
      bookId,
    );
    expect(rows.length).toBe(7);
    for (const row of rows) {
      expect(row.kernel_verified ?? 0, `Equation (${row.equation_number}) should have compiled`).toBe(1);
      expect(row.exit_code).toBe(0);
      const placeholders = JSON.parse(String(row.placeholders_json)) as string[];
      expect(placeholders).toEqual([]);
      const customAxioms = JSON.parse(String(row.custom_axioms_json)) as string[];
      expect(customAxioms).toEqual([]);
      const command = JSON.parse(String(row.build_command_json)) as string[];
      expect(command).toContain("build");
    }
    const verified = db.get<Record<string, unknown>>(
      `SELECT COUNT(*) AS count FROM verification_results v
       JOIN equations e ON e.lean_declaration_id = v.declaration_id
       WHERE e.book_id = ? AND v.kernel_verified = 1`,
      bookId,
    );
    expect(Number(verified?.count)).toBeGreaterThanOrEqual(7);
  }, 1_200_000);

  it("detects a theorem that compiles but narrows the textbook statement", () => {
    const eq19 = db.get<Record<string, unknown>>(
      `SELECT id, formalization_status, semantic_status, lean_declaration_id FROM equations
       WHERE book_id = ? AND equation_number = '1.9'`,
      bookId,
    );
    expect(eq19?.formalization_status).toBe("kernel_verified");
    expect(eq19?.semantic_status).toBe("changes_requested");
    const declarationId = String(eq19?.lean_declaration_id);
    const verification = getLatestVerification(db, declarationId);
    expect(verification?.kernelVerified).toBe(true);
    const detail = getEquationDetail(db, String(eq19?.id));
    const latestReview = detail?.semanticReviews[0];
    expect(latestReview?.reviewMethod).toBe("rule_audit");
    expect(latestReview?.status).toBe("changes_requested");
    expect(latestReview?.findings.join("\n")).toMatch(/binder|hypothesis|source|hypothes/i);
    expect(latestReview?.checks.no_undisclosed_extra_assumptions).toBe(false);
    expect(() => recordHumanReview(db, {
      equationId: String(eq19?.id),
      reviewer: "regression-test",
      decision: "accept",
      comment: "Must be refused because the semantic audit has not passed.",
      scope: "semantic_review",
    })).toThrow(/semantic audit record/i);
  });

  it("gates natural-language narratives behind kernel verification", () => {
    const eq11 = db.get<Record<string, unknown>>(
      `SELECT id FROM equations WHERE book_id = ? AND equation_number = '1.1'`,
      bookId,
    );
    const detail11 = getEquationDetail(db, String(eq11?.id));
    expect(detail11?.narrative.visible).toBe(true);
    expect(detail11?.narrative.reason).toBe("verified");
    expect(detail11?.narrative.content?.en.premises[0]).toContain("$x$");
    expect(detail11?.narrative.content?.zh.result[0]).toContain("对所有实数");
    const eq16 = db.get<Record<string, unknown>>(
      `SELECT id FROM equations WHERE book_id = ? AND equation_number = '1.6'`,
      bookId,
    );
    const detail16 = getEquationDetail(db, String(eq16?.id));
    expect(detail16?.narrative.visible).toBe(false);
    expect(detail16?.narrative.reason).toBe("not_verified");
    expect(detail16?.narrative.content).toBeNull();
  });

  it("gates Lean comparison details behind kernel verification", () => {
    const eq11 = db.get<Record<string, unknown>>(
      `SELECT id FROM equations WHERE book_id = ? AND equation_number = '1.1'`,
      bookId,
    );
    const detail11 = getEquationDetail(db, String(eq11?.id));
    expect(detail11?.comparison.verified).toBe(true);
    expect(detail11?.comparison.reason).toBe("verified");
    expect(detail11?.comparison.source?.en.description).toContain("square of a sum");
    expect(detail11?.comparison.source?.zh.prerequisites.join(" ")).toContain("实数");
    expect(detail11?.comparison.lean?.en.formula[0]).toContain("x^2");
    expect(detail11?.comparison.lean?.zh.prerequisites[0]).toContain("没有其他假设");

    const eq16 = db.get<Record<string, unknown>>(
      `SELECT id FROM equations WHERE book_id = ? AND equation_number = '1.6'`,
      bookId,
    );
    const detail16 = getEquationDetail(db, String(eq16?.id));
    expect(detail16?.comparison.verified).toBe(false);
    expect(detail16?.comparison.reason).toBe("not_verified");
    expect(detail16?.comparison.lean).toBeNull();
  });

  it("makes a passing semantic audit pending rather than automatic approval", () => {
    const eq11 = db.get<Record<string, unknown>>(
      `SELECT id, formalization_status, semantic_status, lean_declaration_id FROM equations
       WHERE book_id = ? AND equation_number = '1.1'`,
      bookId,
    );
    expect(eq11?.formalization_status).toBe("semantic_review_pending");
    expect(eq11?.semantic_status).toBe("review_pending");
    const detail = getEquationDetail(db, String(eq11?.id));
    expect(detail?.semanticReviews[0]?.reviewMethod).toBe("rule_audit");
    expect(detail?.semanticReviews[0]?.status).toBe("passed");
    expect(detail?.humanReviews).toEqual([]);
  });

  it("preserves source traceability in artifacts and permits a human semantic decision", () => {
    const eq11 = db.get<Record<string, unknown>>(
      `SELECT id FROM equations WHERE book_id = ? AND equation_number = '1.1'`,
      bookId,
    );
    const detail = getEquationDetail(db, String(eq11?.id));
    expect(detail?.equation.source.sourceFile).toContain("mini-book.md");
    expect(detail?.equation.source.lineStart).toBeGreaterThan(0);
    expect(detail?.book?.sourceSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(detail?.derivation?.steps.length).toBeGreaterThan(0);
    recordHumanReview(db, {
      equationId: String(eq11?.id),
      reviewer: "regression-test reviewer",
      decision: "accept",
      comment: "The identity, its quantifiers, and its conclusion were checked against the mini-book.",
      scope: "semantic_review",
    });
    const after = db.get<Record<string, unknown>>(
      `SELECT formalization_status, semantic_status FROM equations WHERE id = ?`,
      eq11?.id,
    );
    expect(after?.formalization_status).toBe("human_approved");
    expect(after?.semantic_status).toBe("reviewed");
  });
});
