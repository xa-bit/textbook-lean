#!/usr/bin/env python3
"""Merge LLM derivation proposals into the GFD formalization fixtures.

Usage: python3 scripts/gfd-derivation-apply.py <chapter> <proposals.json|->

For every proposal key (equationNumber for numbered equations, equationId for
unnumbered ones) this appends the proposed source equation numbers, appends the
proposed assumptions under suffixed keys (the old assumption records, which may
carry leanRepresentation mappings, are kept), and replaces the placeholder
derivation steps with the proposed step chain.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FIUNITS = [ROOT / "examples/gfd-combined-all-formalizations.json",
           ROOT / "examples/gfd-progressive-formalizations.json"]


def suffix_of(key: str) -> str:
    if key.startswith("book_"):
        return key.split("-")[-1]
    return key.replace(".", "_").replace("-", "_")


def apply(chapter: str, proposals: dict) -> None:
    for path in FIUNITS:
        data = json.loads(path.read_text())
        hit = 0
        for fx in data.get("formalizations", []):
            key = fx.get("equationNumber") or fx.get("equationId")
            p = proposals.get(key)
            if not p or not p.get("ok"):
                continue
            if chapter == "1" and fx.get("equationNumber") and not fx["equationNumber"].startswith("1."):
                continue
            hit += 1

            # 1. source equations (ordered, unique; keep existing and add proposed)
            nums = [s.get("equationNumber") for s in p.get("sourceEquations", []) if s.get("equationNumber")]
            src = list(dict.fromkeys([*fx.get("sourceEquationNumbers", []), *nums]))
            if fx.get("equationNumber") and fx["equationNumber"] not in src:
                src.append(fx["equationNumber"])
            fx["sourceEquationNumbers"] = src

            # 2. assumptions: keep old (they may carry leanRepresentation), append LLM ones
            old = fx.setdefault("assumptions", [])
            existing_keys = {a.get("key") for a in old}
            sfx = suffix_of(key)
            remap = {}
            for a in p.get("assumptions", []):
                old_key = a.get("key") or "assumption"
                nk = f"{old_key}_{sfx}"
                n = 2
                while nk in existing_keys:
                    nk = f"{old_key}_{sfx}_{n}"
                    n += 1
                existing_keys.add(nk)
                remap[old_key] = nk
                old.append({
                    "key": nk,
                    "statement": a.get("statement", ""),
                    "explanation": a.get("explanation", ""),
                    "explicitInSource": bool(a.get("explicitInSource", False)),
                    "kind": a.get("kind", "mathematical"),
                    "necessaryForTheorem": True,
                    "leanRepresentation": None,
                    "introducedDuringFormalization": not bool(a.get("explicitInSource", False)),
                    "sourceEquationNumber": fx.get("equationNumber"),
                    "equations": [n for n in [fx.get("equationNumber"), *nums] if n],
                })

            # 3. derivation steps from the LLM reconstruction
            der = fx.setdefault("derivation", {})
            steps = []
            for s in p.get("steps", []):
                steps.append({
                    "previousExpression": s.get("previousExpression", ""),
                    "resultExpression": s.get("resultExpression", ""),
                    "operation": s.get("operation", ""),
                    "explanation": s.get("explanation", ""),
                    "validity": "LLM-reconstructed from the source text; not a Lean-checked proof step.",
                    "assumptionKeys": [remap.get(k, k) for k in s.get("assumptionKeys", [])],
                    "definitionsUsed": [],
                    "sourceRefs": list(nums),
                    "leanHelperNames": [],
                    "provenance": "inferred",
                    "verificationStatus": "not_started",
                })
            if steps:
                der["steps"] = steps
            if p.get("summary"):
                der["summary"] = p["summary"]
            der["unresolvedQuestions"] = p.get("unresolved") or []
            der["unresolved"] = bool(der["unresolvedQuestions"])

        path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")
        print(f"applied {hit} proposals to {path.name}")


def main() -> None:
    chapter = sys.argv[1]
    pp = sys.argv[2]
    proposals = json.loads(Path(pp).read_text())["proposals"]
    if chapter != "1":
        # Fixture files mix all chapters. The only unambiguous selector is the
        # caller-provided proposal file: refuse to apply when it is from another
        # chapter than the one that was asked for.
        raise SystemExit("this helper currently applies only chapter-1 records")
    apply(chapter, proposals)


if __name__ == "__main__":
    main()
