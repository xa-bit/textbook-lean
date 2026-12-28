# GFD sample output

This directory is a snapshot of a real partial-book run on *Introduction to Geophysical Fluid Dynamics* using sections **2.1, 2.3, 2.5, 3.1, and 3.3**.

- **Book ID:** `book_gfd_ce60786f`
- **Source SHA-256:** `ce60786fc8ec7a558fdb47bcbfd1bd5e5c13389c2bb948421d7331e67925fdae`
- **Selection:** sections 2.1, 2.3, 2.5, 3.1, 3.3
- **Extracted equations:** 41
- **Reconstructed derivations:** 36
- **Kernel-verified theorems:** 36
- **Semantically reviewed equations:** 0 (the rule audits are mechanical pre-audits; no independent model or human semantic approval was recorded)
- **Semantic review pending:** 33
- **Semantic changes requested:** 3
- **Physical/model equations:** 2
- **Lean:** 4.37.1; **Mathlib:** v4.37.1
- **Workflow tasks:** 112 succeeded, 0 failed
- **Candidate source-derivation links (experimental, unverified):** 55 links over 28 distinct edge-target equations — 14 explicit citations, 6 recorded LLM-proposal edges, and 35 live DeepSeek-proposal edges; see below
- **Coverage flag:** **partial-book** — only the five selected sections are counted. The original source is not included in this snapshot.

The source book itself remains outside the repository and under its own terms. The snapshot contains the extracted evidence for the selected sections and the generated formalizations.

## What was actually verified

All **36 in-scope chapter-2 targets** — 28 numbered `2.*` equations and 8 unnumbered display equations — are compiled by the real Lean toolchain with `lake build`. Every recorded verification has exit code 0, no proof placeholders, no custom axioms, and actual Lean/Mathlib versions matching the pins. All 36 also carry curated bilingual natural-language accounts and source-vs-Lean comparison records. The table below highlights the original five and the complete 36-target inventory is in [`docs/TEST_REPORT.md`](../../docs/TEST_REPORT.md) §12. Unnumbered targets are addressed by their stable `equationId` (they keep no invented equation number).

| Target | Lean theorem | Lean status | Semantic status | What the formal theorem establishes |
|---|---|---|---|---|
| (2.3a) | `coordinates_2_3` | kernel verified | review pending (rule audit passed) | The rotating-basis coordinates recover the inertial position vector; exactly the coordinate identity encoded by (2.3a,b). |
| (2.12) | `inertial_solution_2_11` | kernel verified | changes requested | The functions in (2.12) satisfy the free-motion ODEs (2.11). **The textbook's “general solution” claim is not proved**, so the audit flags a known fidelity gap. |
| (2.13a) | `trajectory_x_deriv` | kernel verified | changes requested | The candidate x-trajectory differentiates back to u. **Uniqueness of the antiderivative and the initial-time determination of x₀ are not formalized.** |
| (2.13b) | `trajectory_y_deriv` | kernel verified | changes requested | The candidate y-trajectory differentiates back to v. **Uniqueness and the initial-time determination of y₀ are not formalized.** |
| (2.14) | `inertial_trajectory_circle` | kernel verified | review pending (rule audit passed) | The algebraic circle relation obtained from the trajectory formulas, using sin² + cos² = 1 and the inferred assumption Ω ≠ 0. |

The three `changes requested` rows are deliberate demonstrations of the project's central rule: **a theorem compiling in Lean is not evidence that it faithfully formalizes the textbook claim**. The provenance and user-facing review pages show the gap rather than hiding it. Across the 36 verified targets, 33 remain at the mechanical `review_pending` state and none is marked `semantic_reviewed`: no independent model or human semantic approval was recorded.

## Source ↔ Lean comparison

Before the narrative, each formula page shows a two-pane **Source ↔ Lean comparison** window. The left pane keeps the source formula, a source description, the source prerequisites, and the captured original context passage including its display equations. The passage is shown in full by default; longer contexts can be collapsed to four lines with a "收起"/"Show less" control. Context extraction keeps intervening display equations and stops at non-text boundaries; all 41 equations in this snapshot have display math in their stored context. Its curated descriptions and prerequisite lists make the source assumptions explicit; all 36 formalization fixtures also carry curated source-vs-Lean comparison records in `examples/gfd-formalizations.json`.

