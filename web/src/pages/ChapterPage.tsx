import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useApi, type ChapterFormulaIr, type ChapterFormulaRecord, type ChapterPassage, type ChapterReasoningChain, type ChapterRelation } from "../api";
import { Badge, Breadcrumbs, Card, Empty, ErrorBox, Expression, Loading, MathText, PageHeader, RichText, StatCard } from "../components/ui";
import { useI18n } from "../i18n";

type ChapterTab = "chain" | "formulas" | "relations" | "source";

type TimelineEntry =
  | { kind: "formula"; lineStart: number; formula: ChapterFormulaRecord }
  | { kind: "passage"; lineStart: number; passage: ChapterPassage };

function verifiedStatus(status: string): boolean {
  return ["kernel_verified", "semantic_reviewed", "human_approved"].includes(status);
}

function reviewedStatus(status: string): boolean {
  return status === "reviewed" || status === "human_approved";
}

function RelationCard({ relation, compact = false }: { relation: ChapterRelation; compact?: boolean }) {
  const { t, label } = useI18n();
  return (
    <div className={`chapter-relation ${compact ? "compact" : ""}`}>
      <div className="chapter-relation-head">
        <Link to={`/equations/${relation.sourceEquationId}`}>
          {relation.sourceEquationNumber ? t("Equation ({{number}})", { number: relation.sourceEquationNumber }) : t("Unnumbered equation")}
        </Link>
        <span className="chain-arrow">→</span>
        <Link to={`/equations/${relation.targetEquationId}`}>
          {relation.targetEquationNumber ? t("Equation ({{number}})", { number: relation.targetEquationNumber }) : t("Unnumbered equation")}
        </Link>
        <span className="chapter-relation-op">{label(relation.relation)}</span>
        <Badge value={relation.origin} tone={relation.origin === "explicit_reference" ? "info" : "warn"} />
      </div>
      {!compact && <p className="chapter-relation-rationale">{relation.rationale}</p>}
      {!compact && (
        <details className="chapter-relation-evidence">
          <summary>{t("Evidence quote")}</summary>
          <RichText text={relation.evidenceQuote} />
          <div className="muted small-note">
            {t("Method")}: <code>{relation.method}</code> · {t("Lines {{range}}", {
              range: relation.evidenceLineStart === relation.evidenceLineEnd
                ? String(relation.evidenceLineStart)
                : `${relation.evidenceLineStart}–${relation.evidenceLineEnd}`,
            })}
            {relation.model ? <> · {relation.model}</> : null}
          </div>
        </details>
      )}
    </div>
  );
}

