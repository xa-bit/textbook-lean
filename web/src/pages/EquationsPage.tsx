import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { buildQuery, useApi, type BookSummary, type Equation } from "../api";
import { Badge, Card, ConfidencePill, Empty, ErrorBox, Loading, MathText, PageHeader } from "../components/ui";
import { useI18n } from "../i18n";

const CATEGORIES = [
  "definition", "algebraic_identity", "mathematical_theorem", "lemma_or_proposition",
  "mathematical_derivation", "differential_or_integral_equation", "boundary_or_initial_condition",
  "physical_model_equation", "empirical_relationship", "approximation", "asymptotic_expression",
  "numerical_method", "numerical_or_experimental_result", "unknown",
];
const LEAN_STATUSES = [
  "extracted", "derivation_reconstructed", "formalization_pending", "kernel_verified",
  "verification_failed", "semantic_review_pending", "semantic_reviewed", "human_approved",
  "blocked", "empirical_or_assumed", "not_formalizable_from_available_information",
  "needs_disambiguation",
];
const SEMANTIC_STATUSES = ["not_started", "review_pending", "reviewed", "changes_requested", "blocked"];

export function EquationsPage() {
  const { t, label } = useI18n();
  const [searchParams, setSearchParams] = useSearchParams();
  const books = useApi<{ items: BookSummary[] }>("/api/books");
  const [query, setQuery] = useState(searchParams.get("q") ?? "");
  const [category, setCategory] = useState(searchParams.get("category") ?? "");
  const [leanStatus, setLeanStatus] = useState(searchParams.get("leanStatus") ?? "");
  const [semanticStatus, setSemanticStatus] = useState(searchParams.get("semanticStatus") ?? "");
  const [bookId, setBookId] = useState(searchParams.get("bookId") ?? "");
  useEffect(() => {
    setQuery(searchParams.get("q") ?? "");
    setCategory(searchParams.get("category") ?? "");
    setLeanStatus(searchParams.get("leanStatus") ?? "");
    setSemanticStatus(searchParams.get("semanticStatus") ?? "");
    setBookId(searchParams.get("bookId") ?? "");
  }, [searchParams]);
  const apiQuery = buildQuery({
    bookId: searchParams.get("bookId"),
    chapterId: searchParams.get("chapterId"),
    sectionId: searchParams.get("sectionId"),
    q: searchParams.get("q"),
    category: searchParams.get("category"),
    leanStatus: searchParams.get("leanStatus"),
    semanticStatus: searchParams.get("semanticStatus"),
    limit: "300",
  });
  const { data, loading, error } = useApi<{ total: number; items: Equation[] }>(`/api/equations${apiQuery}`);
  const apply = (event: FormEvent) => {
    event.preventDefault();
    const next = new URLSearchParams();
    if (bookId) next.set("bookId", bookId);
    if (query) next.set("q", query);
    if (category) next.set("category", category);
    if (leanStatus) next.set("leanStatus", leanStatus);
    if (semanticStatus) next.set("semanticStatus", semanticStatus);
    setSearchParams(next);
  };
  const clearFilters = () => setSearchParams(new URLSearchParams());
  const sectionFilter = searchParams.get("sectionId");
  return (
    <>
      <PageHeader
        title={t("Equations")}
        subtitle={sectionFilter ? t("Filtered to one section from the book browser.") : t("Search the extracted mathematical catalog by source text, category, or formalization state.")}
      />
      <Card className="filter-card">
        <form className="filters" onSubmit={apply}>
          <label className="filter-field grow">
            <span>{t("Search source text or expression")}</span>
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("e.g. Coriolis, 2.14, kinetic, density…")} />
          </label>
          <label className="filter-field">
            <span>{t("Book")}</span>
            <select value={bookId} onChange={(event) => setBookId(event.target.value)}>
              <option value="">{t("All books")}</option>
              {books.data?.items.map((book) => <option key={book.id} value={book.id}>{book.title}</option>)}
            </select>
          </label>
          <label className="filter-field">
            <span>{t("Category")}</span>
            <select value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="">{t("All categories")}</option>
              {CATEGORIES.map((item) => <option key={item} value={item}>{label(item)}</option>)}
            </select>
          </label>
          <label className="filter-field">
            <span>{t("Formalization")}</span>
            <select value={leanStatus} onChange={(event) => setLeanStatus(event.target.value)}>
              <option value="">{t("All states")}</option>
              {LEAN_STATUSES.map((item) => <option key={item} value={item}>{label(item)}</option>)}
            </select>
          </label>
          <label className="filter-field">
            <span>{t("Semantic")}</span>
            <select value={semanticStatus} onChange={(event) => setSemanticStatus(event.target.value)}>
              <option value="">{t("All states")}</option>
              {SEMANTIC_STATUSES.map((item) => <option key={item} value={item}>{label(item)}</option>)}
            </select>
          </label>
          <div className="filter-actions">
            <button type="submit" className="button primary">{t("Apply")}</button>
            <button type="button" className="button ghost" onClick={clearFilters}>{t("Clear")}</button>
          </div>
        </form>
      </Card>
      {loading && <Loading label={t("Searching the equation catalog…")} />}
      {error && <ErrorBox error={error} />}
      {data && (
        <div className="result-summary">
          <span>{t("{{count}} equations match", { count: data.total })}</span>
          {sectionFilter && <span>{t("Section filter:")} <code>{sectionFilter}</code></span>}
          {searchParams.get("chapterId") && <span>{t("Chapter filter active")}</span>}
        </div>
      )}
      {data && data.items.length === 0 && <Empty>{t("No equations match these filters. Try clearing the search or processing another section.")}</Empty>}
      <div className="equation-list">
        {data?.items.map((equation) => (
          <Link to={`/equations/${equation.id}`} className="equation-row" key={equation.id}>
            <div className="equation-row-main">
              <div className="equation-id-line">
                <span className="eq-number">{equation.source.equationNumber ? `(${equation.source.equationNumber})` : t("unnumbered")}</span>
                <Badge value={equation.category} />
                <Badge value={equation.formalizationStatus} />
                <Badge value={equation.semanticStatus} />
                <ConfidencePill value={equation.extractionConfidence} />
              </div>
              <div className="equation-preview">
                <MathText block>{equation.raw}</MathText>
              </div>
            </div>
            <div className="equation-row-side">
              <span>§ {equation.source.section ?? "—"}</span>
              <span>{t("line {{line}}", { line: equation.source.lineStart ?? "" })}</span>
              <span>{equation.source.page ? t("p. {{page}}", { page: equation.source.page }) : t("page unknown")}</span>
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}
