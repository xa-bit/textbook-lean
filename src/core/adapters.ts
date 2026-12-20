/**
 * Line-count-preserving adapters for LaTeX and plain-text sources.
 *
 * Source line numbers must remain traceable, so every conversion below replaces
 * content in place without inserting or removing lines. The original source
 * file is preserved separately; these adapters only produce the processing view.
 */

function stripLatexCommands(value: string): string {
  return value
    .replace(/\\[A-Za-z]+\s*/g, " ")
    .replace(/[{}]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function firstArgument(line: string, command: string): string | null {
  const match = new RegExp(`\\\\${command}\\*?\\s*\\{([^{}]*)\\}`).exec(line);
  return match ? stripLatexCommands(match[1]!) : null;
}

export function adaptLatexSource(text: string): string {
  const lines = text.split(/\r?\n/);
  let chapter = 0;
  let section = 0;
  let inDocument = true;
  const displayBegin = /^\\begin\{(equation\*?|align\*?|alignat\*?|gather\*?|multline\*?|eqnarray\*?|displaymath|flalign\*?)\}$/;
  const displayEnd = /^\\end\{(equation\*?|align\*?|alignat\*?|gather\*?|multline\*?|eqnarray\*?|displaymath|flalign\*?)\}$/;
  return lines.map((line) => {
    const trimmed = line.trim();
    if (/^\\begin\{document\}/.test(trimmed)) {
      inDocument = true;
      return "";
    }
    if (/^\\end\{document\}/.test(trimmed)) return "";
    if (!inDocument) return "";
    if (trimmed.startsWith("\\chapter")) {
      const starred = /^\\chapter\*/.test(trimmed);
      const title = firstArgument(trimmed, "chapter");
      if (starred) return title ? `# ${title}` : "";
      chapter += 1;
      section = 0;
      return title ? `# Chapter ${chapter} — ${title}` : `# Chapter ${chapter}`;
    }
    if (trimmed.startsWith("\\section")) {
      const starred = /^\\section\*/.test(trimmed);
      const title = firstArgument(trimmed, "section");
      if (starred) return title ? `## ${title}` : "";
      if (chapter === 0) chapter = 1;
      section += 1;
      return title ? `## ${chapter}.${section} ${title}` : `## ${chapter}.${section}`;
    }
    if (trimmed === "\\[" || trimmed === "\\]") return "$$";
    if (displayBegin.test(trimmed) || displayEnd.test(trimmed)) return "$$";
    if (trimmed === "$$") return "$$";
    return line;
  }).join("\n");
}

function looksLikeFormulaLine(trimmed: string): boolean {
  if (trimmed.length < 5 || trimmed.length > 220) return false;
  if (/^\s*(?:Figure|Table|Chapter|Section|where\b|and\b|the\b|with\b|for\b|that\b|which\b)/i.test(trimmed)) {
    return false;
  }
  if (!/[=<>≈≤≥]/.test(trimmed)) return false;
  if (/[.!?]$/.test(trimmed)) return false;
  return /[A-Za-z0-9\u0370-\u03ff]\s*[=<>≈≤≥]|[=<>≈≤≥]\s*[A-Za-z0-9\u0370-\u03ff(]/.test(trimmed);
}

export function adaptPlainTextSource(text: string): string {
  const lines = text.split(/\r?\n/);
  let expectTitle = false;
  return lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed) {
      if (expectTitle) expectTitle = false;
      return line;
    }
    if (expectTitle) {
      expectTitle = false;
      const isLikelyTitle = trimmed.length <= 140 &&
        !/[=<>≈≤≥]/.test(trimmed) &&
        !/^\d+\.\d+/.test(trimmed) &&
        !/[.!?]$/.test(trimmed);
      if (isLikelyTitle) return `# ${trimmed}`;
    }
    const chapter = /^(?:CHAPTER|Chapter)\s+(\d+)\b[:\-—]?\s*(.*)$/.exec(trimmed);
    if (chapter) {
      if (!chapter[2]) expectTitle = true;
      return `# Chapter ${chapter[1]}${chapter[2] ? ` — ${chapter[2]}` : ""}`;
    }
    const section = /^(\d+\.\d+(?:\.\d+)?)\s+([A-Z][^\n]{1,160})$/.exec(trimmed);
    if (section) return `## ${section[1]} ${section[2]}`;
    if (trimmed.startsWith("$$")) return line;
    if (looksLikeFormulaLine(trimmed)) {
      // We preserve the raw text exactly and wrap it as a display block. No
      // notation is invented; extraction confidence is deliberately low.
      return `$$${trimmed}$$`;
    }
    return line;
  }).join("\n");
}

export function deriveSourceTitle(format: string, text: string, sourcePath: string, requested?: string): string {
  if (requested?.trim()) return requested.trim();
  if (format === "markdown") {
    const heading = text.split(/\r?\n/).find((line) => /^#\s+\S/.test(line));
    if (heading) return heading.replace(/^#\s+/, "").trim();
  }
  if (format === "latex") {
    const title = /\\title\s*\{([^{}]*)\}/.exec(text);
    if (title) {
      const clean = stripLatexCommands(title[1]!);
      if (clean) return clean;
    }
  }
  const base = sourcePath.split(/[\\/]/).pop() ?? "Untitled source";
  return base.replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").trim() || "Untitled source";
}
