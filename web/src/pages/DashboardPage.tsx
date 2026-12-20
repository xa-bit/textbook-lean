import { Link } from "react-router-dom";
import { useApi, type DashboardData } from "../api";
import { Badge, Card, Empty, ErrorBox, Loading, PageHeader, StatCard } from "../components/ui";
import { useI18n } from "../i18n";

export function DashboardPage() {
  const { t, formatDate } = useI18n();
  const { data, loading, error } = useApi<DashboardData>("/api/dashboard");
  if (loading) return <Loading label={t("Loading workspace overview…")} />;
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Empty>{t("No dashboard data.")}</Empty>;
  const totals = data.totals as Record<string, any>;
  const taskCounts = (totals.workflowTaskCounts ?? {}) as Record<string, number>;
  return (
    <>
      <PageHeader
        title={t("Mathematical knowledge, without collapsing its statuses")}
        subtitle={t("Every equation keeps its source. Every proof keeps its compiler result. Every fidelity question stays visible.")}
      />
      <div className="stat-grid">
        <StatCard label={t("Books")} value={totals.books} note={t("stable per-source identifiers")} to="/books" />
        <StatCard label={t("Chapters")} value={totals.chapters} note={t("catalogue structure")} />
        <StatCard label={t("Extracted equations")} value={totals.extractedEquations} note={t("includes unformalized items")} to="/equations" />
        <StatCard label={t("Reconstructed derivations")} value={totals.reconstructedDerivations} note={t("atomic steps and provenance")} />
        <StatCard label={t("Lean kernel-verified theorems")} value={totals.leanVerifiedTheorems} note={t("actual toolchain compile")} tone="accent" to="/equations?leanStatus=kernel_verified" />
        <StatCard label={t("Semantically reviewed")} value={totals.semanticReviewedResults} note={t("separate from kernel verification")} tone="accent" />
        <StatCard label={t("Semantic review pending")} value={totals.semanticReviewPending} note={t("mechanical checks may have passed")} tone="warn" to="/equations?semanticStatus=review_pending" />
        <StatCard label={t("Semantic changes requested")} value={totals.semanticChangesRequested} note={t("fidelity or assumption issues")} tone="bad" to="/equations?semanticStatus=changes_requested" />
        <StatCard label={t("Failed Lean verification")} value={totals.failedVerification} note={t("not counted as verified")} tone="bad" />
      </div>

      <div className="two-column">
        <Card title={t("Workflow task states")} subtitle={t("Durable tasks live in SQLite, not only in a graph checkpoint.")}>
          {Object.keys(taskCounts).length === 0 ? <Empty>{t("No workflow tasks yet.")}</Empty> : (
            <div className="badge-row">
              {Object.entries(taskCounts).sort().map(([status, count]) => (
                <span className="task-stat" key={status}><Badge value={status} /> <strong>{count}</strong></span>
              ))}
            </div>
          )}
        </Card>
        <Card title={t("How to read this page")} subtitle={t("The cards are intentionally not one percentage.")}>
          <ul className="prose-list">
            <li><strong>{t("Kernel-verified")}</strong> {t("means the pinned Lean build succeeded for the exact source, with no placeholders or custom axioms.")}</li>
            <li><strong>{t("Semantically reviewed")}</strong> {t("means a separate human or configured semantic-reviewer record approves fidelity. Compilation never sets it.")}</li>
            <li><strong>{t("Semantic review pending")}</strong> {t("includes checks such as a mechanical rule audit that passed but still awaits independent approval.")}</li>
            <li><strong>{t("Changes requested")}</strong> {t("records an explicit fidelity gap, such as a textbook claim that the Lean theorem does not fully establish.")}</li>
          </ul>
        </Card>
      </div>

      <Card title={t("Books and selected scope")} subtitle={t("Partial-book runs stay visibly partial.")}>
        {data.books.length === 0 ? <Empty>{t("No books yet. Run the CLI to ingest a source.")}</Empty> : (
          <div className="book-grid">
            {data.books.map((book) => (
              <Link className="book-tile" to={`/books/${book.id}`} key={book.id}>
                <div className="book-tile-head">
                  <h3>{book.title}</h3>
                  <Badge value={book.status} />
                </div>
                <code className="small-code">{book.id}</code>
                <div className="count-grid">
                  <span><b>{book.counts?.equations ?? 0}</b> {t("equations")}</span>
                  <span><b>{book.counts?.derivations ?? 0}</b> {t("derivations")}</span>
                  <span><b>{book.counts?.leanVerifiedTheorems ?? 0}</b> {t("kernel verified")}</span>
                  <span><b>{book.counts?.semanticReviewed ?? 0}</b> {t("semantic reviewed")}</span>
                </div>
                <div className="selection-line">
                  {book.selection?.sections?.length
                    ? t("Sections selected: {{sections}}", { sections: book.selection.sections.join(", ") })
                    : book.selection?.chapters?.length
                      ? t("Chapters selected: {{chapters}}", { chapters: book.selection.chapters.join(", ") })
                      : t("All numbered sections selected")}
                </div>
              </Link>
            ))}
          </div>
        )}
      </Card>

      <Card title={t("Chapter-level progress")} subtitle={t("Counts are independent; an equation can be extracted without a derivation or proof.")}>
        {data.chapters.length === 0 ? <Empty>{t("No chapter rows.")}</Empty> : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>{t("Book")}</th><th>{t("Chapter")}</th><th>{t("Selected sections")}</th><th>{t("Equations")}</th><th>{t("Derivations")}</th><th>{t("Kernel verified")}</th></tr>
              </thead>
              <tbody>
                {data.chapters.map((chapter) => (
                  <tr key={chapter.id}>
                    <td><Link to={`/books/${chapter.bookId}`}>{chapter.bookId}</Link></td>
                    <td>{chapter.number} — {chapter.title}</td>
                    <td>{chapter.selectedSections}</td>
                    <td><Link to={`/equations?chapterId=${chapter.id}`}>{chapter.equations}</Link></td>
                    <td>{chapter.derivations}</td>
                    <td>{chapter.kernelVerified}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <p className="muted small-note">{t("Snapshot generated at {{date}}.", { date: formatDate(data.generatedAt) })}</p>
    </>
  );
}
