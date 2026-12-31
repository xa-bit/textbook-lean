import { Link, useParams } from "react-router-dom";
import { useApi, type BookSummary } from "../api";
import { Badge, Card, Empty, ErrorBox, Loading, PageHeader } from "../components/ui";
import { useI18n } from "../i18n";

interface BookDetail extends BookSummary {
  chapters: Array<{
    id: string; number: string; title: string; ordinal: number;
    stats: { sections: number; totalEquations: number; kernelVerified: number; semanticReviewed: number; notFormalized: number };
    sections: Array<{ id: string; number: string; title: string; selected: boolean; lineStart: number; lineEnd: number; equationCount: number }>;
  }>;
  coverage: Array<{
    id: string; selectedSection: string | null; totalEquations: number; extractedEquations: number;
    categorizedEquations: number; derivationReconstructed: number; kernelVerified: number;
    semanticReviewed: number; notFormalized: number; partialCoverage: boolean; note: string;
  }>;
  tasks: Array<{ id: string; kind: string; targetId: string; status: string; attempts: number; maxAttempts: number; error: string | null }>;
  events: Array<{ id: number; at: string; level: string; kind: string; message: string; targetId: string | null }>;
}

export function BookPage() {
  const { t, formatDate } = useI18n();
  const { bookId } = useParams();
  const { data, loading, error } = useApi<BookDetail>(bookId ? `/api/books/${bookId}` : null);
  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Empty>{t("Book not found.")}</Empty>;
  const selected = data.selection?.sections?.length
    ? t("Sections {{sections}}", { sections: data.selection.sections.join(", ") })
    : data.selection?.chapters?.length
      ? t("Chapters {{chapters}}", { chapters: data.selection.chapters.join(", ") })
      : t("All numbered sections");
  const coverageBook = data.coverage.find((row) => row.selectedSection === null);
  return (
    <>
      <PageHeader
        title={data.title}
        subtitle={<><code>{data.id}</code> · {data.sourceFormat} · <Badge value={data.status} /></>}
        actions={<Link className="button" to={`/equations?bookId=${data.id}`}>{t("Browse equations")}</Link>}
      />
      <Card title={t("Source and scope")} subtitle={t("Original files are copied to the book workspace and never edited.")}>
        <dl className="meta-grid">
          <dt>{t("Source")}</dt><dd><code>{data.sourcePath}</code></dd>
          <dt>{t("Source SHA-256")}</dt><dd><code className="hash">{data.sourceSha256}</code></dd>
          <dt>{t("Selected scope")}</dt><dd>{selected}</dd>
          <dt>{t("Coverage flag")}</dt><dd>{coverageBook?.partialCoverage || data.selection ? <Badge value="partial selected coverage" tone="warn" /> : <Badge value="all sections selected" />}</dd>
          <dt>{t("Formalization fixtures")}</dt><dd>{data.formalizationsPath ? <code>{data.formalizationsPath}</code> : t("No curated fixture file recorded")}</dd>
        </dl>
        {data.selection && (
          <div className="notice">
            {t("Partial selections are intentional test scopes. Unselected sections are catalogued structurally but not extracted, and the coverage ledger says so.")}
          </div>
        )}
      </Card>

      <Card title={t("Chapters and sections")} subtitle={t("Section links open the equation browser filtered to that section.")}>
        {data.chapters.length === 0 ? <Empty>{t("No chapters.")}</Empty> : (
          <div className="chapter-list">
            {data.chapters.map((chapter) => (
              <div key={chapter.id} className="chapter-block">
                <div className="chapter-head">
                  <h3>{t("Chapter {{number}} — {{title}}", { number: chapter.number, title: chapter.title })}</h3>
                  <div className="chapter-head-links">
                    <Link to={`/chapters/${chapter.id}`}>{t("Open chapter")}</Link>
                    <Link to={`/equations?chapterId=${chapter.id}`}>{t("Browse equations")}</Link>
                  </div>
                </div>
                <div className="chapter-stats muted small-note">
                  {chapter.stats.totalEquations === 0
                    ? t("Placeholder — no equations generated yet ({{sections}} sections).", { sections: chapter.stats.sections })
                    : t("{{sections}} sections · {{equations}} equations · {{kv}} kernel-verified · {{nf}} not formalized", {
                      sections: chapter.stats.sections,
                      equations: chapter.stats.totalEquations,
                      kv: chapter.stats.kernelVerified,
                      nf: chapter.stats.notFormalized,
                    })}
                </div>
                {chapter.sections.length === 0 ? <div className="muted">{t("No numbered sections.")}</div> : (
                  <div className="section-grid">
                    {chapter.sections.map((section) => (
                      <Link
                        key={section.id}
                        to={section.selected ? `/equations?sectionId=${section.id}` : `/equations?chapterId=${chapter.id}`}
                        className={`section-tile ${section.selected ? "selected" : "unselected"}`}
                      >
                        <span className="section-num">{section.number}</span>
                        <span className="section-title">{section.title}</span>
                        <span className="section-state">
                          {section.equationCount > 0
                            ? `${t("extracted")} · ${section.equationCount}`
                            : section.selected ? t("placeholder") : t("not in selected scope")}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card title={t("Coverage ledger")} subtitle={t("Only equations extracted in the selected scope are counted here.")}>
        <div className="table-wrap">
          <table>
            <thead><tr><th>{t("Section")}</th><th>{t("Total")}</th><th>{t("Extracted")}</th><th>{t("Classified")}</th><th>{t("Derivations")}</th><th>{t("Kernel verified")}</th><th>{t("Semantic reviewed")}</th><th>{t("Not formalized")}</th><th>{t("Note")}</th></tr></thead>
            <tbody>
              {data.coverage.map((row) => (
                <tr key={row.id}>
                  <td>{row.selectedSection ?? <strong>{t("Whole selected scope")}</strong>}</td>
                  <td>{row.totalEquations}</td><td>{row.extractedEquations}</td><td>{row.categorizedEquations}</td>
                  <td>{row.derivationReconstructed}</td><td>{row.kernelVerified}</td><td>{row.semanticReviewed}</td>
                  <td>{row.notFormalized}</td><td className="muted small-note">{row.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="two-column">
        <Card title={t("Workflow records")} subtitle={t("Database-backed task state, independent of any orchestration checkpoint.")}>
          {data.tasks.length === 0 ? <Empty>{t("No tasks.")}</Empty> : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>{t("Kind")}</th><th>{t("Target")}</th><th>{t("Status")}</th><th>{t("Attempts")}</th></tr></thead>
                <tbody>
                  {data.tasks.map((task) => (
                    <tr key={task.id}>
                      <td><code>{task.kind}</code></td>
                      <td className="wrap"><code>{task.targetId}</code></td>
                      <td><Badge value={task.status} /></td>
                      <td>{task.attempts}/{task.maxAttempts}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <Card title={t("Recent events")} subtitle={t("Append-only execution and review trail.")}>
          {data.events.length === 0 ? <Empty>{t("No events.")}</Empty> : (
            <ul className="event-list">
              {data.events.slice(0, 20).map((event) => (
                <li key={event.id}>
                  <span className={`event-dot ${event.level}`} />
                  <div>
                    <div><code>{event.kind}</code> — {event.message}</div>
                    <div className="muted small-note">{formatDate(event.at)}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
