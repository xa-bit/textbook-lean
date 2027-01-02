import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import katex from "katex";
import { describe, expect, it } from "vitest";
import {
  extractVariableTokens,
  extractedSurroundingText,
  isStructuralFragment,
  parseBookStructure,
  parsePageMarker,
  parseSectionBlocks,
  splitEquationBlock,
} from "../src/core/source.js";
import { adaptLatexSource, adaptPlainTextSource } from "../src/core/adapters.js";
import { representationBinderName, theoremBinderNames } from "../src/core/semantic.js";
import { FormalizationFileSchema } from "../src/core/specs.js";
import { equationModuleSegment } from "../src/core/lean-codegen.js";
import { extractAxiomNames, findProofPlaceholders } from "../src/core/verification.js";
import { loadConfig, roleConfig } from "../src/core/config.js";
import {
  EXPLICIT_REFERENCE_METHOD,
  extractExplicitReferenceCandidates,
  resolveExplicitReference,
} from "../src/core/derivation-chain.js";
import {
  ChainProposalFileSchema,
  applyChainProposalFile,
} from "../src/core/chain-proposals.js";
import {
  locateEvidenceLines,
  parseChainExtractorResponse,
} from "../src/core/chain-llm.js";
import { findKernelVerifiedChainPath } from "../src/core/chain-verification.js";
import {
  assembleDerivationChainPaths,
  minimalBaseEquationIds,
  type ChainCandidateLink,
} from "../src/core/read-models.js";
import type { TextbookDb } from "../src/core/db.js";

