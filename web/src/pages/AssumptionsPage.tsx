import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { buildQuery, useApi, type AssumptionRecord, type BookSummary } from "../api";
import { AssumptionStatement, Badge, Card, Empty, ErrorBox, Loading, MathText, PageHeader } from "../components/ui";
import { useI18n } from "../i18n";

export function AssumptionsPage() {
  const { t, label } = useI18n();
  const [searchParams, setSearchParams] = useSearchParams();
  const books = useApi<{ items: BookSummary[] }>("/api/books");
  const [query, setQuery] = useState(searchParams.get("q") ?? "");
  const [kind, setKind] = useState(searchParams.get("kind") ?? "");
  const [bookId, setBookId] = useState(searchParams.get("bookId") ?? "");
  const [introduced, setIntroduced] = useState(searchParams.get("introduced") ?? "");
  const [explicit, setExplicit] = useState(searchParams.get("explicit") ?? "");
  const [necessary, setNecessary] = useState(searchParams.get("necessary") ?? "");
  useEffect(() => {
    setQuery(searchParams.get("q") ?? "");
    setKind(searchParams.get("kind") ?? "");
    setBookId(searchParams.get("bookId") ?? "");
    setIntroduced(searchParams.get("introduced") ?? "");
    setExplicit(searchParams.get("explicit") ?? "");
    setNecessary(searchParams.get("necessary") ?? "");
  }, [searchParams]);
  const q = buildQuery({
    q: searchParams.get("q"),
    kind: searchParams.get("kind"),
    bookId: searchParams.get("bookId"),
    introduced: searchParams.get("introduced"),
    explicit: searchParams.get("explicit"),
    necessary: searchParams.get("necessary"),
  });
  const { data, loading, error } = useApi<{ items: AssumptionRecord[] }>(`/api/assumptions${q}`);
  const apply = (event: FormEvent) => {
    event.preventDefault();
    const next = new URLSearchParams();
    if (query) next.set("q", query);
    if (kind) next.set("kind", kind);
    if (bookId) next.set("bookId", bookId);
    if (introduced) next.set("introduced", introduced);
    if (explicit) next.set("explicit", explicit);
    if (necessary) next.set("necessary", necessary);
    setSearchParams(next);
  };
  return (
    <>
      <PageHeader
        title={t("Assumption explorer")}
        subtitle={t("Follow an assumption to the equations that depend on it, and distinguish explicit source assumptions from ones introduced during formalization.")}
      />
      <Card>
        <form className="filters" onSubmit={apply}>
          <label className="filter-field grow"><span>{t("Search statements and explanations")}</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("incompressible, nonzero, small, smooth…")} /></label>
          <label className="filter-field"><span>{t("Book")}</span><select value={bookId} onChange={(event) => setBookId(event.target.value)}><option value="">{t("All books")}</option>{books.data?.items.map((book) => <option key={book.id} value={book.id}>{book.title}</option>)}</select></label>
          <label className="filter-field"><span>{t("Kind")}</span><select value={kind} onChange={(event) => setKind(event.target.value)}><option value="">{t("All kinds")}</option><option value="mathematical">{label("mathematical")}</option><option value="physical">{label("physical")}</option><option value="empirical">{label("empirical")}</option><option value="computational">{label("computational")}</option><option value="definitional">{label("definitional")}</option></select></label>
          <label className="filter-field"><span>{t("Introduced during formalization")}</span><select value={introduced} onChange={(event) => setIntroduced(event.target.value)}><option value="">{t("Either")}</option><option value="true">{t("Yes")}</option><option value="false">{t("No")}</option></select></label>
          <label className="filter-field"><span>{t("Explicit in source")}</span><select value={explicit} onChange={(event) => setExplicit(event.target.value)}><option value="">{t("Either")}</option><option value="true">{t("Yes")}</option><option value="false">{t("No / inferred")}</option></select></label>
          <label className="filter-field"><span>{t("Necessary for theorem")}</span><select value={necessary} onChange={(event) => setNecessary(event.target.value)}><option value="">{t("Either")}</option><option value="true">{t("Yes")}</option><option value="false">{t("No / contextual")}</option></select></label>
          <div className="filter-actions"><button className="button primary" type="submit">{t("Apply")}</button><button className="button ghost" type="button" onClick={() => setSearchParams(new URLSearchParams())}>{t("Clear")}</button></div>
        </form>
      </Card>
      {loading && <Loading />}
      {error && <ErrorBox error={error} />}
      {data && data.items.length === 0 && <Empty>{t("No assumptions match these filters.")}</Empty>}
      <div className="assumption-feed">
        {data?.items.map((assumption) => (
          <Card key={assumption.id} className="assumption-full">
            <div className="badge-row">
              <Badge value={assumption.kind} />
              <Badge value={assumption.explicitInSource ? "explicit in source" : "inferred / not explicit"} tone={assumption.explicitInSource ? "neutral" : "warn"} />
              {assumption.introducedDuringFormalization && <Badge value="introduced during formalization" tone="warn" />}
              {assumption.necessaryForTheorem ? <Badge value="necessary" tone="info" /> : <Badge value="contextual" tone="neutral" />}
            </div>
            <p className="assumption-statement"><AssumptionStatement value={assumption.statement} /></p>
            <p>{assumption.explanation}</p>
            {assumption.leanRepresentation && <p><span className="muted">{t("Lean representation:")} </span><code>{assumption.leanRepresentation}</code></p>}
            <div className="source-line">
              <span>{t("Source:")} {assumption.sourceLocation.sourceFile.split("/").pop()}</span>
              {assumption.sourceLocation.section && <span>§{assumption.sourceLocation.section}</span>}
              {assumption.sourceLocation.equationNumber && <span>({assumption.sourceLocation.equationNumber})</span>}
              {assumption.sourceLocation.page !== null && <span>{t("p. {{page}}", { page: assumption.sourceLocation.page })}</span>}
              {assumption.sourceLocation.lineStart && <span>{t("line {{line}}", { line: assumption.sourceLocation.lineStart ?? "" })}</span>}
            </div>
            <h3 className="subhead">{t("Equations linked to this assumption")}</h3>
            {assumption.equations && assumption.equations.length > 0 ? (
              <div className="related-list">
                {assumption.equations.map((equation) => (
                  <Link key={equation.id} to={`/equations/${equation.id}`} className="related-row">
                    <span className="eq-number">{equation.equationNumber ? `(${equation.equationNumber})` : t("unnumbered")}</span>
                    <span className="related-formula"><MathText>{equation.raw}</MathText></span>
                    <Badge value={equation.formalizationStatus} />
                  </Link>
                ))}
              </div>
            ) : <Empty>{t("No equation links recorded.")}</Empty>}
            <div className="muted small-note">{assumption.id}</div>
          </Card>
        ))}
      </div>
    </>
  );
}
