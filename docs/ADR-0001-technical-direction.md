# ADR-0001: Technical direction

- **Status:** Accepted for the first release
- **Date:** 2026-12-20
- **Decision owners:** textbook-lean project

## Context

The project has to turn real textbooks into a traceable Lean 4 knowledge base while preserving five different questions separately: what the textbook says, what the formal theorem says, whether Lean accepted the proof, whether a separate reviewer accepts the correspondence, and what physical or model assumptions are being made.

This required a technical reconnaissance pass before coding. The pass covered the local machine, current Lean/Mathlib releases, the state of automated formalization research, and the practical extraction and execution options. It was deliberately time-boxed; the goal was a defensible direction, not a literature survey.

## Findings

### Lean and Mathlib

- The machine had Node.js 24 available and no Lean toolchain initially. The Node 24 built-in `node:sqlite` module avoids a native SQLite build and keeps the application installable on the target machine.
- Lean 4 releases are now published at a rapid cadence (the latest stable at reconnaissance time was Lean 4.37.1). A current toolchain is required for a good macOS 26 experience. The earlier attempt with Lean 4.19.0 exposed an incompatible prebuilt mathlib cache binary (`dyld: __DATA_CONST segment missing SG_READ_ONLY flag`), and building all of Mathlib from source was not a reasonable project bootstrap.
- The project therefore pins:

  - Lean: `leanprover/lean4:v4.37.1`
  - Mathlib: `v4.37.1`

- The standard consumer path is `lake exe cache get`; Mathlib's own documentation describes this as avoiding a local Mathlib build [1].
- Mathlib is reused rather than duplicated. The generated sample proofs use real analysis definitions (`deriv`, `Real.sin`, `Real.cos`, `HasDerivAt`, `intervalIntegral`) and ring/linarith tactics. The integration test also checks the fundamental theorem of calculus.

### Automated formalization systems

- **M2F** (Math-to-Formal) describes a project-scale pipeline: source-aligned statement skeletons become a Lean project, statement signatures are frozen, and the proof holes are repaired under a verifier-gated accept/revert contract [2]. That verifier-gated contract and the separation between statement construction and proof repair directly influenced this project.
- **LeanDojo** is an open Lean interaction/benchmark framework for retrieval-augmented theorem proving [3]. Its data/code licensing is usable (dataset CC BY 2.0; code MIT), but it is primarily a research toolkit for premise retrieval and model evaluation. The first release here needs a small, auditable process boundary around a pinned Lake build, not a training or retrieval stack.
- Neither system is vendored. M2F is a research system whose exact code/license terms were not established during this reconnaissance, and the project requirement is an independent repository with durable application state, source provenance, semantic review, and human review. Reusing a framework's Lean-output stage would not provide those application-level contracts.
- The design instead follows the useful ideas: create a statement skeleton, freeze statement/definition signatures before repair, make repair attempts bounded, and gate acceptance on an actual verifier run.

### PDF and LaTeX extraction

- Improving math extraction with external services would add credentials, network dependencies, and unclear licensing. The first release takes a conservative deterministic route:
  - Markdown/LaTeX/text are processed locally.
  - Markdown display math is read from `$$...$$` blocks; equation labels are recovered from `\tag{...}` and inline OCR-style numeric labels, and the label style is recorded.
  - Plain-text and LaTeX inputs use line-count-preserving adapters. Plain-text formula-like lines are wrapped without converting their notation and are assigned low extraction confidence.
  - PDFs use `pdftotext` with page boundaries preserved. Pages without extractable text fall back to `pdftoppm` + Tesseract OCR. Extracted formula lines are wrapped as `\text{...}` with low confidence; no LaTeX is synthesized.
- This is intentionally weaker than a commercial math OCR system and is reported as such. A wrong reconstructed formula would be worse than a visibly uncertain extraction.

### Model integration

- The release implements the provider layer directly over an OpenAI-compatible `/chat/completions` endpoint. A provider abstraction, per-role configuration, bounded retries, timeouts, prompt versions, and secret-by-environment-variable resolution are enough for the task; a heavier model framework is not required.
- LangGraph.js is used for phase orchestration, while SQLite task rows remain the authoritative durable state. This follows the requirement that orchestration checkpoints not replace application data.
- Model roles are separate. The default is deterministic/no-LLM mode. A live model is optional and never needed to install, test, or inspect the sample.

