import { useApi } from "../api";
import { Card, ErrorBox, Loading, PageHeader, RichText } from "../components/ui";
import { useI18n } from "../i18n";
import type { ReactNode } from "react";

type FoundationsPayload = { markdown: string; updatedAt: string };

function MarkdownBody({ markdown }: { markdown: string }) {
  const lines = markdown.split("\n");
  const blocks: ReactNode[] = [];
  const paragraph: string[] = [];
  let i = 0;
  let key = 0;
  const flushParagraph = () => {
    if (paragraph.length) {
      blocks.push(
        <p key={key++}>
          <RichText text={paragraph.join(" ")} />
        </p>,
      );
      paragraph.length = 0;
    }
  };
  while (i < lines.length) {
    const line = lines[i];
    if (line.startsWith("$$")) {
      flushParagraph();
      blocks.push(
        <div key={key++} className="md-math">
          <RichText text={line.trim()} />
        </div>,
      );
      i += 1;
      continue;
    }
    if (line.startsWith("|")) {
      flushParagraph();
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].startsWith("|")) {
        tableLines.push(lines[i]);
        i += 1;
      }
      const rows = tableLines
        .filter((row) => !/^\|[\s:|-]+\|$/.test(row))
        .map((row) =>
          row
            .replace(/^\||\|$/g, "")
            .split("|")
            .map((cell) => cell.trim()),
        );
      const [head, ...body] = rows;
      blocks.push(
        <table key={key++} className="md-table">
          <thead>
            <tr>
              {head.map((cell, idx) => (
                <th key={idx}>
                  <RichText text={cell} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {body.map((row, rIdx) => (
              <tr key={rIdx}>
                {row.map((cell, cIdx) => (
                  <td key={cIdx}>
                    <RichText text={cell} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>,
      );
      continue;
    }
    if (line.startsWith("### ")) {
      flushParagraph();
      blocks.push(<h3 key={key++}>{line.slice(4)}</h3>);
      i += 1;
      continue;
    }
    if (line.startsWith("## ")) {
      flushParagraph();
      blocks.push(<h2 key={key++}>{line.slice(3)}</h2>);
      i += 1;
      continue;
    }
    if (line.startsWith("# ")) {
      flushParagraph();
      blocks.push(<h1 key={key++}>{line.slice(2)}</h1>);
      i += 1;
      continue;
    }
    if (line.startsWith("---")) {
      flushParagraph();
      blocks.push(<hr key={key++} />);
      i += 1;
      continue;
    }
    if (line.startsWith("- ")) {
      flushParagraph();
      blocks.push(
        <p key={key++} className="md-list">
          <RichText text={line.slice(2)} />
        </p>,
      );
      i += 1;
      continue;
    }
    if (line.trim() === "") {
      flushParagraph();
      i += 1;
      continue;
    }
    paragraph.push(line);
    i += 1;
  }
  flushParagraph();
  return <div className="markdown-body">{blocks}</div>;
}

export function FoundationPage() {
  const { t } = useI18n();
  const { data, loading, error } = useApi<FoundationsPayload>("/api/foundations");
  return (
    <div className="stack">
      <PageHeader
        title={t("Foundation ledger")}
        subtitle={t(
          "The base on which every formula is derived — generated from the fixture ledgers by npm run gfd:foundations.",
        )}
      />
      {loading ? <Loading label={t("Loading…")} /> : null}
      {error ? <ErrorBox error={error} /> : null}
      {data ? (
        <Card
          title={t("Foundation ledger")}
          subtitle={`${t("Last updated")}: ${new Date(data.updatedAt).toLocaleString()}`}
        >
          <MarkdownBody markdown={data.markdown} />
        </Card>
      ) : null}
    </div>
  );
}
