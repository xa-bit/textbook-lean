# Test report

- **Date:** 2026-12-20 (Europe/Rome)
- **Host:** macOS 26.6, arm64
- **Working directory:** `/Users/xsc/d/git project/textbook-lean`
- **Node.js:** v24.21.0; **npm:** 11.19.0
- **Lean:** 4.37.1 (arm64-apple-darwin24.6.0, commit `6be762c4573d467cf3159beda61a8e74cc269a36`)
- **Lake:** 5.0.0-src+6be762c (Lean 4.37.1)
- **Mathlib:** `v4.37.1` at manifest revision `58f6e1abecd1dd1ec62c854c5c1d0aa266502bcf`

This report records commands actually executed in this environment and their real results. It does not substitute a test plan for a test run.

## 1. Toolchain setup and verification

The repository pins Lean/Mathlib `v4.37.1` in `lean/lean-toolchain`, `lean/lakefile.lean`, and the application config defaults.

Commands executed in `lean/`:

```bash
export PATH="$HOME/.elan/bin:$PATH"
lake update
lake exe cache get
```

Results:

- `lake update` completed with Mathlib checked out at tag `v4.37.1` and its pinned dependencies.
- `lake exe cache get` completed successfully and decompressed **9211** cache files. (The first reconnaissance attempt with Lean 4.19.0 had failed because its prebuilt cache binary was incompatible with this macOS version; the project moved to 4.37.1.)
- `lake build Books.Basic` built the bootstrap module importing the full Mathlib.

The application's own environment probe:

```bash
npm run cli -- lean-check
```

Actual output included:

```json
{
  "lakeExecutable": "/Users/xsc/.elan/bin/lake",
  "actualLeanVersion": "4.37.1",
  "actualMathlibRevision": "v4.37.1"
}
```

and:

```text
Books.Basic build exit code: 0
```

## 2. Application build and data contracts

| Command | Result |
|---|---|
| `npm install` | Completed; 219 packages added. |
| `npm run schemas` | `Exported 18 JSON Schemas to .../schemas/v1`. |
| `npm run typecheck` | Passed for server and web TypeScript. |
| `npm run build` | Server compiled; Vite built the React app. Vite reported only its advisory large-chunk warning (the main web bundle is about 623 kB before gzip). |

The main web build output ended with:

```text
✓ built in 543ms
```

## 3. Automated tests

Final command:

```bash
npm test
```

Actual result:

```text
 ✓ tests/core.test.ts (14 tests) 12ms
 ✓ tests/mini.e2e.test.ts (9 tests) 44290ms

 Test Files  2 passed (2)
      Tests  23 passed (23)
   Duration  44.81s
```

`tests/mini.e2e.test.ts` is a real Lean end-to-end test, not a mock. It creates a temporary SQLite workspace, ingests the original mini textbook, generates seven Lean modules, invokes Lake/Lean for each, and records exact verification results. It now also writes a natural-language narrative and a source-vs-Lean comparison record for the verified (1.1) example and asserts that the verified page exposes them while the unverified (1.6) page remains gated. It covers the required cases:

1. **Algebraic identity** — (1.1) `(x+y)^2 = x^2 + 2xy + y^2`, proved with `ring`.
2. **Domain restriction** — (1.2) `x * x⁻¹ = 1` with the explicit hypothesis `x ≠ 0`.
3. **Derivative-based derivation** — (1.3) `d/dt t^2 = 2t`.
4. **Integral-based derivation** — (1.4) `∫_0^X 2t dt = X^2`, using Mathlib's fundamental theorem of calculus.
5. **Multiple assumptions** — (1.5) `0 < a + b` from explicit `0 < a` and `0 < b`.
6. **Physical model assumption** — (1.6) constant density; category `physical_model_equation`, status `empirical_or_assumed`, no Lean theorem.
7. **Approximation** — (1.7) small-angle sine approximation; category `approximation`, status `not_formalizable_from_available_information`, no exact theorem, with no invented error bound.
8. **Incomplete source derivation** — (1.8) the source omits intermediate algebra; the two expansion steps are explicitly recorded as `reconstructed` and backed by named Lean helper lemmas rather than claimed to be source-explicit.
9. **Compiles but semantically wrong** — (1.9) source states `sin²x + cos²x = 1` for every real `x`; the Lean theorem adds a hidden hypothesis `x = 0`. It compiled and is recorded as **kernel-verified**, but the semantic rule audit returned **changes_requested**, with the hidden binder and missing source-shaped statement recorded. A human semantic acceptance attempt was also refused by the test.

