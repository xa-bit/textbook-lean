# textbook-lean

**A traceable, Lean-verified mathematical knowledge base for textbooks.**

`textbook-lean` turns user-provided textbook sections into linked source passages, an equation catalog, scoped symbol and assumption registries, reconstructed derivation steps, Lean 4 + Mathlib declarations, actual compiler evidence, independent semantic review records, and a local reading interface.

The project is deliberately about more than compilation. For every listed equation it keeps separate answers to:

1. What does the textbook actually say?
2. Which symbols, definitions, and assumptions does it use?
3. Which intermediate derivations are explicit, reconstructed, inferred, or unresolved?
4. What formal statement was sent to Lean?
5. Which Lean command actually ran, with which pinned versions, and what was its result?
6. Has a separate semantic reviewer accepted that the formal statement matches the source?
7. What physical/model assumptions and applicability limitations remain?

A theorem compiling in Lean does **not** make it semantically reviewed. A curated specification is not proof that arbitrary model output is correct. The local interface and database expose these distinctions rather than collapsing them into a single “done” percentage.

## At a glance

| Capability | State in this repository |
|---|---|
| Standalone Node.js + TypeScript application | Implemented |
| SQLite authoritative state (`node:sqlite`) | Implemented |
| Versioned data schemas and exported JSON Schemas | Implemented |
| Source ingestion for Markdown, LaTeX, text, and a conservative PDF/OCR path | Implemented, with explicit confidence limits |
| Stable book/chapter/section/equation IDs and line provenance | Implemented |
| Equation catalog that keeps unformalized equations | Implemented |
| Scoped symbol and assumption registries | Implemented |
| Atomic derivation reconstruction with explicit/reconstructed labels | Implemented |
| Partial source-derived derivation-chain candidates | **Experimental**: deterministic explicit citations plus optional LLM-proposed parent edges and ordered chapter-sequence extraction; shows candidate paths with source evidence, not Lean-checked chain steps |
| Lean 4 + Mathlib Lake project and safe process execution | Implemented |
| Actual build, placeholder scan, axiom inspection, version checks | Implemented |
| Natural-language exposition of verified equations | Implemented; premises, derivation, result, conditions, and source-difference notes, gated by the latest Lean kernel result |
| Source-vs-Lean comparison window | Implemented; two panes for the source formula/description/context excerpt/prerequisites and the Lean formula/prerequisites, with marked source corrections |
| Bounded proof repair using real compiler diagnostics | Implemented; a live model provider is optional |
| Content-addressed caching and durable task state | Implemented |
| Dependency-aware parallel task scheduling | Implemented |
| Pause/resume and failed-task retry | Implemented via CLI |
| Semantic rule audit, model role, and human review records | Implemented; a rule audit never counts as semantic approval |
| Local React/KaTeX control center | Implemented; English/Chinese interface with a header language switch |
| Curated GFD sample with 36 verified chapter-2 targets | See [the GFD sample report](samples/gfd/README.md) |
| Whole-chapter GFD chapters 15–16 extraction pilot | 191 formulas, 304 passages, 313 candidate relations, 13 kernel-verified formalizations; see [the chapter 15–16 sample](samples/gfd-ch15-16/README.md) |
| Portable mini-book regression tests, including a compiled-but-semantically-wrong theorem | Implemented |
| Automatic LLM-driven first-draft formalization of arbitrary equations | **Not implemented yet**; see [Remaining work](#remaining-work) |
| DOCX ingestion | **Not enabled**; fails with an explicit message |

## Quick start

### Prerequisites

- Node.js 24 or newer (tested with 24.21.0).
- `elan` with the pinned Lean toolchain, and network access for the first Mathlib cache download.
- Recommended for PDF ingestion only: `pdftotext`, `pdfinfo`, `pdftoppm` (poppler) and `tesseract`. PDF input without a clear text layer fails with instructions when the OCR fallback is unavailable.
- No sibling repository of this project and no external pipeline is required.

### Install the application

```bash
cd textbook-lean
npm install
npm run build
npm run schemas
```

### Install the pinned Lean environment

The repository pins Lean and Mathlib to `v4.37.1`:

```bash
cd lean
export PATH="$HOME/.elan/bin:$PATH"
lake update
lake exe cache get
lake build Books.Basic
cd ..
```

The Mathlib cache can be several gigabytes. `lake exe cache get` is the normal consumer path; without it, Lake may compile much of Mathlib locally. Do not edit `lean/lean-toolchain` or the Mathlib tag independently; they belong to the same compatibility unit.

Verify the environment from the application:

```bash
npm run cli -- lean-check
```

### Run the local web control center

```bash
npm start
# equivalent: npm run cli -- web --port 4317
```

`npm start` reads the default `./workspace` by default. The book title is the plain source title (Introduction to Geophysical Fluid Dynamics) — the old “— selected sections …” suffix is gone — and its selection is **all numbered sections**: every chapter/section exists as a placeholder (空白占位), and a section shows its equations once content has been generated. For GFD, the workspace holds all 1592 extracted equations across the 22 chapters: 1592 verified Lean declarations — 42/42 (ch 1), 87/87 (ch 2), 48/48 (ch 3), 76/76 (ch 4), 69/69 (ch 5), 92/92 (ch 6), 104/104 (ch 7), 91/91 (ch 8), 126/126 (ch 9), 76/76 (ch 10), 34/34 (ch 11), 53/53 (ch 12), 73/73 (ch 13), 75/75 (ch 14), 96/96 (ch 15), 95/95 (ch 16), 108/108 (ch 17), 56/56 (ch 18), 37/37 (ch 19), 60/60 (ch 20), 23/23 (ch 21), 71/71 (ch 22) — and 797 derivation-chain candidates. Chapter 4 is fully Lean-formalized (76/76), and chapter 5 is now fully Lean-formalized too (69/69, in five batches: 5.15–5.18, 5.21–5.23, 5.25; 5.28–5.31c, 5.33, 5.41, 5.44, 5.46; 5.47–5.57; 5.13b/c, 5.32, 5.37–5.40, 5.43 and unnumbered eq020/021/036/053; finally 5.1–5.12 and unnumbered eq004/009/013/014). Chapter 6 is now fully Lean-formalized too (92/92, in six batches: 6.1–6.9 plus unnumbered eq004/005/008; 6.12, 6.14–6.21, 6.23–6.25 and eq018; 6.26, 6.28, 6.30, 6.31, 6.34–6.40 and eq043; 6.32, 6.41–6.54 and eq053; 6.55–6.66 and unnumbered eq064/eq075/eq078; finally 6.67–6.74 and unnumbered eq069/eq086/eq089/eq091). Chapter 7 is now fully Lean-formalized too (104/104, in six batches: 7.1–7.13b and unnumbered eq006; 7.14–7.22 and eq017/eq020/eq031; 7.23–7.35 and eq044/eq045; 7.36a/b, 7.37–7.43 and eq049/eq051/eq053/eq060/eq062/eq063/eq064/eq065; the streamfunction/Laplacian-solver equations eq056, 7.40, 7.45a/b, 7.46, eq069, 7.47, 7.48, eq072, 7.49–7.54, eq076, eq077 and eq079; finally 7.55–7.68 and eq086/eq087/eq088/eq097–eq102). Chapter 8 is now fully Lean-formalized too (91/91, in five batches: eq001, eq002, 8.1–8.12, eq006, eq011, eq016; then 8.13a–8.19 and eq023/eq024/eq027/eq034; then 8.20a–8.30b and eq050; then 8.31–8.39c and eq061/eq062/eq065; finally 8.40a–8.54b and eq088–eq091). Chapter 9 is now fully Lean-formalized too (126/126, in seven batches: 9.1–9.11 and eq006/eq007/eq015/eq016; 9.12–9.21c and eq027; 9.22–9.37c and eq047; eq051 and 9.38a–9.49c; 9.50a–9.61a; 9.61b–9.78; finally 9.79–9.96). Chapter 10 is now fully Lean-formalized too (76/76, in four batches: 10.1a–10.11; 10.12–10.29; 10.30–10.42 and eq040/eq042–eq045; finally 10.43–10.56b and eq070–eq074). Chapter 11 is now fully Lean-formalized too (34/34, in two batches: eq001, 11.1–11.13, eq003, eq012, eq013, eq016; finally 11.14–11.27 and eq027/eq029). Chapter 12 is now fully Lean-formalized too (53/53, in three batches: eq001, 12.1–12.14, eq005, eq018; then eq019, eq020, 12.15–12.29, eq023, eq024, eq025; finally eq037, eq038, 12.30–12.41 and eq040). Chapter 13 is now fully Lean-formalized too (73/73, in four batches: 13.1–13.9, eq008, eq016; then 13.10–13.15 and eq035; then 13.16–13.27, eq049, 13.29–13.32 and 13.36; finally 13.37–13.50, eq067 and eq073). Chapter 14 is now fully Lean-formalized too (75/75, in four batches: 14.1–14.18; then 14.19–14.33, eq025, eq027, eq029; then 14.34–14.39 and 14.82–14.93; finally 14.94–14.112 and eq070/eq071). Chapter 15 is now fully Lean-formalized too (96/96; 85 previously verified plus this round's final 11: eq005, eq025, eq031–eq033, eq080–eq083, eq087–eq088). Chapter 16 is now fully Lean-formalized too (95/95, in three batches: 16.4–16.17d; then 16.17e–16.47, eq035/eq038/eq041; finally 16.48–16.72 and eq080). Chapter 17 is now fully Lean-formalized too (108/108, in three batches: 17.1a–17.27a, eq029; then 17.27b–17.48a, eq038–eq040, eq056, eq057; finally 17.48b–17.77, eq090–eq092, eq107, eq108). Chapter 18 is now fully Lean-formalized too (56/56, in two batches: 18.1–18.29b, eq025; then 18.30–18.42, eq040, eq053). Chapter 19 is now fully Lean-formalized too (37/37, in two batches: 19.1–19.11; then 19.12–19.30, eq037). Chapter 21 is now fully Lean-formalized too (23/23, in two batches: 21.1–21.10, eq009; then 21.11–21.18). Chapter 20 is now fully Lean-formalized too (60/60, in two batches: 20.1a–20.24; then eq029–eq031, 20.26–20.48, eq034, eq043, eq059). Chapter 22 is now fully Lean-formalized too (71/71, in two batches: 22.1–22.32, eq006, eq035; then 22.33–22.63). All 22 chapters (1592 equations) are now fully Lean-formalized and verified. Its §4.8 error-analysis chain (4.48–4.54) is hypothesis-based: 4.48 is an ansatz over the step size (`∀ s, uN s - u = a * s^m`) and 4.49–4.54 take it (h48) plus the required nonzero hypotheses as Lean hypotheses and prove the next results. The Book page shows per-chapter aggregates (sections · formulas · kernel-verified · not formalized). The derivation base / complete-derivation blocks live inside the Lean formalization pane; chapter-4 derivation provenance (source equations, assumptions, steps) is LLM-reconstructed from the source text via scripts/gfd-derivation-extract.ts (proposals: examples/gfd-ch4-derivation-proposals.json); the extractor now also handles unnumbered targets and has been run for chapter 1 (examples/gfd-ch1-derivation-proposals.json, 42 targets incl. 7 unnumbered) and chapter 2 (examples/gfd-ch2-derivation-proposals.json, 87 targets incl. 14 unnumbered) and chapter 3 (examples/gfd-ch3-derivation-proposals.json, 48 targets incl. 10 unnumbered) plus the 16 previously missing unnumbered chapter-4 equations (gfd-ch4-derivation-proposals.json now 76 targets) and chapter 5 (examples/gfd-ch5-derivation-proposals.json, 69 targets incl. 8 unnumbered); chapter 5 is now fully formalized (no derivation-only records remain), while scripts/gfd-derivation-insert.py writes derivation-only records after run for chapter 6 (examples/gfd-ch6-derivation-proposals.json, 92 targets incl. 13 unnumbered; 85 derivation-only records, reinsert ch6 after each run) and chapter 7 (examples/gfd-ch7-derivation-proposals.json, 104 targets incl. 29 unnumbered, all derivation-only) and chapter 8 (examples/gfd-ch8-derivation-proposals.json, 91 targets incl. 17 unnumbered, all derivation-only) and chapter 9 (examples/gfd-ch9-derivation-proposals.json, 126 targets incl. 7 unnumbered, all derivation-only) and chapter 10 (examples/gfd-ch10-derivation-proposals.json, 76 targets incl. 10 unnumbered, all derivation-only) and chapter 11 (examples/gfd-ch11-derivation-proposals.json, 34 targets incl. 7 unnumbered, all derivation-only) and chapter 12 (examples/gfd-ch12-derivation-proposals.json, 53 targets incl. 11 unnumbered, all derivation-only; 45 manual after OpenCode Go weekly quota) and chapter 13 (examples/gfd-ch13-derivation-proposals.json, 73 targets incl. 6 unnumbered, all derivation-only; built via 4 subagents while API quota was out) and chapter 14 (examples/gfd-ch14-derivation-proposals.json, 75 targets incl. 5 unnumbered, all derivation-only; also built via 4 subagents) and chapter 15 (examples/gfd-ch15-derivation-proposals.json, 96 targets incl. 11 unnumbered; 85 applied to fixtures and run/re-verified, 11 derivation-only) and chapter 16 (examples/gfd-ch16-derivation-proposals.json, 95 targets incl. 4 unnumbered; 3 fixtures applied, 92 derivation-only) with scripts/gfd-derivation-apply.py merging the source relations into both fixture files, and a base node must now have no source equations, no assumptions and at most one placeholder step — so assumption-derived nodes such as (4.28) are no longer marked base. Formula-like assumption statements are rendered as math (e.g. ρ₀ ≠ 0). Chapter 15 additionally has a **Reasoning chain** tab: 85 ordered equation steps, each labelled with its source number `(15.*)`, with explicit assumptions, “from … derive …” links, source quotations, open questions and the latest Lean status. The current chain has 14 assumptions/starting points, 71 derivations, 0 remaining gaps and all 85 chain steps Lean-kernel-verified. The former gap 15.5 is closed only under the user-approved, explicitly labelled finite-difference approximation of (15.3); it is not claimed to follow from the continuous equation alone. 15.70 is kernel-verified as the definition of total variation; its semantic review remains changes_requested. 15.37 is the definition of the frequency-dependent deformation radius R_ω and is also semantically reviewed. 15.47 is the algebraic solution of the steady Coriolis–wind-stress balance; 15.57 is the definitional theorem for α = L/(TF); 15.79 is the definitional ratio r=(c_i-c_{i-1})/(c_{i+1}-c_i) with nonzero denominator; 15.14 is the definitional deformation radius R=sqrt(g'H)/f with explicit H>0, g'≥0 and f≠0. The 15.29 node is kernel-verified as the algebraic zero form of (15.23); its semantic review remains changes_requested because the formal proof does not encode the Euler–Lagrange variation itself. Two former gaps, 15.6 and 15.7, are now derived without a new fitted assumption from the earlier source equations (12.19a/b) by imposing the source’s y-independence; 15.23 and 15.43 are the pointwise algebraic rearrangements of (15.10); 15.30a and 15.30c are specialisations of the source reduced-gravity equations (12.19a/c) to the f-plane coastal-upwelling setting, not new axioms. The 15.5 resolution is an approximation because it explicitly assumes the finite-difference form of (15.3); the other nodes retain their stated assumptions. A linked step is still not presented as a proved implication. The two historical snapshots remain separate (`samples/gfd` and `samples/gfd-ch15-16`).

**Foundation ledger.** `docs/FOUNDATIONS.md` aggregates, in natural language, the base on which the whole book is derived: first principles (mass conservation 3.1, momentum 3.2–3.4, thermodynamics 3.10–12, equation of state 3.6–8), closure and modelling assumptions (eddy-viscosity closure, Boussinesq, pressure splitting 3.23, boundary conditions), per-chapter idealizations (f-plane, hydrostatic, 1.5-layer reduced gravity), discretization assumptions (finite volume, time stepping, TVD limiters), and the Lean-introduced mathematical side conditions. Each entry lists the Lean nodes that depend on it and their verification status; §F onward is auto-generated from the fixture ledgers by `npm run gfd:foundations` (321 nodes, 282 kernel-verified across both workspaces). The assumption `kind` field now distinguishes first-principle / closure / approximation / discretization / source-premise / mathematical.

**Atmospheric and Oceanic Turbulence pilot.** A course-notes pilot for *Atmospheric and Oceanic Turbulence* (chapters 1–2) uses the `md-clean` processed source via `examples/aot-selection.json` / `examples/aot-formalizations.json`. The parser supports both raw course-notes (`#` chapters / `## N` sections) and md-clean-flattened Markdown (chapters and sections both `##`; chapters detected by an unnumbered H2 whose next H2 is `## 1`), with chapter-local equation tags qualified as `chapter.tag`. **Chapter 1 is now fully Lean-formalized: 65/65 verified (61 kernel_verified + 4 semantic_reviewed).** Chapter 2 has 67 extracted equations. GFD remains 1592 verified. See `docs/AOT_FORMAT_REPORT.md` for format issues, preamble/appendix gaps, semantic-audit findings and the shared `lean/Books.lean` warning.

**Progressive from-scratch build.** To make the chapter-15 results traceable from first principles, a separate progressive pipeline was started at chapter 1 (`examples/gfd-progressive-selection.json`, workspace `workspace-prog`, fixtures in `examples/gfd-progressive-formalizations.json`). Chapter 1 has 42 extracted equations; all 42 are formalized and Lean kernel-verified (16 additionally pass semantic review): the rotation-rate and motion-frequency definitions (1.1, 1.2), the exact algebraic form of the rotation-to-motion ratio ε (1.3), the stratification number σ (1.4), the discrete time grid (1.9), the forward/backward/centered/second difference operators (1.11, 1.21, 1.22, 1.30), the sinusoidal test solutions (1.23, 1.31, 1.32), the aliased frequency (1.33), the Nyquist interval (1.35), the derivative-as-limit definition (1.10), the grid-point count (1.17), the time-step count (1.18), the scaling relations (1.5), the elimination (1.6), the scaling of derivatives (1.7, 1.8), the smallness conditions (1.14, 1.16), the general stencils (1.24, 1.28), the finite-difference coefficient system (1.25 with its five coefficients conditions and the explicit solution), the truncation error (1.27), and — as the build's first genuine proof from zero — the aliasing identity (1.34): with ω̃=ω+2π/Δt as an explicit binder, sin(nω̃Δt+φ)=sin(nωΔt+φ) for all grid indices n, proved by induction on the 2π-periodicity of sin plus field algebra. **Chapter 1 is fully covered**: all 42 extracted chapter-1 equations have a kernel-verified Lean node. The final batch added the Taylor expansions with Landau remainders — (1.13)/(1.15) the first-order forward-difference estimate O(Δt), (1.19)/(1.20) the third-order Taylor expansions with O(Δt⁴) remainder, (1.29) the general-q Taylor expansion with O(Δt^{p+1}) remainder — and the atmospheric/oceanic numeric scale examples of (1.6); all are proved from Mathlib's Taylor remainder theorem (taylor_isLittleO_univ).Chapter 2 is also fully covered: all 87 extracted equations have a kernel-verified Lean node (44 additionally pass semantic review), including the full inertial-circle chain: differentiating the (2.13) positions recovers the (2.12) velocities, and (2.14) proves the trajectory is a circle of radius V/f by sin²+cos²=1 — the first multi-step from-scratch derivation chain of the build.the first multi-step from-scratch derivation chain of the build. The rotating-basis kinematics group was added: (2.1a/b)/(2.2a/b) the basis-rotation relations (as ℝ×ℝ component pairs), (2.3a/b) the coordinate-transformation definitions, (2.4a/b) their time derivatives via the chain rule, (2.5) the relative velocity components and (2.6) the absolute velocity expressed in the rotating basis. The second-derivative and vector-form batch followed: (2.8a/b) the second time derivatives by a second chain-rule step, (2.9) the absolute acceleration from the relative acceleration, the a/A definitions, the vector form (2.10) A = a + 2Ω×u + Ω×(Ω×r) (proved for Ω=(0,0,Ω) with an explicit cross-product triple), and the rotating-frame derivative operator d/dt + Ω×. The centrifugal/pendulum and Coriolis batch added (2.15) the paraboloid Z, (2.16) the pendulum-like equations −g∂Z/∂X=−Ω²X (having verified the ∂Z derivatives), (2.17a/b) the sinusoidal solutions satisfying d²/dt²=−Ω², (2.18) the circular-orbit condition U0=0, V0=±ΩX0 gives X²+Y²=X0², (2.19) Ω in the local frame, the Coriolis vector expression d u/dt+2Ω×u, and its (2.20a/b/c) components. The time-stepping batch added the forward-Euler updates (2.24a/b, 2.25, 2.26) as a recursive scheme on ℝ×ℝ states, the backward-Euler relations (2.30a/b), the semi-implicit α-scheme relations (2.32a/b), the scalar implicit-Euler scheme (2.35) with its geometric sequence verified in Lean, and the forward-Euler discretization definition (eq042). The general-ODE time-stepping batch followed: (2.43) the ODE predicate du/dt=Q(t,u), the general schemes (2.44) forward Euler, (2.45) backward Euler, (2.46) trapezoid, (2.47) theta-scheme, (2.48) the integral form u(b)=u(a)+∫Q proved from Mathlib's FTC, and the midpoint predictor/corrector stages (2.50a/b) and half-step (2.51a/b). The higher-order scheme batch added the RK stage definitions (2.52a/b/c), the RK4 update (2.52d, with its split first half as eq084), the leapfrog scheme (2.53), the Adams–Bashforth scheme (2.54), the predictor-based implicit value (2.49), and the oscillatory solution definitions (unnumbered 059/060). The closing batch added (2.37) the implicit-Euler convergence limit lim u0(1/(1−γΔt))^{t/Δt} = u0 e^{γt}, (2.40) the Euler velocity-norm growth formula via Real.sqrt, (2.42) the amplification chain (1+f²Δt²)^{n/2} ≤ (1+f²Δt²)^{T/(2Δt)} ≤ e^{f²ΔtT/2} ≤ e^{f²T²/2}, plus the truncation-error predicates (2.27a/b, 2.28a/b, eq047), the modified frequency (2.34) and its asymptotic (eq062), the absolute-velocity definition (eq010), and the stability definitions (2.38, 2.39). Chapter 3 is also fully covered: all 48 extracted chapter-3 equations have a kernel-verified Lean node (22 also pass semantic review), establishing the direct lineage to chapter 15: the hydrostatic pressure splitting (3.23), the Boussinesq primitive momentum equations (3.21/3.22/3.24) behind (15.1)/(15.2)/(15.30b), the advection–diffusion flux (3.32) behind (15.67), and the finite-volume balance (3.35) behind (15.69)/(15.74). The chapter-3 thermodynamics/momentum batch added the full (viscous) momentum equations (3.2, 3.3, 3.4), the linear equation of state (3.6), the ideal-gas and moist-air laws (3.7, 3.8), specific humidity (3.9), the internal-energy balance (3.10), e=C_v T and the diffusive heat flux Q=(k_T/ρ)∇²T (unnumbered 011/012). The thermodynamics batch added the Laplacian (eq013), the work term p d𝔳/dt (eq014), the temperature equation (3.11, 3.12), potential temperature (3.13) and its equation (3.14), the adiabatic condition (3.15), salinity/moisture diffusion (3.16, 3.17) and the density perturbation with smallness parameter (3.18). The stress/continuity batch added the expanded Boussinesq continuity (eq023), the viscous stress components (eq025, eq026, 3.20), the reduced heat equation (eq032), thermal/density diffusion (3.25, 3.26), the advection–diffusion equation (3.27), its conservative form (3.28) and the divergence-theorem balance (3.29). The closing finite-volume batch added the integrated balance (3.30), the time-integrated cell balance (eq044), the time-averaged flux (3.36), the discrete balance (3.37), the five-cell flux updates (eq047) and the domain-integrated balance (3.38).the finite-volume balance (3.35) behind (15.69)/(15.74). Chapter 4 contributes 6 further kernel-verified nodes: the Boussinesq hydrostatic balance (4.19) with a genuine corollary deriving pz=−ρg — the (15.2) form — the homogeneous-fluid balance (4.20), the three dimensionless numbers (4.23–4.25) behind (16.1)–(16.3), and the algebraic Reynolds identity Re=(Ro/Ek)(L/H)² (4.26).the algebraic Reynolds identity Re=(Ro/Ek)(L/H)² (4.26). Chapter 5 contributes 13 further kernel-verified nodes, including von Neumann analysis proofs: the amplification factor ρ=1−4D sin²(kΔz/2) (5.34), the explicit-scheme stability criterion D≤1/2 (5.35), the implicit scheme's unconditional stability (5.42), and the leapfrog amplification-factor equation (5.45) derived from the Fourier-substituted quadratic of (5.44) together with sin²(θ/2)=(1−cosθ)/2 and the division ϱ≠0.the implicit scheme's unconditional stability (5.42). Chapter 6 contributes 7 further kernel-verified nodes: the pure advection equation (6.10) with a genuine proof that the translation solution c0(x−ut) satisfies it (6.11), the centered flux (6.13), the Courant number (6.22), the upwind update (6.33), the leapfrog numerical dispersion relation (6.27) — from the complex substitution relation, Euler's formula and imaginary parts give sin(ω̃Δt)=C sin(kx Δx) — and the exact discrete dispersion relation (6.29) with a traveling-wave verification — all direct ancestors of the chapter-15 schemes.the first multi-step from-scratch derivation chain of the build. The time-stepping analysis contributes two further inductive proofs: 2.29 (forward Euler amplifies the inertial norm by exactly (1+f²Δt²) per step) and 2.31 (backward Euler damps it by 1/(1+f²Δt²) per step), both passing semantic review..

To rebuild the combined workspace data:

```bash
npm run gfd:combined
for f in examples/gfd-chain-live-2-4.json \
         examples/gfd-chain-sequence-2-1-2-4.json \
         examples/gfd-chain-sequence-2-all.json \
         examples/gfd-ch15-chain-sequence.json \
         examples/gfd-ch16-chain-sequence.json; do
  npm run cli -- chain-apply --book-id book_gfd_ce60786f --file "$f"
done
npm run gfd:chain15
```

Open <http://127.0.0.1:4317>. The server binds to `127.0.0.1` by default. It serves the built web app and the JSON API. For frontend development, run `npm run dev:web` alongside `npm run dev:server`; Vite proxies `/api` to the local API.

The header language switch toggles the interface between English and Chinese. The choice is saved in browser storage. Book titles, source excerpts, equations, and stored review text keep the language in which they were captured; interface labels, status labels, navigation, and dates switch.

Before the narrative, each equation page starts with a **Source ↔ Lean comparison** window. Its left pane shows the original source formula, the source description, the prerequisite statements from the source, and the captured original context excerpt, including embedded display equations. The excerpt is shown in full by default; longer excerpts can be collapsed to four lines. If a source extraction or transcription is corrected, the original formula is labelled "Original (as written)" and the corrected version appears below as "Corrected formula", with the reason. Its right pane shows a readable Lean formula and the assumptions Lean actually needs; it is shown only for an equation whose latest Lean kernel verification succeeded. Unverified equations keep the left source pane and replace the right pane with a gate. For other extracted equations without a curated comparison summary, the left pane falls back to the raw extracted formula and the captured original context excerpt, plus any non-formalization source assumptions.

Each equation page also has a **Natural-language exposition** card. For a Lean-kernel-verified equation it starts with any differences from the original source, then shows the premises, derivation process, result, and conditions. The complete card is shown only when the latest Lean verification succeeded. Unverified equations show a verification gate instead of a proof narrative; a future LLM-generated replacement would also have to pass Lean verification and record its difference from the original before it is shown. The bundled sample has no configured model provider, so no LLM-rewrite attempt is claimed for equations that did not pass verification.

**Derivation from the base.** Each equation page carries two related cards. The **Derivation base** card lists the direct premise equations (with Lean status) and gives a verdict. The **Complete derivation from the base** card recursively expands the recorded premise-equation links (`derivations.source_equation_ids`) through the whole dependency closure down to base roots (equations with no earlier source equation), in topological order. For each step it shows the equation, its Lean theorem name, the latest kernel-verification result, the source equations it was derived from, its derivation-step summaries and its assumptions (with kind). The card reports "N / M steps are Lean kernel verified" — e.g. (2.13a) shows (2.11) → (2.12) → (2.13a), 3/3 verified, and (15.5) shows (15.1) → (15.2) → (15.3) → (15.5), 4/4 verified. This is the displayed form of the "complete derivation from the base"; it is a dependency closure of recorded derivations, not a re-checked Lean proof term.


### Run the GFD test

`examples/gfd-selection.json` selects sections 2.1, 2.3, 2.5, 3.1, and 3.3 of the local copy of *Introduction to Geophysical Fluid Dynamics* and points to the reviewed formalization fixture `examples/gfd-formalizations.json`. Run it in a separate workspace so it does not replace the combined default workspace:

```bash
npm run cli -- run --book examples/gfd-selection.json --workspace workspace-gfd-ch2
```

The source path is resolved relative to the book JSON file. Adjust `sourcePath` if your copy lives somewhere else. The original source is copied into the book workspace and is never modified.

Useful commands:

```bash
# Stop after generating Lean files without compiling
npm run cli -- run --book examples/gfd-selection.json --workspace workspace-gfd-ch2 --stop-after generate

# Resume a paused or interrupted run
npm run cli -- resume --book-id <book_id>

# Retry failed workflow tasks after fixing the cause
npm run cli -- resume --book-id <book_id> --retry-failed

# Inspect one equation / declaration through the API
curl http://127.0.0.1:4317/api/equations/<equation_id>
curl http://127.0.0.1:4317/api/lean-declarations/<declaration_id>
```

The GFD run is intentionally a **partial-book scope**: only the selected sections are extracted, while the unselected sections remain visible in chapter structure. The coverage ledger marks this as partial. The run is a test of the full pipeline, not a claim that the book has been formalized.

### Run the tests

```bash
npm test
```

`npm test` runs unit tests and a portable mini-book end-to-end test. The end-to-end test requires a prepared Lean/Mathlib environment and compiles its generated modules with the actual toolchain. It covers:

- a basic algebraic identity;
- a domain-restricted identity (`x ≠ 0`);
- a derivative-based derivation;
- an integral-based derivation using the fundamental theorem of calculus;
- a proposition with multiple assumptions;
- a physical model equation that must not become a theorem;
- a small-angle approximation that must not become an exact equality;
- a source omission where intermediate steps are reconstructed and labelled;
- an intentionally semantically wrong theorem that **does compile**, is kernel-verified, and is rejected by semantic review.

The mini-book fixture and its formalization file live in `tests/fixtures/`.

For actual command output from the completed sample run, see [the test report](docs/TEST_REPORT.md).

## How the sample was authored and what is honest about it

The delivered GFD sample uses **curated formalization fixtures** in `examples/gfd-formalizations.json`. They are human-written mathematical specifications and proofs, explicitly labelled `curated_fixture` in the database. They are not model output. The later live DeepSeek calls were used only for experimental source-chain candidates, not to generate or verify these formalizations; claiming that an unattended model produced verified proofs would be false.

The sample includes real fidelity gaps:

- For §2.3, the Lean theorem verifies that the functions in (2.12) satisfy the free-motion ODEs. The textbook also calls them the *general solution*; the theorem does not establish that every solution has this form. The rule audit records this gap and sets the equation's semantic status to `changes_requested` rather than pretending it is fully reviewed.
- For (2.13a) and (2.13b), Lean verifies the antiderivative relation by differentiation. The equations define constants of integration and uniqueness/initial-condition claims are not formalized. The audit flags these as known gaps.
- Equation (3.1), the continuity equation, is recorded as a physical model equation. It is not presented as a mathematical theorem, and a formal theorem was not generated for it.
- Equation (3.6), the linear seawater equation of state, is recorded as a physical/constitutive model with incompressibility, linearization, small-deviation, and constant-coefficient assumptions. It is not counted as Lean-verified.
- The GFD run does not claim a semantic human approval. Its rule audits that pass leave equations at `semantic_review_pending`; no live independent model reviewer or human reviewer was used for the committed sample.

The local web interface shows these states explicitly. This is the intended behavior: exposing a gap is a successful outcome of this system, whereas hiding one behind “the compile succeeded” would be a failure.

## Architecture overview

The full design is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). The short version:

