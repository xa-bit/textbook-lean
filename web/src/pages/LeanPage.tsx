import { Link, useParams } from "react-router-dom";
import { useApi, type LeanDeclaration, type SemanticReview, type VerificationResult } from "../api";
import { Badge, Breadcrumbs, Card, Empty, ErrorBox, Loading, PageHeader } from "../components/ui";

interface LeanDetail {
  declaration: LeanDeclaration;
  latestVerification: VerificationResult | null;
  verificationHistory: VerificationResult[];
  attempts: Array<{
    id: string; attempt: number; strategy: string; model: string | null; success: boolean;
    exitCode: number | null; output: string; errorSummary: string | null; createdAt: string;
  }>;
  semanticReviews: SemanticReview[];
  equation: { id: string; equationNumber: string | null; raw: string } | null;
}

export function LeanPage() {
  const { declarationId } = useParams();
  const { data, loading, error } = useApi<LeanDetail>(declarationId ? `/api/lean-declarations/${declarationId}` : null);
  if (loading) return <Loading label="Loading Lean proof record…" />;
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Empty>Lean declaration not found.</Empty>;
  const { declaration, latestVerification } = data;
  return (
    <>
      <Breadcrumbs items={[
        { label: "Books", to: "/books" },
        ...(data.equation ? [{ label: data.equation.equationNumber ? `(${data.equation.equationNumber})` : "source equation", to: `/equations/${data.equation.id}` }] : []),
        { label: "Lean declaration" },
      ]} />
      <PageHeader
        title={declaration.name}
        subtitle={<><Badge value={latestVerification?.kernelVerified ? "kernel_verified" : latestVerification ? "verification_failed" : "not run"} /> <span className="subtitle-sep">·</span> <code>{declaration.moduleName}</code></>}
        actions={data.equation ? <Link className="button" to={`/equations/${data.equation.id}`}>Back to equation</Link> : undefined}
      />
      <div className="two-column">
        <Card title="Source provenance" subtitle="A kernel result only concerns the exact formal statement below.">
          <dl className="meta-grid">
            <dt>Kind</dt><dd>{declaration.kind}</dd>
            <dt>File</dt><dd><code>{declaration.filePath}</code></dd>
            <dt>Source equations</dt><dd>{declaration.sourceEquationNumbers.length ? declaration.sourceEquationNumbers.map((number) => `(${number})`).join(", ") : "none recorded"}</dd>
            <dt>Formalization provenance</dt><dd>{declaration.model ?? "curated / reviewed fixture"}</dd>
            <dt>Prompt version</dt><dd>{declaration.promptVersion ?? "not applicable"}</dd>
            <dt>Declared Lean</dt><dd><code>{declaration.leanVersion ?? "not recorded"}</code></dd>
            <dt>Declared Mathlib</dt><dd><code>{declaration.mathlibRevision ?? "not recorded"}</code></dd>
          </dl>
          <p className="muted small-note">Declared values are metadata. The authoritative versions are the actual toolchain and manifest values recorded with each verification.</p>
        </Card>
        <Card title="Verification result" subtitle="The latest build result is stored with its command, versions, axioms, and output.">
          {!latestVerification ? <Empty>No verification has been run for this declaration.</Empty> : (
            <>
              <div className="status-strip compact-strip">
                <div><span className="status-label">Kernel</span><Badge value={latestVerification.kernelVerified ? "kernel_verified" : "not verified"} /></div>
                <div><span className="status-label">Exit code</span><strong>{latestVerification.exitCode}</strong></div>
                <div><span className="status-label">Cache</span>{latestVerification.cacheHit ? <Badge value="cache hit" tone="info" /> : <Badge value="fresh compile" tone="good" />}</div>
                <div><span className="status-label">Checked</span><span>{new Date(latestVerification.checkedAt).toLocaleString()}</span></div>
              </div>
              <dl className="meta-grid">
                <dt>Build command</dt><dd><code>{latestVerification.buildCommand.join(" ")}</code></dd>
                <dt>Lean</dt><dd><code>{latestVerification.actualLeanVersion ?? "unknown"}</code> (expected <code>{latestVerification.expectedLeanVersion}</code>)</dd>
                <dt>Mathlib</dt><dd><code>{latestVerification.actualMathlibRevision ?? "unknown"}</code> (expected <code>{latestVerification.expectedMathlibRevision}</code>)</dd>
                <dt>Theorem present</dt><dd>{latestVerification.theoremPresent ? "yes" : "no"}</dd>
                <dt>Proof placeholders</dt><dd>{latestVerification.placeholdersFound.length ? latestVerification.placeholdersFound.join(", ") : "none"}</dd>
                <dt>Axiom dependencies</dt><dd>{latestVerification.axioms.length ? latestVerification.axioms.join(", ") : "no axioms reported"}</dd>
                <dt>Project-specific axioms</dt><dd>{latestVerification.customAxioms.length ? latestVerification.customAxioms.join(", ") : "none"}</dd>
              </dl>
              {latestVerification.failureReason && <div className="alert warning"><strong>Failure reason:</strong> {latestVerification.failureReason}</div>}
              <details className="build-output"><summary>Build output and diagnostics</summary><pre>{latestVerification.output || "(empty)"}</pre></details>
            </>
          )}
        </Card>
      </div>

      <Card title="The Lean source" subtitle="Statement and proof code are byte-for-byte what the recorded build compiled.">
        <div className="code-label">Declaration</div>
        <pre className="lean-code proof-code">{declaration.declarationCode}</pre>
        <details className="build-output"><summary>Full module, imports, and provenance header</summary><pre className="lean-code">{declaration.fullSource}</pre></details>
        <p className="muted small-note">Imports: {declaration.imports.join(", ") || "none"}.</p>
      </Card>

      <div className="two-column">
        <Card title="Bounded proof attempts" subtitle="Each repair attempt used actual compiler diagnostics and is retained.">
          {data.attempts.length === 0 ? <Empty>No proof attempts yet.</Empty> : (
            <div className="attempt-list">
              {data.attempts.map((attempt) => (
                <div className="attempt" key={attempt.id}>
                  <div className="badge-row">
                    <Badge value={`attempt ${attempt.attempt}`} tone="info" />
                    <Badge value={attempt.success ? "succeeded" : "failed"} />
                    <Badge value={attempt.strategy} tone="neutral" />
                    {attempt.model && <span className="muted">{attempt.model}</span>}
                  </div>
                  {attempt.errorSummary && <p className="small-note">{attempt.errorSummary}</p>}
                  <details><summary>Attempt output</summary><pre>{attempt.output || "(empty)"}</pre></details>
                </div>
              ))}
            </div>
          )}
        </Card>
        <Card title="Verification history" subtitle="Older results remain available and are stale-marked by their input hash.">
          {data.verificationHistory.length === 0 ? <Empty>No history.</Empty> : (
            <ul className="history-list">
              {data.verificationHistory.map((item) => (
                <li key={item.id}>
                  <Badge value={item.kernelVerified ? "kernel_verified" : "not verified"} />
                  <span>{new Date(item.checkedAt).toLocaleString()}</span>
                  <code className="small-code">{item.inputHash.slice(0, 12)}…</code>
                  <span>{item.cacheHit ? "cache" : "compile"} · exit {item.exitCode}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title="Semantic review records" subtitle="A proof viewer must never prompt the reader to mistake kernel acceptance for fidelity.">
        {data.semanticReviews.length === 0 ? <Empty>No semantic review for this declaration.</Empty> : (
          data.semanticReviews.map((review) => (
            <div key={review.id} className="semantic-mini">
              <div className="badge-row">
                <Badge value={review.status} />
                <Badge value={review.reviewMethod} tone="neutral" />
                <span className="muted">{review.reviewerModel}</span>
                <span className="muted">{new Date(review.createdAt).toLocaleString()}</span>
              </div>
              <ul className="findings">{review.findings.map((finding) => <li key={finding}>{finding}</li>)}</ul>
            </div>
          ))
        )}
      </Card>
    </>
  );
}