One source transcription needs a marked correction: equation (2.3a) appears in the LaTeX extraction as `x = + X cos Ωt + Y sin Ωt`. The leading `+` is a transcription artifact. The left pane therefore labels the original as **Original (as written)**, shows it first, then displays the **Corrected formula** `x = X cos Ωt + Y sin Ωt` below it with the reason. Other formulas have no correction mark.

The right pane shows the readable Lean formula and the assumptions Lean actually requires (all real parameters, the explicit `hΩ : Ω ≠ 0` for the trajectory theorems, definitions, and missing hypotheses such as no initial condition or general-solution claim). The right pane is populated only when the latest Lean kernel verification succeeded. It is populated for all 36 in-scope chapter-2 targets; for the remaining 5 catalogued equations (the 3.1/3.6 physical/model records and 3 extracted equations) only the left source side is available and the right pane shows a gate. This is a human-review aid; it does not add semantic approval.

## Natural-language exposition

Each formula page includes a **Natural-language exposition** card. For a Lean-kernel-verified target it displays the differences from the original source first, then the premises, derivation process, result, and conditions. All 36 targets in this snapshot have curated bilingual accounts (English and Chinese) in the database and in `examples/gfd-formalizations.json`. For the 31 newly verified targets these accounts describe the specific Lean definitions, hypotheses, proof route, and limits; they do not replace semantic review.

The module is gated by the latest Lean kernel result: if an equation is unverified, the API withholds the narrative content and the UI shows a gate message instead. The source-difference section records the known fidelity gaps for (2.12), (2.13a), and (2.13b); it does not turn them into accepted theorems. The formalization run had no LLM provider configured, so no LLM retry/replacement for an unverified equation was executed or claimed. Later chain experiments used the configured DeepSeek model only for candidate parent edges, not for these narratives or proofs. A future LLM replacement would have to produce a Lean-verified formalization and state its difference from the source before this card would show it.

## Partial source-derivation chain extraction (experiment)

The deterministic first layer scans the paragraph immediately before each equation run in the selected sections for explicit numeric citations. A citation such as `(2.2)` expands to the labelled sources `2.2a` and `2.2b`; only references to earlier equations are retained. This produced **14 candidate links targeting 7 equations**: (2.6), (2.7), the unnumbered acceleration conversion after (2.8), (2.9), the unnumbered `U = u + Ω × r` expression after (2.9), (2.10), and (2.11). Equation pages show the incoming and outgoing links with their citations, evidence paragraphs, and line ranges.

The second, experimental layer adds LLM-assisted parent proposals for the implicit wording that the explicit extractor misses. The first 2.8 pilot had no live provider configured, so it used the recorded proposal [`examples/gfd-chain-proposals.json`](../../examples/gfd-chain-proposals.json), labelled `origin = recorded_llm_proposal`. The proposal contributed **6 candidate edges**:

```text
2.1a → 2.3a → 2.4a → 2.8a
2.1b → 2.3b → 2.4b → 2.8b
```

The `2.1 → 2.3` steps are explicitly marked as reconstructed (the source states the position-vector equality but does not say "using (2.1)"). Two proposed adjacency edges `2.7 → 2.8a` and `2.7 → 2.8b` were rejected, and unresolved notation/substitution questions about the underbraced U, V, x, and y labels were preserved in [`chains/llm-proposal-summary.json`](workspace/books/book_gfd_ce60786f/chains/llm-proposal-summary.json). The equation page now shows an **原文推理路径 / Source reasoning paths** card; the (2.8a) page displays the complete path with per-step origin, relation, rationale, verbatim quote, and line range. See the screenshot `derivation-chain-paths-2-8a-zh.png`.

A live follow-up then returned to **(2.4)** as the target. With the default OpenCode Go `deepseek-v4.1-flash` model configured, two real calls produced [`examples/gfd-chain-live-2-4.json`](../../examples/gfd-chain-live-2-4.json). The model proposed four candidate edges: the direct differentiations `2.3a → 2.4a` and `2.3b → 2.4b`, plus `2.3b → 2.4a` (identifying the overbraced `Ωy`) and `2.3a → 2.4b` (the `−Ωx` substitution). It also recorded the missing product-rule expansion, the unstated time-independence of `Ω`, and the missing b-component algebra as unresolved items. Applying the file through `chain-apply` added two new cross-component edges and skipped two duplicates. The (2.4a) page at that point showed two candidate upstream paths, one from the x transformation and one from the y relation; these are complementary premises of the displayed formula, not two equivalent proofs. The full from-first-principles analysis is in [`docs/2.4-from-zero.md`](../../docs/2.4-from-zero.md).