describe("source structure", () => {
  const markdown = [
    "# Preface",
    "",
    "# Chapter 1",
    "",
    "# A Tiny Chapter",
    "",
    "## 1.1 Algebra",
    "",
    "A paragraph with an inline relation $a=b$.",
    "",
    "$$",
    "(x+y)^2 = x^2 + 2xy + y^2 \\tag{1.1}",
    "$$",
    "",
    "## 1.2 Later",
    "",
    "$$",
    "u = v \\quad w = z \\tag{1.2a}",
    "$$",
  ].join("\n");

  it("parses chapters, sections, and line ranges from explicit Markdown headings", () => {
    const structure = parseBookStructure(markdown);
    expect(structure.chapters.map((chapter) => chapter.number)).toEqual(["1"]);
    expect(structure.chapters[0]?.title).toBe("A Tiny Chapter");
    expect(structure.sections.map((section) => section.number)).toEqual(["1.1", "1.2"]);
    expect(structure.sections[0]?.lineStart).toBe(7);
    expect(structure.sections[0]?.lineEnd).toBe(14);
    expect(structure.bodyStartLine).toBe(3);
  });

  it("recognizes level-2 Chapter headings used in the source", () => {
    const markdown = [
      "## Chapter 15",
      "# Dynamics of Stratified Rotating Flows",
      "## 15.1 Thermal wind",
      "Text.",
    ].join("\n");
    const structure = parseBookStructure(markdown);
    expect(structure.chapters).toHaveLength(1);
    expect(structure.chapters[0]).toMatchObject({ number: "15", title: "Dynamics of Stratified Rotating Flows" });
    expect(structure.sections[0]).toMatchObject({ number: "15.1", chapterNumber: "15" });
  });

  it("parses course-notes Markdown with bare chapter headings and chapter-local section numbers", () => {
    const markdown = [
      "# Front Matter",
      "",
      "Not a chapter.",
      "",
      "# First Topic",
      "",
      "## 1 Alpha",
      "text",
      "",
      "## 2 Beta",
      "text",
      "## 2.1 Nested",
      "nested text",
      "",
      "## Appendix",
      "back matter",
      "",
      "# Second Topic",
      "",
      "## 1 Gamma",
      "text",
    ].join("\n");
    const structure = parseBookStructure(markdown);
    expect(structure.chapters.map((chapter) => chapter.title)).toEqual(["First Topic", "Second Topic"]);
    expect(structure.chapters.map((chapter) => chapter.number)).toEqual(["1", "2"]);
    expect(structure.chapters[0]?.lineStart).toBe(5);
    expect(structure.bodyStartLine).toBe(5);
    expect(structure.chapterLocalEquationNumbers).toBe(true);
    expect(structure.sections.map((section) => section.number)).toEqual(["1.1", "1.2", "2.1"]);
    expect(structure.sections.map((section) => section.chapterNumber)).toEqual(["1", "1", "2"]);
    expect(structure.sections[0]).toMatchObject({ lineStart: 7, lineEnd: 9, title: "Alpha" });
    expect(structure.sections[1]).toMatchObject({ lineStart: 10, lineEnd: 14, title: "Beta" });
    expect(structure.sections[2]).toMatchObject({ lineStart: 20, title: "Gamma" });
  });

  it("parses md-clean-flattened course notes where chapters and sections are both level-2 headings", () => {
    const markdown = [
      "# Book Title",
      "",
      "## Contents",
      "A list of chapters.",
      "",
      "## First Chapter",
      "",
      "## 1 Alpha",
      "text",
      "",
      "## 2 Beta",
      "text",
      "### 2.1 Nested",
      "nested text",
      "",
      "## Appendix",
      "back matter",
      "",
      "## References",
      "refs",
      "",
      "## Second Chapter",
      "",
      "## 1 Gamma",
      "text",
    ].join("\n");
    const structure = parseBookStructure(markdown);
    expect(structure.chapters.map((chapter) => chapter.title)).toEqual(["First Chapter", "Second Chapter"]);
    expect(structure.chapters.map((chapter) => chapter.number)).toEqual(["1", "2"]);
    expect(structure.chapterLocalEquationNumbers).toBe(true);
    expect(structure.sections.map((section) => section.number)).toEqual(["1.1", "1.2", "2.1"]);
    expect(structure.sections.map((section) => section.title)).toEqual(["Alpha", "Beta", "Gamma"]);
  });

  it("keeps display equations and their lead-in follow-up in extracted context", () => {
    const lines = [
      "Lead-in paragraph.",
      "",
      "$$",
      "x = y \\tag{1.1}",
      "$$",
      "",
      "The general solution is",
      "",
      "$$",
      "z = w \\tag{1.2}",
      "$$",
      "",
      "where the next paragraph explains it.",
    ];
    const blocks = parseSectionBlocks(lines, 1, lines.length);
    const equationIndex = blocks.findIndex((block) => block.kind === "equation");
    expect(equationIndex).toBeGreaterThan(0);
    const context = extractedSurroundingText(blocks, equationIndex);
    expect(context).toContain("Lead-in paragraph.");
    expect(context).toContain("$$\nx = y \\tag{1.1}\n$$");
    expect(context).toContain("The general solution is");
    expect(context).toContain("$$\nz = w \\tag{1.2}\n$$");
    expect(context).toContain("where the next paragraph explains it.");

    const boundedLines = [
      "Lead-in paragraph.",
      "",
      "$$",
      "x = y \\tag{1.1}",
      "$$",
      "",
      "<details>",
      "Figure asset container.",
      "</details>",
      "",
      "Figure 1.1 A far definition caption that must not be pulled in.",
      "",
      "A paragraph after the boundary.",
    ];
    const boundedBlocks = parseSectionBlocks(boundedLines, 1, boundedLines.length);
    const boundedContext = extractedSurroundingText(boundedBlocks, boundedBlocks.findIndex((block) => block.kind === "equation"));
    expect(boundedContext).toContain("Lead-in paragraph.");
    expect(boundedContext).toContain("x = y \\tag{1.1}");
    expect(boundedContext).not.toContain("definition caption");
  });

  it("ignores image payloads and keeps page markers out of prose", () => {
    const lines = [
      "<!-- textbook-lean:page:4 -->",
      "",
      "Before.",
      "",
      "$$",
      "a = b \\tag{1.3}",
      "$$",
      "",
      "![image](data:image/jpeg;base64,AAAA)",
      "",
      "After.",
    ];
    const blocks = parseSectionBlocks(lines, 1, lines.length);
    expect(blocks.filter((block) => block.kind === "paragraph").map((block) => block.text)).toEqual(["Before.", "After."]);
    expect(blocks.find((block) => block.kind === "equation")?.page).toBe(4);
    expect(parsePageMarker("<!-- textbook-lean:page:12 -->")).toBe(12);
    const withMarker = parseSectionBlocks(lines, 1, lines.length);
    expect(withMarker.some((block) => block.text.includes("textbook-lean"))).toBe(false);
  });
});

