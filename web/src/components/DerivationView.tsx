import { Link } from "react-router-dom";
import type { Derivation, DerivationStep } from "../api";
import { Badge, Card, Empty, Expression } from "./ui";
import { useI18n } from "../i18n";

function StepCard({ step, leanDeclarationId, index }: { step: DerivationStep; leanDeclarationId: string | null; index: number }) {
  const { t } = useI18n();
  return (
    <article className="step-card" id={`step-${index + 1}`}>
      <div className="step-head">
        <div className="step-number">{String(index + 1).padStart(2, "0")}</div>
        <div className="step-heading">
          <h4>{step.operation}</h4>
          <div className="badge-row">
            <Badge value={step.provenance} />
            <Badge value={step.verificationStatus} />
          </div>
        </div>
      </div>
      <div className="step-equations">
        <div className="expression-panel">
          <span className="expression-label">{t("Previous expression")}</span>
          <Expression value={step.previousExpression} block />
        </div>
        <div className="step-arrow" aria-hidden="true">↓</div>
        <div className="expression-panel result-panel">
          <span className="expression-label">{t("Resulting expression")}</span>
          <Expression value={step.resultExpression} block />
        </div>
      </div>
      {step.explanation && <p className="step-explanation">{step.explanation}</p>}
      <dl className="step-meta">
        {step.validity && <><dt>{t("Why valid")}</dt><dd>{step.validity}</dd></>}
        {step.definitionsUsed.length > 0 && <><dt>{t("Definitions used")}</dt><dd>{step.definitionsUsed.join(", ")}</dd></>}
        {step.sourceRefs.length > 0 && <><dt>{t("Source references")}</dt><dd>{step.sourceRefs.join(", ")}</dd></>}
        {step.assumptionIds.length > 0 && <><dt>{t("Assumptions")}</dt><dd>{step.assumptionIds.join(", ")}</dd></>}
        {step.leanHelperNames.length > 0 && <><dt>{t("Lean helpers")}</dt><dd>{step.leanHelperNames.join(", ")}</dd></>}
      </dl>
      {leanDeclarationId && (
        <Link className="text-link" to={`/lean/${leanDeclarationId}`}>{t("Open the related Lean declaration →")}</Link>
      )}
    </article>
  );
}

export function DerivationView({ derivation, showTarget = true }: { derivation: Derivation; showTarget?: boolean }) {
  const { t } = useI18n();
  const steps = derivation.steps ?? [];
  return (
    <Card
      title={t("Derivation viewer")}
      subtitle={derivation.title}
      actions={<Badge value={derivation.status} />}
    >
      {showTarget && derivation.target && (
        <div className="target-strip">
          <span className="muted">{t("Target equation")}</span>
          <strong>{derivation.target.equationNumber ? `(${derivation.target.equationNumber})` : t("unnumbered")}</strong>
          <Link to={`/equations/${derivation.target.id}`}>{t("Open target equation")}</Link>
        </div>
      )}
      <p className="derivation-summary">{derivation.summary}</p>
      {derivation.unresolvedQuestions.length > 0 && (
        <div className="alert warning">
          <strong>{t("Unresolved questions.")}</strong> {t("The system will not silently present these as settled:")}
          <ul>{derivation.unresolvedQuestions.map((question) => <li key={question}>{question}</li>)}</ul>
        </div>
      )}
      {derivation.upstream && derivation.upstream.length > 0 && (
        <div className="upstream">
          <span className="muted">{t("Depends on derivations:")}</span>
          {derivation.upstream.map((item) => (
            <Link key={item.id} to={`/derivations/${item.id}`}>{item.title} <Badge value={item.status} /></Link>
          ))}
        </div>
      )}
      {steps.length === 0 ? <Empty>{t("No reconstructed steps.")}</Empty> : (
        <div className="steps">
          {steps.map((step, index) => (
            <StepCard key={step.id} step={step} leanDeclarationId={step.leanDeclarationId ?? derivation.leanDeclarationId ?? null} index={index} />
          ))}
        </div>
      )}
    </Card>
  );
}
