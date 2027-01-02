import { normalizeTag, sha256, truncate } from "./ids.js";

export interface ParsedChapter {
  number: string;
  title: string;
  ordinal: number;
  lineStart: number;
}

export interface ParsedSection {
  number: string;
  title: string;
  chapterNumber: string;
  lineStart: number;
  lineEnd: number;
}

export interface ParsedStructure {
  bodyStartLine: number;
  chapters: ParsedChapter[];
  sections: ParsedSection[];
  /** True for course-notes sources whose equation tags restart at 1 in each chapter. */
  chapterLocalEquationNumbers?: boolean;
}

export interface SourceBlock {
  kind: "paragraph" | "equation" | "heading" | "other" | "figure_caption";
  lineStart: number;
  lineEnd: number;
  text: string;
  page: number | null;
}

export interface RawEquationSegment {
  equationNumber: string | null;
  latex: string;
  labelStyle: "tag" | "inline_label" | "none";
}

export function parseBookStructure(content: string): ParsedStructure {
  const lines = content.split(/\r?\n/);
  let bodyStart = lines.findIndex((line) => /^#{1,2}\s+Chapter\s+\d+\b/.test(line));
  if (bodyStart < 0) bodyStart = 0;

  const chapters: ParsedChapter[] = [];
  const sections: ParsedSection[] = [];
  let chapter: ParsedChapter | null = null;
  let section: ParsedSection | null = null;
  let chapterNeedsTitle = false;

  const closeSection = (lineIndex: number) => {
    if (section) {
      section.lineEnd = lineIndex;
      section = null;
    }
  };

  for (let i = bodyStart; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (parsePageMarker(trimmed) !== null) continue;

    const chapterMatch = /^#{1,2}\s+Chapter\s+(\d+)\b[:\-—]?\s*(.*)$/.exec(trimmed);
    if (chapterMatch) {
      closeSection(i);
      const number = chapterMatch[1]!;
      const rest = (chapterMatch[2] ?? "").trim();
      chapter = {
        number,
        title: rest,
        ordinal: Number.parseInt(number, 10) - 1,
        lineStart: i + 1,
      };
      chapterNeedsTitle = rest.length === 0;
      chapters.push(chapter);
      chapterNeedsTitle = rest.length === 0;
      continue;
    }

    if (/^#\s+/.test(trimmed)) {
      const title = trimmed.replace(/^#\s+/, "").trim();
      if (chapter && chapterNeedsTitle) {
        chapter.title = title;
        chapterNeedsTitle = false;
      }
      closeSection(i);
      continue;
    }

    const sectionMatch = /^##\s+(\d+)\.(\d+)(?:\.(\d+))?\s+(.*)$/.exec(trimmed);
    if (sectionMatch) {
      if (sectionMatch[3]) {
        // A numbered subsection is part of its parent section. It is retained in
        // the text but does not end the parent's line range.
        continue;
      }
      closeSection(i);
      if (!chapter) continue;
      section = {
        number: `${sectionMatch[1]}.${sectionMatch[2]}`,
        title: (sectionMatch[4] ?? "").trim(),
        chapterNumber: chapter.number,
        lineStart: i + 1,
        lineEnd: lines.length,
      };
      sections.push(section);
      continue;
    }

    if (/^##\s+/.test(trimmed)) {
      // Unnumbered back-matter headings (e.g. "Analytical Problems") end the
      // currently selected section but are not part of a numbered section.
      closeSection(i);
      continue;
    }

    if (/^#\s+/.test(trimmed)) {
      closeSection(i);
    }
  }
  closeSection(lines.length);

  const seen = new Map<string, number>();
  for (const item of sections) {
    const key = `${item.chapterNumber}:${item.number}:${item.lineStart}`;
    seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  if (chapters.length === 0) {
    const h1Count = lines.filter((line) => /^#\s+\S/.test(line.trim())).length;
    if (h1Count <= 1) {
      const flattened = parseFlattenedCourseNotesStructure(lines);
      if (flattened) return flattened;
    }
    const courseNotes = parseCourseNotesStructure(lines);
    if (courseNotes) return courseNotes;
  }
  return {
    bodyStartLine: bodyStart + 1,
    chapters,
    sections,
  };
}

/**
 * Parse md-clean-processed course notes. md-clean promotes the document title
 * to H1 but flattens both the original chapter headings and the top-level
 * numbered sections to H2 (with deeper subsections at H3/H4). For such a
 * flattened source an unnumbered H2 is recognized as a chapter heading when
 * the very next H2 is the chapter's `## 1 Title` section; numbered H2 headings
 * become `chapter.N` sections. This keeps document line numbers intact.
 */
function parseFlattenedCourseNotesStructure(lines: string[]): ParsedStructure | null {
  const h2: number[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (/^##\s+\S/.test(lines[i]!.trim())) h2.push(i);
  }
  if (h2.length === 0) return null;

  const chapterStarts: number[] = [];
  for (let j = 0; j < h2.length; j += 1) {
    const trimmed = lines[h2[j]!]!.trim();
    if (/^##\s+\d+(?:\.\d+)*\s+/.test(trimmed)) continue;
    const next = j + 1 < h2.length ? lines[h2[j + 1]!]!.trim() : "";
    if (/^##\s+1\s+\S/.test(next)) chapterStarts.push(j);
  }
  if (chapterStarts.length === 0) return null;

  const chapters: ParsedChapter[] = [];
  const sections: ParsedSection[] = [];

  for (let c = 0; c < chapterStarts.length; c += 1) {
    const h2Start = chapterStarts[c]!;
    const startLine = h2[h2Start]!;
    const endLine = c + 1 < chapterStarts.length
      ? h2[chapterStarts[c + 1]!]!
      : lines.length;
    const chapterNumber = String(c + 1);
    const title = lines[startLine]!.trim().replace(/^##\s+/, "").trim();
    chapters.push({
      number: chapterNumber,
      title,
      ordinal: c,
      lineStart: startLine + 1,
    });

    let section: ParsedSection | null = null;
    for (let j = h2Start + 1; j < h2.length && h2[j]! < endLine; j += 1) {
      const i = h2[j]!;
      const trimmed = lines[i]!.trim();
      const topLevel = /^##\s+(\d+)\s+(.*)$/.exec(trimmed);
      if (topLevel) {
        if (section) section.lineEnd = i;
        section = {
          number: `${chapterNumber}.${topLevel[1]}`,
          title: (topLevel[2] ?? "").trim(),
          chapterNumber,
          lineStart: i + 1,
          lineEnd: lines.length,
        };
        sections.push(section);
        continue;
      }
      // A dotted H2 is a legacy subsection; deeper headings are H3/H4 under
      // md-clean and are not in this list. Neither ends the current section.
      if (/^##\s+\d+\.\d+/.test(trimmed)) continue;
      if (section) {
        section.lineEnd = i;
        section = null;
      }
    }
    if (section) section.lineEnd = endLine;
  }

  return {
    bodyStartLine: chapters[0]!.lineStart,
    chapters,
    sections,
    chapterLocalEquationNumbers: true,
  };
}

/**
 * Parse course-notes Markdown in which chapter headings are bare `# Title`
 * headings and top-level sections are `## 1 Title` (the chapter number is
 * implied by the surrounding chapter). This pattern occurs in lecture-note
 * sources such as Atmospheric and Oceanic Turbulence; it deliberately does
 * not fabricate chapters for front-matter H1 headings that contain no
 * numbered sections.
 *
 * Nested `## 2.1 Subsection` headings remain inside their parent section.
 * Unnumbered `## Appendix` / `## References` headings end the current
 * numbered section, matching the treatment of back matter in the standard
 * `Chapter N` / `## N.M` format.
 */
function parseCourseNotesStructure(lines: string[]): ParsedStructure | null {
  const chapterHeadingIndexes: number[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (/^#\s+\S/.test(lines[i]!.trim())) chapterHeadingIndexes.push(i);
  }
  if (chapterHeadingIndexes.length === 0) return null;

  const chapters: ParsedChapter[] = [];
  const sections: ParsedSection[] = [];
  let ordinal = 0;

  for (let h = 0; h < chapterHeadingIndexes.length; h += 1) {
    const start = chapterHeadingIndexes[h]!;
    const end = h + 1 < chapterHeadingIndexes.length
      ? chapterHeadingIndexes[h + 1]!
      : lines.length;
    const hasNumberedSection = lines
      .slice(start + 1, end)
      .some((line) => /^##\s+\d+\s+\S/.test(line.trim()));
    if (!hasNumberedSection) continue;

    ordinal += 1;
    const chapterNumber = String(ordinal);
    const title = lines[start]!.trim().replace(/^#\s+/, "").trim();
    chapters.push({ number: chapterNumber, title, ordinal: ordinal - 1, lineStart: start + 1 });

    let section: ParsedSection | null = null;
    for (let i = start + 1; i < end; i += 1) {
      const trimmed = lines[i]!.trim();
      if (!trimmed) continue;

      const topLevel = /^##\s+(\d+)\s+(.*)$/.exec(trimmed);
      if (topLevel) {
        if (section) section.lineEnd = i;
        section = {
          number: `${chapterNumber}.${topLevel[1]}`,
          title: (topLevel[2] ?? "").trim(),
          chapterNumber,
          lineStart: i + 1,
          lineEnd: lines.length,
        };
        sections.push(section);
        continue;
      }

      // Numbered subsections stay inside the enclosing top-level section.
      if (/^##\s+\d+\.\d+/.test(trimmed)) continue;

      if (/^##\s+/.test(trimmed)) {
        if (section) {
          section.lineEnd = i;
          section = null;
        }
      }
    }
    if (section) section.lineEnd = end;
  }

  if (chapters.length === 0) return null;
  return {
    bodyStartLine: chapters[0]!.lineStart,
    chapters,
    sections,
    chapterLocalEquationNumbers: true,
  };
}

function isImageOrBinaryLine(line: string): boolean {
  const trimmed = line.trim();
  return (
    trimmed.startsWith("![") ||
    trimmed.includes("data:image/") ||
    trimmed.length > 20_000
  );
}

export function parseSectionBlocks(
  lines: string[],
  lineStart: number,
  lineEnd: number,
): SourceBlock[] {
  const blocks: SourceBlock[] = [];
  let paragraph: { start: number; parts: string[] } | null = null;
  let currentPage: number | null = null;
  let i = lineStart - 1;
  const last = Math.min(lineEnd, lines.length) - 1;

  const flush = () => {
    if (paragraph && paragraph.parts.length > 0) {
      const text = paragraph.parts.join("\n").replace(/[ \t]+/g, " ").trim();
      if (text) {
        blocks.push({
          kind: /^Figure\s+\d/.test(text) ? "figure_caption" : "paragraph",
          lineStart: paragraph.start + 1,
          lineEnd: paragraph.start + paragraph.parts.length,
          text,
          page: currentPage,
        });
      }
    }
    paragraph = null;
  };

  while (i <= last) {
    const line = lines[i] ?? "";
    const trimmed = line.trim();
    const pageMarker = parsePageMarker(trimmed);
    if (pageMarker !== null) {
      flush();
      currentPage = pageMarker;
      i += 1;
      continue;
    }
    if (!trimmed) {
      flush();
      i += 1;
      continue;
    }

    if (trimmed.startsWith("<details>") || trimmed.startsWith("<details ")) {
      flush();
      const start = i;
      while (i <= last && !(lines[i] ?? "").includes("</details>")) i += 1;
      blocks.push({ kind: "other", lineStart: start + 1, lineEnd: i + 1, text: "", page: currentPage });
      i += 1;
      continue;
    }

    if (trimmed.startsWith("$$")) {
      flush();
      const start = i;
      const singleLine = trimmed.length > 4 && trimmed.endsWith("$$");
      let content: string;
      if (singleLine) {
        content = trimmed.slice(2, -2).trim();
        i += 1;
      } else {
        content = trimmed.slice(2);
        i += 1;
        while (i <= last) {
          const inner = lines[i] ?? "";
          if (inner.trim() === "$$") {
            i += 1;
            break;
          }
          content += `\n${inner}`;
          i += 1;
        }
      }
      blocks.push({
        kind: "equation",
        lineStart: start + 1,
        lineEnd: i,
        text: content.trim(),
        page: currentPage,
      });
      continue;
    }

    if (/^#{1,6}\s+/.test(trimmed)) {
      flush();
      blocks.push({ kind: "heading", lineStart: i + 1, lineEnd: i + 1, text: trimmed, page: currentPage });
      i += 1;
      continue;
    }

    if (isImageOrBinaryLine(line)) {
      flush();
      i += 1;
      continue;
    }

    if (trimmed.startsWith("<") && trimmed.endsWith(">") && !trimmed.includes(" ")) {
      // Standalone HTML container tags carry no mathematical content.
      flush();
      i += 1;
      continue;
    }

    if (!paragraph) paragraph = { start: i, parts: [] };
    paragraph.parts.push(trimmed);
    i += 1;
  }
  flush();
  return blocks;
}

export const PAGE_MARKER_PREFIX = "<!-- textbook-lean:page:";

export function parsePageMarker(trimmedLine: string): number | null {
  if (!trimmedLine.startsWith(PAGE_MARKER_PREFIX) || !trimmedLine.endsWith("-->")) return null;
  const raw = trimmedLine.slice(PAGE_MARKER_PREFIX.length, -3).trim();
  const page = Number.parseInt(raw, 10);
  return Number.isFinite(page) && page > 0 ? page : null;
}

function cleanSegment(segment: string): string {
  return segment
    .replace(/\\label\s*\{[^{}]*\}/g, "")
    .replace(/^\s*(?:\\quad|\\qquad|\\[,;:!]|\s|,|;|\\\\)+/, "")
    .replace(/(?:\\quad|\\qquad|\\[,;:!]|\s|,|;|\\\\)+\s*$/, "")
    .replace(/\\(?:displaystyle|textstyle)\b/g, "")
    .trim();
}

const INLINE_LABEL = /\(\s*(\d+)\s*\.\s*(\d+)\s*(?:\\mathrm\s*\{([A-Za-z]+)\}|([A-Za-z]))?\s*\)/g;

const ENVIRONMENT_TOKEN = /\\(begin|end)\s*\{([^{}]+)\}(?:\s*\[[^\]]*\])?(?:\s*\{[^{}]*\})?/g;

function environmentName(opener: string): string {
  const name = /^\\begin\s*\{([^{}]+)\}/.exec(opener)?.[1];
  return name ?? "";
}

function environmentStackAt(text: string): string[] {
  const stack: string[] = [];
  for (const match of text.matchAll(ENVIRONMENT_TOKEN)) {
    if (match[1] === "begin") {
      stack.push(match[0]);
      continue;
    }
    const name = match[2];
    for (let i = stack.length - 1; i >= 0; i -= 1) {
      if (environmentName(stack[i] ?? "") === name) {
        stack.splice(i);
        break;
      }
    }
  }
  return stack;
}

/**
 * A label can occur inside an environment such as `array`. Cutting at the label
 * would otherwise lose the environment's `\end{...}` (or, for the following
 * inside-label segment, its `\begin{...}`). Close/reopen environments so each
 * extracted formula is self-contained and valid KaTeX.
 */
function balancedSegment(block: string, start: number, end: number): string {
  const body = cleanSegment(block.slice(start, end));
  if (!body) return "";
  const before = environmentStackAt(block.slice(0, start));
  const after = environmentStackAt(block.slice(0, end));
  const prefix = before.join("");
  const suffix = [...after]
    .reverse()
    .map((opener) => `\\end{${environmentName(opener)}}`)
    .join("");
  return `${prefix}${body}${suffix}`;
}

/**
 * Splits a display-math block into individual numbered equations. It supports
 * both LaTeX \tag{...} and the inline `(2. 1 \mathrm{a})` labels produced by
 * the OCR/Markdown pipeline used by the sample book.
 */
export function splitEquationBlock(block: string): RawEquationSegment[] {
  const tagMatches = [...block.matchAll(/\\tag\s*\{([^{}]+)\}/g)];
  if (tagMatches.length > 0) {
    const segments: RawEquationSegment[] = [];
    let cursor = 0;
    for (const match of tagMatches) {
      const index = match.index ?? 0;
      const latex = balancedSegment(block, cursor, index);
      if (latex) {
        segments.push({
          equationNumber: normalizeEquationNumber(match[1] ?? ""),
          latex,
          labelStyle: "tag",
        });
      }
      cursor = index + match[0].length;
    }
    const tail = balancedSegment(block, cursor, block.length);
    if (tail && !/^[.,;]+$/.test(tail)) {
      segments.push({ equationNumber: null, latex: tail, labelStyle: "none" });
    }
    if (segments.length > 0) return segments;
  }

  const inlineMatches = [...block.matchAll(INLINE_LABEL)];
  if (inlineMatches.length > 0) {
    const segments: RawEquationSegment[] = [];
    let cursor = 0;
    for (const match of inlineMatches) {
      const index = match.index ?? 0;
      const latex = balancedSegment(block, cursor, index);
      const n = match[1]!;
      const m = match[2]!;
      const letter = match[3] ?? match[4] ?? "";
      if (latex) {
        segments.push({
          equationNumber: normalizeEquationNumber(`${n}.${m}${letter}`),
          latex,
          labelStyle: "inline_label",
        });
      }
      cursor = index + match[0].length;
    }
    const tail = balancedSegment(block, cursor, block.length);
    if (tail && !/^[.,;]+$/.test(tail)) {
      segments.push({ equationNumber: null, latex: tail, labelStyle: "none" });
    }
    if (segments.length > 0) return segments;
  }

  const unnumbered: RawEquationSegment[] = [
    { equationNumber: null, latex: cleanSegment(block), labelStyle: "none" },
  ];
  return unnumbered.filter((segment) => segment.latex.length > 0);
}

export function normalizeEquationNumber(raw: string): string | null {
  const cleaned = normalizeTag(raw);
  if (!cleaned) return null;
  return cleaned;
}

/**
 * `align`/`array` blocks can leave a segment that contains only an environment
 * delimiter. Such a segment is a formatting artifact, not a mathematical
 * expression, and must not enter the equation catalog as a fake formula.
 */
export function isStructuralFragment(latex: string): boolean {
  const stripped = latex
    .replace(/\\(?:begin|end)\s*\{[^{}]*\}(?:\s*\{[^{}]*\})?/g, "")
    .replace(/\\(?:label|nonumber|notag)\b(?:\s*\{[^{}]*\})?/g, "")
    .replace(/\\(?:left|right)\s*[.[\]()]/g, "")
    .replace(/\\\\/g, "")
    .replace(/\\[,;:!]/g, "")
    .replace(/\\(?:qquad|quad)\b/g, "")
    .replace(/[\s{}&.,;:]/g, "");
  return stripped.length === 0;
}

export function normalizeLatexExpression(latex: string): string {
  return cleanSegment(latex)
    .replace(/\\tag\s*\{[^{}]+\}/g, "")
    .replace(/\((\d+\s*\.\s*\d+(?:\\mathrm\{[A-Za-z]+\}|[A-Za-z])?)\)/g, "")
    .replace(/\\(?:label|nonumber|notag)\b/g, "")
    .replace(/\\left|\\right|\\displaystyle/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const GREEK = [
  "alpha",
  "beta",
  "gamma",
  "delta",
  "epsilon",
  "varepsilon",
  "zeta",
  "eta",
  "theta",
  "vartheta",
  "iota",
  "kappa",
  "lambda",
  "mu",
  "nu",
  "xi",
  "pi",
  "rho",
  "sigma",
  "tau",
  "upsilon",
  "phi",
  "varphi",
  "chi",
  "psi",
  "omega",
  "Gamma",
  "Delta",
  "Theta",
  "Lambda",
  "Xi",
  "Pi",
  "Sigma",
  "Upsilon",
  "Phi",
  "Psi",
  "Omega",
];

export function extractVariableTokens(latex: string): string[] {
  const tokens = new Set<string>();
  for (const name of GREEK) {
    if (new RegExp(`\\\\${name}\\b`).test(latex)) tokens.add(name);
  }
  const stripped = latex
    .replace(/\\(?:begin|end)\s*\{[^{}]*\}/g, " ")
    .replace(/\\(?:frac|dfrac|tfrac|sqrt|mathbf|boldsymbol|vec|hat|bar|tilde|mathrm|text|operatorname|tag)\s*/g, " ")
    .replace(/\\(?:partial|nabla|times|cdot|sin|cos|tan|exp|log|ln|lim|sum|int)\b/g, " ")
    .replace(/\\[A-Za-z]+/g, " ")
    .replace(/[^A-Za-z]/g, " ");
  for (const token of stripped.split(/\s+/)) {
    if (token.length === 1 && !/[A-Z]/.test(token) && !["e", "d"].includes(token)) {
      tokens.add(token);
    } else if (token.length > 1 && /^[A-Za-z]+$/.test(token) && token === token.toLowerCase()) {
      // Multi-letter identifiers are intentionally not auto-split into symbols;
      // mathematical words like "cos" have already been removed above.
      tokens.add(token);
    }
  }
  return [...tokens].sort((a, b) => a.localeCompare(b));
}

export function extractUnits(text: string): string[] {
  const units = new Set<string>();
  for (const match of text.matchAll(/\\mathrm\s*\{([^{}]*(?:kg|m\/|m\^|s\^|K|psu|Pa|N\/)[^{}]*)\}/g)) {
    units.add(match[1]!.replace(/\s+/g, " ").trim());
  }
  for (const label of ["kg/m³", "kg/m^3", "m/s", "K", "psu", "Pa"]) {
    if (text.includes(label)) units.add(label);
  }
  return [...units];
}

export function extractedSurroundingText(
  blocks: SourceBlock[],
  equationIndex: number,
): string {
  const isContextBlock = (block: SourceBlock | undefined) =>
    block?.kind === "paragraph" || block?.kind === "figure_caption" || block?.kind === "equation";

  // Equation runs are interrupted by headings and non-text containers. Stay
  // within the contiguous run so a context preview does not jump across
  // figures or unrelated section material.
  let runStart = equationIndex;
  while (runStart > 0 && isContextBlock(blocks[runStart - 1])) runStart -= 1;
  let runEnd = equationIndex;
  while (runEnd + 1 < blocks.length && isContextBlock(blocks[runEnd + 1])) runEnd += 1;

  let from = equationIndex;
  for (let i = equationIndex - 1; i >= runStart; i -= 1) {
    if (blocks[i]?.kind === "paragraph" || blocks[i]?.kind === "figure_caption") {
      from = i;
      break;
    }
  }

  let nextParagraph = -1;
  for (let i = equationIndex + 1; i <= runEnd; i += 1) {
    if (blocks[i]?.kind === "paragraph") {
      nextParagraph = i;
      break;
    }
  }

  // Include any consecutive equations after the target, but stop at the next
  // prose paragraph. If that paragraph leads into another equation block,
  // include that equation and its following paragraph as well; otherwise the
  // excerpt ends mid-thought ("the solution is ...") without showing it.
  let to = nextParagraph >= 0 ? nextParagraph : runEnd;
  if (nextParagraph >= 0 && nextParagraph + 1 <= runEnd && blocks[nextParagraph + 1]?.kind === "equation") {
    let i = nextParagraph + 1;
    while (i <= runEnd && blocks[i]?.kind === "equation") i += 1;
    if (i <= runEnd && (blocks[i]?.kind === "paragraph" || blocks[i]?.kind === "figure_caption")) {
      to = i;
    }
  }

  const rendered = blocks.slice(from, to + 1).flatMap((block) => {
    if (block.kind === "equation") return [`$$\n${block.text}\n$$`];
    if (block.kind === "paragraph" || block.kind === "figure_caption") return [block.text];
    return [];
  });
  return truncate(rendered.join("\n\n"));
}

export function sectionPassageId(bookId: string, sectionId: string, lineStart: number, text: string): string {
  return `${bookId}-${sectionId}-p${lineStart}-${sha256(text).slice(0, 6)}`;
}
