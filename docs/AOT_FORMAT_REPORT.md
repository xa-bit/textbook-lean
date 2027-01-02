# Atmospheric and Oceanic Turbulence — md-clean adaptation report

Source (final): `/Users/xsc/d/try/book/Atmospheric and Oceanic Turbulence/md-clean/Atmospheric and Oceanic Turbulence-processed.md`
Book id: `book_aot_df958725`
Selection: chapters 1–2 (`examples/aot-selection.json`).
Config: `examples/aot-selection.json`; pilot fixtures: `examples/aot-formalizations.json`.
Pilot run (main workspace): `npm run cli -- run --book examples/aot-selection.json --workspace workspace` → `completed`, 25 succeeded tasks.

## 1. Why md-clean needed an adapter

The raw course-notes Markdown uses:

- bare H1 chapter headings (`# Turbulent Flows: General Properties`, `# 3D Homogeneous Turbulence`, …);
- chapter-local H2 top-level sections (`## 1 Incompressible Fluid Dynamics`, …);
- chapter-local integer equation tags (`\tag {1}` …), restarting at 1 in each chapter.

`md-clean` is a conservative formatter: it preserves content and all 528 tags, merges 2 paragraphs (line count 8117 → 8115), and normalizes heading levels. However, it flattens **both** original chapters and top-level sections to H2; only the document title is H1:

- H1: 1 (`Atmospheric and Oceanic Turbulence:`)
- H2: 95 (8 chapter titles + numbered sections + back-matter/appendices)
- H3: 9; H4: 3 (true subsections, e.g. `### 2.1 Turbulence Modeling`, `#### 4.1.1 Flat Plate Boundary Layer`)

Before adaptation, feeding processed.md to the pipeline produced only one huge chapter (the document title) and duplicate section IDs (`1.1` repeated), failing with:

```
UNIQUE constraint failed: sections.id
```

## 2. Parser adaptation

Two course-notes fallbacks were added to `parseBookStructure` (standard `Chapter N` parsing is tried first and remains unchanged):

1. **Raw course-notes fallback** (`parseCourseNotesStructure`): H1 heading containing numbered `## N` sections becomes a chapter; front-matter H1 without numbered sections is skipped; `## N` becomes section `chapter.N`; `## N.M` stays inside the parent section; unnumbered `## Appendix`/`## Readings`/`## References` closes the current numbered section.
2. **md-clean-flattened fallback** (`parseFlattenedCourseNotesStructure`): when there is at most one H1 and no standard `Chapter N` heading, level-2 headings are classified as follows:
   - an unnumbered H2 is a chapter title when the very next H2 is that chapter's `## 1 Title` section;
   - a numbered H2 (`## N Title`) is a top-level section `chapter.N`;
   - H3/H4 subsections stay in the enclosing numbered section;
   - other unnumbered H2 headings (Appendix, Readings, References, in-chapter unnumbered headings) close the current numbered section.

This recognizes **8 chapters and 61 sections** from processed.md, with 61 distinct section numbers and the same section numbering as the raw source. It is covered by a regression test in `tests/core.test.ts` (parser + md-clean-flattened cases).

### Line numbers

`md-clean` processed.md has 8115 lines vs 8117 in the raw file (2 paragraph merges around lines 62–64). All source line ranges now refer to the md-clean processed file, which is the active source. The original Markdown remains unchanged at `/Users/xsc/d/try/book/Atmospheric and Oceanic Turbulence/Atmospheric and Oceanic Turbulence.md`.

## 3. Equation numbering

All 528 source tags are plain integers and restart at 1 each chapter. The fallback sets `chapterLocalEquationNumbers`, and ingestion qualifies plain-integer tags as `chapter.tag` (e.g. `1.1`, `2.55`). The raw LaTeX still contains the original `\tag {1}`; extraction notes record the qualification. The first two chapters now have 101 numbered equations with **101 unique** equation numbers.

## 4. Extraction results for chapters 1–2 (md-clean source)