function FormulaDetail({ formula, data, relations }: { formula: ChapterFormulaRecord; data: ChapterFormulaIr; relations: ChapterRelation[] }) {
  const { t, label } = useI18n();
  const section = data.sections.find((item) => item.id === formula.sectionId);
  const incoming = relations.filter((relation) => relation.targetEquationId === formula.id);
  const outgoing = relations.filter((relation) => relation.sourceEquationId === formula.id);
  return (
    <div className="chapter-formula-detail">
      <div className="chapter-detail-head">
        <div>
          <span className="eq-number">{formula.number ? `(${formula.number})` : t("Unnumbered equation")}</span>
          <span className="muted small-note"> · #{formula.orderInChapter} · § {formula.sectionNumber}</span>
        </div>
        <Link className="button" to={`/equations/${formula.id}`}>{t("Open equation")}</Link>
      </div>
      <div className="formula-hero"><MathText block>{formula.rawLatex}</MathText></div>
      <div className="badge-row chapter-detail-badges">
        <Badge value={formula.category} />
        <Badge value={formula.formalizationStatus} />
        <Badge value={formula.semanticStatus} />
      </div>
      <dl className="meta-grid compact-meta">
        <dt>{t("Section")}</dt><dd>{formula.sectionNumber} · {section?.title ?? "—"}</dd>
        <dt>{t("Source lines")}</dt><dd>{formula.lineStart === formula.lineEnd ? formula.lineStart : `${formula.lineStart}–${formula.lineEnd}`}</dd>
        <dt>{t("Variables")}</dt><dd>{formula.variables.length ? formula.variables.join(", ") : "—"}</dd>
        <dt>{t("Units")}</dt><dd>{formula.units.length ? formula.units.join(", ") : "—"}</dd>
      </dl>
      <details className="chapter-context" open>
        <summary>{t("Source context")}</summary>
        <RichText text={formula.surroundingText} />
      </details>
      {(incoming.length > 0 || outgoing.length > 0) && (
        <div className="chapter-detail-relations">
          {incoming.length > 0 && (
            <>
              <h3 className="subhead">{t("Incoming logical links")} ({incoming.length})</h3>
              <div className="chapter-relation-list">{incoming.map((relation) => <RelationCard key={relation.id} relation={relation} compact />)}</div>
            </>
          )}
          {outgoing.length > 0 && (
            <>
              <h3 className="subhead">{t("Outgoing logical links")} ({outgoing.length})</h3>
              <div className="chapter-relation-list">{outgoing.map((relation) => <RelationCard key={relation.id} relation={relation} compact />)}</div>
            </>
          )}
        </div>
      )}
      <div className="chapter-detail-links">
        <Link to={`/equations/${formula.id}`}>{t("Open equation detail")}</Link>
        {formula.leanDeclarationId && <Link to={`/lean/${formula.leanDeclarationId}`}>{t("Open Lean declaration")}</Link>}
      </div>
    </div>
  );
}

