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

## Open it

```bash
npm run cli -- web --workspace samples/gfd-ch15-16/workspace --port 4317
```

Then open <http://127.0.0.1:4317>. All extraction records remain candidates; **5/191** formulas have kernel-verified proofs, and **186/191** are explicitly unformalized.