- Selected sections: 15 (7 in ch1, 8 in ch2); section `1.5 Characteristics of Turbulence` has no display equations.
- Extracted equations: **132**
  - numbered: 101 (ch1 47, ch2 54), all unique after qualification
  - unnumbered: 31 (ch1 18, ch2 13); use `equationId` (`book_aot_df958725-ch01-eqNNN` / `...-ch02-eqNNN`)
- Pilot derivations: 7 (one per fixture).

Automatic categories are weak for this source: before pilot overrides, 96/132 were `unknown` (13 approximation, 9 differential/integral equation, 7 physical model equation, 5 definition, 2 lemma/proposition); after 7 pilot overrides: 94 unknown, 12 approximation, 9 definition, 7 differential/integral equation, 5 physical model equation, 3 mathematical derivation, 2 lemma/proposition.

## 5. Equations outside numbered sections

Selection is still "numbered sections only". For chapters 1–2 that excludes **11 display equations** (6 numbered + 5 unnumbered):

- ch2 preamble before `## 1 Symmetries`: 3 blocks (1 numbered — equation (1), Navier–Stokes — plus 2 unnumbered);
- ch1 `Appendix A: Role of Pressure`: 8 blocks (5 numbered: (48)–(52), plus 3 unnumbered).

Decide whether the formalization scope should include these (e.g. synthetic sections for chapter intro/appendix) or remain numbered-section-only.

## 6. Other source quirks relevant to formalization

- 31/132 equations are unnumbered display formulas; use `equationId` for fixtures.
- Several display blocks contain two relations separated by `\&` (e.g. 1.4, 1.8); encode as conjunctions or split.
- Multi-line `array` blocks, `\text{and}`, tensor/index notation, averages and vector operators are common; scalar placeholders lose that structure.
- Section titles include Unicode (e.g. `Kolmogorov’s`, `β`, `$R_d$`); metadata is fine, but avoid them as Lean identifiers.

## 7. Chapter 1 Lean formalization (65/65 verified)

Chapter 1 has 65 extracted equations: 47 numbered (1.1–1.47) and 18 unnumbered. All 65 are now formalized:

- 7 initial pilot fixtures: 1.1, 1.2, 1.3, 1.4, 1.8, 1.10, 1.13
- Batch 1 (20): 1.5–1.21 (excluding pilot equations), plus unnumbered eq001, eq002, eq009, eq011, eq014, eq026
- Batch 2 (20): 1.22–1.37, plus eq028, eq029, eq033, eq034
- Batch 3 (18): 1.38–1.47, plus eq050, eq054, eq057, eq058, eq059, eq060, eq062, eq063

Final chapter-1 status: **65/65 verified** — 61 `kernel_verified` and 4 `semantic_reviewed` (1.6, 1.18 and the unnumbered eq026, eq033). The other 61 are kernel-verified with semantic status `changes_requested` (scalar placeholders / `Iff.rfl` definitional aliases / missing nonzero/positivity hypotheses). Chapter 2 remains 67 extracted; no chapter-2 fixture has been added yet.

## 8. Workspace migration and lean root

- An initial trial in `workspace-aot` produced a book id based on the raw source (`book_aot_1998009d`) and also showed that `syncLeanRoot` rebuilds `lean/Books.lean` from the current workspace DB alone: a separate workspace run drops other books' imports.
- For the final state the old AOT book was removed from the main workspace DB, and the same `bookSlug` was re-ingested from md-clean → `book_aot_df958725`. Main workspace now has only GFD + AOT(md-clean).
- `lean/Books.lean` has **1658** imports: Basic + 1592 GFD + 65 AOT; `lake build` passes **21765 jobs**.

## 9. Final verification

- `npm run typecheck`: pass
- `npm test`: **40/40** pass (includes both course-notes parser tests)
- full `lake build`: pass (21765 jobs)
- GFD: **1592 verified** (1369 kernel + 223 semantic), unchanged
- AOT: chapter 1 **65/65 verified** (61 kernel + 4 semantic); chapter 2 67 extracted; derivations 65
- `lean/Books/Aot/Chapter01/`: 65 generated Lean modules
