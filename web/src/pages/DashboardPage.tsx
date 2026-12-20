import { Link } from "react-router-dom";
import { useApi, type DashboardData } from "../api";
import { Badge, Card, Empty, ErrorBox, Loading, PageHeader, StatCard } from "../components/ui";

export function DashboardPage() {
  const { data, loading, error } = useApi<DashboardData>("/api/dashboard");
  if (loading) return <Loading label="Loading workspace overview…" />;
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Empty>No dashboard data.</Empty>;
  const totals = data.totals as Record<string, any>;
  const taskCounts = (totals.workflowTaskCounts ?? {}) as Record<string, number>;
  return (
    <>
      <PageHeader
        title="Mathematical knowledge, without collapsing its statuses"
        subtitle="Every equation keeps its source. Every proof keeps its compiler result. Every fidelity question stays visible."
      />
      <div className="stat-grid">
        <StatCard label="Books" value={totals.books} note="stable per-source identifiers" to="/books" />
        <StatCard label="Chapters" value={totals.chapters} note="catalogue structure" />
        <StatCard label="Extracted equations" value={totals.extractedEquations} note="includes unformalized items" to="/equations" />
        <StatCard label="Reconstructed derivations" value={totals.reconstructedDerivations} note="atomic steps and provenance" />
        <StatCard label="Lean kernel-verified theorems" value={totals.leanVerifiedTheorems} note="actual toolchain compile" tone="accent" to="/equations?leanStatus=kernel_verified" />
        <StatCard label="Semantically reviewed" value={totals.semanticReviewedResults} note="separate from kernel verification" tone="accent" />
        <StatCard label="Semantic review pending" value={totals.semanticReviewPending} note="mechanical checks may have passed" tone="warn" to="/equations?semanticStatus=review_pending" />
        <StatCard label="Semantic changes requested" value={totals.semanticChangesRequested} note="fidelity or assumption issues" tone="bad" to="/equations?semanticStatus=changes_requested" />
        <StatCard label="Failed Lean verification" value={totals.failedVerification} note="not counted as verified" tone="bad" />
      </div>

      <div className="two-column">
        <Card title="Workflow task states" subtitle="Durable tasks live in SQLite, not only in a graph checkpoint.">
          {Object.keys(taskCounts).length === 0 ? <Empty>No workflow tasks yet.</Empty> : (
            <div className="badge-row">
              {Object.entries(taskCounts).sort().map(([status, count]) => (
                <span className="task-stat" key={status}><Badge value={status} /> <strong>{count}</strong></span>
              ))}
            </div>
          )}
        </Card>
        <Card title="How to read this page" subtitle="The cards are intentionally not one percentage.">
          <ul className="prose-list">
            <li><strong>Kernel-verified</strong> means the pinned Lean build succeeded for the exact source, with no placeholders or custom axioms.</li>
            <li><strong>Semantically reviewed</strong> means a separate human or configured semantic-reviewer record approves fidelity. Compilation never sets it.</li>
            <li><strong>Semantic review pending</strong> includes checks such as a mechanical rule audit that passed but still awaits independent approval.</li>
            <li><strong>Changes requested</strong> records an explicit fidelity gap, such as a textbook claim that the Lean theorem does not fully establish.</li>
          </ul>
        </Card>
      </div>

      <Card title="Books and selected scope" subtitle="Partial-book runs stay visibly partial.">
        {data.books.length === 0 ? <Empty>No books yet. Run the CLI to ingest a source.</Empty> : (
          <div className="book-grid">
            {data.books.map((book) => (
              <Link className="book-tile" to={`/books/${book.id}`} key={book.id}>
                <div className="book-tile-head">
                  <h3>{book.title}</h3>
                  <Badge value={book.status} />
                </div>
                <code className="small-code">{book.id}</code>
                <div className="count-grid">
                  <span><b>{book.counts?.equations ?? 0}</b> equations</span>
                  <span><b>{book.counts?.derivations ?? 0}</b> derivations</span>
                  <span><b>{book.counts?.leanVerifiedTheorems ?? 0}</b> kernel verified</span>
                  <span><b>{book.counts?.semanticReviewed ?? 0}</b> semantic reviewed</span>
                </div>
                <div className="selection-line">
                  {book.selection?.sections?.length
                    ? `Sections selected: ${book.selection.sections.join(", ")}`
                    : book.selection?.chapters?.length
                      ? `Chapters selected: ${book.selection.chapters.join(", ")}`
                      : "All numbered sections selected"}
                </div>
              </Link>
            ))}
          </div>
        )}
      </Card>

      <Card title="Chapter-level progress" subtitle="Counts are independent; an equation can be extracted without a derivation or proof.">
        {data.chapters.length === 0 ? <Empty>No chapter rows.</Empty> : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Book</th><th>Chapter</th><th>Selected sections</th><th>Equations</th><th>Derivations</th><th>Kernel verified</th></tr>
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
      <p className="muted small-note">Snapshot generated at {new Date(data.generatedAt).toLocaleString()}.</p>
    </>
  );
}