The mini-book's equations, symbols, assumptions, steps, source lines, and Lean results are verified through the same pipeline used by the GFD sample. The unit suite additionally checks Unicode Lean binder names (for example `hΩ`), the rule-audit inputs that exposed the need for the 2.13/2.14 semantic rerun, the extraction of display equations into the surrounding source context (including its boundary guard), and that labels inside LaTeX array environments leave each recovered formula balanced and KaTeX-renderable.

## 4. GFD sample run

Command:

```bash
npm run cli -- run --book examples/gfd-selection.json
```

Result:

```json
{
  "bookId": "book_gfd_ce60786f",
  "status": "completed",
  "taskCounts": {
    "succeeded": 19
  }
}
```

The selection was sections **2.1, 2.3, 2.5, 3.1, and 3.3** of the user-supplied local source. The source SHA-256 recorded in the book row and snapshot is:

```text
ce60786fc8ec7a558fdb47bcbfd1bd5e5c13389c2bb948421d7331e67925fdae
```

Final counts from the sample database and `overview.md`:

| Measure | Count |
|---|---:|
| Extracted equations | 41 |
| Reconstructed derivations | 5 |
| Kernel-verified theorems | 5 |
| Semantically reviewed equations | 0 |
| Semantic review pending (rule audit passed; independent review pending) | 2 |
| Semantic changes requested (known fidelity gaps) | 3 |
| Physical/model equations | 2 |
| Extracted but not formalized (including unselected non-target equations) | 34 |
| Workflow tasks succeeded | 19 |
| Workflow tasks failed | 0 |

Coverage is explicitly **partial-book**. The ledger reports 41 equations in the selected scope and does not pretend that unselected sections were processed.

A later command was run after the Unicode binder-name bug in the rule audit was fixed and the audit version was bumped to `semantic-rule-audit-v2`:

```bash
npm run cli -- resume --book-id book_gfd_ce60786f
```

It completed with all 19 tasks succeeded; compile tasks were reused and semantic audit tasks were re-run by their changed content/version key. This produced the final semantic states in the committed snapshot.

## 5. GFD Lean verification evidence

Actual latest verification records (from `samples/gfd/workspace/database/textbook-lean.sqlite`) after the final run:

| Target | Theorem | Command | Exit code | Lean | Mathlib | Placeholders | Custom axioms | Kernel verified |
|---|---|---|---:|---|---|---|---|---|
| (2.3a) | `coordinates_2_3` | `/Users/xsc/.elan/bin/lake build Books.Gfd.Chapter02.Eq_2_3a` | 0 | 4.37.1 | v4.37.1 | none | none | true |
| (2.12) | `inertial_solution_2_11` | `/Users/xsc/.elan/bin/lake build Books.Gfd.Chapter02.Eq_2_12` | 0 | 4.37.1 | v4.37.1 | none | none | true |
| (2.13a) | `trajectory_x_deriv` | `/Users/xsc/.elan/bin/lake build Books.Gfd.Chapter02.Eq_2_13a` | 0 | 4.37.1 | v4.37.1 | none | none | true |
| (2.13b) | `trajectory_y_deriv` | `/Users/xsc/.elan/bin/lake build Books.Gfd.Chapter02.Eq_2_13b` | 0 | 4.37.1 | v4.37.1 | none | none | true |
| (2.14) | `inertial_trajectory_circle` | `/Users/xsc/.elan/bin/lake build Books.Gfd.Chapter02.Eq_2_14` | 0 | 4.37.1 | v4.37.1 | none | none | true |

