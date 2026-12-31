import { useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { postJson, useApi, type EquationDetail, type SemanticReview } from "../api";
import { Badge, Breadcrumbs, Card, ConfidencePill, Empty, ErrorBox, Expression, Loading, MathText, PageHeader, RichText, SourceMeta } from "../components/ui";
import { DerivationView } from "../components/DerivationView";
import { NarrativeModule } from "../components/NarrativeModule";
import { ComparisonPanel } from "../components/ComparisonPanel";
import { useI18n } from "../i18n";

function SplitProof({ code }: { code: string }) {
  const { t } = useI18n();
  const marker = code.indexOf(":=");
  if (marker < 0) return <pre className="lean-code">{code}</pre>;
  return (
    <>
      <div className="code-label">{t("Theorem statement")}</div>
      <pre className="lean-code statement-code">{code.slice(0, marker).trimEnd()}</pre>
      <div className="code-label">{t("Proof code")}</div>
      <pre className="lean-code proof-code">{code.slice(marker)}</pre>
    </>
  );
}

function SemanticPanel({ reviews }: { reviews: SemanticReview[] }) {
  const { t, label, formatDate } = useI18n();
  if (reviews.length === 0) {
    return <Empty>{t("No semantic review has been recorded. Kernel verification alone is not semantic approval.")}</Empty>;
  }
  const latest = reviews.find((review) => review.reviewMethod !== "rule_audit") ?? reviews[0]!;
  const checks = Object.entries(latest.checks);
  return (
    <>
      <div className="review-meta">
        <Badge value={latest.status} />
        <Badge value={latest.reviewMethod} />
        <span className="muted">{label(latest.reviewerRole)} · {latest.reviewerProvider} / {latest.reviewerModel}</span>
        <span className="muted">{formatDate(latest.createdAt)}</span>
      </div>
      {latest.recommendation && (
        <p><strong>{t("Recommendation")}:</strong> <code>{latest.recommendation}</code></p>
      )}
      {latest.status === "changes_requested" && (
        <div className="notice">
          {t("This review requested changes. The checks marked ✕ below are the failed checks; the findings explain why.")}
        </div>
      )}
      {latest.reviewMethod === "rule_audit" && (
        <div className="notice">
          {t("A rule audit is an independent mechanical pre-check. Passing it does not prove semantic equivalence and does not set")} <code>semantic_reviewed</code>{t(". Only a separately recorded model or human semantic review can do that.")}
        </div>
      )}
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
          <h3 className="subhead">{t("Findings")}</h3>
          <ul className="findings">
            {latest.findings.map((finding) => <li key={finding}>{finding}</li>)}
          </ul>
        </>
      )}
      {latest.additionalAssumptions.length > 0 && (
        <p><strong>{t("Additional assumptions identified:")}</strong> <code>{latest.additionalAssumptions.join(", ")}</code></p>
      )}
      {reviews.length > 1 && <p className="muted small-note">{t("{{count}} earlier review record(s) are retained in the database and review history.", { count: reviews.length - 1 })}</p>}
    </>
  );
}

function ReviewForm({ equationId, reload }: { equationId: string; reload: () => void }) {
  const { t } = useI18n();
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
      setMessage(t("Review recorded. The equation status and review history were refreshed."));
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
          <span>{t("Reviewer")}</span>
          <input value={reviewer} onChange={(event) => setReviewer(event.target.value)} required />
        </label>
        <label>
          <span>{t("Decision")}</span>
          <select value={decision} onChange={(event) => setDecision(event.target.value as typeof decision)}>
            <option value="accept">{t("Accept semantic review")}</option>
            <option value="request_changes">{t("Request changes")}</option>
            <option value="reject">{t("Reject")}</option>
          </select>
        </label>
      </div>
      <label>
        <span>{t("Comment and rationale")}</span>
        <textarea value={comment} onChange={(event) => setComment(event.target.value)} rows={3} placeholder={t("Record what you checked, including source fidelity and any assumption you accept or reject.")} />
      </label>
      <div className="form-actions">
        <button className="button primary" type="submit" disabled={busy}>{busy ? t("Recording…") : t("Record review")}</button>
        <span className="muted small-note">{t("Acceptance requires a passing semantic audit and kernel verification.")}</span>
      </div>
      {message && <div className="alert good">{message}</div>}
      {error && <div className="alert warning">{error}</div>}
    </form>
  );
}