```text
Source file (read-only, hashed)
   │
   ▼
Ingestion + source adapters (line/page provenance, equations, labels)
   │
   ▼
Symbols / assumptions / equation classification
   │
   ▼
Reviewed or model-generated formalization specification
   │
   ▼
Derivation DAG + atomic steps
   │
   ▼
Lean module per equation (Mathlib imports, frozen statement/definitions)
   │
   ▼
Lake/Lean process → actual build output, axiom report, version checks
   │
   ├── failure → bounded proof repair → recompile → exact result
   │
   ▼
Semantic rule audit (mechanical pre-audit, never approval)
   │
   ├── configured independent model or human review → semantic_reviewed/human_approved
   │
   ▼
SQLite records + JSON artifacts + reports + local web inspection
```

Key implementation points:

- **Lean boundary:** `src/core/verification.ts` resolves `lake`, invokes it with argument arrays (no shell strings), runs `lake build <module>`, then a temporary `#print axioms` check. It rejects `sorry`, `admit`, source-level `axiom` declarations, project-specific axioms, version mismatches, and stale/missing artifacts. `kernel_verified` is recorded only with all checks.
- **Frozen repair contract:** proof repair may change only the proof, bounded by a maximum attempt count. A proposed change to the theorem statement or shared definitions is rejected. See `src/core/proof-repair.ts`.
- **Durability:** phase orchestration is LangGraph.js, but the database is authoritative. Per-derivation tasks, dependencies, attempts, errors, and input hashes live in SQLite and drive scheduling and resume.
- **Caching:** source/spec/Lean verification caches are content-aware. A cache hit is recorded as such. Source, specification, Lean/Mathlib, and semantic-reviewer inputs invalidate the relevant tasks; an unrelated equation is not globally invalidated.
- **Semantic separation:** a mechanical rule audit can catch missing fragments, extra Lean binders, unrepresented necessary assumptions, known fidelity gaps, and approximation/physical-model misclassification. It cannot promote an equation to `semantic_reviewed`; that requires a separate recorded model or human review.
- **Source preservation:** original files are copied to the workspace and never edited. Page numbers are preserved when the format provides them; Markdown inputs show “page not available” instead of inventing one.

