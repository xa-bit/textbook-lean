import { Link } from "react-router-dom";
import { useApi, type BookSummary } from "../api";
import { Badge, Card, Empty, ErrorBox, Loading, PageHeader } from "../components/ui";
import { useI18n } from "../i18n";

export function BooksPage() {
  const { t } = useI18n();
  const { data, loading, error } = useApi<{ items: BookSummary[] }>("/api/books");
  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  const books = data?.items ?? [];
  return (
    <>
      <PageHeader title={t("Books")} subtitle={t("Sources are preserved read-only. Each book gets its own workspace and stable ID.")} />
      <Card>
        {books.length === 0 ? <Empty>{t("No books ingested.")}</Empty> : (
          <div className="book-list">
            {books.map((book) => (
              <Link key={book.id} to={`/books/${book.id}`} className="book-row">
                <div>
                  <h3>{book.title}</h3>
                  <code className="small-code">{book.id}</code>
                  <div className="muted small-note">{book.sourceFormat} · {book.sourcePath}</div>
                </div>
                <div className="book-row-side">
                  <Badge value={book.status} />
                  <div className="count-grid compact">
                    <span><b>{book.counts?.equations ?? 0}</b> {t("eq.")}</span>
                    <span><b>{book.counts?.leanVerifiedTheorems ?? 0}</b> Lean</span>
                    <span><b>{book.counts?.semanticReviewed ?? 0}</b> {t("semantic")}</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </Card>
    </>
  );
}