Axiom reports for these theorems list only Mathlib foundations (`propext`, `Classical.choice`, `Quot.sound`), with no project-specific axioms. The generated modules were also built through the package root:

```bash
cd lean
lake build
```

Result:

```text
Build completed successfully (18461 jobs).
```

The command-line toolchain emitted advisory warnings suggesting Lean's optional module-system syntax for files importing Mathlib. These warnings did not affect exit status or verification; they are visible in the raw build output.

### What the kernel checks do not establish

The semantic rule-audit records for the GFD sample make the remaining gaps concrete:

- **(2.12)**: Lean verifies that the functions in (2.12) satisfy the free-motion ODEs. The source's **general-solution** claim is not formalized; the record's `semantic_status` is `changes_requested`.
- **(2.13a)**, **(2.13b)**: Lean verifies the candidate coordinate's derivative. The source's determination of the integration constants and uniqueness claims are not formalized; both records are `changes_requested`.
- **(2.3a)**: The rule audit passed, but the equation is `semantic_review_pending` because no independent model or human semantic review was recorded.
- **(2.14)**: The rule audit passed, but the equation is likewise `semantic_review_pending`.
- **(3.1)** and **(3.6)**: Physical/model equations with `empirical_or_assumed` status; not counted as Lean-verified theorems.
- No equation in the sample is marked `semantic_reviewed` or `human_approved`.

These are actual records in the database and UI, not notes added to this report after the fact.

## 6. Local API and interface checks

The compiled server was run against the snapshot workspace:

```bash
node dist/cli.js web --workspace samples/gfd/workspace --port 4318
```

`GET /api/health` returned:

```json
{"ok":true,"service":"textbook-lean","workspace":".../samples/gfd/workspace","books":1}
```

`GET /api/dashboard` returned the independent counts, including:

```json
{
  "books": 1,
  "chapters": 16,
  "extractedEquations": 41,
  "reconstructedDerivations": 5,
  "leanVerifiedTheorems": 5,
  "semanticReviewedResults": 0,
  "semanticReviewPending": 2,
  "semanticChangesRequested": 3,
  "failedVerification": 0,
  "workflowTaskCounts": {"succeeded": 19}
}
```

The human-review API was exercised against an equation with a known fidelity gap:

```bash
curl -sS -X POST -H 'content-type: application/json' \
  -d '{"decision":"accept","reviewer":"api-check","comment":"Should be refused because the rule audit requested changes."}' \
  http://127.0.0.1:4318/api/equations/book_gfd_ce60786f-ch02-eq025/reviews
```

Actual response:

```json
{"error":"Human semantic approval refused: no passing semantic audit record exists."}
```

The built interface was rendered in headless Chrome and inspected visually. The screenshots stored in [`samples/gfd/screenshots/`](../samples/gfd/screenshots/) are:

- `dashboard.png` — English dashboard with independent status cards, book scope, and the language switch;
- `dashboard-zh.png` — the same dashboard in Chinese;
- `equation-2-14.png` — equation page with the source-vs-Lean comparison and the full difference-first natural-language exposition;
- `equation-2-14-zh.png` — the same equation page in Chinese;
- `comparison-2-11-zh.png` — the source-vs-Lean comparison for unverified (2.11); the context excerpt contains the display equations (2.11) and (2.12) with their tags;
- `comparison-2-12.png` — the source-vs-Lean comparison window for verified (2.12) in English, including the expanded original-context excerpt with its display equation;
- `comparison-2-12-zh.png` — the same comparison window in Chinese;
- `comparison-2-3a-zh.png` — the marked source correction for (2.3a), with "Original (as written)", "Corrected formula", the reason, and the expanded context containing its embedded equations;
- `comparison-gate-2-1a-zh.png` — an unverified equation: source pane available with its expanded context, Lean pane gated, followed by the natural-language gate;
- `equation-2-6-zh.png` — (2.6) after the array-formula repair: the inline equation, original expression, normalized expression, and context all render with no red KaTeX error;
- `equation-2-8a-zh.png` — the other previously broken array-based formula (2.8a), likewise repaired;
- `narrative-2-12.png` — a complete natural-language exposition for a verified equation, difference first, then premises, derivation, result, and conditions;
- `narrative-2-12-zh.png` — the same difference-first exposition in Chinese;
- `narrative-gate-2-1a-zh.png` — an unverified equation where the natural-language exposition is withheld behind the Lean-verification gate;
- `derivation-2-14.png` — target formula and sequential reconstructed steps with their verification badges;
- `lean-2-14.png` — theorem statement, proof code, build command, exit code, diagnostic evidence, axiom dependencies, and version metadata.