## Data contracts

`src/core/schemas.ts` defines versioned Zod schemas. `npm run schemas` writes JSON Schema draft-07 files into [`schemas/v1/`](schemas/v1/) for:

- Book, Chapter, SourcePassage
- Equation, EquationNarrative, EquationComparison, Symbol, Assumption
- Derivation, DerivationStep
- LeanDeclaration, ProofAttempt, VerificationResult
- SemanticReview, HumanReview
- CoverageLedgerEntry, WorkflowTask, ModelRun

Every schema has a stable ID and retains source provenance. The data is in SQLite independently of the Lean files; the JSON/JSONL workspace artifacts are inspection/export views, not a replacement for the database.

## Workspace layout

```text
workspace/
├── books/
│   └── <book-id>/
│       ├── source/          original input copy
│       ├── extracted/       equation/source JSON and JSONL
│       ├── catalog/         equation catalog
│       ├── derivations/     reconstructed steps
│       ├── assumptions/     assumption registry view
│       ├── symbols/         symbol registry view
│       ├── lean/            mirrors of generated Lean files
│       ├── review/          semantic and human review records
│       ├── reports/         verification, coverage, workflow, summary
│       └── overview.md
├── database/
│   └── textbook-lean.sqlite
└── lean/                    (generated files are mirrored in the repository Lean project)
```

