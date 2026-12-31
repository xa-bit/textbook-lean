import katex from "katex";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useI18n } from "../i18n";

export function MathText({ children, block = false }: { children: string; block?: boolean }) {
  const html = katex.renderToString(children, {
    displayMode: block,
    throwOnError: false,
    strict: "ignore",
    trust: false,
    output: "html",
  });
  return (
    <span
      className={block ? "math-block" : "math-inline"}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

export function looksLikeLatex(value: string): boolean {
  return /\\[A-Za-z]+|\\[{}]|[_^]\{/.test(value);
}

export function Expression({ value, block = false }: { value: string; block?: boolean }) {
  if (!value) return <span className="muted">—</span>;
  if (looksLikeLatex(value)) return <MathText block={block}>{value}</MathText>;
  return <span className="plain-expression">{value}</span>;
}

export function RichText({ text }: { text: string }) {
  if (!text) return <span className="muted">—</span>;
  const parts = text.split(/(\$\$[\s\S]*?\$\$|\$[^$\n]*\$)/g);
  return (
    <div className="rich-text">
      {parts.map((part, index) => {
        if (part.startsWith("$$") && part.endsWith("$$")) {
          return <MathText key={index} block>{part.slice(2, -2)}</MathText>;
        }
        if (part.startsWith("$") && part.endsWith("$")) {
          return <MathText key={index}>{part.slice(1, -1)}</MathText>;
        }
        const textParts = part.split(/(\*\*[^*\n]+\*\*)/g);
        return (
          <span key={index}>
            {textParts.map((textPart, textIndex) => (
              textPart.startsWith("**") && textPart.endsWith("**")
                ? <strong key={textIndex}>{textPart.slice(2, -2)}</strong>
                : textPart
            ))}
          </span>
        );
      })}
    </div>
  );
}

export function Badge({ value, tone }: { value: string; tone?: "good" | "warn" | "bad" | "info" | "neutral" }) {
  const { label } = useI18n();
  const text = label(value);
  return (
    <span className={`badge ${tone ?? toneFor(value)}`} title={text}>
      {text}
    </span>
  );
}

export function toneFor(value: string): "good" | "warn" | "bad" | "info" | "neutral" {
  const v = value.toLowerCase();
  if (["completed", "succeeded", "kernel_verified", "semantic_reviewed", "human_approved", "verified", "passed", "reviewed", "approve", "accept", "proved"].some((item) => v === item || v.includes(item))) {
    if (v === "semantic_review_pending") return "warn";
    return "good";
  }
  if (["failed", "blocked", "changes_requested", "verification_failed", "needs_review", "reject", "revise", "revised", "cancelled"].some((item) => v.includes(item))) return "bad";
  if (["pending", "review_pending", "extracted", "reconstructed", "formalized", "derivation_reconstructed", "paused"].some((item) => v.includes(item))) return "warn";
  if (["empirical", "approximate", "assumed", "inferred", "introduced", "reconstructed"].some((item) => v.includes(item))) return "info";
  return "neutral";
}

export function Card({ title, subtitle, actions, children, className = "" }: {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`card ${className}`}>
      {(title || actions) && (
        <header className="card-head">
          <div>
            {title && <h2>{title}</h2>}
            {subtitle && <div className="card-subtitle">{subtitle}</div>}
          </div>
          {actions && <div className="card-actions">{actions}</div>}
        </header>
      )}
      <div className="card-body">{children}</div>
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

export function Loading({ label }: { label?: string }) {
  const { t } = useI18n();
  return <div className="loading">{label ?? t("Loading…")}</div>;
}

export function ErrorBox({ error }: { error: string }) {
  return <div className="error-box" role="alert">{error}</div>;
}

export function StatCard({ label, value, note, tone, to }: {
  label: string;
  value: ReactNode;
  note?: string;
  tone?: string;
  to?: string;
}) {
  const content = (
    <>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {note && <div className="stat-note">{note}</div>}
    </>
  );
  return to ? <Link className={`stat-card ${tone ?? ""}`} to={to}>{content}</Link> : <div className={`stat-card ${tone ?? ""}`}>{content}</div>;
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}

export function Breadcrumbs({ items }: { items: Array<{ label: string; to?: string }> }) {
  const { t } = useI18n();
  return (
    <nav className="breadcrumbs" aria-label={t("Breadcrumb")}>
      {items.map((item, index) => (
        <span key={`${item.label}-${index}`}>
          {index > 0 && <span className="crumb-sep">/</span>}
          {item.to ? <Link to={item.to}>{item.label}</Link> : <span>{item.label}</span>}
        </span>
      ))}
    </nav>
  );
}

export function SourceMeta({ location }: {
  location: {
    sourceFile?: string;
    page?: number | null;
    section?: string | null;
    equationNumber?: string | null;
    lineStart?: number | null;
    lineEnd?: number | null;
  };
}) {
  const { t } = useI18n();
  return (
    <div className="source-meta">
      {location.section && <span>{t("Section {{section}}", { section: location.section })}</span>}
      {location.equationNumber && <span>{t("Equation ({{number}})", { number: location.equationNumber })}</span>}
      {location.page !== null && location.page !== undefined
        ? <span>{t("Page {{page}}", { page: location.page })}</span>
        : <span>{t("Page not available in extraction")}</span>}
      {location.lineStart && <span>{t("Lines {{range}}", {
        range: `${location.lineStart}${location.lineEnd && location.lineEnd !== location.lineStart ? `–${location.lineEnd}` : ""}`,
      })}</span>}
      {location.sourceFile && <span className="source-file" title={location.sourceFile}>{location.sourceFile.split("/").pop()}</span>}
    </div>
  );
}

export function ConfidencePill({ value }: { value: number }) {
  const { t } = useI18n();
  const pct = Math.round(value * 100);
  const tone = pct >= 90 ? "good" : pct >= 70 ? "warn" : "bad";
  return <span className={`badge ${tone}`} title={t("Extraction confidence")}>{t("{{pct}}% extraction confidence", { pct })}</span>;
}

export function MathOrPlain({ value, block = false }: { value: string; block?: boolean }) {
  if (!value) return <span className="muted">—</span>;
  if (looksLikeLatex(value)) return <MathText block={block}>{value}</MathText>;
  return <span>{value}</span>;
}

const GREEK_SYMBOLS: Record<string, string> = {
  "Ω": "\\Omega", "Δ": "\\Delta", "ω": "\\omega", "γ": "\\gamma", "π": "\\pi", "α": "\\alpha",
  "β": "\\beta", "ε": "\\varepsilon", "ν": "\\nu", "κ": "\\kappa", "τ": "\\tau", "λ": "\\lambda",
  "μ": "\\mu", "ρ": "\\rho", "θ": "\\theta", "φ": "\\phi", "ψ": "\\psi", "η": "\\eta",
  "ζ": "\\zeta", "ξ": "\\xi", "χ": "\\chi", "σ": "\\sigma", "Λ": "\\Lambda", "Σ": "\\Sigma",
  "Φ": "\\Phi", "Ψ": "\\Psi", "Γ": "\\Gamma", "Π": "\\Pi", "Θ": "\\Theta",
};
const GREEK_WORDS: Record<string, string> = {
  alpha: "\\alpha", beta: "\\beta", gamma: "\\gamma", delta: "\\delta", Delta: "\\Delta",
  epsilon: "\\varepsilon", varepsilon: "\\varepsilon", lambda: "\\lambda", mu: "\\mu", nu: "\\nu",
  rho: "\\rho", sigma: "\\sigma", tau: "\\tau", theta: "\\theta", phi: "\\phi", chi: "\\chi",
  psi: "\\psi", omega: "\\omega", Omega: "\\Omega", kappa: "\\kappa",
};

/**
 * Turn a short formula-like assumption statement such as "rho0 != 0" into
 * standard math notation for KaTeX. Returns null for prose (including any
 * Chinese text), which should stay plain text.
 */
export function assumptionLatex(value: string): string | null {
  const text = (value ?? "").trim();
  if (!text || /[\u3000-\u9fff]/.test(text)) return null;
  if (text.length > 96) return null;
  if (!/[=<>≤≥≠≈∼≪≫→^_+\-*/]|!=/.test(text)) return null;
  if (/[\\$]/.test(text)) return null;
  // Prose sentences with many explanatory words are not formulas.
  const words = text.match(/[A-Za-z]{3,}/g) ?? [];
  const symbolic = words.filter((word) => !(word in GREEK_WORDS));
  if (symbolic.length > 5) return null;
  let latex = text;
  latex = latex.replace(/\b([A-Za-z]+)([0-9]+)\b/g, (_m, name: string, digits: string) =>
    name in GREEK_WORDS ? `${GREEK_WORDS[name]}_${digits}` : name);
  latex = latex.replace(/\b(alpha|beta|gamma|delta|Delta|epsilon|varepsilon|lambda|mu|nu|rho|sigma|tau|theta|phi|chi|psi|omega|Omega|kappa)\b/g,
    (word) => GREEK_WORDS[word] ?? word);
  latex = latex.replace(/Ω/g, "\\Omega ").replace(/Δ/g, "\\Delta ").replace(/ω/g, "\\omega ")
    .replace(/γ/g, "\\gamma ").replace(/π/g, "\\pi ").replace(/α/g, "\\alpha ").replace(/β/g, "\\beta ")
    .replace(/ε/g, "\\varepsilon ").replace(/ν/g, "\\nu ").replace(/κ/g, "\\kappa ").replace(/ρ/g, "\\rho ")
    .replace(/∂/g, "\\partial ").replace(/∇/g, "\\nabla ").replace(/·/g, "\\cdot ").replace(/×/g, "\\times ");
  latex = latex.replace(/!=/g, " \\neq ").replace(/≠/g, " \\neq ").replace(/<=/g, " \\le ").replace(/≤/g, " \\le ")
    .replace(/>=/g, " \\ge ").replace(/≥/g, " \\ge ").replace(/≈/g, " \\approx ").replace(/∼/g, " \\sim ")
    .replace(/≪/g, " \\ll ").replace(/≫/g, " \\gg ").replace(/→/g, " \\to ");
  return latex;
}

export function AssumptionStatement({ value }: { value: string }) {
  const latex = assumptionLatex(value);
  return latex ? <MathText>{latex}</MathText> : <>{value}</>;
}
