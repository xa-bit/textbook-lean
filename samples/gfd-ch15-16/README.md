# GFD chapters 15–16: whole-chapter extraction and first formalization slice

This snapshot is a separate, experimental chapter-scoped extract of the GFD source. It demonstrates the proposed pipeline: select entire chapters, extract **all formulas and source passages**, keep the formulas in source order, attach candidate logical links, and then attempt formalization without pretending the whole chapter is proved.

## Scope and extraction

- Chapters **15 (Dynamics of Stratified Rotating Flows)** and **16 (Quasi-Geostrophic Dynamics)**.
- 13 selected sections, **191 formulas**:
  - chapter 15: 96 formulas = 85 numbered + 11 unnumbered; 7 sections; 163 source passages;
  - chapter 16: 95 formulas = 91 numbered + 4 unnumbered; 6 sections; 141 source passages.
- 304 passages total (287 body + 17 figure captions).
- Every formula retains its raw LaTeX, normalized text, surrounding source text, source line range, variables, units, category, section, and formalization/semantic status.
- The parser was fixed to accept the source's level-2 `## Chapter 15` / `## Chapter 17` headings; the old parser only accepted `# Chapter N`.

Command:

```bash
npm run cli -- run --book examples/gfd-ch15-16-selection.json \
  --workspace workspace-ch15-16
```

The example selection is [`examples/gfd-ch15-16-selection.json`](../../examples/gfd-ch15-16-selection.json). The copyrighted source copy is deliberately omitted from this snapshot; only the redacted `extracted/source.txt` processing view is kept.

## Formula bundles and logical links

The new `chapter-ir` command exports one self-contained bundle per chapter:

- [`chapters/chapter-15-formulas.json`](workspace/books/book_gfd_ce60786f/chapters/chapter-15-formulas.json)
- [`chapters/chapter-16-formulas.json`](workspace/books/book_gfd_ce60786f/chapters/chapter-16-formulas.json)

Each bundle contains the ordered formula records, sections, passages, and the candidate relation graph. After applying both live sequence runs the bundles contain **144** (chapter 15) and **169** (chapter 16) candidate relations; the graph has **313** candidate edges total: 115 deterministic explicit citations and 198 live DeepSeek proposals.

Ordered chapter-level extraction was run with `chain-sequence`:

| | steps | linked | roots | unlinked | proposed edges | inserted | duplicate skips |
|---|---:|---:|---:|---:|---:|---:|---:|
| chapter 15 | 85 | 67 | 15 | 3 | 120 | 99 | 21 |
| chapter 16 | 91 | 83 | 6 | 2 | 140 | 99 | 41 |
| combined | **176** | **150** | **21** | **5** | **260** | **198** | **62** |

The 5 unlinked formulas remain explicitly unlinked: 15.5, 15.6, 15.7, 16.15, 16.34. Some source derivations refer to earlier chapters (e.g. 12.19), to an unnumbered display, or to omitted intermediate algebra; they were not forced into a connection. Thus **171/176** numbered formulas have an accepted path (150 linked plus 21 declared roots); **5 do not**.

Files:

- [`examples/gfd-ch15-chain-sequence.json`](../../examples/gfd-ch15-chain-sequence.json) and [`examples/gfd-ch16-chain-sequence.json`](../../examples/gfd-ch16-chain-sequence.json) — full per-step decisions, accepted parents, unresolved notes, and proposed edges.
- [`chains/gfd-ch15-chain-sequence-applied.json`](workspace/books/book_gfd_ce60786f/chains/gfd-ch15-chain-sequence-applied.json) and [`chains/gfd-ch16-chain-sequence-applied.json`](workspace/books/book_gfd_ce60786f/chains/gfd-ch16-chain-sequence-applied.json) — applied summaries.
- [`chains/candidates.json`](workspace/books/book_gfd_ce60786f/chains/candidates.json) — the combined 313-edge candidate graph.
- [`chains/gfd-ch15-chain-sequence-verification.json`](workspace/books/book_gfd_ce60786f/chains/gfd-ch15-chain-sequence-verification.json) and [`chains/gfd-ch16-chain-sequence-verification.json`](workspace/books/book_gfd_ce60786f/chains/gfd-ch16-chain-sequence-verification.json) — the strict node-level gate; it accepts 0/85 and 3/91 because most nodes are not formally verified yet.

## Formalization result — partial by design

