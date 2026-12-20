import { Link, useParams } from "react-router-dom";
import { useApi, type LeanDeclaration, type SemanticReview, type VerificationResult } from "../api";
import { Badge, Breadcrumbs, Card, Empty, ErrorBox, Loading, PageHeader } from "../components/ui";
import { useI18n } from "../i18n";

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
  const { t, label, formatDate } = useI18n();
  const { declarationId } = useParams();
  const { data, loading, error } = useApi<LeanDetail>(declarationId ? `/api/lean-declarations/${declarationId}` : null);
  if (loading) return <Loading label={t("Loading Lean proof record…")} />;
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Empty>{t("Lean declaration not found.")}</Empty>;
  const { declaration, latestVerification } = data;
  return (
    <>
      <Breadcrumbs items={[
        { label: t("Books"), to: "/books" },
        ...(data.equation ? [{ label: data.equation.equationNumber ? `(${data.equation.equationNumber})` : t("source equation"), to: `/equations/${data.equation.id}` }] : []),
        { label: t("Lean declaration") },
      ]} />
      <PageHeader
        title={declaration.name}
        subtitle={<><Badge value={latestVerification?.kernelVerified ? "kernel_verified" : latestVerification ? "verification_failed" : "not run"} /> <span className="subtitle-sep">·</span> <code>{declaration.moduleName}</code></>}
        actions={data.equation ? <Link className="button" to={`/equations/${data.equation.id}`}>{t("Back to equation")}</Link> : undefined}
      />
      <div className="two-column">
        <Card title={t("Source provenance")} subtitle={t("A kernel result only concerns the exact formal statement below.")}>
          <dl className="meta-grid">
            <dt>{t("Kind")}</dt><dd>{label(declaration.kind)}</dd>
            <dt>{t("File")}</dt><dd><code>{declaration.filePath}</code></dd>
            <dt>{t("Source equations")}</dt><dd>{declaration.sourceEquationNumbers.length ? declaration.sourceEquationNumbers.map((number) => `(${number})`).join(", ") : t("none recorded")}</dd>
            <dt>{t("Formalization provenance")}</dt><dd>{declaration.model ?? t("curated / reviewed fixture")}</dd>
            <dt>{t("Prompt version")}</dt><dd>{declaration.promptVersion ?? t("not applicable")}</dd>
            <dt>{t("Declared Lean")}</dt><dd><code>{declaration.leanVersion ?? t("not recorded")}</code></dd>
            <dt>{t("Declared Mathlib")}</dt><dd><code>{declaration.mathlibRevision ?? t("not recorded")}</code></dd>
          </dl>
          <p className="muted small-note">{t("Declared values are metadata. The authoritative versions are the actual toolchain and manifest values recorded with each verification.")}</p>
        </Card>
        <Card title={t("Verification result")} subtitle={t("The latest build result is stored with its command, versions, axioms, and output.")}>
          {!latestVerification ? <Empty>{t("No verification has been run for this declaration.")}</Empty> : (
            <>
              <div className="status-strip compact-strip">
                <div><span className="status-label">{t("Kernel")}</span><Badge value={latestVerification.kernelVerified ? "kernel_verified" : "not verified"} /></div>
                <div><span className="status-label">{t("Exit code")}</span><strong>{latestVerification.exitCode}</strong></div>
                <div><span className="status-label">{t("Cache")}</span>{latestVerification.cacheHit ? <Badge value="cache hit" tone="info" /> : <Badge value="fresh compile" tone="good" />}</div>
                <div><span className="status-label">{t("Checked")}</span><span>{formatDate(latestVerification.checkedAt)}</span></div>
              </div>
              <dl className="meta-grid">
                <dt>{t("Build command")}</dt><dd><code>{latestVerification.buildCommand.join(" ")}</code></dd>
                <dt>{t("Lean")}</dt><dd><code>{latestVerification.actualLeanVersion ?? t("unknown")}</code> ({t("expected")} <code>{latestVerification.expectedLeanVersion}</code>)</dd>
                <dt>{t("Mathlib")}</dt><dd><code>{latestVerification.actualMathlibRevision ?? t("unknown")}</code> ({t("expected")} <code>{latestVerification.expectedMathlibRevision}</code>)</dd>
                <dt>{t("Theorem present")}</dt><dd>{latestVerification.theoremPresent ? t("yes") : t("no")}</dd>
                <dt>{t("Proof placeholders")}</dt><dd>{latestVerification.placeholdersFound.length ? latestVerification.placeholdersFound.join(", ") : t("none")}</dd>
                <dt>{t("Axiom dependencies")}</dt><dd>{latestVerification.axioms.length ? latestVerification.axioms.join(", ") : t("no axioms reported")}</dd>
                <dt>{t("Project-specific axioms")}</dt><dd>{latestVerification.customAxioms.length ? latestVerification.customAxioms.join(", ") : t("none")}</dd>
              </dl>
              {latestVerification.failureReason && <div className="alert warning"><strong>{t("Failure reason:")}</strong> {latestVerification.failureReason}</div>}
              <details className="build-output"><summary>{t("Build output and diagnostics")}</summary><pre>{latestVerification.output || t("(empty)")}</pre></details>
            </>
          )}
        </Card>
      </div>

      <Card title={t("The Lean source")} subtitle={t("Statement and proof code are byte-for-byte what the recorded build compiled.")}>
        <div className="code-label">{t("Declaration")}</div>
        <pre className="lean-code proof-code">{declaration.declarationCode}</pre>
        <details className="build-output"><summary>{t("Full module, imports, and provenance header")}</summary><pre className="lean-code">{declaration.fullSource}</pre></details>
        <p className="muted small-note">{t("Imports: {{imports}}.", { imports: declaration.imports.join(", ") || t("none") })}</p>
      </Card>

      <div className="two-column">
        <Card title={t("Bounded proof attempts")} subtitle={t("Each repair attempt used actual compiler diagnostics and is retained.")}>
          {data.attempts.length === 0 ? <Empty>{t("No proof attempts yet.")}</Empty> : (
            <div className="attempt-list">
              {data.attempts.map((attempt) => (
                <div className="attempt" key={attempt.id}>
                  <div className="badge-row">
                    <Badge value={t("attempt {{number}}", { number: attempt.attempt })} tone="info" />
                    <Badge value={attempt.success ? "succeeded" : "failed"} />
                    <Badge value={attempt.strategy} tone="neutral" />
                    {attempt.model && <span className="muted">{attempt.model}</span>}
                  </div>
                  {attempt.errorSummary && <p className="small-note">{attempt.errorSummary}</p>}
                  <details><summary>{t("Attempt output")}</summary><pre>{attempt.output || t("(empty)")}</pre></details>
                </div>
              ))}
            </div>
          )}
        </Card>
        <Card title={t("Verification history")} subtitle={t("Older results remain available and are stale-marked by their input hash.")}>
          {data.verificationHistory.length === 0 ? <Empty>{t("No history.")}</Empty> : (
            <ul className="history-list">
              {data.verificationHistory.map((item) => (
                <li key={item.id}>
                  <Badge value={item.kernelVerified ? "kernel_verified" : "not verified"} />
                  <span>{formatDate(item.checkedAt)}</span>
                  <code className="small-code">{item.inputHash.slice(0, 12)}…</code>
                  <span>{item.cacheHit ? t("cache") : t("compile")} · {t("exit {{code}}", { code: item.exitCode ?? "" })}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title={t("Semantic review records")} subtitle={t("A proof viewer must never prompt the reader to mistake kernel acceptance for fidelity.")}>
        {data.semanticReviews.length === 0 ? <Empty>{t("No semantic review for this declaration.")}</Empty> : (
          data.semanticReviews.map((review) => (
            <div key={review.id} className="semantic-mini">
              <div className="badge-row">
                <Badge value={review.status} />
                <Badge value={review.reviewMethod} tone="neutral" />
                <span className="muted">{review.reviewerModel}</span>
                <span className="muted">{formatDate(review.createdAt)}</span>
              </div>
              <ul className="findings">{review.findings.map((finding) => <li key={finding}>{finding}</li>)}</ul>
            </div>
          ))
        )}
      </Card>
    </>
  );
}
