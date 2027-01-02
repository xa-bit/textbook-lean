# Atmospheric and Oceanic Turbulence — format pilot report

Source: `/Users/xsc/d/try/book/Atmospheric and Oceanic Turbulence/Atmospheric and Oceanic Turbulence.md`
Book id: `book_aot_1998009d`
Selection for the pilot: chapters 1–2 (`examples/aot-selection.json`).
Config: `examples/aot-selection.json`; pilot fixtures: `examples/aot-formalizations.json`.
Pilot run (main workspace): `npm run cli -- run --book examples/aot-selection.json --workspace workspace` → `completed`, 25 succeeded tasks.

## 1. Initial failure and parser fix

The first ingestion attempt failed with:

```
No '# Chapter N' headings were found. textbook-lean needs explicit chapter and numbered section headings; it refuses to invent structure.
```

This book is a course-notes Markdown source:

- Chapter headings are bare H1 headings (`# Turbulent Flows: General Properties`, `# 3D Homogeneous Turbulence`, …), not `Chapter N`.
- Top-level sections are `## 1 Title`, `## 2 Title`, … with chapter-local numbers, not `## N.M Title`.
- There is a front-matter H1 (`# Some Good Turbulence Books`) that is not a chapter.
- Later chapters contain nested `## 4.1 …`, `## 4.1.1 …` headings and unnumbered `## Appendix …` / `## Readings` / `## References` headings.

`parseBookStructure` now has a fallback (`parseCourseNotesStructure`) that triggers only when standard `Chapter N` parsing finds no chapters:

- H1 headings that contain at least one `## N Title` become chapters, numbered 1..8 in order; front matter without numbered sections is skipped.
- `## N Title` becomes section `chapter.N` (e.g. `## 1 Symmetries` in chapter 2 becomes section `2.1`).
- Nested `## N.M` headings stay in the enclosing section.
- Unnumbered headings (`Appendix`, `Readings`, `References`) end the current numbered section.

After the fallback, all 8 chapters and 61 sections are recognized; chapters 1–2 contribute 15 selected sections.

## 2. Equation numbering

All 528 source tags in the book are plain integers (`\tag {1}`, `\tag {2}`, …) and **restart at 1 in every chapter**. For example, chapter 1 and chapter 2 both have a label `(1)`. This makes raw `equation_number` ambiguous across chapters.

The course-notes fallback therefore sets `chapterLocalEquationNumbers`, and ingestion qualifies plain-integer tags as `chapter.tag` (e.g. `1.1`, `1.2`, …, `2.55`). The source LaTeX `raw` still contains the original `\tag {1}`; extraction notes record the qualification. After normalization, the first two chapters have 101 numbered equations with 101 unique equation numbers.

## 3. Extraction results for chapters 1–2

- Selected chapters: 1 (`Turbulent Flows: General Properties`) and 2 (`3D Homogeneous Turbulence`).
- Selected sections: 15 (7 in ch1, 8 in ch2); section `1.5 Characteristics of Turbulence` has no display equations.
- Extracted equations: **132**
  - numbered: 101 (ch1 47, ch2 54), all uniquely qualified
  - unnumbered: 31 (ch1 18, ch2 13); use `equationId` (`book_aot_1998009d-ch01-eqNNN` / `...-ch02-eqNNN`) for these
- Derivations after the pilot: 7 (one per pilot fixture).

Automatic category classification is weak for this source: before pilot overrides, 96/132 equations were `unknown` (others: 13 approximation, 9 differential/integral equation, 7 physical model equation, 5 definition, 2 lemma/proposition). After the 7 pilot category overrides: 94 unknown, 12 approximation, 9 definition, 7 differential/integral equation, 5 physical model equation, 3 mathematical derivation, 2 lemma/proposition. This needs term-list tuning for turbulence vocabulary, but does not block extraction.

## 4. Equations outside numbered sections

The standard selection model extracts only numbered `##` sections. For chapters 1–2 this excludes:

