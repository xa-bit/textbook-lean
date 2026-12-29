import Mathlib

/-!
Supporting analysis lemmas for the chapter-15 geostrophic-adjustment profile (15.12).

The source uses `h(x) = H * (1 - exp((x - d) / R))`.  We state the algebraically
equivalent form `-H * (exp((x - d) / R) - 1)` because it keeps the derivative
signs explicit.  This file proves the derivative and second-derivative
identities and that the profile satisfies the reduced-gravity adjustment ODE
`h'' = (h - H) / R^2`.  It does not yet prove uniqueness of the solution or the
boundedness-at-minus-infinity argument needed to derive (15.12) from
(15.10)-(15.11).
-/

set_option autoImplicit false

noncomputable def gfd15_h12 (H d R x : ℝ) : ℝ :=
  -H * (Real.exp ((x - d) / R) - 1)

theorem depth_profile_zero_at_front (H d R : ℝ) :
    gfd15_h12 H d R d = 0 := by
  simp [gfd15_h12]

theorem depth_profile_deriv (H d R x : ℝ) (hR : R ≠ 0) :
    deriv (fun ξ => gfd15_h12 H d R ξ) x
      = -H * Real.exp ((x - d) / R) * (1 / R) := by
  have _ := hR
  have hbase : HasDerivAt (fun ξ : ℝ => (ξ - d) / R) (1 / R) x := by
    simpa using ((hasDerivAt_id x).sub_const d).div_const R
  have hexp : HasDerivAt (fun ξ : ℝ => Real.exp ((ξ - d) / R))
      (Real.exp ((x - d) / R) * (1 / R)) x := hbase.exp
  have hgm : HasDerivAt (fun ξ : ℝ => Real.exp ((ξ - d) / R) - 1)
      (Real.exp ((x - d) / R) * (1 / R)) x :=
    hexp.sub_const 1
  have hm := hgm.const_mul (-H)
  have hm' : HasDerivAt (fun ξ => gfd15_h12 H d R ξ)
      (-H * (Real.exp ((x - d) / R) * (1 / R))) x := by
    simpa [gfd15_h12] using hm
  rw [hm'.deriv]
  ring

theorem depth_profile_second_deriv (H d R x : ℝ) (hR : R ≠ 0) :
    deriv (fun ξ => deriv (fun ζ => gfd15_h12 H d R ζ) ξ) x
      = -H * Real.exp ((x - d) / R) * (1 / R) ^ 2 := by
  have hfun : (fun ξ => deriv (fun ζ => gfd15_h12 H d R ζ) ξ)
      = fun ξ => -H * Real.exp ((ξ - d) / R) * (1 / R) := by
    funext y
    rw [depth_profile_deriv H d R y hR]
  rw [hfun]
  have hbase : HasDerivAt (fun ξ : ℝ => (ξ - d) / R) (1 / R) x := by
    simpa using ((hasDerivAt_id x).sub_const d).div_const R
  have hexp : HasDerivAt (fun ξ : ℝ => Real.exp ((ξ - d) / R))
      (Real.exp ((x - d) / R) * (1 / R)) x := hbase.exp
  have hm0 := (hexp.const_mul (-H)).const_mul (1 / R)
  have hm : HasDerivAt (fun ξ => -H * Real.exp ((ξ - d) / R) * (1 / R))
      (-H * (Real.exp ((x - d) / R) * (1 / R)) * (1 / R)) x := by
    convert hm0 using 1
    · ext ξ; ring
    · ring
  rw [hm.deriv]
  ring

theorem depth_profile_satisfies_adjustment_ode (H d R : ℝ) (hR : R ≠ 0) (x : ℝ) :
    deriv (fun ξ => deriv (fun ζ => gfd15_h12 H d R ζ) ξ) x
      = (gfd15_h12 H d R x - H) / R ^ 2 := by
  rw [depth_profile_second_deriv H d R x hR]
  unfold gfd15_h12
  field_simp [hR]
  ring

/-- Conditional derivation of the second-order equation used for (15.12):
starting from the final-state geostrophic balance (15.11) and the conserved
potential-vorticity relation (15.10), eliminate v and obtain
`h'' = (h - H) f^2 / (g H)`.  This is the algebra before inserting the
deformation radius.  It is conditional on differentiability of `deriv h` and
on `h`, `f`, `g`, `H` being nonzero at the relevant point. -/
theorem adjustment_second_order_from_geostrophic_pv
    (h v : ℝ → ℝ) (f H g : ℝ) (hf : f ≠ 0) (hg : g ≠ 0) (hH : H ≠ 0)
    (x : ℝ) (hh : h x ≠ 0) (hv_diff : DifferentiableAt ℝ (deriv h) x)
    (h11 : ∀ y, -f * v y = -g * deriv h y)
    (h10 : (f + deriv v x) / h x = f / H) :
    deriv (deriv h) x = (h x - H) * f ^ 2 / (g * H) := by
  have _ := hv_diff
  have hv_eq : v = fun y => (g / f) * deriv h y := by
    funext y
    have hy := h11 y
    field_simp [hf] at hy ⊢
    linarith
  have hdv : deriv v x = (g / f) * deriv (deriv h) x := by
    rw [hv_eq]
    simp
  have h10' : (f + deriv v x) * H = f * h x := by
    have := h10
    field_simp [hh] at this
    linarith
  rw [hdv] at h10'
  field_simp [hf, hH, hg] at h10' ⊢
  linarith
