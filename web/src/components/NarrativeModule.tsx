import { Link } from "react-router-dom";
import type { EquationNarrative, VerificationResult } from "../api";
import { Badge, Card, RichText } from "./ui";
import { useI18n } from "../i18n";

function NarrativeList({ items, ordered = false }: { items: string[]; ordered?: boolean }) {
  if (items.length === 0) return null;
  const children = items.map((item, index) => (
    <li key={index}><RichText text={item} /></li>
  ));
  return ordered
    ? <ol className="narrative-list">{children}</ol>
    : <ul className="narrative-list">{children}</ul>;
}

function NarrativeBlock({
  index,
  title,
  items,
  ordered = false,
  kind,
}: {
  index: string;
  title: string;
  items: string[];
  ordered?: boolean;
  kind?: string;
}) {
  if (items.length === 0) return null;
  return (
    <section className={`narrative-block ${kind ?? ""}`}>
      <div className="narrative-index">{index}</div>
      <div className="narrative-content">
        <h3>{title}</h3>
        {kind === "result"
          ? items.map((item, itemIndex) => <div key={itemIndex}><RichText text={item} /></div>)
          : <NarrativeList items={items} ordered={ordered} />}
      </div>
    </section>
  );
}

export function NarrativeModule({
  narrative,
  verification,
  semanticStatus,
  semanticFindings = [],
  theoremName,
  declarationId,
}: {
  narrative: EquationNarrative;
  verification: VerificationResult | null;
  semanticStatus: string;
  semanticFindings?: string[];
  theoremName: string | null;
  declarationId: string | null;
}) {
  const { t, locale, label } = useI18n();
  const content = narrative.visible && narrative.content ? narrative.content[locale] : null;
  const kernelBadge = verification
    ? <Badge value={verification.kernelVerified ? "kernel_verified" : "verification_failed"} />
    : <Badge value="not run" />;
  return (
    <Card
      title={t("Natural-language exposition")}
      subtitle={t("First the difference from the original source, then the premises, derivation process, result, and conditions. Full content appears only when the latest Lean kernel verification succeeded.")}
      actions={<div className="badge-row">{kernelBadge}<Badge value={semanticStatus} /></div>}
    >
      {content ? (
        <>
          {content.difference.length > 0 && (
            <section className="narrative-difference">
              <h3>{t("Difference from the original")}</h3>
              <NarrativeList items={content.difference} />
            </section>
          )}
          <div className="narrative-evidence">
            {theoremName && (
              <span>
                {t("Verified theorem")} <code>{theoremName}</code>
              </span>
            )}
            {narrative.provenance && (
              <span>
                {t("Narrative provenance")}: {label(narrative.provenance)}
                {narrative.model ? ` / ${narrative.model}` : ""}
              </span>
            )}
            {declarationId && (
              <Link to={`/lean/${declarationId}`}>{t("Open Lean proof viewer")}</Link>
            )}
          </div>
          <div className="narrative-flow">
            <NarrativeBlock index="01" title={t("Premises")} items={content.premises} />
            <NarrativeBlock index="02" title={t("Derivation process")} items={content.derivation} ordered />
            <NarrativeBlock index="03" title={t("Result")} items={content.result} kind="result" />
            <NarrativeBlock index="04" title={t("Conditions")} items={content.conditions} />
          </div>
          <p className="muted small-note">
            {t("This prose explains the verified statement; it is not itself a proof or semantic approval.")}
          </p>
        </>
      ) : (
        <>
          <div className="alert warning">
            {narrative.reason === "missing_narrative"
              ? t("Lean verification passed, but no curated natural-language exposition has been recorded.")
              : narrative.reason === "verification_failed"
                ? t("The latest Lean verification did not pass, so the full exposition is hidden.")
                : t("No Lean verification is available for this equation, so the full exposition is hidden.")}
            {narrative.reason !== "missing_narrative" && (
              <div className="narrative-gate-note">
                {t("No Lean-verified LLM revision is recorded for this equation.")}
              </div>
            )}
          </div>
          <p className="muted small-note">
            {t("Only content backed by a successful latest Lean verification is shown. A future LLM revision must also pass Lean verification and state its difference from the source before it is shown here.")}
          </p>
          {semanticFindings.length > 0 && (
            <div className="narrative-review-suggestions">
              <h3>{t("Semantic review requested changes to this exposition")}</h3>
              <ul className="findings">
                {semanticFindings.map((finding) => <li key={finding}>{finding}</li>)}
              </ul>
            </div>
          )}
        </>
      )}
    </Card>
  );
}
