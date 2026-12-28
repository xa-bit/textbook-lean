# Architecture

## 1. The separation of claims

The application stores five kinds of evidence separately. They are never folded into a single “done” flag.

| Evidence | Storage | Meaning |
|---|---|---|
| Source traceability | `books`, `chapters`, `sections`, `source_passages`, `equations` | What the textbook says and where it appears. |
| Mathematical reconstruction | `symbols`, `assumptions`, `derivations`, `derivation_steps` | What the system believes the symbols, assumptions, and intermediate steps are, and which steps are reconstructed. |
| Lean acceptance | `lean_declarations`, `proof_attempts`, `verification_results` | What the pinned Lean kernel actually accepted for a particular generated module. |
| Semantic fidelity | `semantic_reviews`, `human_reviews` | Whether an independent reviewer finds the formal statement faithful to the source. |
| Scope and execution state | `workflow_tasks`, `coverage_ledger`, `artifact_cache`, `events` | What has been processed, what remains, what failed, and which cached results are still current. |

`formalization_status` is the overall equation workflow state; `semantic_status` is separate. A compiled theorem can be `kernel_verified` while its semantic status is `changes_requested` or `review_pending`. There is no code path that sets `semantic_reviewed` merely because Lean succeeded.

## 2. Runtime topology

```text
CLI or local web browser
        │
        ▼
Express API / CLI (Node.js, TypeScript)
        │
        ├── SQLite (node:sqlite) — authoritative state
        ├── Workspace JSON/JSONL artifacts — portable inspection views
        ├── LangGraph.js phase graph — orchestration
        ├── Durable task scheduler — dependency-aware execution
        ├── Model client (optional) — OpenAI-compatible endpoints
        └── Lean verifier — safe child-process boundary
                 │
                 └── Lake / Lean 4.37.1 + Mathlib 4.37.1 (pinned)
```

The server defaults to `127.0.0.1:4317`. The source checkout, workspace, database, and generated Lean project are all under one standalone repository.

## 3. Repository map

```text
textbook-lean/
├── src/
│   ├── cli.ts                 command-line interface
│   ├── server.ts              local API and static web server
│   └── core/
│       ├── schemas.ts         versioned Zod data contracts
│       ├── db.ts              SQLite schema and transaction wrapper
│       ├── source.ts          chapter/section/equation segmentation
│       ├── adapters.ts        line-preserving LaTeX/text adapters
│       ├── pdf.ts             pdftotext + OCR fallback
│       ├── ingest.ts          workspace creation, catalog, provenance
│       ├── specs.ts           reviewed specification/annotation ingestion
│       ├── models.ts          provider client and role prompts
│       ├── lean-codegen.ts    module names, headers, source generation
│       ├── verification.ts    safe Lake execution, diagnostics, axioms
│       ├── proof-repair.ts    bounded repair under a frozen statement
│       ├── semantic.ts        rule audit, model audit, human review
│       ├── pipeline.ts        LangGraph phases + durable task scheduler
│       └── read-models.ts     API query views
├── web/                       React + TypeScript + KaTeX interface
├── lean/                      Lake project, pinned toolchain, generated modules
├── schemas/v1/                exported JSON Schema files + index
├── examples/                  GFD selection and curated formalization fixtures
├── tests/                     unit, fixture, and end-to-end tests
├── samples/                   generated sample report (when produced)
├── workspace/                 local database and book artifacts (git-ignored)
└── docs/                      architecture, ADR, test report
```

## 4. Ingestion and provenance

### 4.1 Source formats

| Format | Method | Confidence behavior |
|---|---|---|
| Markdown | direct, including `$$` display blocks | highest when labels are `\tag{...}` |
| LaTeX | line-preserving adapter for `\chapter`, `\section`, display environments | high, with label recovery from `\tag` |
| Plain text | line-preserving adapter for chapter/section headings and formula-like lines | low; raw text is retained and no LaTeX is invented |
| PDF | `pdftotext -layout` with page boundaries; blank pages via `pdftoppm` + Tesseract | low for OCR/text formulas; pages preserved |
| DOCX | explicitly unsupported; the ingestion call fails with an actionable message | no silent fallback |