describe("equation segmentation", () => {
  it("splits two LaTeX tag equations while preserving their labels", () => {
    const segments = splitEquationBlock(
      "x = y \\tag{2.3a} \\quad u = v \\tag{2.3b}",
    );
    expect(segments).toHaveLength(2);
    expect(segments[0]).toMatchObject({ equationNumber: "2.3a", latex: "x = y", labelStyle: "tag" });
    expect(segments[1]).toMatchObject({ equationNumber: "2.3b", latex: "u = v", labelStyle: "tag" });
  });

  it("recovers inline OCR-style labels", () => {
    const segments = splitEquationBlock(
      "\\mathbf{i} = \\mathbf{I} \\cos \\Omega t (2. 1 \\mathrm{a}) \\quad \\mathbf{I} = \\mathbf{i} \\cos \\Omega t (2. 2 \\mathrm{a})",
    );
    expect(segments.map((segment) => segment.equationNumber)).toEqual(["2.1a", "2.2a"]);
    expect(segments[0]?.labelStyle).toBe("inline_label");
  });

  it("keeps array environments balanced when labels split an array block", () => {
    const render = (latex: string) => katex.renderToString(latex, { displayMode: true, throwOnError: false });
    const tagged = splitEquationBlock(String.raw`\begin{array}{l} a = b \\ = c \tag{2.6} \\ \end{array}`)[0];
    expect(tagged?.equationNumber).toBe("2.6");
    expect(tagged?.latex).toContain("\\end{array}");
    expect(render(tagged?.latex ?? "")).not.toContain("katex-error");

    const inline = splitEquationBlock(String.raw`\begin{array}{l} a = b (2.8a) \\ c = d (2.8b) \\ \end{array}`)
      .filter((segment) => !isStructuralFragment(segment.latex));
    expect(inline.map((segment) => segment.equationNumber)).toEqual(["2.8a", "2.8b"]);
    for (const segment of inline) {
      expect(segment.latex).toContain("\\begin{array}{l}");
      expect(segment.latex).toContain("\\end{array}");
      expect(render(segment.latex)).not.toContain("katex-error");
    }
  });

  it("does not silently invent an equation number", () => {
    const segments = splitEquationBlock("a = b");
    expect(segments).toHaveLength(1);
    expect(segments[0]?.equationNumber).toBeNull();
    expect(segments[0]?.labelStyle).toBe("none");
  });

  it("extracts Greek and single-letter tokens without treating math commands as names", () => {
    const tokens = extractVariableTokens("\\frac{d u}{d t} + 2 \\Omega v = 0");
    expect(tokens).toContain("Omega");
    expect(tokens).toContain("u");
    expect(tokens).not.toContain("frac");
  });
});

describe("LaTeX and plain-text adapters preserve line counts", () => {
  it("rewrites LaTeX chapter, section, and display-math lines in place", () => {
    const source = [
      "\\documentclass{book}",
      "\\title{A Small Study}",
      "\\begin{document}",
      "\\chapter{First}",
      "\\section{Relation}",
      "\\begin{equation}",
      "a = b \\tag{1.1}",
      "\\end{equation}",
      "\\end{document}",
    ].join("\n");
    const adapted = adaptLatexSource(source);
    expect(adapted.split("\n")).toHaveLength(source.split("\n").length);
    expect(adapted).toContain("# Chapter 1 — First");
    expect(adapted).toContain("## 1.1 Relation");
    expect(adapted.split("\n").filter((line) => line === "$$")).toHaveLength(2);
  });

  it("wraps formula-like plain-text lines without guessing notation", () => {
    const source = ["Chapter 1", "A Tiny Chapter", "1.1 Algebra", "x = y + 1"].join("\n");
    const adapted = adaptPlainTextSource(source);
    expect(adapted.split("\n")).toHaveLength(4);
    expect(adapted).toContain("# Chapter 1");
    expect(adapted).toContain("# A Tiny Chapter");
    expect(adapted).toContain("## 1.1 Algebra");
    expect(adapted).toContain("$$x = y + 1$$");
  });
});

