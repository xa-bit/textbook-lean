import { Link, useParams } from "react-router-dom";
import { useApi, type Derivation } from "../api";
import { Badge, Breadcrumbs, Card, Empty, ErrorBox, Loading, MathText, PageHeader } from "../components/ui";
import { DerivationView } from "../components/DerivationView";

export function DerivationPage() {
  const { derivationId } = useParams();
  const { data, loading, error } = useApi<Derivation>(derivationId ? `/api/derivations/${derivationId}` : null);
  if (loading) return <Loading label="Loading derivation…" />;
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Empty>Derivation not found.</Empty>;
  return (
    <>
      <Breadcrumbs items={[
        { label: "Books", to: "/books" },
        ...(data.target ? [{ label: data.target.equationNumber ? `(${data.target.equationNumber})` : "target equation", to: `/equations/${data.target.id}` }] : []),
        { label: "Derivation" },
      ]} />
      <PageHeader
        title={data.title}
        subtitle={<><Badge value={data.status} /> <span className="subtitle-sep">·</span> <code>{data.id}</code></>}
        actions={<Link className="button" to={`/books/${data.bookId}`}>Book workspace</Link>}
      />
      {data.target && (
        <Card title="Target formula">
          <div className="formula-hero"><MathText block>{data.target.raw}</MathText></div>
          <div className="badge-row">
            <span className="eq-number">{data.target.equationNumber ? `(${data.target.equationNumber})` : "unnumbered"}</span>
            <Badge value={data.target.formalizationStatus} />
            <Badge value={data.target.semanticStatus} />
            <Link to={`/equations/${data.target.id}`}>Inspect the target equation</Link>
          </div>
        </Card>
      )}
      <DerivationView derivation={data} showTarget={false} />
    </>
  );
}