The screenshots were refreshed after the final web build against the same final GFD data. The equation and Lean screenshots make the "kernel-verified but semantic-review-pending" separation visible; the narrative screenshots make both the full verified account (with the source-difference note first) and the unverified gate visible. The comparison screenshots show the source and Lean premises side by side, the original-context excerpt with its embedded display equations, a marked correction, and the gate on the Lean pane for an unverified equation.

## 7. Bilingual interface check

The web header now contains a Chinese/English language switch. The implementation was checked with a headless-Chrome DevTools Protocol script against the running local application, not merely by inspecting the bundle.

Actual observations:

- On a fresh browser profile, `navigator.language` was `zh-CN`; the initial control state was `中文`, the stored locale was `zh`, and `<html lang>` was `zh-CN`.
- Clicking `EN` changed the page heading to `Mathematical knowledge, without collapsing its statuses`, the navigation to `Dashboard / Books / Equations / Assumptions / Symbols`, the stored locale to `en`, and `<html lang>` to `en`.
- Clicking `中文` restored the Chinese heading (`保留状态层次，不压缩数学知识`) and navigation.
- A later browser run started with the saved `EN` choice, confirming persistence through the browser-storage key used by the interface.
- The check visited nine UI routes in English and the same nine in Chinese, and found each representative translated label. It recorded **18/18 checks successful, zero `.error-box` elements, and zero runtime exceptions**.
- The browser screenshots in `samples/gfd/screenshots/` were refreshed from this final build.

The interface localization covers navigation, headings, filters, buttons, status badges, dates, review forms, and explanatory interface labels. Source excerpts, equations, book titles, symbol descriptions, assumption statements, review findings, and other stored data intentionally keep the language in which they were captured. They are not machine-translated.

## 8. Natural-language exposition check (post-release update)

The GFD sample was re-run with `--no-cache` after adding bilingual narrative fixtures:

```bash
npm run cli -- run --book examples/gfd-selection.json --no-cache
```

It completed with 19 successful tasks. The final workspace contained five narrative rows and five fresh Lean verification rows, all `kernel_verified = 1` and `cache_hit = 0`. The narrative content is stored in `equation_narratives` and is servable through `getEquationDetail`.

Backend gating was checked against the actual database:

- Verified (2.12): `visible = true`, `reason = "verified"`, content present; the English and Chinese result sections both name the theorem `inertial_solution_2_11`.
- Unverified (2.1a): `visible = false`, `reason = "not_verified"`, content `null`.

A browser check against the new backend confirmed:

- All seven verified page/locale combinations checked — (2.12) and (2.14) in both languages, plus (2.3a), (2.13a), and (2.13b) in Chinese — rendered the four ordered sections: premises, derivation process, result, conditions. (The final UI follow-up below moves the source-difference block ahead of these sections.)
- The verified (2.12) pages displayed two source-difference bullets and the two Lean/semantic status badges.
- The unverified (2.1a) page rendered no `narrative-flow`; it showed the verification gate in Chinese and English.
- The browser check recorded zero runtime exceptions.
- The narrative screenshots include the source-difference section; the Chinese gate screenshot captures the unverified state.

The five statements are backed by verified Lean theorems and are therefore fully shown. The three known source-fidelity gaps remain explicit in the difference section. The environment has no configured model provider (`models` roles default to deterministic and no model-provider key environment variable was set). Therefore no LLM rewrite was attempted or claimed for unverified equations; those pages show the gate and state that no Lean-verified LLM revision is recorded. A future LLM retry would have to pass Lean verification and record its difference from the original before this module would display it.

