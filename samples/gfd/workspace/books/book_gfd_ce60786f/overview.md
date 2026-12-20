# Introduction to Geophysical Fluid Dynamics

**Book ID:** `book_gfd_ce60786f`
**Source:** `/Users/xsc/d/try/book/Introduction to Geophysical Fluid Dynamics/Introduction to Geophysical Fluid Dynamics.md`
**Source SHA-256:** `ce60786fc8ec7a558fdb47bcbfd1bd5e5c13389c2bb948421d7331e67925fdae`
**Selected scope:** 2.1, 2.3, 2.5, 3.1, 3.3
**Coverage:** partial-book coverage when the selection is a subset; see the coverage ledger.

## Independent status counts

- Extracted equations: 41
- Reconstructed derivations: 5
- Latest Lean results marked kernel-verified: 5
- Equations semantically reviewed: 0
- Kernel-verified results still awaiting or failing semantic review: 5

These are deliberately not collapsed into one completion percentage.

## Formalization status distribution

- `empirical_or_assumed`: 2
- `extracted`: 34
- `kernel_verified`: 3
- `semantic_review_pending`: 2

## Derivations

| Derivation | Title | Status | Steps |
|---|---|---|---|
| `book_gfd_ce60786f-derivation-2-12` | Candidate inertial oscillation is a solution of the free-motion equations | needs_review | 4 |
| `book_gfd_ce60786f-derivation-2-13a` | Differentiated x-trajectory recovers the velocity component | needs_review | 3 |
| `book_gfd_ce60786f-derivation-2-13b` | Differentiated y-trajectory recovers the velocity component | needs_review | 3 |
| `book_gfd_ce60786f-derivation-2-14` | Inertial trajectories lie on a circle | formalized | 2 |
| `book_gfd_ce60786f-derivation-2-3a` | Coordinate transformation between inertial and rotating axes | formalized | 3 |

## Workflow tasks

| Kind | Target | Status | Attempts |
|---|---|---|---|
| analyze | `book_gfd_ce60786f` | succeeded | 1/3 |
| compile | `book_gfd_ce60786f-derivation-2-12` | succeeded | 1/3 |
| compile | `book_gfd_ce60786f-derivation-2-13a` | succeeded | 1/3 |
| compile | `book_gfd_ce60786f-derivation-2-13b` | succeeded | 1/3 |
| compile | `book_gfd_ce60786f-derivation-2-14` | succeeded | 1/3 |
| compile | `book_gfd_ce60786f-derivation-2-3a` | succeeded | 1/3 |
| extract | `book_gfd_ce60786f` | succeeded | 1/3 |
| finalize | `book_gfd_ce60786f` | succeeded | 1/3 |
| generate_lean | `book_gfd_ce60786f-derivation-2-12` | succeeded | 1/3 |
| generate_lean | `book_gfd_ce60786f-derivation-2-13a` | succeeded | 1/3 |
| generate_lean | `book_gfd_ce60786f-derivation-2-13b` | succeeded | 1/3 |
| generate_lean | `book_gfd_ce60786f-derivation-2-14` | succeeded | 1/3 |
| generate_lean | `book_gfd_ce60786f-derivation-2-3a` | succeeded | 1/3 |
| ingest | `book_gfd_ce60786f` | succeeded | 1/3 |
| semantic_audit | `book_gfd_ce60786f-derivation-2-12` | succeeded | 1/3 |
| semantic_audit | `book_gfd_ce60786f-derivation-2-13a` | succeeded | 1/3 |
| semantic_audit | `book_gfd_ce60786f-derivation-2-13b` | succeeded | 1/3 |
| semantic_audit | `book_gfd_ce60786f-derivation-2-14` | succeeded | 1/3 |
| semantic_audit | `book_gfd_ce60786f-derivation-2-3a` | succeeded | 1/3 |

## Interpretation

Lean kernel acceptance is evidence only for the formal statement that Lean checked. It is not evidence that the formal statement preserves the textbook's meaning. The semantic status is tracked separately and is never promoted merely because compilation succeeded.

Generated at 2026-12-20T00:03:15.481Z.