An ordered chapter-2 run then processed the formulas in original source layout: 2.1a, 2.2a, 2.1b, 2.2b, 2.3a, 2.3b, 2.4a, 2.4b. At each step it exposed only already-accepted nodes to the model; a target had to choose an accepted parent or explicitly declare itself a new starting point. The result was one root (2.1a), seven linked steps, zero unlinked steps, and 12 proposed edges. Applying it added eight new edges and skipped four existing pairs. All eight formulas now have at least one candidate path from 2.1a. The exact ordered decisions are in [`examples/gfd-chain-sequence-2-1-2-4.json`](../../examples/gfd-chain-sequence-2-1-2-4.json).

A full numbered `2.*` run then extended the same process through **2.23b**: 28 sequence steps, 26 linked, two roots (2.1a and 2.19), zero unlinked, 47 proposed edges, and 29 unresolved notes. Applying it inserted 25 new edges and skipped 22 existing pairs. The final graph has **55 candidate links** in the `derivation_chain_candidates` table and [`chains/candidates.json`](workspace/books/book_gfd_ce60786f/chains/candidates.json): 14 deterministic explicit-citation edges, 6 recorded LLM-proposal edges, and 35 live DeepSeek-proposal edges. Those 55 edges have 28 distinct targets: 26 numbered `2.*` targets plus two previously existing unnumbered targets; 2.1a and 2.19 are the two numbered roots. All are still **unreviewed source candidates, not derived or Lean-checked steps**. The LLM is not used for the final formalization or for any kernel check; it does not alter a kernel-verification status or semantic-review state. The layers and their limits are documented in [`docs/TEST_REPORT.md`](../../docs/TEST_REPORT.md) §13–17.

The `chain-verify` node-level Lean gate then accepted **28 of 28 numbered `2.*` sequence steps**: for each target at least one candidate root-to-target path has a latest `kernel_verified = true` declaration at every node; roots pass with a zero-edge path. The report is [`chains/gfd-chain-sequence-2-all-verification.json`](workspace/books/book_gfd_ce60786f/chains/gfd-chain-sequence-2-all-verification.json). This is **node coverage only** (`stepImplicationsVerified: false`): it does not prove the proposed operation on each edge. All candidate paths remain available.

## Other selected equations

- The **continuity equation (3.1)** is classified as a physical model equation and left at `empirical_or_assumed`. It is not counted as a proved theorem. Its record distinguishes mass conservation, the Cartesian/short-length-scale setting, and the inferred smoothness assumption.
- The **linear seawater equation of state (3.6)** is classified as a physical/constitutive model at `empirical_or_assumed`. Its assumptions include incompressibility, linear dependence on temperature and salinity, small deviations from the reference state, and constant coefficients. It is not presented as an exact theorem.
- The remaining 3 equations stay at `extracted` status, and the 2 physical/model equations above stay `empirical_or_assumed`; they are preserved in the catalog and counted as not formalized, not silently discarded.
- Unselected sections (2.2, 2.4, and the rest of the book) are present structurally but are outside the selected scope; the coverage ledger's whole-book row is flagged `partial_book_coverage`.

## Evidence in this snapshot