For every format, the original source is copied into `workspace/books/<book-id>/source/` and never modified. The `sourcePath` and source SHA-256 are stored on the book.

### 4.2 Structure and equation labels

`parseBookStructure` recognizes `# Chapter N`, chapter title headings, `## N.M` sections, and numbered subsections. It records one-based line ranges. Unselected sections remain in the structure with `selected = 0`; their equations are not extracted. This is what makes partial coverage visible rather than pretending the selected scope is the whole book.

`splitEquationBlock` recovers:

- `\tag{...}`;
- inline OCR-style labels such as `(2. 1 \mathrm{a})`;
- a single unnumbered display equation, with an explicit “no equation number recovered” note.

It never invents a label. A display block with two labels becomes two catalog rows, each retaining its source line range.
When a label occurs inside a LaTeX environment such as `array`, splitting closes and reopens that environment so each catalog formula is self-contained and KaTeX-renderable.

The `surroundingText` context is built from the contiguous paragraph/equation run around a target, including the display equations themselves rather than only prose paragraphs. It stops at headings and non-text containers and includes one following equation plus its explanation when the following paragraph is a lead-in to that equation. This keeps the source context coherent and prevents figure captions from unrelated material leaking into classification or review prompts.

### 4.3 Page numbers

Markdown and LaTeX sources generally have no page metadata. The database stores `page = NULL`; the UI says page is unavailable. PDF ingestion attaches page markers, which `parseSectionBlocks` carries into equation and passage records. This avoids fabricating page numbers for Markdown.

### 4.4 Artifacts

The ingest path writes:

- `extracted/equations.json` and `extracted/equations.jsonl`;
- `extracted/source_passages.jsonl`;
- `extracted/source_meta.json`;
- `extracted/coverage.json`;
- `catalog/equations.json`.

The report path updates the catalog, symbols, assumptions, derivations, Lean declaration metadata, verification results, semantic/human review files, workflow task snapshot, coverage ledger, and book overview.

## 5. Symbols and assumptions

Symbols have a chapter/local scope and stable IDs. Reusing a key with a different notation is rejected; a meaning difference must use a separate key. This avoids accidental global merging by notation.

Assumptions record:

- exact statement and explanation;
- whether they were explicit in the source;
- mathematical, physical, empirical, computational, or definitional kind;
- whether they are necessary for the theorem or contextual;
- their Lean representation;
- whether they were introduced during formalization.

The curated specification loader rejects reusing an assumption key with a different statement. The Lean specification declares `additionalAssumptionKeys`; every one must correspond to an assumption recorded as introduced during formalization. A missing record is a hard error, not a warning. The semantic audit additionally parses explicit Lean theorem binders and flags binders that are neither expected parameters nor represented by recorded assumptions.

## 6. Derivations and Lean generation

A separate experimental layer, `derivation_chain_candidates`, records possible source-derivation links. Ingestion first scans the paragraph immediately before each equation run in the selected sections for explicit parenthesised citations (for example `(2.2)` or `(2.8a)`). It stores source and target equation IDs, the matched citation, the preceding paragraph, its line range, the method, and `status = 'candidate'`. It expands family citations to labelled variants, rejects forward and self links, and includes unnumbered target equations. These records are also written to `chains/candidates.json`.

The same table can hold LLM-proposed parent edges through a separate `chain_extractor` role. The optional `chain-extract` CLI command asks for the immediate earlier equations actually used to reach a target, not a full proof. Its proposal JSON includes a relation, rationale, and verbatim evidence quote. Ingestion can load that JSON through `chainProposalsPath`; it validates book identity, equation IDs, backward ordering, duplicate pairs, and that each quote occurs in the stated source lines before inserting an `origin = 'llm_proposal'` (or `recorded_llm_proposal`) edge. Prompt/model/prompt-version information remains stored. A malformed proposal aborts ingestion rather than becoming a silent link.

The equation read model assembles simple backward candidate paths over the combined explicit and LLM graph and the page shows each path plus every step's origin, relation, rationale, quote, and line range. These candidates are not `derivation_steps`: extraction does not connect them to Lean step statements, does not compile step implications, and does not alter any verification status. A root only means the extracted graph stops there; it is not asserted to be an axiom. Implicit wording and unmarked intermediate steps remain only proposals until reviewed.