The repository Lean project (rather than a per-book copy) owns the Lake manifest and Mathlib dependency. Generated modules are written into `lean/Books/<Book>/...` and mirrored under each book's workspace so the artifact remains inspectable.

## Model configuration

Installing, testing, and inspecting the committed sample do not require a model. This checkout includes `textbook-lean.config.json`, whose `models.default` selects the OpenCode Go gateway model `deepseek-v4.1-flash` for roles without an explicit role entry. Model-backed commands need `OPENCODE_API_KEY` in the environment or ignored `.env`; commands that do not invoke a model continue to work without it.

Two OpenCode Go keys can be kept in the ignored `.env`: `OPENCODE_API_KEY` is the active default and `OPENCODE_API_KEY_ALT` is the standby. Run `npm run key:status` to see both by short SHA-256 fingerprint only (no key values are printed), and `npm run key:swap` to exchange the active and standby keys, for example when the active key reaches its weekly quota. The configured model remains `deepseek-v4.1-flash`. An explicit role config or `TEXTBOOK_LEAN_PROVIDER` environment override takes precedence over the default.

If a live model is wanted, create `textbook-lean.config.json` (or use `npm run cli -- init`), configure roles, and provide secret environment variables. For example:

```json
{
  "workspace": "./workspace",
  "lean": {
    "projectDir": "./lean",
    "toolchain": "leanprover/lean4:v4.37.1",
    "mathlibRevision": "v4.37.1"
  },
  "models": {
    "roles": {
      "proof_repair": {
        "provider": "openai_compatible",
        "baseUrl": "https://api.openai.com/v1",
        "model": "gpt-4.1-mini",
        "apiKeyEnv": "OPENAI_API_KEY",
        "temperature": 0,
        "maxTokens": 4096,
        "timeoutMs": 120000,
        "retries": 1
      },
      "semantic_auditor": {
        "provider": "openai_compatible",
        "baseUrl": "https://api.openai.com/v1",
        "model": "gpt-4.1-mini",
        "apiKeyEnv": "OPENAI_API_KEY",
        "temperature": 0,
        "maxTokens": 4096,
        "timeoutMs": 120000,
        "retries": 1
      }
    }
  }
}
```

