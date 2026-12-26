import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type {
  AssumptionRecord,
  EquationComparison,
  VerificationResult,
} from "../api";
import { Badge, Card, MathText, RichText } from "./ui";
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

export function ComparisonPanel({
  comparison,
  verification,
  rawFormula,
  sourceContext,
  assumptions,
  theoremName,
  declarationId,
}: {
  comparison: EquationComparison;
  verification: VerificationResult | null;
  rawFormula: string;
  sourceContext: string;
  assumptions: AssumptionRecord[];
  theoremName: string | null;
  declarationId: string | null;
}) {
  const { t, locale } = useI18n();
  const sourceContent = comparison.source?.[locale] ?? null;
  const leanContent = comparison.lean?.[locale] ?? null;
  const verified = Boolean(verification?.kernelVerified);
  const sourceDescription = sourceContent?.description ?? null;
  const contextIsLong = sourceContext.length > 280;
  const [contextExpanded, setContextExpanded] = useState(false);
  useEffect(() => {
    setContextExpanded(false);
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
          ) : verified ? (
            <div className="comparison-gate">
              {t("Lean verification passed, but no curated comparison summary has been recorded.")}
            </div>
          ) : (
            <div className="comparison-gate">
              {verification
                ? t("The latest Lean verification failed, so the Lean formula and required assumptions are hidden.")
                : t("This equation has no Lean verification, so its Lean formula and required assumptions are hidden.")}
            </div>
          )}
        </section>
      </div>
    </Card>
  );
}