## 9. Source ↔ Lean comparison check (follow-up)

The GFD sample was run again with `--no-cache` after adding the comparison fixtures. It completed with 19 successful tasks. The final workspace contains five `equation_comparisons` rows, five `equation_narratives` rows, and five fresh Lean verifications, all `kernel_verified = 1` and `cache_hit = 0`.

Backend checks against the actual read model:

- All five verified targets — (2.3a), (2.12), (2.13a), (2.13b), (2.14) — returned `verified = true`, `reason = "verified"`, a source half, and a Lean half.
- Only (2.3a) has a curated correction: the original `x = + X cos Ωt + Y sin Ωt` and the corrected `x = X cos Ωt + Y sin Ωt`, with the reason recorded.
- Unverified (2.1a) returned `verified = false`, `reason = "not_verified"`, and `lean = null`.

A headless-Chrome CDP check against the updated backend covered these nine page/locale combinations:

- Verified pages: (2.3a) and (2.12) in both Chinese and English, plus (2.13a), (2.13b), and (2.14) in Chinese.
  - Each rendered the comparison card **before** the natural-language card.
  - The source pane showed the source formula, source description, source prerequisites, and the original-context excerpt preview; the Lean pane showed two or three displayed formula lines and the Lean prerequisites, with a `kernel verified`/`内核已验证` badge and no gate.
- (2.3a) showed the correction badge, the original labelled `原文（原本）`/`Original (as written)`, the corrected formula below it labelled `纠错版`/`Corrected formula`, and the correction reason.
- (2.1a) in Chinese and English rendered the left fallback from the extracted formula and source context, and the right Lean pane showed only the gate; no Lean formula or Lean prerequisites were rendered.
- After splitting the wide Lean formulas, every displayed formula line fitted inside its 1440-pixel pane without horizontal overflow.
- The check recorded zero runtime exceptions.

A final UI follow-up added the original-context excerpt to the source pane and moved the source-difference note to the top of the natural-language card. After the context-extraction fix described in §10, the final preview and ordering were checked in headless Chrome on seven Chinese equation pages — (2.11), (2.12), (2.3a), (2.13a), (2.13b), (2.14), and (2.1a) — and on (2.12) in English.

- The excerpt uses the stored `surroundingText` from ingestion; it is not synthesized. It now includes the embedded display equations (§10) and is shown in full by default. All seven checked contexts exceed 280 characters and expose a `收起`/`Show less` control. Clicking it collapses the preview to four lines and changes the label to `展开上下文`/`Show full context`; clicking again restores the expanded preview. The English (2.12) page exposes "Show less".
- The original Markdown `**Ωt**` in the (2.1a) context rendered as a proper bold `Ωt`, not literal asterisks.
- For (2.1a), where no curated source description exists, the left pane omits the separate `Source description` block and shows the context excerpt once, avoiding duplicated text.
- On every verified page checked, the `与原文的区别`/`Difference from the original` block is the first body element of the natural-language card, before the theorem/provenance row and the numbered premises/derivation/result/conditions. The card subtitle matches this order.
- The final check recorded zero runtime exceptions.

The mini end-to-end suite adds the comparison record to (1.1), asserts its source/Lean content and gating, and verifies that unverified (1.6) has `lean = null`. The comparison content and correction are curated human-authored fixtures, not model output.

## 10. Source-context extraction fix (follow-up)

A user check of (2.11) and (2.12) found that the stored source context omitted the display equations. Diagnosis against the source and the database:

- The target formulas and their labels were correct. (2.11) is the pair of ODEs `du/dt - 2Ωv = 0, dv/dt + 2Ωu = 0`; (2.12) is the sinusoidal pair. Their `\tag` labels match source lines 1678–1685. No numbering swap was found.
- `extractedSurroundingText` previously kept only the previous and next prose paragraphs and discarded the intervening equation blocks. Thus the (2.11) context skipped both the (2.11) and (2.12) display blocks, and the (2.12) context skipped its own block. The (2.11) context also looked like it leaned toward (2.12) because its next paragraph is the lead-in "The general solution to this system of linear equations is". This was a project extraction bug, not user error.