Set `OPENAI_API_KEY` in the environment (or `.env`); never put a key in the repository, config file, or Lean files. Each role has its own provider, endpoint, model, temperature, token limit, timeout, retry count, and API-key environment-variable name. The API URL is configurable so OpenAI-compatible local services can be used. The bundled `.env.example` contains variable names only.

`models.default` is the fallback when neither a role entry nor `TEXTBOOK_LEAN_PROVIDER` supplies a provider. The OpenCode Go gateway also receives a per-client `x-opencode-session` header. The model client records role, provider, model, prompt version, input hash, output, attempts, duration, and cache status. It redacts no secrets into logs because it never reads keys from files. The proof-repair prompt gives the model the actual Lean diagnostics, the source context, and the recorded assumptions; the driver rejects any response that changes the frozen statement/definitions and always re-runs Lean.

The experimental `chain_extractor` role proposes immediate source parents for a target equation from earlier catalogued equations and source context. Run `npm run cli -- chain-extract --book-id <id> --targets 2.8a,2.8b --out chain-proposals.json` to ask a configured provider for structured proposals. The command writes an unverified proposal file; attach it with `chainProposalsPath` in the book-run JSON. Validation checks that cited equations exist, point backward, and that every quoted evidence fragment occurs in the stated source lines. Recorded proposals can be used when no live provider is configured. The GFD sample uses a recorded six-edge proposal for the (2.8) pilot and a live two-call DeepSeek proposal for (2.4); their origins are `recorded_llm_proposal` and `llm_proposal`, respectively. [The 2.4 pilot note](docs/2.4-from-zero.md) records the actual run, unresolved assumptions, and from-first-principles analysis.

