import { useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { postJson, useApi, type EquationDetail, type SemanticReview } from "../api";
import { Badge, Breadcrumbs, Card, ConfidencePill, Empty, ErrorBox, Expression, Loading, MathText, PageHeader, RichText, SourceMeta } from "../components/ui";
import { DerivationView } from "../components/DerivationView";

function SplitProof({ code }: { code: string }) {
  const marker = code.indexOf(":=");
  if (marker < 0) return <pre className="lean-code">{code}</pre>;
  return (
    <>
      <div className="code-label">Theorem statement</div>
      <pre className="lean-code statement-code">{code.slice(0, marker).trimEnd()}</pre>
      <div className="code-label">Proof code</div>
      <pre className="lean-code proof-code">{code.slice(marker)}</pre>
    </>
  );
}

function SemanticPanel({ reviews }: { reviews: SemanticReview[] }) {
  if (reviews.length === 0) {
    return <Empty>No semantic review has been recorded. Kernel verification alone is not semantic approval.</Empty>;
  }
  const latest = reviews[0]!;
  const checks = Object.entries(latest.checks);
  return (
    <>
      <div className="review-meta">
        <Badge value={latest.status} />
        <Badge value={latest.reviewMethod} />
        <span className="muted">{latest.reviewerRole} · {latest.reviewerProvider} / {latest.reviewerModel}</span>
        <span className="muted">{new Date(latest.createdAt).toLocaleString()}</span>
      </div>
      <div className="notice">
        A rule audit is an independent mechanical pre-check. Passing it does not prove semantic equivalence and does not set <code>semantic_reviewed</code>. Only a separately recorded model or human semantic review can do that.
      </div>
      <div className="checks-grid">
        {checks.map(([key, value]) => (
          <div className="check-row" key={key}>
            <span className={`check-mark ${value === true ? "pass" : value === false ? "fail" : "unknown"}`}>{value === true ? "✓" : value === false ? "✕" : "?"}</span>
            <code>{key}</code>
          </div>
        ))}
      </div>
      {latest.findings.length > 0 && (
        <>
          <h3 className="subhead">Findings</h3>
          <ul className="findings">
            {latest.findings.map((finding) => <li key={finding}>{finding}</li>)}
          </ul>
        </>
      )}
      {latest.additionalAssumptions.length > 0 && (
        <p><strong>Additional assumptions identified:</strong> <code>{latest.additionalAssumptions.join(", ")}</code></p>
      )}
      {reviews.length > 1 && <p className="muted small-note">{reviews.length - 1} earlier review record(s) are retained in the database and review history.</p>}
    </>
  );
}

function ReviewForm({ equationId, reload }: { equationId: string; reload: () => void }) {
  const [reviewer, setReviewer] = useState("local-reviewer");
  const [comment, setComment] = useState("");
  const [decision, setDecision] = useState<"accept" | "request_changes" | "reject">("accept");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      await postJson(`/api/equations/${equationId}/reviews`, {
        decision,
        reviewer: reviewer.trim(),
        comment,
        scope: "semantic_review",
      });
      setMessage("Review recorded. The equation status and review history were refreshed.");
      setComment("");
      reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="review-form" onSubmit={submit}>
      <div className="form-row">
        <label>
          <span>Reviewer</span>
          <input value={reviewer} onChange={(event) => setReviewer(event.target.value)} required />
        </label>
        <label>
          <span>Decision</span>
          <select value={decision} onChange={(event) => setDecision(event.target.value as typeof decision)}>
            <option value="accept">Accept semantic review</option>
            <option value="request_changes">Request changes</option>
            <option value="reject">Reject</option>
          </select>
        </label>
      </div>
      <label>
        <span>Comment and rationale</span>
        <textarea value={comment} onChange={(event) => setComment(event.target.value)} rows={3} placeholder="Record what you checked, including source fidelity and any assumption you accept or reject." />
      </label>
      <div className="form-actions">
        <button className="button primary" type="submit" disabled={busy}>{busy ? "Recording…" : "Record review"}</button>
        <span className="muted small-note">Acceptance requires a passing semantic audit and kernel verification.</span>
      </div>
      {message && <div className="alert good">{message}</div>}
      {error && <div className="alert warning">{error}</div>}
    </form>
  );
}

