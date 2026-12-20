import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { buildQuery, useApi, type BookSummary, type SymbolRecord } from "../api";
import { Badge, Card, Empty, ErrorBox, Loading, MathText, PageHeader } from "../components/ui";
import { useI18n } from "../i18n";

export function SymbolsPage() {
  const { t, label } = useI18n();
  const [searchParams, setSearchParams] = useSearchParams();
  const books = useApi<{ items: BookSummary[] }>("/api/books");
  const [query, setQuery] = useState(searchParams.get("q") ?? "");
  const [bookId, setBookId] = useState(searchParams.get("bookId") ?? "");
  useEffect(() => {
    setQuery(searchParams.get("q") ?? "");
    setBookId(searchParams.get("bookId") ?? "");
  }, [searchParams]);
  const q = buildQuery({ q: searchParams.get("q"), bookId: searchParams.get("bookId") });
  const { data, loading, error } = useApi<{ items: SymbolRecord[] }>(`/api/symbols${q}`);
  const apply = (event: FormEvent) => {
    event.preventDefault();
    const next = new URLSearchParams();
    if (query) next.set("q", query);
    if (bookId) next.set("bookId", bookId);
    setSearchParams(next);
  };
  return (
    <>
      <PageHeader title={t("Symbol explorer")} subtitle={t("Notation is scoped. The same glyph in a different chapter or local derivation is not merged silently.")} />
      <Card>
        <form className="filters" onSubmit={apply}>
          <label className="filter-field grow"><span>{t("Search notation, name, and description")}</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("Ω, density, V, pressure…")} /></label>
          <label className="filter-field"><span>{t("Book")}</span><select value={bookId} onChange={(event) => setBookId(event.target.value)}><option value="">{t("All books")}</option>{books.data?.items.map((book) => <option key={book.id} value={book.id}>{book.title}</option>)}</select></label>
          <div className="filter-actions"><button className="button primary" type="submit">{t("Apply")}</button><button className="button ghost" type="button" onClick={() => setSearchParams(new URLSearchParams())}>{t("Clear")}</button></div>
        </form>
      </Card>
      {loading && <Loading />}
      {error && <ErrorBox error={error} />}
      {data && data.items.length === 0 && <Empty>{t("No symbols match these filters.")}</Empty>}
      <div className="symbol-grid">
        {data?.items.map((symbol) => (
          <Card key={symbol.id}>
            <div className="symbol-head">
              <span className="symbol-notation"><MathText>{symbol.notation}</MathText></span>
              <div><strong>{symbol.name}</strong><div className="muted small-note">{label(symbol.objectKind)}{symbol.scope ? ` · ${t("{{scope}} scope", { scope: label(symbol.scope) })}` : ""}</div></div>
            </div>
            <p>{symbol.description}</p>
            <dl className="meta-grid compact-meta">
              {symbol.mathType && <><dt>{t("Type")}</dt><dd>{symbol.mathType}</dd></>}
              {symbol.domain && <><dt>{t("Domain")}</dt><dd>{symbol.domain}</dd></>}
              {symbol.units && <><dt>{t("Units")}</dt><dd>{symbol.units}</dd></>}
              {symbol.coordinateSystem && <><dt>{t("Coordinate frame")}</dt><dd>{symbol.coordinateSystem}</dd></>}
              {symbol.sourceLocation.section && <><dt>{t("Source")}</dt><dd>§{symbol.sourceLocation.section} {symbol.sourceLocation.equationNumber ? `(${symbol.sourceLocation.equationNumber})` : ""}</dd></>}
            </dl>
            {symbol.restrictions.length > 0 && <p className="small-note"><strong>{t("Restrictions:")}</strong> {symbol.restrictions.join("; ")}</p>}
            {symbol.equations && symbol.equations.length > 0 && (
              <div className="related-list compact-related">
                {symbol.equations.slice(0, 4).map((equation) => (
                  <Link key={equation.id} to={`/equations/${equation.id}`} className="related-row">
                    <span className="eq-number">{equation.equationNumber ? `(${equation.equationNumber})` : t("unnumbered")}</span>
                    <span className="related-formula"><MathText>{equation.raw}</MathText></span>
                  </Link>
                ))}
                {symbol.equations.length > 4 && <span className="muted small-note">{t("+{{count}} more", { count: symbol.equations.length - 4 })}</span>}
              </div>
            )}
            <div className="muted small-note"><Badge value={symbol.id} tone="neutral" /></div>
          </Card>
        ))}
      </div>
    </>
  );
}