The experimental `chain-apply` command validates a saved proposal file against an existing book and adds its candidates to the graph without re-ingesting or rerunning Lean. The live `2.4a,2.4b` proposal, its rejected/unresolved notes, and the from-first-principles derivation analysis are in [the 2.4 pilot note](docs/2.4-from-zero.md).

`chain-sequence --book-id <id> --chapter 2 --through 2.4` is the ordered variant. It walks numbered equations in original source order and gives each target only previously accepted nodes, plus the accepted graph so far. A target must choose an accepted parent or declare itself a new starting point; an unlinked target is recorded and excluded from later candidate lists. The GFD pilot now extends this over all 28 numbered `2.*` equations through 2.23b: 26 linked steps, two roots (2.1a and 2.19), zero unlinked steps, and 47 proposed edges; see [the supporting tests/report](docs/TEST_REPORT.md) §16–17.

`chain-verify --book-id <id> --sequence chain-sequence.json --out report.json` is the experimental Lean gate. For each step it finds at least one candidate path whose equation nodes all have a latest kernel-verified Lean declaration, rejecting paths through an unverified node. The GFD report accepts all 28 numbered `2.*` steps. This checks **node coverage only** (`stepImplicationsVerified: false`); it does not prove the proposed operation or assumptions on each edge.