describe("ordered chapter-chain extraction through 2.4", () => {
  it("records an ordered chain with one root and only earlier accepted parents", () => {
    const raw = JSON.parse(fs.readFileSync(
      new URL("../examples/gfd-chain-sequence-2-1-2-4.json", import.meta.url),
      "utf8",
    ));
    const file = ChainProposalFileSchema.parse(raw);
    const steps = file.sequence?.steps ?? [];
    expect(steps.map((step) => step.targetEquationNumber)).toEqual([
      "2.1a", "2.2a", "2.1b", "2.2b", "2.3a", "2.3b", "2.4a", "2.4b",
    ]);
    expect(steps.map((step) => step.outcome)).toEqual([
      "root", "linked", "linked", "linked", "linked", "linked", "linked", "linked",
    ]);
    const rank = new Map(steps.map((step, index) => [step.targetEquationNumber, index]));
    for (const step of steps) {
      for (const parent of step.parentEquationNumbers) {
        expect(rank.get(parent)).toBeLessThan(rank.get(step.targetEquationNumber)!);
      }
    }
    for (const edge of file.edges) {
      expect(rank.get(edge.sourceEquationNumber)).toBeLessThan(rank.get(edge.targetEquationNumber)!);
    }
    expect(file.edges).toHaveLength(12);
  });
});