[`examples/gfd-ch15-16-formalizations.json`](../../examples/gfd-ch15-16-formalizations.json) contains the first proof-bearing fixtures:

- **(15.3)** thermal-wind relation for the x direction (derived conditional on geostrophic and hydrostatic balance);
- **(15.4)** the y-direction thermal-wind counterpart;
- **(16.1), (16.2), (16.3)** definitions of the temporal Rossby number, Rossby number, and Ekman number.

The latest results are **5 kernel-verified** Lean declarations, all with exit code 0, no placeholders, and no custom axioms. All five also passed the mechanical rule audit and the configured model semantic review (`semantic_reviewed`). The remaining **186 formulas are still `extracted`** and have no formalization proof. This is therefore a complete extraction and only a first formalization slice, not an all-191 Lean verification.

The proofs make assumptions explicit. The thermal-wind theorems assume nonzero f and rho0, differentiability of the relevant slices, and equality of mixed partials; the dimensionless definitions assume nonzero denominators because Lean's real division is total at zero. `lake build` of the combined chapter-2 / chapter-15 / chapter-16 Lean project succeeds (18533 jobs); `npm test` passes 35 tests (26 unit + 9 real-Lean e2e).

Files:

- [`workspace/books/book_gfd_ce60786f/overview.md`](workspace/books/book_gfd_ce60786f/overview.md)
- [`workspace/books/book_gfd_ce60786f/reports/summary.json`](workspace/books/book_gfd_ce60786f/reports/summary.json)
- [`workspace/books/book_gfd_ce60786f/reports/verification.json`](workspace/books/book_gfd_ce60786f/reports/verification.json)
- [`workspace/books/book_gfd_ce60786f/derivations/derivations.json`](workspace/books/book_gfd_ce60786f/derivations/derivations.json)

## Browse the chapter in the web UI

```bash
npm run cli -- web --workspace samples/gfd-ch15-16/workspace --port 4317
```

Then open <http://127.0.0.1:4317/books>, choose this book, and press **Open chapter** / **打开章节** next to chapter 15 or 16. Direct links:

- chapter 15: <http://127.0.0.1:4317/chapters/book_gfd_ce60786f-ch15>
- chapter 16: <http://127.0.0.1:4317/chapters/book_gfd_ce60786f-ch16>

Each chapter page has three extraction tabs; chapter 15 also has a leading **Reasoning chain** tab (an artifact produced by `npm run gfd:chain15`):

1. **Reasoning chain** (chapter 15 only) — 85 source-ordered steps `(15.*)`: 15 assumptions/starting points, 67 “from … derive …” steps, and 3 open gaps (15.5–15.7). Each card shows the rendered formula, rationale, candidate relation labels, source evidence, unresolved questions, and the latest Lean status. 2/85 nodes are Lean verified (15.3 and 15.4); this is an extraction-grounded candidate chain, not a proof that every implication holds.
1. **Formulas** — searchable/filterable source-ordered list plus a detail panel with rendered LaTeX, badges, context, variables/units, source lines and incoming/outgoing relation links.
2. **Logical relations** — all candidate relations touching the chapter, with relation type, origin, rationale, evidence quote and source lines.
3. **Whole chapter source** — the full source-order mix of source passages and formula cards (loads in pages of 80).

![Chapter 15 formula browser](screenshots/chapter-15-formulas-zh.png)
![Chapter 15 logical relation browser](screenshots/chapter-15-relations-zh.png)
![Chapter 15 source-order timeline](screenshots/chapter-15-source-zh.png)
![Chapter 15 reasoning chain](screenshots/chapter-15-reasoning-chain-zh.png)

A headless-Chrome smoke check verified the chapter-15 page: 96 formula items, 144 relation rows after "show more", 259 source-timeline items (96 formulas + 163 passages), filter `15.30` → 6 matches, no KaTeX errors and no browser exceptions. The reasoning-chain tab opens by default when its artifact exists: 45 cards first, 85 after "show more"; the "Lean verified only" filter returns the two verified nodes; the first cards show `假设 15.1`, `假设 15.2`, `由 15.1, 15.2 得 15.3` and `由 15.3, 15.2 得 15.4`; no KaTeX errors or browser exceptions. The route uses `GET /api/chapters/:chapterId`, built from the same read model as `chapter-ir`; it performs no model calls or writes.

All extraction records remain candidates; **5/191** formulas have kernel-verified proofs, and **186/191** are explicitly unformalized.