`chain-sequence` is the ordered variant of LLM extraction. It sorts numbered formulas by original source line and stable ID (not by an invented label order), then processes them one at a time. Each step's allowed parent set is only the previously accepted (linked or declared-root) nodes, and its prompt includes the accepted graph so far. The model must select a parent from that set or declare a new starting point; an unlinked target is recorded and excluded from later parent lists. A proposal file stores the per-step outcomes and accepted parent numbers. This establishes that extraction can be cumulative rather than independent per target; it still does not form a Lean proof or encode multi-parent AND semantics.

`chain-verify` is a deliberately weaker node-level Lean gate over an ordered sequence file. It searches the candidate graph for a root-to-target path for which every equation node has a latest kernel-verified Lean declaration and accepts the target if at least one such path exists. It keeps all candidate paths and records only the chosen covered path plus theorem and verification ids. The report declares `verificationLevel: "path_nodes_kernel_verified"` and `stepImplicationsVerified: false`: it proves neither that a proposed edge operation is a valid implication nor that required assumptions agree.

`chapter-ir` exports the chapter as a standalone read model: source-ordered formula records, all body/figure-caption passages, section boundaries and the candidate relation graph, without re-parsing the source. It is intended as the intermediate representation between whole-chapter extraction and future per-formula formalization. The chapter-15–16 pilot demonstrates this layer: 191 formulas and 304 passages were extracted into two bundles and 313 candidate relations were recorded; only five formulas have kernel-verified proofs so far, because the fixture work for the remaining 186 has not been done.

The web UI exposes this layer at `/chapters/:chapterId` (`GET /api/chapters/:chapterId`). The Book page links each chapter's "Open chapter" to this chapter workspace. Its tabs cover (1) a searchable formula list and detail view with context and relation links, (2) the candidate relation graph, and (3) the whole chapter in source order with passages and formulas interleaved. The view is read-only and makes no model calls.

A derivation is a target equation, source equation IDs, upstream derivation IDs, ordered steps, provenance, unresolved questions, and optional model/prompt versions. Steps carry previous/result expressions, an operation, an explanation, validity justification, definitions, source references, assumptions, provenance (`explicit`, `reconstructed`, `inferred`, `ambiguous`), and Lean helper names.

Generated Lean is organized as one module per target equation:

```text
Mathlib
import <upstream equation modules>

/-! provenance header -/

set_option autoImplicit false

<definitions and helper lemmas>

theorem <name> <binders> : <source-shaped conclusion> := by
  <proof>
```

Module names derive from the stable book, chapter, and equation IDs. Numbered targets use the equation number; unnumbered targets keep their `equationId` and receive a stable hash suffix so they never reuse a number or collide with a neighboring unnumbered module. Unnumbered fixtures target that stable ID instead of fabricating an `equationNumber`. The generated file is written both under the Lean project and the book workspace. The database stores the exact `fullSource` and all artifact locations. Builds are per-module Lake targets; upstream equation modules are real imports, and a shared foundation module can carry common definitions and lemmas.

Curated fixtures and model-generated specifications share the same downstream schema. The provenance field distinguishes `curated_fixture` from `model_generated`.

## 7. Lean process boundary and proof repair