- [`workspace/database/textbook-lean.sqlite`](workspace/database/textbook-lean.sqlite) — the SQLite snapshot (queryable by the application).
- [`workspace/books/book_gfd_ce60786f/overview.md`](workspace/books/book_gfd_ce60786f/overview.md) — generated overview with independent status counts.
- [`workspace/books/book_gfd_ce60786f/reports/`](workspace/books/book_gfd_ce60786f/reports/) — final verification report, coverage ledger, workflow tasks, and summary. The source copy is intentionally omitted.
- [`workspace/books/book_gfd_ce60786f/catalog/equations.json`](workspace/books/book_gfd_ce60786f/catalog/equations.json) — the 41-equation catalog.
- [`workspace/books/book_gfd_ce60786f/derivations/derivations.json`](workspace/books/book_gfd_ce60786f/derivations/derivations.json) — the 36 derivations with atomic steps and provenance.
- [`workspace/books/book_gfd_ce60786f/chains/candidates.json`](workspace/books/book_gfd_ce60786f/chains/candidates.json) — the 55 experimental, unverified candidate edges with their origins and evidence.
- [`workspace/books/book_gfd_ce60786f/chains/llm-proposal-summary.json`](workspace/books/book_gfd_ce60786f/chains/llm-proposal-summary.json) — the recorded 2.8-proposal summary, rejected candidates, and unresolved notes.
- [`workspace/books/book_gfd_ce60786f/chains/gfd-chain-live-2-4-applied.json`](workspace/books/book_gfd_ce60786f/chains/gfd-chain-live-2-4-applied.json) — the live 2.4 apply summary, including two duplicate skips and the model's unresolved notes.
- [`examples/gfd-chain-live-2-4.json`](../../examples/gfd-chain-live-2-4.json) — the live DeepSeek proposal file, with `origin = llm_proposal`.
- [`examples/gfd-chain-sequence-2-1-2-4.json`](../../examples/gfd-chain-sequence-2-1-2-4.json) — the ordered run with per-step outcome, accepted parents, unresolved notes, and its 12 candidate edges.
- [`workspace/books/book_gfd_ce60786f/chains/gfd-chain-sequence-2-1-2-4-applied.json`](workspace/books/book_gfd_ce60786f/chains/gfd-chain-sequence-2-1-2-4-applied.json) — the ordered-sequence apply summary (8 inserted, 4 duplicate pairs skipped).
- [`examples/gfd-chain-sequence-2-all.json`](../../examples/gfd-chain-sequence-2-all.json) — the full 28-step numbered `2.*` ordered run, including all accepted parent sets and unresolved notes.
- [`workspace/books/book_gfd_ce60786f/chains/gfd-chain-sequence-2-all-applied.json`](workspace/books/book_gfd_ce60786f/chains/gfd-chain-sequence-2-all-applied.json) — its apply summary (25 inserted, 22 duplicate pairs skipped).
- [`workspace/books/book_gfd_ce60786f/chains/gfd-chain-sequence-2-all-verification.json`](workspace/books/book_gfd_ce60786f/chains/gfd-chain-sequence-2-all-verification.json) — the 28-step node-level Lean gate with the selected path, theorem names, verification ids and the explicit `stepImplicationsVerified: false` boundary.
- [`workspace/books/book_gfd_ce60786f/symbols/symbols.json`](workspace/books/book_gfd_ce60786f/symbols/symbols.json) and [`assumptions/assumptions.json`](workspace/books/book_gfd_ce60786f/assumptions/assumptions.json) — registries.
- [`lean/Books/Gfd/`](lean/Books/Gfd/) — generated Lean modules mirroring the verified files in the repository's pinned Lean project.
- [`workspace/books/book_gfd_ce60786f/review/`](workspace/books/book_gfd_ce60786f/review/) — semantic and human review records (no human approvals).
- [`screenshots/`](screenshots/) — headless-browser captures of the dashboard, equation page, derivation viewer, and Lean proof viewer, including Chinese-language, source-vs-Lean comparison with original-context preview, marked-correction, gated Lean, candidate source-link cards, LLM-assisted candidate paths for (2.8a) and (2.4a), and repaired array-formula examples. The `book-chapters-fixed-zh.png` capture records the corrected chapter/section grouping after the level-2 chapter-heading parser fix was applied to this snapshot; this old snapshot still has only its chapter-2/3 selection, while the full chapters 15–16 live in [`samples/gfd-ch15-16/`](../gfd-ch15-16/README.md).

To open this snapshot in the local control center:

```bash
npm run cli -- web --workspace samples/gfd/workspace --port 4317
```

Then open <http://127.0.0.1:4317>. The complete `lake build` verification of the repository's generated modules is also runnable from `lean/` with `lake build`.

## Provenance note

The formalizations in this run are **curated, human-authored fixtures** from [`examples/gfd-formalizations.json`](../../examples/gfd-formalizations.json), not model output. They were created without a live model; the later DeepSeek calls only supplied experimental candidate parent edges for the chain layer. The semantic records are rule audits; they do not claim independent model or human approval.

Full commands, exit codes, and actual toolchain output for this run are recorded in [`docs/TEST_REPORT.md`](../../docs/TEST_REPORT.md).