- Chapter 2 preamble (before `## 1 Symmetries`, lines 856–889): 3 display blocks, including numbered equation (1) (Navier–Stokes) and two unnumbered formulas.
- Chapter 1 `Appendix A: Role of Pressure` (lines 777–834): 8 display blocks, including numbered equations (48)–(52) and three unnumbered formulas.

So the 132 selected equations omit **11 additional display equations** (6 numbered + 5 unnumbered) that sit under the two chapter H1 headings but outside numbered sections. Appendix A is closed by the unnumbered `## Appendix` heading; the chapter-2 preamble precedes the first numbered section. Decide whether the formalization scope should include these (e.g. synthetic `2.0` / `1.A` sections) or keep the pipeline's numbered-section-only scope.

## 5. Markdown/LaTeX quirks relevant to formalization

- Several display blocks contain two relations separated by `\&` (e.g. 1.4 and 1.8: energy/variance budgets and Reynolds/Peclet numbers). These need conjunction-style statements or explicit splitting.
- 31/132 equations are unnumbered display equations; use `equationId` rather than `equationNumber`.
- Formulas contain textual connectives (`\text{and}`), multi-line `\begin{array}` blocks, tensor/index notation, averages (`\langle\cdot\rangle`), and vector operators; scalar-placeholder formalizations will lose that structure.
- Section titles include Unicode (`Kolmogorov’s`, `β`) and later chapters include `$R_d$`; these are fine for metadata, but should not be used as Lean identifiers.

## 6. End-to-end pilot (7 chapter-1 equations)

Pilot fixtures were added for 1.1, 1.2, 1.3, 1.4, 1.8, 1.10, 1.13. Running the full pipeline in the main workspace:

- `run` → `completed`, 25 succeeded tasks (ingest, extract, analyze, generate Lean, compile, semantic audit, finalize)
- All 7 Lean modules were generated under `lean/Books/Aot/Chapter01/` and compiled (`kernel_verified`)
- Semantic audit: **all 7 ended as `changes_requested`** (0 `semantic_reviewed`, 0 failed). The reviewer accepts some algebraic skeletons but flags scalar placeholder treatment of fields/operators, use of `Iff.rfl` definitional aliases, and missing nonzero hypotheses for divisions (e.g. `rho0 ≠ 0`, `nu ≠ 0`, `kappa ≠ 0`). These are formalization-quality issues, not ingestion/format failures.

After the pilot, AOT is at 7 kernel_verified / 125 extracted, while GFD remains 1592 verified.

## 7. Shared `lean/Books.lean` warning (multi-workspace pitfall)

`syncLeanRoot` rebuilds `lean/Books.lean` from declarations in the **current workspace DB**. Running the pilot in the separate `workspace-aot` rewrote `lean/Books.lean` to only 7 AOT imports, temporarily removing the 1592 GFD imports (GFD modules remained on disk). Rerunning the pilot in the main `workspace` restored a combined root: 1600 imports (Basic + 1592 GFD + 7 AOT), and `lake build` passed (21649 jobs).

Consequence: do not run a second workspace against the same `leanProjectPath` unless `syncLeanRoot` is changed to merge across workspaces; use the main `workspace` for now.

## 8. Verification after pilot

- `npm run typecheck`: pass
- `npm test`: 39/39 pass (added course-notes parser test)
- Full `lake build`: pass, 21649 jobs
- GFD counts unchanged: 1369 kernel + 223 semantic = 1592 verified
- AOT: 132 equations, 7 kernel_verified, 125 extracted

## 9. Recommended next decisions

1. **Scope:** include chapter preamble and appendices (would add 11 equations for chapters 1–2) or keep only numbered sections.
2. **Formalization standard:** if semantic review should pass, replace scalar placeholders/`Iff.rfl` aliases with field/operator-level statements and add the required nonzero/positivity hypotheses; refer to the audit findings for the seven pilot equations.
3. **Scale:** at 132 extracted equations for two chapters, plan chapter 1–2 formalization in batches (similar to GFD), using `equationId` for unnumbered displays and qualified `chapter.tag` for numbered ones.