export function EquationPage() {
  const { t, label, formatDate } = useI18n();
  const { equationId } = useParams();
  const { data, loading, error, reload } = useApi<EquationDetail>(equationId ? `/api/equations/${equationId}` : null);
  if (loading) return <Loading label={t("Loading formula record…")} />;
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Empty>{t("Equation not found.")}</Empty>;
  const { equation: eq } = data;
  const verification = data.lean?.latestVerification ?? null;
  const spec = data.formalizationSpec;
  const semanticLatest = data.semanticReviews.find((review) => review.reviewMethod !== "rule_audit") ?? data.semanticReviews[0] ?? data.lean?.semanticReviews?.[0] ?? null;
  const failedSemanticChecks = semanticLatest
    ? Object.entries(semanticLatest.checks).filter(([, value]) => value === false).map(([key]) => key)
    : [];
  return (
    <>
      <Breadcrumbs items={[
        { label: t("Books"), to: "/books" },
        ...(data.book ? [{ label: data.book.title, to: `/books/${data.book.id}` }] : []),
        { label: `§ ${eq.source.section ?? t("unknown")}`, to: `/equations?sectionId=${eq.sectionId ?? ""}` },
        { label: eq.source.equationNumber ? `(${eq.source.equationNumber})` : t("unnumbered equation") },
      ]} />
      <PageHeader
        title={eq.source.equationNumber ? t("Equation ({{number}})", { number: eq.source.equationNumber }) : t("Unnumbered equation")}
        subtitle={<><Badge value={eq.category} /> <span className="subtitle-sep">·</span> {data.chapter ? t("Chapter {{number}}: {{title}}", { number: data.chapter.number, title: data.chapter.title }) : eq.chapterId}</>}
        actions={<Link className="button" to="/assumptions">{t("Assumption explorer")}</Link>}
      />
      <div className="status-strip">
        <div><span className="status-label">{t("Formalization")}</span><Badge value={eq.formalizationStatus} /></div>
        <div><span className="status-label">{t("Semantic")}</span><Badge value={eq.semanticStatus} /></div>
        <div><span className="status-label">{t("Extraction")}</span><ConfidencePill value={eq.extractionConfidence} /></div>
        <div><span className="status-label">{t("Lean kernel")}</span>{verification?.kernelVerified ? <Badge value="kernel_verified" tone="good" /> : <Badge value={verification ? "verification_failed" : "not run"} />}</div>
        <div><span className="status-label">{t("Provenance")}</span><code>{label(spec?.provenance ?? "catalogued")}</code></div>
      </div>

      {eq.semanticStatus === "changes_requested" && semanticLatest && (
        <div className="notice">
          <strong>{t("Semantic review requested changes:")}</strong>{" "}
          {t("{{failed}} of {{total}} checks failed: {{checks}}", {
            failed: failedSemanticChecks.length,
            total: Object.keys(semanticLatest.checks).length,
            checks: failedSemanticChecks.join(", "),
          })}{" "}
          <a href="#semantic-review">{t("See the review findings")}</a>
        </div>
      )}

      {data.comparison && (
        <ComparisonPanel
          comparison={data.comparison}
          verification={verification}
          rawFormula={eq.raw}
          sourceContext={eq.surroundingText}
          assumptions={data.assumptions}
          theoremName={data.lean?.declaration.name ?? null}
          declarationId={data.lean?.declaration.id ?? null}
        />
      )}

      {data.narrative && (
        <NarrativeModule
          narrative={data.narrative}
          verification={verification}
          semanticStatus={eq.semanticStatus}
          theoremName={data.lean?.declaration.name ?? null}
          declarationId={data.lean?.declaration.id ?? null}
        />
      )}

      <div className="two-column wide-left">
        <Card title={t("Original source expression")} subtitle={t("Preserved exactly as extracted; not replaced by a guessed formula.")}>
          <div className="formula-hero"><MathText block>{eq.raw}</MathText></div>
          <SourceMeta location={eq.source} />
          {eq.extractionNotes && <p className="muted small-note">{eq.extractionNotes}</p>}
          {eq.notFormalizedReason && <div className="notice"><strong>{t("Formalization note:")}</strong> {eq.notFormalizedReason}</div>}
        </Card>
        <Card title={t("Normalized expression")}>
          <Expression value={eq.normalized} block />
          <p className="muted small-note">{t("Normalization is whitespace/LaTeX cleanup only. It is not a semantic interpretation.")}</p>
        </Card>
      </div>

      <Card title={t("Surrounding explanatory text")} subtitle={t("The comparison surface for the semantic reviewer.")}>
        <RichText text={eq.surroundingText || t("No surrounding prose was captured.")} />
      </Card>

      <Card title={t("Source data and extraction evidence")}>
        <dl className="meta-grid">
          <dt>{t("Source file")}</dt><dd><code>{eq.source.sourceFile}</code></dd>
          <dt>{t("Section")}</dt><dd>{eq.source.section ? `§${eq.source.section}` : t("unknown")}</dd>
          <dt>{t("Equation number")}</dt><dd>{eq.source.equationNumber ? `(${eq.source.equationNumber})` : t("none recovered")}</dd>
          <dt>{t("Page")}</dt><dd>{eq.source.page === null ? t("not available in source extraction") : eq.source.page}</dd>
          <dt>{t("Line range")}</dt><dd>{eq.source.lineStart}{eq.source.lineEnd && eq.source.lineEnd !== eq.source.lineStart ? `–${eq.source.lineEnd}` : ""}</dd>
          <dt>{t("Notation origin")}</dt><dd><Badge value={eq.notationOrigin} /></dd>
          <dt>{t("Detected variables")}</dt><dd>{eq.variables.length ? eq.variables.join(", ") : t("none detected")}</dd>
          <dt>{t("Detected units")}</dt><dd>{eq.units.length ? eq.units.join(", ") : t("not recorded")}</dd>
        </dl>
      </Card>

      <div className="two-column">
        <Card title={t("Symbols ({{count}})", { count: data.symbols.length })} subtitle={t("Scoped to this chapter/local use; notation alone never merges meanings.")}>
          {data.symbols.length === 0 ? <Empty>{t("No symbol definitions were recorded for this equation.")}</Empty> : (
            <div className="symbol-list">
              {data.symbols.map((symbol) => (
                <div className="symbol-card" key={symbol.id}>
                  <div className="symbol-head">
                    <span className="symbol-notation"><MathText>{symbol.notation}</MathText></span>
                    <div><strong>{symbol.name}</strong><div className="muted small-note">{label(symbol.objectKind)}{symbol.mathType ? ` · ${symbol.mathType}` : ""}{symbol.units ? ` · ${symbol.units}` : ""}</div></div>
                  </div>
                  <p>{symbol.description}</p>
                  {symbol.restrictions.length > 0 && <p className="small-note"><strong>{t("Restrictions:")}</strong> {symbol.restrictions.join("; ")}</p>}
                  {symbol.physicalMeaning && <p className="small-note"><strong>{t("Physical meaning:")}</strong> {symbol.physicalMeaning}</p>}
                  <div className="muted small-note">{symbol.id}</div>
                </div>
              ))}
            </div>
          )}
        </Card>
        <Card title={t("Assumptions ({{count}})", { count: data.assumptions.length })} subtitle={t("Explicit, inferred, and introduced-during-formalization are distinguished.")}>
          {data.assumptions.length === 0 ? <Empty>{t("No assumptions were recorded for this equation.")}</Empty> : (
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
        <Card
          title={t("Derivation base")}
          subtitle={t("Premise equations this result is derived from, with their Lean status; the verdict states whether the result follows from this base.")}
        >
          {(data.derivation?.sourceEquations?.length ?? 0) === 0 ? (
            <Empty>{t("No premise equations were recorded for this derivation.")}</Empty>
          ) : (
            <div className="base-premise-list">
              {data.derivation!.sourceEquations!.map((premise) => (
                <div className="base-premise" key={premise.id}>
                  <Link to={`/equations/${premise.id}`} className="base-premise-link">
                    {premise.equationNumber ? `(${premise.equationNumber})` : premise.id}
                  </Link>
                  <span className="base-premise-raw"><MathText>{premise.raw}</MathText></span>
                  <Badge value={premise.formalizationStatus} tone={premise.formalizationStatus === "extracted" ? "warn" : "good"} />
                </div>
              ))}
            </div>
          )}
          {(() => {
            const approximations = data.assumptions.filter((a) => a.kind === "approximation" || a.kind === "discretization");
            const kernelOk = ["kernel_verified", "semantic_reviewed", "formalization_pending"].includes(data.equation.formalizationStatus);
            if (approximations.length > 0) {
              return (
                <p className="base-verdict warn">
                  ⚠ {t("Downgraded: relies on explicitly declared approximation/discretization assumptions.")}
                  {" "}{approximations.map((a) => a.id.replace(/^.*-assumption-/, "")).join(", ")}
                </p>
              );
            }
            if (kernelOk) {
              return <p className="base-verdict good">✓ {t("Derivable from the base — Lean kernel verified.")}</p>;
            }
            return <p className="base-verdict">{t("Not yet formalized.")}</p>;
          })()}
        </Card>
        <Card
          title={t("Complete derivation from the base")}
          subtitle={t("Every step from the base premises to this equation, in dependency order; each step is a Lean theorem with its latest verification result.")}
        >
          {(data.baseDerivation?.nodes.length ?? 0) === 0 ? (
            <Empty>{t("No derivation path was recorded for this equation.")}</Empty>
          ) : (
            <>
              <p className="base-derived-summary">{t("{{verified}} of {{total}} steps are Lean kernel verified.", { verified: data.baseDerivation!.kernelVerifiedCount, total: data.baseDerivation!.total })}</p>
              <ol className="base-derived-list">
                {data.baseDerivation!.nodes.map((node) => (
                  <li className={`base-derived-node${node.isBase ? " is-base" : ""}`} key={node.equationId}>
                    <div className="base-derived-head">
                      <Link to={`/equations/${node.equationId}`} className="base-derived-link">
                        {node.equationNumber ? `(${node.equationNumber})` : node.equationId}
                      </Link>
                      {node.isBase && <Badge value="base" tone="info" />}
                      <Badge value={node.kernelVerified === true ? "kernel_verified" : node.kernelVerified === false ? "verification_failed" : "not run"} />
                      {node.theoremName && <code className="small-code">{node.theoremName}</code>}
                    </div>
                    <div className="base-derived-raw"><MathText>{node.raw}</MathText></div>
                    {node.isBase ? (
                      <div className="muted small-note">{t("Base: no earlier equation is required; the premises are the assumptions listed below.")}</div>
                    ) : (
                      <div className="muted small-note">{t("Derived from")} {node.sourceEquationNumbers.map((number) => `(${number})`).join(", ")}</div>
                    )}
                    {node.steps.length > 0 && (
                      <div className="muted small-note">{node.steps.map((step) => step.operation).join(" → ")}</div>
                    )}
                    {node.assumptions.length > 0 && (
                      <details className="base-derived-assumptions">
                        <summary>{t("Assumptions ({{count}})", { count: node.assumptions.length })}</summary>
                        <ul>
                          {node.assumptions.map((assumption) => (
                            <li key={assumption.id}><Badge value={assumption.kind} /> {assumption.statement}{assumption.introducedDuringFormalization ? ` ${t("(introduced during formalization)")}` : ""}</li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </li>
                ))}
              </ol>
            </>
          )}
        </Card>

      </div>

      {data.derivation && (
        <>
          {data.derivationGraph.length > 0 && (
            <Card title={t("Derivation graph")} subtitle={t("Directed dependencies; the target is shown relative to upstream derivations.")}>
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

      {(data.derivationChainPaths ?? []).length > 0 && (
        <Card
          title={t("Source reasoning paths")}
          subtitle={t("Candidate paths assembled from explicit citations and LLM-proposed parent links. They are not Lean-checked chains.")}
        >
          <div className="notice">
            <strong>{t("Candidate only.")}</strong>{" "}
            {t("These paths connect candidate source links. A root is where the extracted graph stops, not a claim that the equation is an axiom.")}
          </div>
          <div className="chain-path-list">
            {(data.derivationChainPaths ?? []).map((path, pathIndex) => (
              <div className="chain-path" key={path.id}>
                <div className="badge-row">
                  <Badge value="candidate" tone="warn" />
                  <span className="muted small-note">{t("Path {{number}}", { number: pathIndex + 1 })}</span>
                </div>
                <div className="chain-path-sequence">
                  {path.edges.map((edge, edgeIndex) => (
                    <span className="chain-hop" key={edge.id}>
                      {edgeIndex === 0 && (
                        <Link to={`/equations/${edge.source.id}`}>{edge.source.equationNumber ? t("Equation ({{number}})", { number: edge.source.equationNumber }) : t("Unnumbered equation")}</Link>
                      )}
                      <span className="chain-arrow">{label(edge.relation)} →</span>
                      <Link to={`/equations/${edge.target.id}`}>{edge.target.equationNumber ? t("Equation ({{number}})", { number: edge.target.equationNumber }) : t("Unnumbered equation")}</Link>
                    </span>
                  ))}
                </div>
                <details className="chain-path-evidence">
                  <summary>{t("Step evidence")}</summary>
                  <ol className="chain-path-steps">
                    {path.edges.map((edge) => (
                      <li key={edge.id}>
                        <div className="badge-row">
                          <Badge value={edge.origin} tone={edge.origin === "explicit_reference" ? "info" : "warn"} />
                          <span className="muted small-note">{label(edge.relation)}</span>
                          <span className="muted small-note">{t("Lines {{range}}", { range: edge.evidenceLineStart === edge.evidenceLineEnd ? String(edge.evidenceLineStart) : `${edge.evidenceLineStart}–${edge.evidenceLineEnd}` })}</span>
                        </div>
                        {edge.rationale && <p><strong>{t("Rationale:")}</strong> {edge.rationale}</p>}
                        <RichText text={edge.evidenceText} />
                        {(edge.model || edge.promptVersion) && <div className="muted small-note">{edge.model ?? ""}{edge.promptVersion ? ` · ${edge.promptVersion}` : ""}</div>}
                      </li>
                    ))}
                  </ol>
                </details>
              </div>
            ))}
          </div>
        </Card>
      )}

      {(data.derivationChainCandidates.incoming.length > 0 || data.derivationChainCandidates.outgoing.length > 0) && (
        <Card
          title={t("Candidate derivation links from source text")}
          subtitle={t("Explicit citations and LLM-proposed parent links. These are not Lean-verified derivation steps.")}
        >
          <div className="notice">
            <strong>{t("Candidate only.")}</strong>{" "}
            {t("Candidate only. Explicit citations are deterministic; LLM-proposed links are provisional judgments. Neither is a Lean-checked derivation step.")}
          </div>
          {data.derivationChainCandidates.incoming.length > 0 && (
            <>
              <h3 className="subhead">{t("Incoming cited sources")}</h3>
              <div className="graph-list chain-candidate-list">
                {data.derivationChainCandidates.incoming.map((link) => (
                  <div key={link.id} className="graph-node depends_on chain-candidate">
                    <div className="badge-row">
                      <Badge value="candidate" tone="warn" />
                      {link.origin !== "explicit_reference" && <Badge value={link.origin} tone="info" />}
                      <span className="muted small-note">{t("Lines {{range}}", { range: link.evidenceLineStart === link.evidenceLineEnd ? String(link.evidenceLineStart) : `${link.evidenceLineStart}–${link.evidenceLineEnd}` })}</span>
                      {link.referenceText && <code>{link.referenceText}</code>}
                      <span className="muted small-note">{label(link.relation)}</span>
                    </div>
                    <div>
                      <Link to={`/equations/${link.source.id}`}>{link.source.equationNumber ? t("Equation ({{number}})", { number: link.source.equationNumber }) : t("Unnumbered equation")}</Link>
                      {" → "}{t("this equation")}
                    </div>
                    {link.rationale && <p><strong>{t("Rationale:")}</strong> {link.rationale}</p>}
                    <RichText text={link.evidenceText} />
                    {link.model && <div className="muted small-note">{link.model}{link.promptVersion ? ` · ${link.promptVersion}` : ""}</div>}
                    <Link to={`/equations/${link.source.id}`}>{t("Open source equation")}</Link>
                  </div>
                ))}
              </div>
            </>
          )}
          {data.derivationChainCandidates.outgoing.length > 0 && (
            <>
              <h3 className="subhead">{t("Equations that cite this equation")}</h3>
              <div className="graph-list chain-candidate-list">
                {data.derivationChainCandidates.outgoing.map((link) => (
                  <div key={link.id} className="graph-node self chain-candidate">
                    <div className="badge-row">
                      <Badge value="candidate" tone="warn" />
                      {link.origin !== "explicit_reference" && <Badge value={link.origin} tone="info" />}
                      <span className="muted small-note">{t("Lines {{range}}", { range: link.evidenceLineStart === link.evidenceLineEnd ? String(link.evidenceLineStart) : `${link.evidenceLineStart}–${link.evidenceLineEnd}` })}</span>
                      {link.referenceText && <code>{link.referenceText}</code>}
                      <span className="muted small-note">{label(link.relation)}</span>
                    </div>
                    <div>
                      {t("this equation")}{" → "}
                      <Link to={`/equations/${link.target.id}`}>{link.target.equationNumber ? t("Equation ({{number}})", { number: link.target.equationNumber }) : t("Unnumbered equation")}</Link>
                    </div>
                    {link.rationale && <p><strong>{t("Rationale:")}</strong> {link.rationale}</p>}
                    <RichText text={link.evidenceText} />
                    {link.model && <div className="muted small-note">{link.model}{link.promptVersion ? ` · ${link.promptVersion}` : ""}</div>}
                    <Link to={`/equations/${link.target.id}`}>{t("Open target equation")}</Link>
                  </div>
                ))}
              </div>
            </>
          )}
        </Card>
      )}

      <Card title={t("Lean formalization")} subtitle={t("The theorem statement is a distinct object from the textbook claim; fidelity is audited separately.")}>
        {!data.lean ? <Empty>{t("No Lean declaration has been generated for this equation.")}</Empty> : (
          <>
            <div className="lean-heading">
              <div>
                <h3><code>{data.lean.declaration.name}</code></h3>
                <div className="muted small-note">{data.lean.declaration.moduleName} · <code>{data.lean.declaration.filePath}</code></div>
              </div>
              <div className="badge-row">
                {verification ? <Badge value={verification.kernelVerified ? "kernel_verified" : "verification_failed"} /> : <Badge value="not run" />}
                {verification?.cacheHit && <Badge value="cache hit" tone="info" />}
                <Link className="button" to={`/lean/${data.lean.declaration.id}`}>{t("Open Lean proof viewer")}</Link>
              </div>
            </div>
            <SplitProof code={data.lean.declaration.declarationCode} />
            {verification && (
              <>
                <div className="verification-grid">
                  <div><span className="muted">{t("Build")}</span><code>{verification.buildCommand.join(" ")}</code></div>
                  <div><span className="muted">{t("Exit code")}</span><strong>{verification.exitCode}</strong></div>
                  <div><span className="muted">{t("Lean")}</span><code>{verification.actualLeanVersion ?? t("unknown")}</code></div>
                  <div><span className="muted">{t("Mathlib")}</span><code>{verification.actualMathlibRevision ?? t("unknown")}</code></div>
                  <div><span className="muted">{t("Placeholders")}</span><span>{verification.placeholdersFound.length ? verification.placeholdersFound.join(", ") : t("none")}</span></div>
                  <div><span className="muted">{t("Axiom dependencies")}</span><span>{verification.axioms.length ? verification.axioms.join(", ") : t("none reported")}</span></div>
                  {verification.customAxioms.length > 0 && <div><span className="muted">{t("Custom axioms")}</span><strong className="danger">{verification.customAxioms.join(", ")}</strong></div>}
                </div>
                {verification.failureReason && <div className="alert warning"><strong>{t("Verification issue:")}</strong> {verification.failureReason}</div>}
                <details className="build-output"><summary>{t("Compiler output")}</summary><pre>{verification.output || t("(empty)")}</pre></details>
              </>
            )}
            <p className="muted small-note">{t("Build records are stored independently of the Lean source; the latest verification result is shown here.")}</p>
          </>
        )}
      </Card>

      <div id="semantic-review">
        <Card title={t("Semantic review")} subtitle={t("Independent fidelity review; nothing here is inferred from compiler success.")}>
          <SemanticPanel reviews={data.semanticReviews.length ? data.semanticReviews : data.lean?.semanticReviews ?? []} />
        </Card>
      </div>

      <Card title={t("Applicability, assumptions, and limitations")}>
        <ul className="prose-list">
          {spec?.expectations?.fidelityGaps?.map((gap) => <li key={gap}><strong>{t("Fidelity gap:")}</strong> {gap}</li>)}
          {spec?.limitations.map((limitation) => <li key={limitation}>{limitation}</li>)}
          {!spec && data.derivation?.unresolvedQuestions.map((question) => <li key={question}><strong>{t("Unresolved:")}</strong> {question}</li>)}
          {data.assumptions.filter((assumption) => assumption.kind === "physical" || assumption.kind === "empirical").map((assumption) => (
            <li key={assumption.id}><strong>{t("{{kind}} assumption:", { kind: label(assumption.kind) })}</strong> {assumption.statement} {assumption.introducedDuringFormalization ? t("(introduced during formalization)") : ""}</li>
          ))}
        </ul>
        {!spec && !data.derivation && data.assumptions.length === 0 && <Empty>{t("No applicability notes or limitations are recorded.")}</Empty>}
      </Card>

      <Card title={t("Human review")} subtitle={t("Acceptance is recorded separately and requires kernel verification plus a passing semantic audit.")}>
        <ReviewForm equationId={eq.id} reload={reload} />
        {data.humanReviews.length > 0 && (
          <div className="review-history">
            <h3 className="subhead">{t("Recorded human reviews")}</h3>
            {data.humanReviews.map((review) => (
              <div className="human-review" key={review.id}>
                <div className="badge-row"><Badge value={review.decision} /><Badge value={review.scope} tone="neutral" /><span className="muted small-note">{review.reviewer} · {formatDate(review.createdAt)}</span></div>
                <p>{review.comment || t("(no comment)")}</p>
              </div>
            ))}
          </div>
        )}
        <p className="muted small-note">{t("The review form records decisions in SQLite. It does not alter the Lean source.")}</p>
      </Card>

      {data.relatedEquations.length > 0 && (
        <Card title={t("Related equations")}>
          <div className="related-list">
            {data.relatedEquations.map((related) => (
              <Link key={related.id} to={`/equations/${related.id}`} className="related-row">
                <span className="eq-number">{related.equationNumber ? `(${related.equationNumber})` : t("unnumbered")}</span>
                <span className="related-formula"><MathText>{related.raw}</MathText></span>
                <Badge value={related.formalizationStatus} />
              </Link>
            ))}
          </div>
        </Card>
      )}
      <p className="muted small-note">{t("Equation ID")} <code>{eq.id}</code> · {t("source hash tracked by the book record")} · {t("generated at record level, not silently overwritten.")}</p>
    </>
  );
}
