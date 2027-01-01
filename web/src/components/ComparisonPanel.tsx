import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type {
  AssumptionRecord,
  BaseDerivation,
  Derivation,
  EquationComparison,
  VerificationResult,
} from "../api";
import { AssumptionStatement, Badge, Card, MathText, RichText } from "./ui";
import { useI18n } from "../i18n";

function ComparisonList({ items }: { items: string[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="comparison-list">
      {items.map((item, index) => (
        <li key={index}><RichText text={item} /></li>
      ))}
    </ul>
  );
}

function ComparisonLabel({ children }: { children: string }) {
  return <div className="comparison-label">{children}</div>;
}


function BaseDerivationBlock({
  derivation,
  baseDerivation,
  assumptions,
  verified,
}: {
  derivation: Derivation | null;
  baseDerivation?: BaseDerivation;
  assumptions: AssumptionRecord[];
  verified: boolean;
}) {
  const { t } = useI18n();
  const approximations = assumptions.filter((a) => a.kind === "approximation" || a.kind === "discretization");
  const requiredAssumptions = assumptions.filter((a) => a.necessaryForTheorem);
  const nodes = baseDerivation?.nodes ?? [];
  const targetEquationId = derivation?.targetEquationId ?? null;
  const premiseNodes = nodes.filter((node) => node.equationId !== targetEquationId);
  const minimalBaseIds = new Set(
    baseDerivation?.minimalBaseIds ?? premiseNodes.map((node) => node.equationId),
  );
  const baseNodes = premiseNodes.filter((node) => minimalBaseIds.has(node.equationId));
  const intermediateCount = premiseNodes.length - baseNodes.length;
  return (
    <div className="lean-derivation">
      <div className="lean-derivation-head">
        <h4>{t("Derivation premises")}</h4>
      </div>
      <p className="lean-derivation-note">{t("The minimal base equations and required hypotheses supporting this result. Intermediate equations that can themselves be derived from this base are omitted.")}</p>
      <div className="derivation-premise-groups">
        <section className="derivation-premise-group">
          <div className="premise-group-title">{t("Base equations")}</div>
          {baseNodes.length === 0 ? (
            <p className="lean-derivation-empty">{t("No base equations were determined for this derivation.")}</p>
          ) : (
            <div className="base-premise-list">
              {baseNodes.map((premise) => (
                <div className="base-premise" key={premise.equationId}>
                  <Link to={`/equations/${premise.equationId}`} className="base-premise-link">
                    {premise.equationNumber ? `(${premise.equationNumber})` : premise.equationId}
                  </Link>
                  <span className="base-premise-raw"><MathText>{premise.raw}</MathText></span>
                  <Badge value={premise.formalizationStatus} tone={premise.formalizationStatus === "extracted" ? "warn" : "good"} />
                </div>
              ))}
            </div>
          )}
        </section>
        <section className="derivation-premise-group">
          <div className="premise-group-title">{t("Required hypotheses (data-range restrictions)")}</div>
          {requiredAssumptions.length === 0 ? (
            <p className="lean-derivation-empty">{t("No required hypotheses were recorded for this theorem.")}</p>
          ) : (
            <>
              <ul className="derivation-hypothesis-list">
                {requiredAssumptions.map((assumption) => (
                  <li key={assumption.id} className="derivation-hypothesis">
                    <div className="derivation-hypothesis-head">
                      <Badge value={assumption.kind} />
                      <Badge value={assumption.explicitInSource ? "explicit in source" : "inferred / not explicit"} tone={assumption.explicitInSource ? "neutral" : "warn"} />
                      {assumption.introducedDuringFormalization && <Badge value="introduced during formalization" tone="warn" />}
                      {assumption.leanRepresentation && (
                        <span className="derivation-hypothesis-lean">
                          <span className="muted">{t("Lean representation:")}</span>{" "}
                          <code className="small-code">{assumption.leanRepresentation}</code>
                        </span>
                      )}
                    </div>
                    <div className="derivation-hypothesis-statement"><AssumptionStatement value={assumption.statement} /></div>
                    {assumption.explanation && <p className="derivation-hypothesis-explanation">{assumption.explanation}</p>}
                  </li>
                ))}
              </ul>
              <p className="muted small-note">{t("The verdict is conditional on these hypotheses; without them the Lean theorem cannot be applied.")}</p>
            </>
          )}
        </section>
      </div>
      {intermediateCount > 0 && (
        <p className="lean-derivation-note">{t("{{count}} intermediate derived equations are shown only in the full derivation below.", { count: intermediateCount })}</p>
      )}
      {approximations.length > 0 ? (
        <p className="base-verdict warn">
          ⚠ {t("Downgraded: relies on explicitly declared approximation/discretization assumptions.")}{" "}
          {approximations.map((a) => a.id.replace(/^.*-assumption-/, "")).join(", ")}
        </p>
      ) : verified ? (
        <p className="base-verdict good">✓ {t("Derivable from the base — Lean kernel verified.")}</p>
      ) : (
        <p className="base-verdict">{t("Not yet formalized.")}</p>
      )}

      <div className="lean-derivation-head">
        <h4>{t("Complete derivation from the base")}</h4>
      </div>
      {nodes.length === 0 ? (
        <p className="lean-derivation-empty">{t("No derivation path was recorded for this equation.")}</p>
      ) : (
        <>
          <p className="base-derived-summary">{t("{{verified}} of {{total}} steps are Lean kernel verified.", { verified: baseDerivation!.kernelVerifiedCount, total: baseDerivation!.total })}</p>
          <ol className="base-derived-list">
            {baseDerivation!.nodes.map((node) => (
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
                ) : node.sourceEquationNumbers.length > 0 ? (
                  <div className="muted small-note">{t("Derived from")} {node.sourceEquationNumbers.map((number) => `(${number})`).join(", ")}</div>
                ) : (
                  <div className="muted small-note">{t("Derived from assumptions recorded below.")}</div>
                )}
                {node.steps.length > 0 && (
                  <details className="base-derived-steps">
                    <summary>{t("Derivation steps ({{count}})", { count: node.steps.length })}</summary>
                    <ol>
                      {node.steps.map((step) => (
                        <li key={step.ordinal}>
                          <div className="derived-step-operation">{step.ordinal}. {step.operation}</div>
                          {(step.previousExpression || step.resultExpression) && (
                            <div className="derived-step-expressions">
                              {step.previousExpression && <MathText>{step.previousExpression}</MathText>}
                              <span className="derived-step-arrow">→</span>
                              {step.resultExpression && <MathText>{step.resultExpression}</MathText>}
                            </div>
                          )}
                          {step.explanation && <div className="muted small-note">{step.explanation}</div>}
                        </li>
                      ))}
                    </ol>
                  </details>
                )}
                {node.assumptions.length > 0 && (
                  <details className="base-derived-assumptions">
                    <summary>{t("Assumptions ({{count}})", { count: node.assumptions.length })}</summary>
                    <ul>
                      {node.assumptions.map((assumption) => (
                        <li key={assumption.id}><Badge value={assumption.kind} /> <AssumptionStatement value={assumption.statement} />{assumption.introducedDuringFormalization ? ` ${t("(introduced during formalization)")}` : ""}</li>
                      ))}
                    </ul>
                  </details>
                )}
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}

export function ComparisonPanel({
  comparison,
  verification,
  rawFormula,
  sourceContext,
  assumptions,
  theoremName,
  declarationId,
  derivation,
  baseDerivation,
}: {
  comparison: EquationComparison;
  verification: VerificationResult | null;
  rawFormula: string;
  sourceContext: string;
  assumptions: AssumptionRecord[];
  theoremName: string | null;
  declarationId: string | null;
  derivation: Derivation | null;
  baseDerivation?: BaseDerivation;
}) {
  const { t, locale } = useI18n();
  const sourceContent = comparison.source?.[locale] ?? null;
  const leanContent = comparison.lean?.[locale] ?? null;
  const verified = Boolean(verification?.kernelVerified);
  const sourceDescription = sourceContent?.description ?? null;
  const contextIsLong = sourceContext.length > 280;
  const [contextExpanded, setContextExpanded] = useState(true);
  useEffect(() => {
    setContextExpanded(true);
  }, [sourceContext]);
  const sourcePrerequisites = sourceContent?.prerequisites ?? assumptions
    .filter((assumption) => !assumption.introducedDuringFormalization)
    .map((assumption) => assumption.statement)
    .filter(Boolean);
  const correction = sourceContent?.correction ?? null;
  const sourceFormula = correction ? correction.original : rawFormula;
  const status = verified
    ? "kernel_verified"
    : verification
      ? "verification_failed"
      : "not run";

  return (
    <Card
      title={t("Source ↔ Lean comparison")}
      subtitle={t("Compare the source statement with what Lean actually requires. The full Lean side is shown only after the latest Lean kernel verification succeeds.")}
      className="comparison-card"
    >
      <div className="comparison-grid">
        <section className="comparison-pane source" aria-label={t("Original source")}>
          <div className="comparison-pane-head">
            <div className="comparison-pane-title">
              <span className="comparison-dot" aria-hidden="true" />
              <h3>{t("Original source")}</h3>
            </div>
            {correction && <span className="badge warn">{t("Correction marked")}</span>}
          </div>

          <div className="comparison-formula-block">
            <ComparisonLabel>{correction ? t("Original (as written)") : t("Original source formula")}</ComparisonLabel>
            <div className="comparison-formula">
              <MathText block>{sourceFormula}</MathText>
            </div>
          </div>

          {correction && (
            <div className="comparison-correction">
              <div className="comparison-correction-head">
                <ComparisonLabel>{t("Corrected formula")}</ComparisonLabel>
              </div>
              <div className="comparison-corrected-formula">
                <MathText block>{correction.corrected}</MathText>
              </div>
              <p className="comparison-correction-reason">{correction.reason}</p>
            </div>
          )}

          {sourceDescription && (
            <div className="comparison-description-block">
              <ComparisonLabel>{t("Source description")}</ComparisonLabel>
              <div className="comparison-description"><RichText text={sourceDescription} /></div>
            </div>
          )}

          <div className="comparison-context-block">
            <ComparisonLabel>{t("Original context excerpt")}</ComparisonLabel>
            <div className={`comparison-context ${contextIsLong && !contextExpanded ? "is-collapsed" : ""}`}>
              {sourceContext ? (
                <RichText text={sourceContext} />
              ) : (
                <span className="muted">{t("No surrounding prose was captured.")}</span>
              )}
            </div>
            {contextIsLong && (
              <button
                type="button"
                className="comparison-context-toggle"
                aria-expanded={contextExpanded}
                onClick={() => setContextExpanded((value) => !value)}
              >
                {contextExpanded ? t("Show less") : t("Show full context")}
              </button>
            )}
          </div>

          {sourcePrerequisites.length > 0 && (
            <div className="comparison-list-block">
              <ComparisonLabel>{t("Source prerequisites")}</ComparisonLabel>
              <ComparisonList items={sourcePrerequisites} />
            </div>
          )}
        </section>

        <section className={`comparison-pane lean ${verified ? "" : "blocked"}`} aria-label={t("Lean formalization")}>
          <div className="comparison-pane-head">
            <div className="comparison-pane-title">
              <span className="comparison-dot" aria-hidden="true" />
              <h3>{t("Lean formalization")}</h3>
            </div>
            <Badge value={status} />
          </div>

          {verified && leanContent ? (
            <>
              <div className="comparison-formula-block">
                <ComparisonLabel>{t("Lean formula")}</ComparisonLabel>
                <div className="comparison-formula lean-formula">
                  {leanContent.formula.map((formula, index) => (
                    <div className="comparison-formula-line" key={index}>
                      <MathText block>{formula}</MathText>
                    </div>
                  ))}
                </div>
              </div>
              {leanContent.prerequisites.length > 0 && (
                <div className="comparison-list-block">
                  <ComparisonLabel>{t("Lean prerequisites")}</ComparisonLabel>
                  <ComparisonList items={leanContent.prerequisites} />
                </div>
              )}
              <div className="comparison-evidence">
                {theoremName && (
                  <span>{t("Verified theorem")} <code>{theoremName}</code></span>
                )}
                {declarationId && (
                  <Link to={`/lean/${declarationId}`}>{t("Open Lean proof viewer")}</Link>
                )}
              </div>
            </>
          ) : verified ? null : (
            <div className="comparison-gate">
              {verification
                ? t("The latest Lean verification failed, so the Lean formula and required assumptions are hidden.")
                : t("This equation has no Lean verification, so its Lean formula and required assumptions are hidden.")}
            </div>
          )}
          <BaseDerivationBlock derivation={derivation} baseDerivation={baseDerivation} assumptions={assumptions} verified={verified} />
        </section>
      </div>
    </Card>
  );
}
