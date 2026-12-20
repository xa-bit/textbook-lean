import { Link } from "react-router-dom";
import type { Derivation, DerivationStep } from "../api";
import { Badge, Card, Empty, Expression } from "./ui";

function StepCard({ step, leanDeclarationId, index }: { step: DerivationStep; leanDeclarationId: string | null; index: number }) {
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
          <span className="expression-label">Previous expression</span>
          <Expression value={step.previousExpression} block />
        </div>
        <div className="step-arrow" aria-hidden="true">↓</div>
        <div className="expression-panel result-panel">
          <span className="expression-label">Resulting expression</span>
          <Expression value={step.resultExpression} block />
        </div>
      </div>
      {step.explanation && <p className="step-explanation">{step.explanation}</p>}
      <dl className="step-meta">
        {step.validity && <><dt>Why valid</dt><dd>{step.validity}</dd></>}
        {step.definitionsUsed.length > 0 && <><dt>Definitions used</dt><dd>{step.definitionsUsed.join(", ")}</dd></>}
        {step.sourceRefs.length > 0 && <><dt>Source references</dt><dd>{step.sourceRefs.join(", ")}</dd></>}
        {step.assumptionIds.length > 0 && <><dt>Assumptions</dt><dd>{step.assumptionIds.join(", ")}</dd></>}
        {step.leanHelperNames.length > 0 && <><dt>Lean helpers</dt><dd>{step.leanHelperNames.join(", ")}</dd></>}
      </dl>
      {leanDeclarationId && (
        <Link className="text-link" to={`/lean/${leanDeclarationId}`}>Open the related Lean declaration →</Link>
      )}
    </article>
  );
}

export function DerivationView({ derivation, showTarget = true }: { derivation: Derivation; showTarget?: boolean }) {
  const steps = derivation.steps ?? [];
  return (
    <Card
      title="Derivation viewer"
      subtitle={derivation.title}
      actions={<Badge value={derivation.status} />}
    >
      {showTarget && derivation.target && (
        <div className="target-strip">
          <span className="muted">Target equation</span>
          <strong>{derivation.target.equationNumber ? `(${derivation.target.equationNumber})` : "unnumbered"}</strong>
          <Link to={`/equations/${derivation.target.id}`}>Open target equation</Link>
        </div>
      )}
      <p className="derivation-summary">{derivation.summary}</p>
      {derivation.unresolvedQuestions.length > 0 && (
        <div className="alert warning">
          <strong>Unresolved questions.</strong> The system will not silently present these as settled:
          <ul>{derivation.unresolvedQuestions.map((question) => <li key={question}>{question}</li>)}</ul>
        </div>
      )}
      {derivation.upstream && derivation.upstream.length > 0 && (
        <div className="upstream">
          <span className="muted">Depends on derivations:</span>
          {derivation.upstream.map((item) => (
            <Link key={item.id} to={`/derivations/${item.id}`}>{item.title} <Badge value={item.status} /></Link>
          ))}
        </div>
      )}
      {steps.length === 0 ? <Empty>No reconstructed steps.</Empty> : (
        <div className="steps">
          {steps.map((step, index) => (
            <StepCard key={step.id} step={step} leanDeclarationId={step.leanDeclarationId ?? derivation.leanDeclarationId ?? null} index={index} />
          ))}
        </div>
      )}
    </Card>
  );
}
