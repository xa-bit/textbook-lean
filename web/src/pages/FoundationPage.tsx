import { useApi } from "../api";
import { Card, ErrorBox, Loading, PageHeader } from "../components/ui";
import { useI18n } from "../i18n";
import type { ReactNode } from "react";

type FoundationsPayload = { markdown: string; updatedAt: string };

function inline(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    const token = match[0];
    if (token.startsWith("**")) parts.push(<strong key={key}>{token.slice(2, -2)}</strong>);
    else parts.push(<code key={key}>{token.slice(1, -1)}</code>);
    last = match.index + token.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

function MarkdownBody({ markdown }: { markdown: string }) {
  const lines = markdown.split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;
  let key = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.startsWith("|")) {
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
                <th key={idx}>{inline(cell)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {body.map((row, rIdx) => (
              <tr key={rIdx}>
                {row.map((cell, cIdx) => (
                  <td key={cIdx}>{inline(cell)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>,
      );
      continue;
    }
    if (line.startsWith("### ")) {
      blocks.push(<h3 key={key++}>{inline(line.slice(4))}</h3>);
      i += 1;
      continue;
    }
    if (line.startsWith("## ")) {
      blocks.push(<h2 key={key++}>{inline(line.slice(3))}</h2>);
      i += 1;
      continue;
    }
    if (line.startsWith("# ")) {
      blocks.push(<h1 key={key++}>{inline(line.slice(2))}</h1>);
      i += 1;
      continue;
    }
    if (line.startsWith("---")) {
      blocks.push(<hr key={key++} />);
      i += 1;
      continue;
    }
    if (line.startsWith("- ")) {
      blocks.push(
        <p key={key++} className="md-list">
          {inline(line.slice(2))}
        </p>,
      );
      i += 1;
      continue;
    }
    if (line.trim() === "") {
      i += 1;
      continue;
    }
    const paragraph: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !lines[i].startsWith("#") &&
      !lines[i].startsWith("|") &&
      !lines[i].startsWith("- ") &&
      !lines[i].startsWith("---")
    ) {
      paragraph.push(lines[i]);
      i += 1;
    }
    blocks.push(<p key={key++}>{inline(paragraph.join(" "))}</p>);
  }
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