The fix in `src/core/source.ts` now:

- collects the intervening equation blocks within the contiguous paragraph/equation run, not just prose;
- includes the target equation and adjacent equations, and stops at heading/non-text boundaries so unrelated figure captions are not pulled in;
- includes one further equation and its explanation when the next paragraph leads into that equation, preventing a mid-thought cutoff;
- wraps display math as `$$...$$` so the existing `RichText` renderer displays it as KaTeX display math.

After re-running the GFD sample with `--no-cache`, all 41 equations (41/41) have embedded display math in their stored source context, versus 0/41 before the change. The run still completed 19 tasks, with five `kernel_verified = 1`, `cache_hit = 0` verification rows. A snapshot comparison against the previous database found no changes across the 41 rows for category, formalization status, or semantic status. For (2.11), the context contains tagged display equations (2.11) and (2.12); for (2.12), it contains the tagged (2.12) equation.

Headless-Chrome checks after the fix confirmed the display equations render, the context is expanded by default, the collapse/re-expand toggle works on all checked pages, no literal `$$` or `\tag` text reaches the DOM, and no runtime exceptions occurred. A new unit test covers context inclusion, the lead-in lookahead, and the boundary guard; the final test run is 23 passed (14 unit + 9 real Lean e2e).

## 11. KaTeX array-formula repair (follow-up)

A reported red formula was reproduced on (2.6); the KaTeX error read `Expected & or \\ or \cr or \end at end of input`. This was a formatting/extraction bug, not a display-font issue.

- The source block stores (2.6) inside `\begin{array}{l} ... \tag {2.6} \\ \end{array}`. `splitEquationBlock` cut the segment at `\tag` and lost the trailing `\end{array}`, so the stored `raw` and normalized formula were unbalanced LaTeX. (2.8a) had the same defect. The second element of the (2.8) array (2.8b) started inside the array and lacked its own `\begin{array}{l}`.
- The source-context excerpt itself rendered, because it contains the complete original block. The red text occurred in the focused formula fields that use the split formula.

`splitEquationBlock` now tracks the LaTeX environment stack at every segment boundary and closes/reopens environments around the cut, so every labeled segment is self-contained while structural delimiter fragments are still discarded. A unit test renders a tag-in-array case and an inline-label array case through KaTeX and asserts there is no `katex-error`.

After re-running the GFD sample with `--no-cache`:

- Only the stored `raw`/`normalized` formulas for (2.6), (2.8a), and (2.8b) changed; all other formulas, and all 41 rows' category, formalization status, and semantic status, are unchanged.
- A scan of all 41 stored raw formulas, all 41 normalized formulas, and every `$...$`/`$$...$$` part of every source context found **zero KaTeX errors**.
- Headless Chrome confirmed `.katex-error` count 0 on the (2.6) and (2.8a) pages; the repaired formulas are pictured in `equation-2-6-zh.png` and `equation-2-8a-zh.png`.
- The run again completed 19 tasks and five fresh Lean verifications (`kernel_verified = 1`, `cache_hit = 0`).

## 12. Reproducibility notes

- The GFD source is external to the repository and remains under its own terms. This report and the committed snapshot do not include the complete source book.
- The formalizations, the five natural-language accounts, and the five source-vs-Lean comparison records in `examples/gfd-formalizations.json` are curated, human-authored fixtures, not model output. No live model credentials were configured in this run. The natural-language text and comparison notes are explanatory/audit aids, not additional proofs or semantic approval.
- The true test of the repository itself is `npm test`: it is self-contained with its own original mini-book source and fixtures.
- The database in `samples/gfd/workspace/database/textbook-lean.sqlite` is a `VACUUM INTO` snapshot of the workspace database, not a hand-edited fixture.
- The final GFD run used `--no-cache`; all five Lean verification rows in the snapshot record `cache_hit = 0`, i.e. fresh `lake build` executions for the final sample.
- A successful compile is intentionally not treated as semantic approval anywhere in the code or in this report.