function ReasoningChainView({ data, chain }: { data: ChapterFormulaIr; chain: ChapterReasoningChain }) {
  const { t, label } = useI18n();
  const [filter, setFilter] = useState<"all" | "assumption" | "derivation" | "unresolved" | "lean">("all");
  const [limit, setLimit] = useState(45);
  const formulasByNumber = useMemo(
    () => new Map(data.formulas.filter((formula) => formula.number).map((formula) => [formula.number as string, formula])),
    [data.formulas],
  );
  const steps = chain.steps.filter((step) => (
    filter === "all" ? true
      : filter === "lean" ? step.lean.kernelVerified
        : step.mode === filter
  ));
  const equationLink = (number: string) => {
    const formula = formulasByNumber.get(number);
    return formula
      ? <Link className="equation-chip" to={`/equations/${formula.id}`}>{number}</Link>
      : <span className="equation-chip">{number}</span>;
  };

  return (
    <Card
      title={t("Reasoning chain")}
      subtitle={t("The chapter in original formula order: assumptions/starting points, “from …, derive …” steps, and gaps. Every node is labelled with its source equation number.")}
    >
      <div className="reasoning-summary">
        <span>{t("{{count}} ordered steps", { count: chain.summary.steps })}</span>
        <span>{t("{{count}} assumptions/starting points", { count: chain.summary.assumptions })}</span>
        <span>{t("{{count}} derivations", { count: chain.summary.derivations })}</span>
        <span>{t("{{count}} gaps", { count: chain.summary.unresolved })}</span>
        <span>{t("{{count}} Lean verified nodes", { count: chain.summary.leanVerified })}</span>
      </div>
      <div className="notice">
        <strong>{t("Candidate reasoning chain.")}</strong>{" "}
        {t("The ordered extraction gives the parent candidates and source quotations. “Assume” means the source starts a branch there or did not declare a parent; the rationale explains it. Lean verification is reported per formula node — a linked step is not yet a proof of the logical implication.")}
      </div>
      <div className="filters reasoning-filters">
        <label className="filter-field">
          <span>{t("Show steps")}</span>
          <select value={filter} onChange={(event) => { setFilter(event.target.value as typeof filter); setLimit(45); }}>
            <option value="all">{t("All steps")}</option>
            <option value="derivation">{t("Derivations")}</option>
            <option value="assumption">{t("Assumptions")}</option>
            <option value="unresolved">{t("Gaps")}</option>
            <option value="lean">{t("Lean verified only")}</option>
          </select>
        </label>
        <span className="muted small-note">{t("{{count}} steps match", { count: steps.length })}</span>
      </div>
      <div className="reasoning-chain">
        {steps.slice(0, limit).map((step) => (
          <article key={step.index} className={`reasoning-step ${step.mode} ${step.lean.kernelVerified ? "lean-verified" : ""}`}>
            <div className="reasoning-step-head">
              <span className="reasoning-index">#{step.index}</span>
              <span className="muted small-note">§ {step.sectionNumber} · {step.sectionTitle}</span>
              <Badge value={step.mode} />
              {step.lean.kernelVerified && <Badge value="Lean verified" tone="good" />}
            </div>
            <div className="reasoning-sentence">
              {step.mode === "assumption" && <><strong>{t("Assume")}</strong> {equationLink(step.targetEquationNumber)}</>}
              {step.mode === "derivation" && (
                <>
                  <strong>{t("From")}</strong>{" "}
                  {step.premiseEquationNumbers.map((number, index) => (
                    <span key={number}>{index > 0 ? ", " : ""}{equationLink(number)}</span>
                  ))}
                  {" "}<strong>{t("derive")}</strong> {equationLink(step.targetEquationNumber)}
                </>
              )}
              {step.mode === "unresolved" && <><strong>{t("Gap before")}</strong> {equationLink(step.targetEquationNumber)}</>}
            </div>
            <div className="formula-hero"><MathText block>{step.targetLatex}</MathText></div>
            <p className="reasoning-rationale">{step.rationale}</p>
            {step.relationLabels.length > 0 && (
              <div className="badge-row">
                {step.relationLabels.map((relation) => <Badge key={relation} value={relation} />)}
              </div>
            )}
            {step.evidence.length > 0 && (
              <details className="reasoning-evidence">
                <summary>{t("Source evidence")}</summary>
                <ol>
                  {step.evidence.map((evidence, index) => (
                    <li key={`${evidence.sourceEquationNumber}-${evidence.targetEquationNumber}-${index}`}>
                      <div>{equationLink(evidence.sourceEquationNumber)}{" → "}{equationLink(evidence.targetEquationNumber)} · <em>{label(evidence.relation)}</em></div>
                      <RichText text={evidence.evidenceQuote} />
                      <div className="muted small-note">{t("Lines {{range}}", { range: evidence.evidenceLineStart === evidence.evidenceLineEnd ? String(evidence.evidenceLineStart) : `${evidence.evidenceLineStart}–${evidence.evidenceLineEnd}` })}</div>
                    </li>
                  ))}
                </ol>
              </details>
            )}
            {step.unresolved.length > 0 && (
              <details className="reasoning-unresolved">
                <summary>{t("Open questions ({{count}})", { count: step.unresolved.length })}</summary>
                <ul>{step.unresolved.map((item) => <li key={item}>{item}</li>)}</ul>
              </details>
            )}
            <div className="reasoning-step-foot">
              <span>{t("Lean")}: {step.lean.kernelVerified ? t("verified") : t("not yet verified")}</span>
              {step.lean.declarationId && <Link to={`/lean/${step.lean.declarationId}`}>{step.lean.theoremName ?? t("Open Lean declaration")}</Link>}
              <Link to={`/equations/${step.targetEquationId}`}>{t("Open equation")}</Link>
            </div>
          </article>
        ))}
      </div>
      {steps.length > limit && (
        <button type="button" className="button chapter-show-more" onClick={() => setLimit((value) => value + 45)}>
          {t("Show more ({{shown}} of {{total}})", { shown: limit, total: steps.length })}
        </button>
      )}
    </Card>
  );
}

