import { parseSectionBlocks } from "./source.js";

/**
 * A deliberately narrow first pass at source-derived derivation chains.
 *
 * Only explicit equation citations in the paragraph immediately preceding an
 * equation run are extracted. An unchecked citation is not proof of a
 * derivation step; callers must persist these as candidates or findings, not
 * as verified derivations.
 */
export const EXPLICIT_REFERENCE_METHOD = "explicit_reference_in_preceding_paragraph" as const;

export interface ChainExtractionSection {
  number: string;
  lineStart: number;
  lineEnd: number;
}

export interface ChainExtractionEquation {
  id: string;
  equationNumber: string | null;
  lineStart: number;
}

export interface ExtractedChainCandidate {
  targetEquationId: string;
  sourceEquationId: string;
  method: typeof EXPLICIT_REFERENCE_METHOD;
  /** The exact parenthesized citation, e.g. "(2.2)". */
  referenceText: string;
  /** The complete preceding paragraph, retained as the source evidence. */
  evidenceText: string;
  evidenceLineStart: number;
  evidenceLineEnd: number;
}

const EXPLICIT_REFERENCE =
  /\(\s*(\d+)\s*\.\s*(\d+)\s*(?:\\mathrm\s*\{\s*([A-Za-z]+)\s*\}|([A-Za-z]))?\s*\)/g;

/**
 * Resolve "(2.2)" to every 2.2x equation currently in the catalogue. A bare
 * citation is a family reference; an explicit letter selects one member.
 * Labels are compared with a base boundary so 2.2 cannot accidentally match
 * 2.20.
 */
export function resolveExplicitReference(
  chapter: string,
  equation: string,
  letter: string | null,
  equations: ChainExtractionEquation[],
): ChainExtractionEquation[] {
  const base = `${chapter}.${equation}`;
  return equations.filter((candidate) => {
    const label = candidate.equationNumber?.trim().toLowerCase();
    if (!label) return false;

    if (letter) return label === `${base}${letter.toLowerCase()}`;
    if (label === base) return true;
    if (!label.startsWith(base)) return false;
    return /^[a-z]+$/.test(label.slice(base.length));
  });
}

export function extractExplicitReferenceCandidates(
  lines: string[],
  sections: ChainExtractionSection[],
  equations: ChainExtractionEquation[],
): ExtractedChainCandidate[] {
  const equationsByLine = new Map<number, ChainExtractionEquation[]>();
  for (const equation of equations) {
    const bucket = equationsByLine.get(equation.lineStart) ?? [];
    bucket.push(equation);
    equationsByLine.set(equation.lineStart, bucket);
  }

  const out: ExtractedChainCandidate[] = [];
  const seen = new Set<string>();

  for (const section of sections) {
    const blocks = parseSectionBlocks(lines, section.lineStart, section.lineEnd);

    for (let index = 0; index < blocks.length; index += 1) {
      const paragraph = blocks[index]!;
      if (paragraph.kind !== "paragraph") continue;

      // A paragraph may introduce several consecutive display equations. They
      // share the same citation evidence, so extract to the whole equation run.
      let next = index + 1;
      while (next < blocks.length && blocks[next]!.kind === "equation") next += 1;
      const targetBlocks = blocks.slice(index + 1, next);
      if (targetBlocks.length === 0) continue;

      const targets = targetBlocks.flatMap((block) => equationsByLine.get(block.lineStart) ?? []);
      if (targets.length === 0) continue;

      for (const match of paragraph.text.matchAll(EXPLICIT_REFERENCE)) {
        const chapter = match[1]!;
        const number = match[2]!;
        const letter = match[3] ?? match[4] ?? null;
        const sources = resolveExplicitReference(chapter, number, letter, equations);
        if (sources.length === 0) continue;

        const referenceText = match[0].replace(/\s+/g, " ").trim();
        for (const target of targets) {
          for (const source of sources) {
            // A derivation candidate only points backwards in the source.
            if (source.id === target.id || source.lineStart >= target.lineStart) continue;
            const key = `${target.id}|${source.id}|${paragraph.lineStart}|${paragraph.lineEnd}`;
            if (seen.has(key)) continue;
            seen.add(key);
            out.push({
              targetEquationId: target.id,
              sourceEquationId: source.id,
              method: EXPLICIT_REFERENCE_METHOD,
              referenceText,
              evidenceText: paragraph.text,
              evidenceLineStart: paragraph.lineStart,
              evidenceLineEnd: paragraph.lineEnd,
            });
          }
        }
      }
    }
  }

  out.sort((a, b) => (
    a.evidenceLineStart - b.evidenceLineStart
    || a.targetEquationId.localeCompare(b.targetEquationId)
    || a.sourceEquationId.localeCompare(b.sourceEquationId)
    || a.referenceText.localeCompare(b.referenceText)
  ));
  return out;
}