`chapter-ir --book-id <id> --chapter 15 --out chapter-15-formulas.json` exports a standalone, source-ordered chapter bundle: all formula records, surrounding source passages, section metadata, and candidate relation links. The chapter 15–16 pilot is in [samples/gfd-ch15-16](samples/gfd-ch15-16/README.md): 191 formulas and 304 passages extracted; 313 candidate relations (115 explicit + 198 live LLM); 13 formulas kernel-verified (eleven are `semantic_reviewed` in the sample snapshot; the default combined workspace reviews twelve): the two thermal-wind relations, four reduced-gravity momentum/continuity specialisations including 15.30a and 15.30c, the potential-vorticity rearrangements 15.23 and 15.43, the stationarity form 15.29, the Ekman-transport balance 15.47 and three dimensionless definitions; 178 remain extracted and unformalized. Each chapter is browsable in the web UI at `/chapters/:chapterId` after choosing "Open chapter" on the book page; the page has formula search/filter/detail, candidate logical relations, and the complete chapter source-order timeline. Chapter 15 also has a source-grounded **Reasoning chain** tab built by `npm run cli -- reasoning-chain ...`: it interleaves explicit assumptions with “from (15.x), (15.y) derive (15.z)” steps and source evidence at each formula node. `npm run gfd:chain15` regenerates that artifact. At present the chapter-15 reasoning chain has 85/85 Lean kernel-verified nodes (all steps), including the five formerly unverified nodes (15.20), (15.21), (15.25), (15.49) and (15.51). The former gap (15.5) is now a kernel-verified approximation-based derivation from (15.3) under the explicitly recorded finite-difference assumption. All 85 chain steps now carry Lean nodes; several are definitional predicates whose per-step limitations are stated in the chain and fixtures.

