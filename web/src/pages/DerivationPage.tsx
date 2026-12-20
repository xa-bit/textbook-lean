import { Link, useParams } from "react-router-dom";
import { useApi, type Derivation } from "../api";
import { Badge, Breadcrumbs, Card, Empty, ErrorBox, Loading, MathText, PageHeader } from "../components/ui";
import { DerivationView } from "../components/DerivationView";
import { useI18n } from "../i18n";

export function DerivationPage() {
  const { t } = useI18n();
  const { derivationId } = useParams();
  const { data, loading, error } = useApi<Derivation>(derivationId ? `/api/derivations/${derivationId}` : null);
  if (loading) return <Loading label={t("Loading derivation…")} />;
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Empty>{t("Derivation not found.")}</Empty>;
  return (
    <>
      <Breadcrumbs items={[
        { label: t("Books"), to: "/books" },
        ...(data.target ? [{ label: data.target.equationNumber ? `(${data.target.equationNumber})` : t("target equation"), to: `/equations/${data.target.id}` }] : []),
        { label: t("Derivation") },
      ]} />
      <PageHeader
        title={data.title}
        subtitle={<><Badge value={data.status} /> <span className="subtitle-sep">·</span> <code>{data.id}</code></>}
        actions={<Link className="button" to={`/books/${data.bookId}`}>{t("Book workspace")}</Link>}
      />
      {data.target && (
        <Card title={t("Target formula")}>
          <div className="formula-hero"><MathText block>{data.target.raw}</MathText></div>
          <div className="badge-row">
            <span className="eq-number">{data.target.equationNumber ? `(${data.target.equationNumber})` : t("unnumbered")}</span>
            <Badge value={data.target.formalizationStatus} />
            <Badge value={data.target.semanticStatus} />
            <Link to={`/equations/${data.target.id}`}>{t("Inspect the target equation")}</Link>
          </div>
        </Card>
      )}
      <DerivationView derivation={data} showTarget={false} />
    </>
  );
}
