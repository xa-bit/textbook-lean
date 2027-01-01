#!/usr/bin/env python3
"""Insert derivation records from LLM proposals for equations with no Lean fixture.

Usage: python3 scripts/gfd-derivation-insert.py <chapter> <proposals.json> [db]

This is for equations that do not (yet) have a formalization fixture. It writes
derivations / derivation_steps / assumptions and links them from the equation,
leaving formalization_status untouched (typically "extracted").
"""
import json
import re
import sqlite3
import sys
from datetime import datetime, timezone

BOOK = "book_gfd_ce60786f"
DB = "workspace/database/textbook-lean.sqlite"
NOW = datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def slug(value: str, maxlen: int) -> str:
    v = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return (v[:maxlen].rstrip("-") or "item")


def suffix_of(key: str) -> str:
    return key.split("-")[-1] if key.startswith("book_") else key.replace(".", "_").replace("-", "_")


def main() -> None:
    chapter, proposal_path = sys.argv[1], sys.argv[2]
    db_path = sys.argv[3] if len(sys.argv) > 3 else DB
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    props = json.load(open(proposal_path))["proposals"]
    eqs = {r["id"]: dict(r) for r in conn.execute(
        "SELECT * FROM equations WHERE book_id=?", (BOOK,))}
    by_num = {r["equation_number"]: r for r in eqs.values() if r.get("equation_number")}
    num_counts = {}
    for r in eqs.values():
        if r.get("equation_number"):
            num_counts[r["equation_number"]] = num_counts.get(r["equation_number"], 0) + 1
    chapter_id = f"{BOOK}-ch{int(chapter):02d}"

    inserted = skipped_has_derivation = missing = 0
    for key, p in props.items():
        if not p.get("ok"):
            continue
        target = eqs.get(key) if key.startswith("book_") else by_num.get(key)
        if target is None:
            missing += 1
            continue
        if target.get("chapter_id") != chapter_id:
            continue
        if target.get("derivation_id"):
            skipped_has_derivation += 1
            continue
        num = target.get("equation_number")
        src_nums = [s.get("equationNumber") for s in p.get("sourceEquations", [])
                    if s.get("equationNumber")]
        src_ids = [by_num[n]["id"] for n in src_nums if n in by_num]
        source_ids = [target["id"]] + [i for i in dict.fromkeys(src_ids) if i != target["id"]]

        # Duplicate equation numbers exist in the OCR-derived corpus (e.g. two
        # chapter-9 rows are both numbered 9.95b). Use the equation id for those
        # so both targets get distinct derivation ids.
        did = (f"{BOOK}-derivation-{slug(num, 24)}" if num and num_counts.get(num, 0) == 1
               else f"{BOOK}-derivation-{slug(target['id'], 64)}")
        if conn.execute("SELECT 1 FROM derivations WHERE id=?", (did,)).fetchone():
            skipped_has_derivation += 1
            continue

        sfx = suffix_of(key)

        # assumptions (textual-derivation assumptions; not Lean hypotheses)
        assumption_ids = []
        for a in p.get("assumptions", []):
            aid_key = f"{a.get('key') or 'assumption'}_{sfx}"
            aid = f"{BOOK}-assumption-{aid_key}"
            assumption_ids.append(aid)
            if conn.execute("SELECT 1 FROM assumptions WHERE id=?", (aid,)).fetchone():
                continue
            conn.execute(
                "INSERT INTO assumptions(id,book_id,chapter_id,statement,explanation,source_file,source_page,"
                "source_section,equation_number,line_start,line_end,explicit_in_source,kind,equation_ids_json,"
                "necessary_for_theorem,lean_representation,introduced_during_formalization) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (aid, BOOK, target["chapter_id"], a.get("statement", ""), a.get("explanation", ""),
                 target["source_file"], target.get("source_page"), target.get("source_section"),
                 num, target.get("line_start"), target.get("line_end"),
                 1 if a.get("explicitInSource") else 0, a.get("kind", "mathematical"),
                 json.dumps([target["id"]]), 0, None, 0),
            )
            conn.execute("INSERT OR IGNORE INTO equation_assumptions(equation_id,assumption_id) VALUES(?,?)",
                         (target["id"], aid))

        # derivation row
        conn.execute(
            "INSERT INTO derivations(id,book_id,target_equation_id,title,summary,status,source_equation_ids_json,"
            "depends_on_derivation_ids_json,step_ids_json,provenance,model,prompt_version,input_hash,"
            "unresolved_questions_json,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (did, BOOK, target["id"],
             f"Derivation of ({num})" if num else f"Derivation of unnumbered equation {target['id']}",
             p.get("summary", ""), "needs_review", json.dumps(source_ids), "[]", "[]",
             "model_generated", p.get("model"), p.get("promptVersion"), p.get("inputHash"),
             json.dumps(p.get("unresolved") or []), NOW),
        )

        # steps
        step_ids = []
        assumption_by_oldkey = {}
        for a in p.get("assumptions", []):
            assumption_by_oldkey[a.get("key")] = f"{BOOK}-assumption-{a.get('key') or 'assumption'}_{sfx}"
        for idx, s in enumerate(p.get("steps", [])):
            sid = f"{did}-step-{idx + 1:02d}"
            step_ids.append(sid)
            aids = [assumption_by_oldkey.get(k, f"{BOOK}-assumption-{k}") for k in s.get("assumptionKeys", [])]
            conn.execute(
                "INSERT INTO derivation_steps(id,derivation_id,ordinal,previous_expression,result_expression,"
                "operation,explanation,validity,assumption_ids_json,definitions_used_json,source_refs_json,"
                "lean_declaration_id,lean_helper_names_json,provenance,verification_status) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (sid, did, idx, s.get("previousExpression", ""), s.get("resultExpression", ""),
                 s.get("operation", ""), s.get("explanation", ""),
                 "LLM-reconstructed from the source text; not a Lean-checked proof step.",
                 json.dumps(aids), "[]", json.dumps(src_nums), None, "[]", "inferred", "not_started"),
            )
        conn.execute("UPDATE derivations SET step_ids_json=? WHERE id=?", (json.dumps(step_ids), did))
        conn.execute("UPDATE equations SET derivation_id=? WHERE id=?", (did, target["id"]))

        # related links from each source back to the target (mirrors updateEquationLinks)
        for sid in src_ids:
            row = conn.execute("SELECT related_equation_ids_json FROM equations WHERE id=?", (sid,)).fetchone()
            rel = json.loads(row[0] or "[]") if row else []
            if target["id"] not in rel:
                rel.append(target["id"])
            conn.execute("UPDATE equations SET related_equation_ids_json=? WHERE id=?", (json.dumps(rel), sid))

        # assumption link column on the equation
        row = conn.execute("SELECT assumption_ids_json FROM equations WHERE id=?", (target["id"],)).fetchone()
        olda = json.loads(row[0] or "[]")
        merged = list(dict.fromkeys(olda + assumption_ids))
        conn.execute("UPDATE equations SET assumption_ids_json=? WHERE id=?", (json.dumps(merged), target["id"]))
        inserted += 1

    conn.commit()
    print(f"inserted derivation-only records: {inserted}; skipped(has derivation): {skipped_has_derivation}; missing targets: {missing}")
    conn.close()


if __name__ == "__main__":
    main()
