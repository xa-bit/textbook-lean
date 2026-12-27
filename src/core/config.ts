import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

export const MODEL_ROLES = [
  "document_extractor",
  "mathematical_analyst",
  "derivation_planner",
  "lean_formalizer",
  "proof_repair",
  "chain_extractor",
  "semantic_auditor",
  "mathematical_explainer",
] as const;

export type ModelRole = (typeof MODEL_ROLES)[number];

export const RoleConfigSchema = z.object({
  provider: z.enum(["deterministic", "openai_compatible"]).default("deterministic"),
  baseUrl: z.string().url().nullable().optional(),
  model: z.string().min(1).default("deterministic-v1"),
  apiKeyEnv: z.string().regex(/^[A-Z][A-Z0-9_]*$/).default("OPENAI_API_KEY"),
  temperature: z.number().min(0).max(2).nullable().default(null),
  maxTokens: z.number().int().positive().nullable().default(null),
  timeoutMs: z.number().int().positive().default(120_000),
  retries: z.number().int().min(0).max(10).default(1),
});

const ModelsConfigSchema = z.object({
  /** Fallback for roles without an explicit role entry or environment override. */
  default: RoleConfigSchema.optional(),
  roles: z.record(z.enum(MODEL_ROLES), RoleConfigSchema).default({}),
});

const ConfigSchema = z.object({
  workspace: z.string().default("./workspace"),
  server: z.object({
    host: z.string().default("127.0.0.1"),
    port: z.number().int().min(1).max(65535).default(4317),
  }).default({}),
  lean: z.object({
    projectDir: z.string().default("./lean"),
    toolchain: z.string().default("leanprover/lean4:v4.37.1"),
    mathlibRevision: z.string().default("v4.37.1"),
    buildTimeoutMs: z.number().int().positive().default(1_200_000),
    maxProofRepairAttempts: z.number().int().min(0).max(10).default(3),
    requireMathlibCache: z.boolean().default(true),
  }).default({}),
  workflow: z.object({
    maxConcurrency: z.number().int().min(1).max(16).default(2),
    maxTaskAttempts: z.number().int().min(1).max(10).default(3),
    pauseBetweenPhases: z.boolean().default(false),
  }).default({}),
  models: ModelsConfigSchema.default({}),
});

export type RoleConfig = z.infer<typeof RoleConfigSchema>;
export type AppConfig = z.infer<typeof ConfigSchema> & {
  projectRoot: string;
  configPath: string | null;
  workspacePath: string;
  leanProjectPath: string;
};

export function defaultRoleConfig(): RoleConfig {
  return RoleConfigSchema.parse({});
}

export function loadConfig(options: {
  cwd?: string;
  configPath?: string;
  workspace?: string;
} = {}): AppConfig {
  const cwd = path.resolve(options.cwd ?? process.cwd());
  const candidate = path.resolve(cwd, options.configPath ?? "textbook-lean.config.json");
  let raw: unknown = {};
  let usedConfigPath: string | null = null;
  if (fs.existsSync(candidate)) {
    raw = JSON.parse(fs.readFileSync(candidate, "utf8"));
    usedConfigPath = candidate;
  }
  const parsed = ConfigSchema.parse(raw);
  const projectRoot = usedConfigPath ? path.dirname(usedConfigPath) : cwd;
  const workspacePath = path.resolve(projectRoot, options.workspace ?? parsed.workspace);
  const leanProjectPath = path.resolve(projectRoot, parsed.lean.projectDir);
  return {
    ...parsed,
    projectRoot,
    configPath: usedConfigPath,
    workspacePath,
    leanProjectPath,
  };
}

export function roleConfig(config: AppConfig, role: ModelRole): RoleConfig {
  const configured = config.models.roles[role];
  if (configured) return configured;
  const envProvider = process.env.TEXTBOOK_LEAN_PROVIDER;
  if (envProvider === "openai_compatible") {
    return RoleConfigSchema.parse({
      provider: "openai_compatible",
      baseUrl: process.env.TEXTBOOK_LEAN_BASE_URL ?? process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1",
      model: process.env[`TEXTBOOK_LEAN_${role.toUpperCase()}_MODEL`] ?? process.env.TEXTBOOK_LEAN_MODEL ?? "gpt-4.1-mini",
      apiKeyEnv: process.env[`TEXTBOOK_LEAN_${role.toUpperCase()}_API_KEY_ENV`] ?? "OPENAI_API_KEY",
      temperature: 0,
      maxTokens: 4096,
      retries: 1,
    });
  }
  if (config.models.default) return config.models.default;
  return defaultRoleConfig();
}

export function writeDefaultConfig(target = "textbook-lean.config.json"): void {
  const defaults = {
    workspace: "./workspace",
    server: { host: "127.0.0.1", port: 4317 },
    lean: {
      projectDir: "./lean",
      toolchain: "leanprover/lean4:v4.37.1",
      mathlibRevision: "v4.37.1",
      buildTimeoutMs: 1200000,
      maxProofRepairAttempts: 3,
      requireMathlibCache: true,
    },
    workflow: { maxConcurrency: 2, maxTaskAttempts: 3, pauseBetweenPhases: false },
    models: { roles: {} },
  };
  fs.writeFileSync(target, JSON.stringify(defaults, null, 2) + "\n");
}