### Application storage, UI, and extraction of application state

- SQLite is accessed through Node 24's built-in `node:sqlite`; this removes native build friction. The database stores books, chapters, sections, passages, equations, symbols, assumptions, derivations, steps, Lean declarations, proof attempts, verification results, semantic reviews, human reviews, workflow tasks, model runs, caches, coverage rows, and an append-only event trail.
- JSON/JSONL artifacts are written under each book's workspace for portability and inspection. The database remains authoritative; generated Lean files are not the only location of source context.
- The local interface is React + TypeScript + Vite, with KaTeX used for rendering the original and derived mathematics. The API binds to `127.0.0.1` by default and the browser UI is built as static files served by the local server.

## Decision

1. **Formalization core:** a standalone TypeScript project with SQLite, JSON schemas, a content-addressed cache, durable workflow tasks, bounded proof-repair loops, and a strict Lean process boundary. The project does not depend on a sibling repository or external pipeline.
2. **Lean project:** pinned Lean 4.37.1 and Mathlib 4.37.1, Lake, per-equation generated modules, and `lake build` targets for each module. Verification records the exact module/source hash, command, exit code, placeholder scan, axiom report, and actual/expected Lean/Mathlib versions.
3. **Orchestration:** LangGraph.js runs the phase sequence (prepare → generate → compile → semantic → report) and honors pause points. Per-derivation generate/compile/semantic tasks are stored in SQLite and scheduled with dependency-aware parallel execution and bounded attempts. Resume recomputes input hashes and skips only tasks whose artifacts still match.
4. **Source adapters:** Markdown is native. LaTeX/plain text adapters preserve line counts and record method/confidence. PDF uses poppler with Tesseract fallback. DOCX is not enabled; it fails explicitly instead of pretending support.
5. **Semantic separation:** compilation updates only Lean-related state. A rule audit performs mechanical checks, but it cannot set `semantic_reviewed`. A configured independent semantic model or a recorded human decision is required. Known fidelity gaps are stored and shown.
6. **Model-role configuration:** roles are independently configurable with provider, endpoint, model, temperature, token cap, timeout, retries, and API-key environment variable. No secret is read from source or config. Prompt and model versions are stored on records.
7. **Sample:** the first GFD test uses selected sections of *Introduction to Geophysical Fluid Dynamics* and a curated formalization file. Curated fixtures are explicitly labelled; they are not presented as LLM output. The sample is designed to include real fidelity gaps so that semantic review is not decorative.

## Consequences

- A reader can inspect the original equation, normalized expression, source lines, symbols, assumptions, reconstructed steps, Lean statement, Lean build evidence, and semantic review separately.
- The application can run without any LLM credentials. The cost is that it cannot autonomously formalize an arbitrary new textbook in deterministic mode; it formalizes curated or reviewed specifications and can use a configured model for independent review and proof repair.
- A pin to Lean 4.37.1 means the project must be deliberately updated when Mathlib changes. This is preferable to an unstable floating build.
- The conservative PDF/plain-text adapters may miss equations or produce low-confidence items. Those items remain visible in the coverage ledger and are not silently treated as verified formulas.
- The semantic rule audit is not a proof of meaning. It can catch specific mechanical failures (missing required fragments, extra Lean binders, unrepresented necessary assumptions, hidden placeholders, known fidelity gaps) but a full semantic review still requires an independent reviewer.

## References

[1] Lean FRO / Mathlib community, "Modernizing the mathlib cache infrastructure," Lean community blog, 8 December 2026. <https://leanprover-community.github.io/blog/posts/modernizing-the-mathlib-cache-infrastructure/>.

[2] Z. Wang, W. Ma, Z. Ming, G. Zhang, K. Yuan, and Z. Wen, "M2F: Automated Formalization of Mathematical Literature at Scale," ICML 2026 / arXiv:2602.17016. <https://arxiv.org/abs/2602.17016>.

[3] K. Yang, A. M. Swope, A. Gu, R. Chalamala, P. Song, S. Yu, S. Godil, R. Prenger, and A. Anandkumar, "LeanDojo: Theorem Proving with Retrieval-Augmented Language Models," NeurIPS 2023 Datasets and Benchmarks; code MIT, dataset CC BY 2.0. <https://arxiv.org/abs/2306.15626>, <https://leandojo.org>.