export function ChapterPage() {
  const { t, label } = useI18n();
  const { chapterId } = useParams();
  const { data, loading, error } = useApi<ChapterFormulaIr>(chapterId ? `/api/chapters/${chapterId}` : null);
  const { data: reasoningChain } = useApi<ChapterReasoningChain>(chapterId ? `/api/chapters/${chapterId}/reasoning-chain` : null);
  const [tabOverride, setTabOverride] = useState<ChapterTab | null>(null);
  const [query, setQuery] = useState("");
  const [section, setSection] = useState("");
  const [category, setCategory] = useState("");
  const [formalization, setFormalization] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [relationLimit, setRelationLimit] = useState(80);
  const [timelineLimit, setTimelineLimit] = useState(80);

  const formulas = data?.formulas ?? [];
  const relations = data?.relations ?? [];
  const sections = data?.sections ?? [];
  const passages = data?.passages ?? [];

  const filteredFormulas = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return formulas.filter((formula) => (
      (!section || formula.sectionId === section)
      && (!category || formula.category === category)
      && (!formalization || formula.formalizationStatus === formalization)
      && (!needle || [
        formula.number ?? "",
        formula.rawLatex,
        formula.normalized,
        formula.surroundingText,
        formula.category,
        formula.sectionNumber,
        formula.variables.join(" "),
      ].join("\n").toLowerCase().includes(needle))
    ));
  }, [formulas, query, section, category, formalization]);

  const filteredRelations = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return relations;
    return relations.filter((relation) => [
      relation.sourceEquationNumber ?? "",
      relation.targetEquationNumber ?? "",
      relation.relation,
      relation.rationale,
      relation.evidenceQuote,
      relation.origin,
    ].join("\n").toLowerCase().includes(needle));
  }, [relations, query]);

  const timeline = useMemo<TimelineEntry[]>(() => {
    if (!data) return [];
    return [
      ...formulas.map((formula) => ({ kind: "formula" as const, lineStart: formula.lineStart, formula })),
      ...passages.map((passage) => ({ kind: "passage" as const, lineStart: passage.lineStart, passage })),
    ].sort((a, b) => a.lineStart - b.lineStart || (a.kind === b.kind ? 0 : a.kind === "formula" ? -1 : 1));
  }, [data, formulas, passages]);

  const selected = filteredFormulas.find((formula) => formula.id === selectedId) ?? filteredFormulas[0] ?? formulas[0] ?? null;
  const statusOptions = useMemo(() => [...new Set(formulas.map((formula) => formula.formalizationStatus))].sort(), [formulas]);
  const categoryOptions = useMemo(() => [...new Set(formulas.map((formula) => formula.category))].sort(), [formulas]);
  const verified = formulas.filter((formula) => verifiedStatus(formula.formalizationStatus)).length;
  const reviewed = formulas.filter((formula) => reviewedStatus(formula.semanticStatus)).length;

  if (loading) return <Loading label={t("Loading chapter formulas…")} />;
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Empty>{t("Chapter not found.")}</Empty>;

  const chain = reasoningChain?.chapterNumber === data.chapter.number ? reasoningChain : null;
  const tab: ChapterTab = tabOverride ?? (chain ? "chain" : "formulas");
  const setTab = setTabOverride;
  const tabButton = (value: ChapterTab, text: string, count?: number) => (
    <button type="button" role="tab" aria-selected={tab === value} className={`chapter-tab ${tab === value ? "active" : ""}`} onClick={() => setTab(value)}>
      {text}{count !== undefined ? <span className="chapter-tab-count">{count}</span> : null}
    </button>
  );

  return (
    <>
      <Breadcrumbs items={[
        { label: t("Books"), to: "/books" },
        { label: data.book.title, to: `/books/${data.book.id}` },
        { label: t("Chapter {{number}}: {{title}}", { number: data.chapter.number, title: data.chapter.title }) },
      ]} />
      <PageHeader
        title={t("Chapter {{number}}: {{title}}", { number: data.chapter.number, title: data.chapter.title })}
        subtitle={<>{t("Whole-chapter formula workspace")} · <code>{data.chapter.id}</code></>}
        actions={<>
          <Link className="button" to={`/books/${data.book.id}`}>{t("Back to book")}</Link>
          <Link className="button" to={`/equations?chapterId=${data.chapter.id}`}>{t("Browse equations")}</Link>
        </>}
      />

      <div className="stat-grid">
        <StatCard label={t("Formulas")} value={data.summary.formulas} note={t("{{numbered}} numbered · {{unnumbered}} unnumbered", { numbered: data.summary.numberedFormulas, unnumbered: data.summary.unnumberedFormulas })} />
        <StatCard label={t("Sections")} value={data.summary.sections} note={t("Selected chapter content")} />
        <StatCard label={t("Source passages")} value={data.summary.passages} note={t("Body text and figure captions")} />
        <StatCard label={t("Candidate relations")} value={data.summary.relationCandidates} note={t("Explicit citations and LLM proposals")} />
        <StatCard label={t("Kernel verified")} value={verified} note={t("At least one latest Lean success")} tone={verified > 0 ? "accent" : undefined} />
        <StatCard label={t("Semantic reviewed")} value={reviewed} note={t("Latest semantic review passed")} />
      </div>

      <div className="notice chapter-notice">
        <strong>{t("Extraction view, not proof coverage.")}</strong>{" "}
        {t("Formulas are ordered by source line. Logical links are candidates: a path is reachable when at least one accepted parent chain exists. The badges show each formula's actual verification state.")}
      </div>

      <div className="chapter-tabs" role="tablist" aria-label={t("Chapter result views")}>
        {chain && tabButton("chain", t("Reasoning chain"), chain.summary.steps)}
        {tabButton("formulas", t("Formulas"), data.summary.formulas)}
        {tabButton("relations", t("Logical relations"), data.summary.relationCandidates)}
        {tabButton("source", t("Whole chapter source"), timeline.length)}
      </div>

      {tab === "chain" && chain && <ReasoningChainView data={data} chain={chain} />}

      {tab === "formulas" && (
        <Card title={t("Formula browser")} subtitle={t("Search, filter, and inspect the complete source-ordered chapter formula set.")}>
          <div className="filters chapter-filters">
            <label className="filter-field grow">
              <span>{t("Search number, expression, context, or variable")}</span>
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("e.g. 15.30, thermal wind, Ω, velocity…")} />
            </label>
            <label className="filter-field">
              <span>{t("Section")}</span>
              <select value={section} onChange={(event) => setSection(event.target.value)}>
                <option value="">{t("All sections")}</option>
                {sections.map((item) => <option key={item.id} value={item.id}>{item.number} · {item.title}</option>)}
              </select>
            </label>
            <label className="filter-field">
              <span>{t("Category")}</span>
              <select value={category} onChange={(event) => setCategory(event.target.value)}>
                <option value="">{t("All categories")}</option>
                {categoryOptions.map((item) => <option key={item} value={item}>{label(item)}</option>)}
              </select>
            </label>
            <label className="filter-field">
              <span>{t("Formalization")}</span>
              <select value={formalization} onChange={(event) => setFormalization(event.target.value)}>
                <option value="">{t("All states")}</option>
                {statusOptions.map((item) => <option key={item} value={item}>{label(item)}</option>)}
              </select>
            </label>
          </div>
          <div className="result-summary">
            <span>{t("{{count}} formulas match", { count: filteredFormulas.length })}</span>
            {(query || section || category || formalization) && <button type="button" className="link-button" onClick={() => { setQuery(""); setSection(""); setCategory(""); setFormalization(""); }}>{t("Clear filters")}</button>}
          </div>
          {filteredFormulas.length === 0 ? <Empty>{t("No formulas match these filters.")}</Empty> : (
            <div className="chapter-browser">
              <div className="chapter-formula-list" aria-label={t("Chapter formulas")}>
                {filteredFormulas.map((formula) => (
                  <button
                    type="button"
                    key={formula.id}
                    className={`chapter-formula-item ${selected?.id === formula.id ? "selected" : ""}`}
                    onClick={() => setSelectedId(formula.id)}
                  >
                    <span className="chapter-formula-item-head">
                      <span className="eq-number">{formula.number ? `(${formula.number})` : t("Unnumbered")}</span>
                      <span className="muted small-note">#{formula.orderInChapter}</span>
                    </span>
                    <span className="equation-preview"><Expression value={formula.rawLatex} /></span>
                    <span className="chapter-formula-item-meta">
                      <span>§ {formula.sectionNumber}</span>
                      <Badge value={formula.formalizationStatus} />
                    </span>
                  </button>
                ))}
              </div>
              {selected
                ? <FormulaDetail formula={selected} data={data} relations={relations} />
                : <Empty>{t("Select a formula to inspect it")}</Empty>}
            </div>
          )}
        </Card>
      )}

      {tab === "relations" && (
        <Card
          title={t("Candidate logical relations")}
          subtitle={t("All incoming and outgoing relation candidates touching this chapter, grouped by target source line.")}
          actions={<input className="chapter-inline-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("Filter relations…")} />}
        >
          <div className="notice">
            {t("{{count}} candidate links. Explicit citations and LLM proposals are source interpretations; they are not Lean-checked implications.", { count: filteredRelations.length })}
          </div>
          {filteredRelations.length === 0 ? <Empty>{t("No logical relations match the current filter.")}</Empty> : (
            <>
              <div className="chapter-relation-list">
                {filteredRelations.slice(0, relationLimit).map((relation) => <RelationCard key={relation.id} relation={relation} />)}
              </div>
              {filteredRelations.length > relationLimit && (
                <button type="button" className="button chapter-show-more" onClick={() => setRelationLimit((value) => value + 80)}>
                  {t("Show more ({{shown}} of {{total}})", { shown: relationLimit, total: filteredRelations.length })}
                </button>
              )}
            </>
          )}
        </Card>
      )}

      {tab === "source" && (
        <Card
          title={t("Whole chapter, in source order")}
          subtitle={t("{{count}} items: {{formulas}} formula records and {{passages}} source passages.", { count: timeline.length, formulas: formulas.length, passages: passages.length })}
        >
          <div className="chapter-timeline">
            {timeline.slice(0, timelineLimit).map((entry) => (
              <article key={entry.kind === "formula" ? entry.formula.id : entry.passage.id} className={`chapter-timeline-entry ${entry.kind}`}>
                <div className="chapter-timeline-meta">
                  <span className="timeline-kind">{entry.kind === "formula" ? t("Formula") : entry.passage.kind === "figure_caption" ? t("Figure caption") : t("Passage")}</span>
                  <span>{t("Line {{line}}", { line: entry.lineStart })}</span>
                  {entry.kind === "formula" && entry.formula.number && <span className="eq-number">({entry.formula.number})</span>}
                </div>
                {entry.kind === "formula" ? (
                  <>
                    <div className="formula-hero"><MathText block>{entry.formula.rawLatex}</MathText></div>
                    <div className="chapter-timeline-foot">
                      <div className="badge-row">
                        <Badge value={entry.formula.category} />
                        <Badge value={entry.formula.formalizationStatus} />
                      </div>
                      <Link to={`/equations/${entry.formula.id}`}>{t("Open equation")}</Link>
                    </div>
                  </>
                ) : <RichText text={entry.passage.text} />}
              </article>
            ))}
          </div>
          {timeline.length > timelineLimit && (
            <button type="button" className="button chapter-show-more" onClick={() => setTimelineLimit((value) => value + 80)}>
              {t("Show more ({{shown}} of {{total}})", { shown: timelineLimit, total: timeline.length })}
            </button>
          )}
        </Card>
      )}
    </>
  );
}
