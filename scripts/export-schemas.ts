import fs from "node:fs";
import path from "node:path";
import { zodToJsonSchema } from "zod-to-json-schema";
import {
  AssumptionSchema, BookSchema, ChapterSchema, CoverageLedgerEntrySchema, DerivationSchema,
  DerivationStepSchema, EquationComparisonSchema, EquationNarrativeSchema, EquationSchema, HumanReviewSchema, LeanDeclarationSchema, ModelRunSchema,
  ProofAttemptSchema, SemanticReviewSchema, SourcePassageSchema, SymbolSchema,
  VerificationResultSchema, WorkflowTaskSchema,
} from "../src/core/schemas.js";

const exported = {
  book: BookSchema,
  chapter: ChapterSchema,
  source_passage: SourcePassageSchema,
  equation: EquationSchema,
  equation_narrative: EquationNarrativeSchema,
  equation_comparison: EquationComparisonSchema,
  symbol: SymbolSchema,
  assumption: AssumptionSchema,
  derivation: DerivationSchema,
  derivation_step: DerivationStepSchema,
  lean_declaration: LeanDeclarationSchema,
  proof_attempt: ProofAttemptSchema,
  verification_result: VerificationResultSchema,
  semantic_review: SemanticReviewSchema,
  human_review: HumanReviewSchema,
  coverage_ledger_entry: CoverageLedgerEntrySchema,
  workflow_task: WorkflowTaskSchema,
  model_run: ModelRunSchema,
};

const outDir = path.resolve("schemas/v1");
fs.mkdirSync(outDir, { recursive: true });
const index: Array<{ name: string; file: string; $id: string }> = [];
for (const [name, schema] of Object.entries(exported)) {
  const definition = zodToJsonSchema(schema, {
    name: `${name}_v1`,
    target: "jsonSchema7",
    $refStrategy: "none",
  });
  const withId = {
    $schema: "http://json-schema.org/draft-07/schema#",
    $id: `https://textbook-lean.local/schemas/v1/${name}.schema.json`,
    title: `textbook-lean ${name} schema v1`,
    ...definition,
  };
  const file = `${name}.schema.json`;
  fs.writeFileSync(path.join(outDir, file), JSON.stringify(withId, null, 2) + "\n");
  index.push({ name, file, $id: withId.$id });
}
fs.writeFileSync(
  path.join("schemas", "v1", "index.json"),
  JSON.stringify({ schemaVersion: "1.0.0", generatedBy: "npm run schemas", schemas: index }, null, 2) + "\n",
);
console.log(`Exported ${index.length} JSON Schemas to ${outDir}`);