`src/core/verification.ts` resolves the Lake executable (environment override, then elan's `lake`, then PATH) and spawns it with an argument array, never a shell string. The build uses:

```text
lake build <Module.Name>
```

After a successful build, a temporary check file imports the module and asks Lean:

```lean
#print axioms <theorem>
```

The verification result records:

- the exact source hash and module/file;
- the command argument array, exit code, and output;
- whether the theorem declaration is present;
- a placeholder scan for `sorry`, `admit`, and source-level `axiom` declarations;
- axiom dependencies and custom (non-foundational) axioms;
- expected and actual Lean/Mathlib versions;
- whether a cache hit was used;
- whether the result is fresh.

`kernel_verified` requires all of: exit code zero, theorem present, no placeholders, successful axiom report, no custom axioms, version match, and the on-disk Lean file matching the database record. The foundational Mathlib axioms `propext`, `Classical.choice`, and `Quot.sound` are distinguished from project-specific axioms.

The proof repair loop uses the actual compiler output. It is bounded by `lean.maxProofRepairAttempts`. A repair is rejected if it changes the theorem statement or the helper definitions. Only the proof body may change. If a configured provider is unavailable or the task fails, the task moves to failed after the bound; it is not marked verified.

## 8. Semantic review

A semantic review has a method (`rule_audit`, `model`, or `human`), role, provider, model, prompt version, checks, findings, additional assumptions, recommendation, and input hashes.

The **rule audit** is a mechanical pre-audit. It checks:

1. source-derived required fragments are present in the Lean module;
2. expected parameters are present;
3. parameters are explicit theorem binders;
4. necessary assumptions have representations whose text appears in the Lean module;
5. explicit necessary assumptions are represented;
6. no Lean binder appears that is neither an expected parameter nor a recorded assumption;
7. the conclusion shape (the same reviewed fragments) is present;
8. approximation/empirical/asymptotic categories are not silently formalized as exact theorems;
9. physical model equations are not silently treated as pure theorems;
10. the target equation is traceable and its source-derived fragments match.

It also stores known `fidelityGaps`. A gap is a deliberate admission that the Lean theorem does not establish the full source claim. Gaps set the relevant checks to false.

**A rule audit never promotes an equation to `semantic_reviewed`.** If it passes, the equation moves to `semantic_review_pending` unless a separate configured model semantic review passes. Human acceptance is recorded through the API and also requires a passing semantic review and current kernel verification.

The router intentionally exposes the rule-audit limitations. The GFD sample's equations (2.12) and (2.13a/b) include genuine gaps: the Lean theorems check candidate solutions/antiderivatives, not the textbook’s general-solution and uniqueness claims. Those checks are expected to fail and the equations remain semantically unreviewed.

## 9. Orchestration, dependency scheduling, and durability

LangGraph.js defines the phase graph:

```text
prepare → generate_lean → compile → semantic_audit → report
```

The graph supports stopping after `prepare`, `generate_lean`, or `compile` for pause/resume tests. The per-derivation task rows are the durable authority:

- `generate_lean`: no dependencies.
- `compile`: depends on its own generation and on compile tasks for imported upstream equation modules.
- `semantic_audit`: depends on its own compile.
- `finalize`: depends on all semantic audits.

The scheduler runs ready tasks in bounded parallel batches, marks blocked downstream tasks, stores attempts and errors, and allows retry of failed tasks by resetting their state. A running task is reset to pending after a process interruption and re-executed only if its expected input hash no longer matches the stored one.

Input hashes include source content, symbols/assumptions/specification content, Lean/Mathlib pins, and the semantic auditor's provider/model/prompt where relevant. Successful Lean results are cached by source hash plus toolchain/Mathlib/module. Cache hits are recorded as cache hits; a verification is never labeled `kernel_verified` without either an actual recorded build or a stored successful result for the identical cache key.

The database, not the graph checkpoint, is the authoritative source for completion. A task is not reported complete if its artifact or verification record is missing.

## 10. Data contracts

`src/core/schemas.ts` contains versioned Zod schemas (`SCHEMA_VERSION = "1.0.0"`) for:

- Book, Chapter, SourcePassage;
- Equation, EquationNarrative, EquationComparison, Symbol, Assumption;
- Derivation, DerivationStep;
- LeanDeclaration, ProofAttempt, VerificationResult;
- SemanticReview, HumanReview;
- CoverageLedgerEntry, WorkflowTask, ModelRun.

`npm run schemas` exports JSON Schema draft-07 files under `schemas/v1/` with stable `$id` URLs and an `index.json`. The SQLite schema mirrors these contracts while allowing query indexes and append-only event/task tables. Narrative content is stored in `equation_narratives`, and side-by-side source/Lean comparison content in `equation_comparisons`. The comparison source side may be returned without verification, but its Lean formula and Lean prerequisites are withheld unless the latest verification record for the equation is kernel-verified; `getEquationNarrative` applies the same kernel gate to the full narrative.

Every object has a stable ID. Equation IDs are chapter-based sequence IDs (`...-ch02-eq029`). Symbol IDs include the key and book. Review and verification records use generated stable IDs and retain their input hashes.

## 11. Model provider layer

`RoleConfigSchema` supports provider (`deterministic` or `openai_compatible`), base URL, model, API-key environment variable name, temperature, maximum tokens, timeout, and retries. A project-level `models.default` is the fallback for roles without an explicit entry; `TEXTBOOK_LEAN_PROVIDER` environment configuration takes precedence. The committed `textbook-lean.config.json` selects OpenCode Go `deepseek-v4.1-flash` as that default. Current roles are:

- document_extractor;
- mathematical_analyst;
- derivation_planner;
- lean_formalizer;
- proof_repair;
- chain_extractor (experimental, unverified source parent proposals);
- semantic_auditor;
- mathematical_explainer.

The model client sends OpenCode Go's required `x-opencode-session` header for endpoints under `opencode.ai`. Secrets are read only from environment variables whose names appear in config. They are never written to model-run records, logs, or source.

The first release's deterministic ingestion/catalog path is what runs by default. Proof repair and the independent semantic-auditor call use the model client only when a role is configured. Their prompts, response parsing, bounded retry behavior, and records are implemented. Initial model-driven derivation/formalization is not required for the bundled workflow and is listed as remaining work in the README.

## 12. Web control center

The web app is client-side routed and reads the JSON API:

- dashboard with separate counts;
- book/chapter/section browser;
- equation search with category/formalization/semantic filters;
- formula inspection page with source, normalized form, context, symbols, assumptions, derivation graph, atomic step viewer, Lean statement/proof, build result, semantic audit, applicability, limitations, and human-review form;
- a Source ↔ Lean comparison window before the narrative: a source pane (formula, description, original-context excerpt including display equations, prerequisites, optional marked correction) and a Lean pane (formula and required premises), with the Lean pane gated by the latest kernel verification;
- a gated natural-language exposition on each formula page, starting with source-difference notes, then premises, derivation process, result, and conditions; the server returns its content only when the latest Lean verification is kernel-verified;
- dedicated derivation viewer;
- Lean proof viewer with build output, diagnostics, axiom dependencies, attempts, and history;
- assumption explorer with forward and reverse equation links;
- symbol explorer with scoping and source references.

KaTeX renders original and derived expressions. The UI links each step to its related Lean declaration and exposes the source line/page evidence. The human review form writes a review record through the API and does not edit the Lean source.

The header language switch toggles the interface between English and Chinese and saves the choice in browser storage. Navigation, headings, filters, buttons, status badges, dates, and review controls are localized. Stored source excerpts, equations, titles, findings, and review text are shown in their original language; they are not machine-translated.

The natural-language exposition is explanatory text, not another verification result. The read model checks the latest Lean verification before returning the narrative content; unverified equations receive a gate instead of the full account. A future LLM revision path would need to produce a formalization that itself passes Lean verification and record its difference from the source before it could appear in the same module.

The Source ↔ Lean comparison window is a human-review aid rather than a proof. The left pane keeps source content, the captured source-context passage (including display equations; full by default, collapsible for long passages), and marked transcription corrections; the right pane is only populated with the curated Lean formula and required premises after the kernel gate opens. For equations without a curated comparison record, the UI still shows the extracted formula and source context on the left and a gate on the right. Curated comparison records for the GFD targets live in `equation_comparisons` and their fixture source is `examples/gfd-formalizations.json`.

## 13. Known limitations of the first release

The architecture intentionally keeps these limitations visible:

- PDF/OCR formula extraction is conservative and not equivalent to a dedicated math-OCR system; low-confidence notation must be reviewed.
- The LaTeX/plain-text adapters provide practical structural extraction, not full TeX macro or math semantic understanding.
- DOCX is not enabled.
- Curated fixtures are human-authored. They exercise real Lean compilation and the semantic/audit machinery, but they are not evidence that arbitrary model formalizations are correct.
- Initial model-driven generation of a new formalization specification is not part of the bundled workflow; the provider client, proof repair, and semantic audit roles are.
- The rule audit is a mechanical pre-audit, not an independent proof of semantic equivalence.
- No first-release sample is labeled semantically reviewed without a separate human/model review record.
- The LLM-retry branch for equations without a passing Lean verification is not implemented; the natural-language module hides full content for such equations and reports that no Lean-verified LLM revision is recorded.
