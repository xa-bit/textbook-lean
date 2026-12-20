import Mathlib

/-!
Bootstrap module for textbook-lean.

It confirms that the pinned Mathlib build can be imported by generated book modules.
-/

theorem textbook_lean_bootstrap (n : ℕ) : n + 0 = n := by
  simp