export function EquationPage() {
  const { equationId } = useParams();
  const { data, loading, error, reload } = useApi<EquationDetail>(equationId ? `/api/equations/${equationId}` : null);
  if (loading) return <Loading label="Loading formula record…" />;
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Empty>Equation not found.</Empty>;
  const { equation: eq } = data;
  const verification = data.lean?.latestVerification ?? null;
  const spec = data.formalizationSpec;
  return (
    <>
      <Breadcrumbs items={[
        { label: "Books", to: "/books" },
        ...(data.book ? [{ label: data.book.title, to: `/books/${data.book.id}` }] : []),
        { label: `§ ${eq.source.section ?? "unknown"}`, to: `/equations?sectionId=${eq.sectionId ?? ""}` },
        { label: eq.source.equationNumber ? `(${eq.source.equationNumber})` : "unnumbered equation" },
      ]} />
      <PageHeader
        title={eq.source.equationNumber ? `Equation (${eq.source.equationNumber})` : "Unnumbered equation"}
        subtitle={<><Badge value={eq.category} /> <span className="subtitle-sep">·</span> {data.chapter ? `Chapter ${data.chapter.number}: ${data.chapter.title}` : eq.chapterId}</>}
        actions={<Link className="button" to="/assumptions">Assumption explorer</Link>}
      />
      <div className="status-strip">
        <div><span className="status-label">Formalization</span><Badge value={eq.formalizationStatus} /></div>
        <div><span className="status-label">Semantic</span><Badge value={eq.semanticStatus} /></div>
        <div><span className="status-label">Extraction</span><ConfidencePill value={eq.extractionConfidence} /></div>
        <div><span className="status-label">Lean kernel</span>{verification?.kernelVerified ? <Badge value="kernel_verified" tone="good" /> : <Badge value={verification ? "verification_failed" : "not run"} />}</div>
        <div><span className="status-label">Provenance</span><code>{spec?.provenance ?? "catalogued"}</code></div>
      </div>

      <div className="two-column wide-left">
        <Card title="Original source expression" subtitle="Preserved exactly as extracted; not replaced by a guessed formula.">
          <div className="formula-hero"><MathText block>{eq.raw}</MathText></div>
          <SourceMeta location={eq.source} />
          {eq.extractionNotes && <p className="muted small-note">{eq.extractionNotes}</p>}
          {eq.notFormalizedReason && <div className="notice"><strong>Formalization note:</strong> {eq.notFormalizedReason}</div>}
        </Card>
        <Card title="Normalized expression">
          <Expression value={eq.normalized} block />
          <p className="muted small-note">Normalization is whitespace/LaTeX cleanup only. It is not a semantic interpretation.</p>
        </Card>
      </div>

      <Card title="Surrounding explanatory text" subtitle="The comparison surface for the semantic reviewer.">
        <RichText text={eq.surroundingText || "No surrounding prose was captured."} />
      </Card>

      <Card title="Source data and extraction evidence">
        <dl className="meta-grid">
          <dt>Source file</dt><dd><code>{eq.source.sourceFile}</code></dd>
          <dt>Section</dt><dd>{eq.source.section ? `§${eq.source.section}` : "unknown"}</dd>
          <dt>Equation number</dt><dd>{eq.source.equationNumber ? `(${eq.source.equationNumber})` : "none recovered"}</dd>
          <dt>Page</dt><dd>{eq.source.page === null ? "not available in source extraction" : eq.source.page}</dd>
          <dt>Line range</dt><dd>{eq.source.lineStart}{eq.source.lineEnd && eq.source.lineEnd !== eq.source.lineStart ? `–${eq.source.lineEnd}` : ""}</dd>
          <dt>Notation origin</dt><dd><Badge value={eq.notationOrigin} /></dd>
          <dt>Detected variables</dt><dd>{eq.variables.length ? eq.variables.join(", ") : "none detected"}</dd>
          <dt>Detected units</dt><dd>{eq.units.length ? eq.units.join(", ") : "not recorded"}</dd>
        </dl>
      </Card>

      <div className="two-column">
        <Card title={`Symbols (${data.symbols.length})`} subtitle="Scoped to this chapter/local use; notation alone never merges meanings.">
          {data.symbols.length === 0 ? <Empty>No symbol definitions were recorded for this equation.</Empty> : (
            <div className="symbol-list">
              {data.symbols.map((symbol) => (
                <div className="symbol-card" key={symbol.id}>
                  <div className="symbol-head">
                    <span className="symbol-notation"><MathText>{symbol.notation}</MathText></span>
                    <div><strong>{symbol.name}</strong><div className="muted small-note">{symbol.objectKind}{symbol.mathType ? ` · ${symbol.mathType}` : ""}{symbol.units ? ` · ${symbol.units}` : ""}</div></div>
                  </div>
                  <p>{symbol.description}</p>
                  {symbol.restrictions.length > 0 && <p className="small-note"><strong>Restrictions:</strong> {symbol.restrictions.join("; ")}</p>}
                  {symbol.physicalMeaning && <p className="small-note"><strong>Physical meaning:</strong> {symbol.physicalMeaning}</p>}
                  <div className="muted small-note">{symbol.id}</div>
                </div>
              ))}
            </div>
          )}
        </Card>
        <Card title={`Assumptions (${data.assumptions.length})`} subtitle="Explicit, inferred, and introduced-during-formalization are distinguished.">
          {data.assumptions.length === 0 ? <Empty>No assumptions were recorded for this equation.</Empty> : (
            <div className="assumption-list">
              {data.assumptions.map((assumption) => (
                <div className="assumption-card" key={assumption.id}>
                  <div className="badge-row">
                    <Badge value={assumption.kind} />
                    <Badge value={assumption.explicitInSource ? "explicit in source" : "inferred / not explicit"} tone={assumption.explicitInSource ? "neutral" : "warn"} />
                    {assumption.introducedDuringFormalization && <Badge value="introduced during formalization" tone="warn" />}
                    {assumption.necessaryForTheorem && <Badge value="necessary" tone="info" />}
                  </div>
                  <p className="assumption-statement">{assumption.statement}</p>
                  <p className="small-note">{assumption.explanation}</p>
                  {assumption.leanRepresentation && <code className="inline-code">{assumption.leanRepresentation}</code>}
                  <div className="muted small-note">{assumption.id}</div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {data.derivation && (
        <>
          {data.derivationGraph.length > 0 && (
            <Card title="Derivation graph" subtitle="Directed dependencies; the target is shown relative to upstream derivations.">
              <div className="graph-list">
                {data.derivationGraph.map((node) => (
                  <div key={`${node.id}-${node.relation}`} className={`graph-node ${node.relation}`}>
                    <div className="badge-row"><Badge value={node.relation === "self" ? "target" : "upstream"} tone="info" /><Badge value={node.status} /></div>
                    <Link to={`/derivations/${node.id}`}>{node.title}</Link>
                    <code className="small-code">{node.id}</code>
                  </div>
                ))}
              </div>
            </Card>
          )}
          <DerivationView derivation={data.derivation} />
        </>
      )}

      <Card title="Lean formalization" subtitle="The theorem statement is a distinct object from the textbook claim; fidelity is audited separately.">
        {!data.lean ? <Empty>No Lean declaration has been generated for this equation.</Empty> : (
          <>
            <div className="lean-heading">
              <div>
                <h3><code>{data.lean.declaration.name}</code></h3>
                <div className="muted small-note">{data.lean.declaration.moduleName} · <code>{data.lean.declaration.filePath}</code></div>
              </div>
              <div className="badge-row">
                {verification ? <Badge value={verification.kernelVerified ? "kernel_verified" : "verification_failed"} /> : <Badge value="not run" />}
                {verification?.cacheHit && <Badge value="cache hit" tone="info" />}
                <Link className="button" to={`/lean/${data.lean.declaration.id}`}>Open Lean proof viewer</Link>
              </div>
            </div>
            <SplitProof code={data.lean.declaration.declarationCode} />
            {verification && (
              <>
                <div className="verification-grid">
                  <div><span className="muted">Build</span><code>{verification.buildCommand.join(" ")}</code></div>
                  <div><span className="muted">Exit code</span><strong>{verification.exitCode}</strong></div>
                  <div><span className="muted">Lean</span><code>{verification.actualLeanVersion ?? "unknown"}</code></div>
                  <div><span className="muted">Mathlib</span><code>{verification.actualMathlibRevision ?? "unknown"}</code></div>
                  <div><span className="muted">Placeholders</span><span>{verification.placeholdersFound.length ? verification.placeholdersFound.join(", ") : "none"}</span></div>
                  <div><span className="muted">Axiom dependencies</span><span>{verification.axioms.length ? verification.axioms.join(", ") : "none reported"}</span></div>
                  {verification.customAxioms.length > 0 && <div><span className="muted">Custom axioms</span><strong className="danger">{verification.customAxioms.join(", ")}</strong></div>}
                </div>
                {verification.failureReason && <div className="alert warning"><strong>Verification issue:</strong> {verification.failureReason}</div>}
                <details className="build-output"><summary>Compiler output</summary><pre>{verification.output || "(empty)"}</pre></details>
              </>
            )}
            <p className="muted small-note">Build records are stored independently of the Lean source; the latest verification result is shown here.</p>
          </>
        )}
      </Card>

      <Card title="Semantic review" subtitle="Independent fidelity review; nothing here is inferred from compiler success.">
        <SemanticPanel reviews={data.semanticReviews.length ? data.semanticReviews : data.lean?.semanticReviews ?? []} />
      </Card>

      <Card title="Applicability, assumptions, and limitations">
        <ul className="prose-list">
          {spec?.expectations?.fidelityGaps?.map((gap) => <li key={gap}><strong>Fidelity gap:</strong> {gap}</li>)}
          {spec?.limitations.map((limitation) => <li key={limitation}>{limitation}</li>)}
          {!spec && data.derivation?.unresolvedQuestions.map((question) => <li key={question}><strong>Unresolved:</strong> {question}</li>)}
          {data.assumptions.filter((assumption) => assumption.kind === "physical" || assumption.kind === "empirical").map((assumption) => (
            <li key={assumption.id}><strong>{assumption.kind} assumption:</strong> {assumption.statement} {assumption.introducedDuringFormalization ? "(introduced during formalization)" : ""}</li>
          ))}
        </ul>
        {!spec && !data.derivation && data.assumptions.length === 0 && <Empty>No applicability notes or limitations are recorded.</Empty>}
      </Card>

      <Card title="Human review" subtitle="Acceptance is recorded separately and requires kernel verification plus a passing semantic audit.">
        <ReviewForm equationId={eq.id} reload={reload} />
        {data.humanReviews.length > 0 && (
          <div className="review-history">
            <h3 className="subhead">Recorded human reviews</h3>
            {data.humanReviews.map((review) => (
              <div className="human-review" key={review.id}>
                <div className="badge-row"><Badge value={review.decision} /><Badge value={review.scope} tone="neutral" /><span className="muted small-note">{review.reviewer} · {new Date(review.createdAt).toLocaleString()}</span></div>
                <p>{review.comment || "(no comment)"}</p>
              </div>
            ))}
          </div>
        )}
        <p className="muted small-note">The review form records decisions in SQLite. It does not alter the Lean source.</p>
      </Card>

      {data.relatedEquations.length > 0 && (
        <Card title="Related equations">
          <div className="related-list">
            {data.relatedEquations.map((related) => (
              <Link key={related.id} to={`/equations/${related.id}`} className="related-row">
                <span className="eq-number">{related.equationNumber ? `(${related.equationNumber})` : "unnumbered"}</span>
                <span className="related-formula"><MathText>{related.raw}</MathText></span>
                <Badge value={related.formalizationStatus} />
              </Link>
            ))}
          </div>
        </Card>
      )}
      <p className="muted small-note">Equation ID <code>{eq.id}</code> · source hash tracked by the book record · generated at record level, not silently overwritten.</p>
    </>
  );
}