describe("default model role configuration", () => {
  it("uses models.default for unconfigured roles and lets an explicit role override it", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "textbook-lean-config-"));
    try {
      fs.writeFileSync(path.join(dir, "config.json"), JSON.stringify({
        models: {
          default: {
            provider: "openai_compatible",
            baseUrl: "https://opencode.ai/inference/go/openai/v1",
            model: "deepseek-v4.1-flash",
            apiKeyEnv: "OPENCODE_API_KEY",
            temperature: 0.3,
          },
          roles: {
            proof_repair: { provider: "deterministic", model: "deterministic-v1" },
          },
        },
      }));
      const config = loadConfig({ cwd: dir, configPath: "config.json" });
      expect(roleConfig(config, "chain_extractor").model).toBe("deepseek-v4.1-flash");
      expect(roleConfig(config, "chain_extractor").baseUrl)
        .toBe("https://opencode.ai/inference/go/openai/v1");
      expect(roleConfig(config, "proof_repair").provider).toBe("deterministic");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("LLM-assisted candidate chain assembly", () => {
  const makeLink = (
    id: string,
    source: string,
    target: string,
    sourceLine: number,
    targetLine: number,
  ): ChainCandidateLink => ({
    id,
    method: "llm_parent_selection",
    origin: "recorded_llm_proposal",
    relation: "second_time_derivative",
    rationale: "test rationale",
    model: "test-model",
    promptVersion: "test-prompt",
    referenceText: "",
    evidenceText: "test evidence",
    evidenceLineStart: 1,
    evidenceLineEnd: 1,
    status: "candidate",
    source: { id: source, equationNumber: source, raw: "x", lineStart: sourceLine },
    target: { id: target, equationNumber: target, raw: "y", lineStart: targetLine },
  });

  it("assembles the full 2.1 -> 2.3 -> 2.4 -> 2.8 path from candidate edges", () => {
    const links = [
      makeLink("a", "2.1a", "2.3a", 1, 2),
      makeLink("b", "2.3a", "2.4a", 2, 3),
      makeLink("c", "2.4a", "2.8a", 3, 4),
      makeLink("other", "2.7", "2.8a", 3.5, 4),
    ];
    const paths = assembleDerivationChainPaths(links, "2.8a");
    expect(paths).toHaveLength(2);
    expect(paths.find((path) => path.id === "a>b>c")?.edges.map((edge) => edge.source.equationNumber))
      .toEqual(["2.1a", "2.3a", "2.4a"]);
  });

  it("does not loop when the candidate graph contains a cycle", () => {
    const links = [
      makeLink("a", "1.1", "1.2", 1, 2),
      makeLink("b", "1.2", "1.1", 2, 1),
    ];
    expect(assembleDerivationChainPaths(links, "1.2")).toEqual([]);
  });

  it("finds a root-to-target path only when every node is kernel-verified", () => {
    const links = [
      makeLink("a", "1.1", "1.2", 1, 2),
      makeLink("b", "1.2", "1.4", 2, 4),
      makeLink("c", "1.1", "1.3", 1, 3),
      makeLink("d", "1.3", "1.4", 3, 4),
    ];
    const verifiedWithout3 = new Set(["1.1", "1.2", "1.4"]);
    expect(findKernelVerifiedChainPath(links, "1.4", (id) => verifiedWithout3.has(id))?.map((edge) => edge.id))
      .toEqual(["a", "b"]);
    expect(findKernelVerifiedChainPath(links, "1.4", () => false)).toBeNull();
    expect(findKernelVerifiedChainPath(links, "1.1", () => true)).toEqual([]);
  });

  it("validates literal evidence before inserting an LLM proposal edge", () => {
    const lines = [
      "Using (1.2) gives the next relation.",
      "A second derivative with respect to time gives",
      "the final relation.",
    ];
    const equations = [
      { id: "eq12", equation_number: "1.2", line_start: 1 },
      { id: "eq13", equation_number: "1.3", line_start: 2 },
    ];
    const inserted: unknown[][] = [];
    const fakeDb = {
      all: (sql: string) => {
        if (sql.includes("FROM equations")) return equations;
        if (sql.includes("FROM derivation_chain_candidates")) return [];
        throw new Error(`Unexpected query: ${sql}`);
      },
      run: (_sql: string, ...params: unknown[]) => inserted.push(params),
    } as unknown as TextbookDb;
    const file = ChainProposalFileSchema.parse({
      schemaVersion: "1.0.0",
      kind: "derivation-chain-llm-proposal",
      bookId: "book_test",
      provenance: {
        origin: "recorded_llm_proposal",
        provider: "test",
        model: "test-model",
        promptVersion: "test-prompt",
      },
      edges: [{
        sourceEquationNumber: "1.2",
        targetEquationNumber: "1.3",
        relation: "first_time_derivative",
        rationale: "Differentiate the preceding relation.",
        evidenceQuote: "A second derivative with respect to time gives",
        evidenceLineStart: 2,
        evidenceLineEnd: 2,
      }],
    });
    const summary = applyChainProposalFile({
      db: fakeDb,
      bookId: "book_test",
      proposalFile: file,
      lines,
      now: "2026-01-01T00:00:00.000Z",
    });
    expect(summary.inserted).toBe(1);
    expect(inserted).toHaveLength(1);
    expect(inserted[0]).toContain("recorded_llm_proposal");
    expect(inserted[0]).toContain("first_time_derivative");
    expect(inserted[0]).toContain("test-model");

    file.edges[0]!.evidenceQuote = "This quote is not in the source";
    expect(() => applyChainProposalFile({
      db: fakeDb,
      bookId: "book_test",
      proposalFile: file,
      lines,
      now: "2026-01-01T00:00:00.000Z",
    })).toThrow(/quoted evidence was not found/);
  });

  it("locates evidence through the target block and accepts a fenced JSON model response", () => {
    const lines = ["Repeated cue", "Repeated cue", "target equation"];
    expect(locateEvidenceLines(lines, "Repeated cue", 3)).toEqual({ lineStart: 2, lineEnd: 2 });
    // The target and its parent can share one display block (e.g. 2.1a and 2.2a).
    expect(locateEvidenceLines(["a first line", "shared parent and target"], "shared parent", 2))
      .toEqual({ lineStart: 2, lineEnd: 2 });
    const response = parseChainExtractorResponse("```json\n" + JSON.stringify({
      targetEquationNumber: "2.8a",
      parents: [{
        sourceEquationNumber: "2.4a",
        relation: "second_time_derivative",
        rationale: "Differentiate again.",
        evidenceQuote: "Repeated cue",
      }],
      unresolved: [],
    }) + "\n```");
    expect(response.parents[0]?.sourceEquationNumber).toBe("2.4a");
  });
});

describe("explicit-reference derivation candidates", () => {
  const lines = [
    "# Chapter 1",                                                   // 1
    "## 1.1 Chain",                                                  // 2
    "",                                                              // 3
    "$$a = b \\tag{1.1}$$",                                        // 4
    "",                                                              // 5
    "$$c = d \\tag{1.2a}$$",                                       // 6
    "",                                                              // 7
    "$$e = f \\tag{1.2b}$$",                                       // 8
    "",                                                              // 9
    "Using (1.2) and (1.1), we obtain",                              // 10
    "",                                                              // 11
    "$$g = h \\tag{1.3a}$$",                                       // 12
    "",                                                              // 13
    "$$i = j \\tag{1.3b}$$",                                       // 14
    "",                                                              // 15
    "The relation (1.2a), with the future reference (1.5), gives",  // 16
    "",                                                              // 17
    "$$k = l \\tag{1.4}$$",                                        // 18
    "",                                                              // 19
    "$$m = n \\tag{1.5}$$",                                        // 20
  ];
  const equations = [
    { id: "eq-1-1", equationNumber: "1.1", lineStart: 4 },
    { id: "eq-1-2a", equationNumber: "1.2a", lineStart: 6 },
    { id: "eq-1-2b", equationNumber: "1.2b", lineStart: 8 },
    { id: "eq-1-3a", equationNumber: "1.3a", lineStart: 12 },
    { id: "eq-1-3b", equationNumber: "1.3b", lineStart: 14 },
    { id: "eq-1-4", equationNumber: "1.4", lineStart: 18 },
    { id: "eq-1-5", equationNumber: "1.5", lineStart: 20 },
  ];
  const label = new Map(equations.map((equation) => [equation.id, equation.equationNumber]));

  it("extracts only explicit backward references into the immediately following equation run", () => {
    const links = extractExplicitReferenceCandidates(
      lines,
      [{ number: "1.1", lineStart: 1, lineEnd: lines.length }],
      equations,
    );
    const pairs = links.map((link) => `${label.get(link.sourceEquationId)} -> ${label.get(link.targetEquationId)}`);
    expect(new Set(pairs)).toEqual(new Set([
      "1.1 -> 1.3a", "1.1 -> 1.3b",
      "1.2a -> 1.3a", "1.2a -> 1.3b",
      "1.2b -> 1.3a", "1.2b -> 1.3b",
      "1.2a -> 1.4", "1.2a -> 1.5",
    ]));
    expect(pairs).not.toContain("1.5 -> 1.4");
    expect(links.every((link) => link.method === EXPLICIT_REFERENCE_METHOD)).toBe(true);
    expect(links.find((link) => link.targetEquationId === "eq-1-3a")?.evidenceLineStart).toBe(10);
    expect(links.find((link) => link.targetEquationId === "eq-1-3a")?.evidenceText).toContain("Using (1.2) and (1.1)");
  });

  it("expands a bare family citation but does not confuse 2.1 with 2.10", () => {
    const family = [
      { id: "a", equationNumber: "2.1a", lineStart: 1 },
      { id: "b", equationNumber: "2.1b", lineStart: 1 },
      { id: "ten", equationNumber: "2.10", lineStart: 1 },
    ];
    expect(resolveExplicitReference("2", "1", null, family).map((item) => item.id)).toEqual(["a", "b"]);
    expect(resolveExplicitReference("2", "1", "b", family).map((item) => item.id)).toEqual(["b"]);
  });
});

describe("unnumbered formalization support", () => {
  it("gives different unnumbered equations distinct Lean module names", () => {
    const a = equationModuleSegment(null, "book_gfd_ce60786f-ch02-eq010");
    const b = equationModuleSegment(null, "book_gfd_ce60786f-ch02-eq015");
    expect(a).not.toBe(b);
    expect(a).toMatch(/^Eq_[A-Za-z0-9_]+$/);
  });

  it("accepts equationId-only fixtures but not fixtures with no target", () => {
    const fixture = {
      title: "Unnumbered test",
      category: "definition",
      derivation: {
        steps: [{
          previousExpression: "display",
          resultExpression: "Lean theorem demo",
          operation: "formalize",
          provenance: "explicit",
        }],
      },
      lean: { theoremName: "demo", declarationCode: "theorem demo : True := by trivial" },
      semantic: {},
    };
    expect(FormalizationFileSchema.safeParse({ formalizations: [{ ...fixture, equationId: "eq-1" }] }).success).toBe(true);
    expect(FormalizationFileSchema.safeParse({ formalizations: [fixture] }).success).toBe(false);
  });
});

describe("semantic and verification gates", () => {
  it("extracts explicit binders, including hidden hypotheses", () => {
    const code = "theorem demo (x y : ℝ) (hx : x = 0) {n : ℕ} : True := by trivial";
    expect(theoremBinderNames(code, "demo")).toEqual(["x", "y", "hx", "n"]);
  });

  it("extracts Unicode assumption binder names such as hΩ", () => {
    expect(representationBinderName("hΩ : Ω ≠ 0")).toBe("hΩ");
    expect(theoremBinderNames("theorem demo (x : ℝ) (hΩ : Ω ≠ 0) : True := by trivial", "demo")).toEqual(["x", "hΩ"]);
  });

  it("detects sorry, admit, and source-level axioms but ignores comments and strings", () => {
    expect(findProofPlaceholders("theorem a : True := by sorry")).toContain("sorry");
    expect(findProofPlaceholders("theorem a : True := by admit")).toContain("admit");
    expect(findProofPlaceholders("axiom bad : False")).toContain("axiom bad");
    expect(findProofPlaceholders('theorem a : True := by -- sorry\ntrivial\n"-- admit"')).toEqual([]);
    expect(findProofPlaceholders("theorem a : True := by trivial")).toEqual([]);
  });

  it("parses axiom reports and does not silently accept a missing report", () => {
    expect(
      extractAxiomNames("'demo' depends on axioms: [propext, Classical.choice, Quot.sound]"),
    ).toEqual({ names: ["propext", "Classical.choice", "Quot.sound"], reported: true });
    expect(extractAxiomNames("'demo' does not depend on any axioms")).toEqual({ names: [], reported: true });
    expect(extractAxiomNames("unrelated output").reported).toBe(false);
  });
});

describe("minimal derivation bases", () => {
  it("keeps only leaves of the prerequisite closure (4.6 -> base 4.1, not intermediate 4.2)", () => {
    const nodes = [
      { equationId: "4.1", sourceEquationIds: [] },
      { equationId: "4.2", sourceEquationIds: ["4.1"] },
      { equationId: "4.6", sourceEquationIds: ["4.1", "4.2"] },
    ];
    expect(minimalBaseEquationIds(nodes, "4.6")).toEqual(["4.1"]);
  });

  it("keeps independent leaves and ignores the target", () => {
    const nodes = [
      { equationId: "a", sourceEquationIds: [] },
      { equationId: "b", sourceEquationIds: [] },
      { equationId: "c", sourceEquationIds: ["a"] },
      { equationId: "target", sourceEquationIds: ["a", "b", "c"] },
    ];
    expect(minimalBaseEquationIds(nodes, "target")).toEqual(["a", "b"]);
  });

  it("returns no base for a cyclic prerequisite graph", () => {
    const nodes = [
      { equationId: "a", sourceEquationIds: ["b"] },
      { equationId: "b", sourceEquationIds: ["a"] },
      { equationId: "target", sourceEquationIds: ["a"] },
    ];
    expect(minimalBaseEquationIds(nodes, "target")).toEqual([]);
  });
});