**Important current boundary:** the system does not yet use a model to produce the *initial* derivation/formalization specification for an arbitrary equation. Initial specifications in the delivered workflow are curated or reviewed. A model can be configured for independent semantic review of an existing formal statement, and for proof repair. See [Remaining work](#remaining-work).

## Testing and reproducibility

- `npm run typecheck` checks the backend and web TypeScript.
- `npm run build` builds the Node application and Vite web bundle.
- `npm test` runs unit tests plus the real Lean end-to-end mini-book test (requires the pinned Lean environment).
- `npm run cli -- lean-check` builds the `Books.Basic` bootstrap module against Mathlib and reports the actual environment.
- The generated GFD modules are in `lean/Books/Gfd/`. The mini-book modules are generated during tests under `lean/Books/Mini/` and removed afterward.
- Caches are content-keyed. A Lean result is not labeled fresh after its source/environment key changes; semantic review/model caches include the role configuration and prompt version.
- The authoritative commands, exit codes, and actual results from the delivered run are recorded in [docs/TEST_REPORT.md](docs/TEST_REPORT.md).

## Security and execution safety

- Lean is executed with `spawn`/argument arrays, not shell-string concatenation. Paths containing spaces are passed as separate arguments.
- Model API keys are read from environment variables only. The config stores the variable *name*.
- The local server defaults to `127.0.0.1`. Binding to another host is explicitly warned about because the interface has no authentication layer and is intended as a local reading/review tool.
- Source files are copied, never modified, overwritten, or deleted. Re-ingesting a source rebuilds its structured catalog while preserving human review rows as an audit trail.
- The application validates model responses with schemas and rejects repairs that alter the theorem/definitions. Lean remains the source of truth for proof acceptance.

## Remaining work

The first release intentionally has a clear boundary. The following are not claimed as finished:

1. **Initial model-driven formalization:** derivation planning and Lean formalization roles have prompts and configuration, but the workflow does not yet turn an arbitrary equation with no curated specification into a first-draft specification automatically. This is the major functional gap relative to a fully autonomous pipeline. The natural-language module consequently gates unverified equations instead of inventing a narrative; an LLM-retry branch for failed Lean formalizations is not yet wired into the workflow.
2. **Production math OCR:** PDF/OCR extraction is conservative and needs benchmarking against real scanned mathematical textbooks. It deliberately does not synthesize LaTeX from uncertain text.
3. **DOCX ingestion:** not enabled.
4. **Large-scale Mathlib premise retrieval and model evaluation:** only direct Mathlib reuse and compiler feedback are used. LeanDojo-style retrieval is not integrated.
5. **Full physical units/dimensional analysis:** units are recorded on symbols/equations where the source gives them, but there is no dimension-aware Lean type system.
6. **Full-book scalability of the UI/API read models:** the current API loads some dashboard aggregates in application code; the schema and indexes are designed for larger workspaces, but load testing at full-book scale has not been completed.
7. **Semantic review strength:** the rule audit is explicitly a mechanical pre-audit. A real independent semantic reviewer (human or configured model) is required before `semantic_reviewed`. The sample's rule audits that pass remain pending by design.

The project report states these limits rather than hiding behind placeholder interfaces.

## Repository map

- [`src/core/`](src/core) — schemas, extraction, registries, formalization, verification, semantic review, workflow
- [`web/`](web) — React + TypeScript + KaTeX local interface, with an English/Chinese language switch
- [`lean/`](lean) — Lake project, pinned toolchain, generated sample modules
- [`schemas/v1/`](schemas/v1) — exported JSON Schemas
- [`examples/`](examples) — GFD selection and curated formalization fixture
- [`tests/`](tests) — unit tests and original mini-book end-to-end fixture
- [`samples/gfd/`](samples/gfd) — generated sample lifecycle output
- [`docs/`](docs) — architecture, ADR, and actual test report

## License

Apache License 2.0 for this project's code. The user-supplied textbooks remain under their own terms; the repository does not redistribute a source book. See [LICENSE](LICENSE).
