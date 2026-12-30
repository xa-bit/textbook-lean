import fs from "node:fs";
import path from "node:path";
import express from "express";
import { z } from "zod";
import type { AppConfig } from "./core/config.js";
import { openDb } from "./core/db.js";
import { getChapterFormulaIrById } from "./core/chapter-ir.js";
import { loadChapterReasoningChain } from "./core/reasoning-chain.js";
import {
  getBookDetail,
  getCoverage,
  getDashboard,
  getDerivationById,
  getEquationDetail,
  getLeanDetail,
  listAssumptions,
  listEquations,
  listSymbols,
} from "./core/read-models.js";
import { recordHumanReview } from "./core/semantic.js";

const ReviewRequestSchema = z.object({
  decision: z.enum(["accept", "reject", "request_changes", "edit"]),
  reviewer: z.string().min(1).max(200),
  comment: z.string().max(20_000).default(""),
  scope: z.enum(["equation", "derivation", "semantic_review", "symbol", "assumption"]).default("semantic_review"),
  derivationId: z.string().nullable().optional(),
  previousValue: z.string().nullable().optional(),
  newValue: z.string().nullable().optional(),
});

function queryString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
}

export interface ServerOptions {
  host?: string;
  port?: number;
}

export async function startServer(config: AppConfig, options: ServerOptions = {}): Promise<void> {
  const host = options.host ?? config.server.host;
  const port = options.port ?? config.server.port;
  if (host !== "127.0.0.1" && host !== "localhost") {
    console.warn(`Warning: binding the control center to ${host} exposes it beyond this machine.`);
  }
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "2mb" }));

  const db = openDb(config.workspacePath);
  app.get("/api/health", (_request, response) => {
    const books = db.get<Record<string, unknown>>(`SELECT COUNT(*) AS count FROM books`);
    response.json({
      ok: true,
      service: "textbook-lean",
      workspace: config.workspacePath,
      books: Number(books?.count ?? 0),
      at: new Date().toISOString(),
    });
  });

  app.get("/api/foundations", (_request, response) => {
    const candidates = [
      path.resolve(process.cwd(), "docs", "FOUNDATIONS.md"),
      path.resolve(process.cwd(), "..", "docs", "FOUNDATIONS.md"),
    ];
    const file = candidates.find((candidate) => fs.existsSync(candidate));
    if (!file) {
      response
        .status(404)
        .json({ error: "FOUNDATIONS.md not found. Regenerate it with: npm run gfd:foundations" });
      return;
    }
    const markdown = fs.readFileSync(file, "utf8");
    response.json({ markdown, updatedAt: fs.statSync(file).mtime.toISOString() });
  });

  app.get("/api/dashboard", (_request, response) => {
    response.json(getDashboard(db));
  });

  app.get("/api/books", (_request, response) => {
    const books = getDashboard(db).books;
    response.json({ items: books });
  });

  app.get("/api/books/:bookId", (request, response) => {
    const detail = getBookDetail(db, request.params.bookId);
    if (!detail) {
      response.status(404).json({ error: "Book not found." });
      return;
    }
    response.json(detail);
  });

  app.get("/api/chapters/:chapterId/reasoning-chain", (request, response) => {
    const chain = loadChapterReasoningChain(config.workspacePath, db, request.params.chapterId);
    if (!chain) {
      response.status(404).json({ error: "Reasoning chain not found for this chapter." });
      return;
    }
    response.json(chain);
  });

  app.get("/api/chapters/:chapterId", (request, response) => {
    const detail = getChapterFormulaIrById(db, request.params.chapterId);
    if (!detail) {
      response.status(404).json({ error: "Chapter not found." });
      return;
    }
    response.json(detail);
  });

  app.get("/api/equations", (request, response) => {
    response.json(
      listEquations(db, {
        bookId: queryString(request.query.bookId),
        chapterId: queryString(request.query.chapterId),
        sectionId: queryString(request.query.sectionId),
        query: queryString(request.query.q),
        category: queryString(request.query.category),
        leanStatus: queryString(request.query.leanStatus),
        semanticStatus: queryString(request.query.semanticStatus),
        limit: queryString(request.query.limit) ? Number(request.query.limit) : undefined,
        offset: queryString(request.query.offset) ? Number(request.query.offset) : undefined,
      }),
    );
  });

  app.get("/api/equations/:equationId", (request, response) => {
    const detail = getEquationDetail(db, request.params.equationId);
    if (!detail) {
      response.status(404).json({ error: "Equation not found." });
      return;
    }
    response.json(detail);
  });

  app.post("/api/equations/:equationId/reviews", (request, response) => {
    const parsed = ReviewRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: "Invalid review request.", details: parsed.error.flatten() });
      return;
    }
    try {
      const result = recordHumanReview(db, {
        equationId: request.params.equationId,
        reviewer: parsed.data.reviewer,
        decision: parsed.data.decision,
        comment: parsed.data.comment,
        scope: parsed.data.scope,
        derivationId: parsed.data.derivationId,
        previousValue: parsed.data.previousValue,
        newValue: parsed.data.newValue,
      });
      response.status(201).json({
        ...result,
        equation: getEquationDetail(db, request.params.equationId),
      });
    } catch (error) {
      response.status(409).json({ error: error instanceof Error ? error.message : String(error) });
    }
  });

  app.get("/api/derivations/:derivationId", (request, response) => {
    const detail = getDerivationById(db, request.params.derivationId);
    if (!detail) {
      response.status(404).json({ error: "Derivation not found." });
      return;
    }
    response.json(detail);
  });

  app.get("/api/lean-declarations/:declarationId", (request, response) => {
    const detail = getLeanDetail(db, request.params.declarationId);
    if (!detail) {
      response.status(404).json({ error: "Lean declaration not found." });
      return;
    }
    response.json(detail);
  });

  app.get("/api/assumptions", (request, response) => {
    response.json({
      items: listAssumptions(db, {
        bookId: queryString(request.query.bookId),
        equationId: queryString(request.query.equationId),
        kind: queryString(request.query.kind),
        explicit: queryString(request.query.explicit),
        introduced: queryString(request.query.introduced),
        necessary: queryString(request.query.necessary),
        query: queryString(request.query.q),
      }),
    });
  });

  app.get("/api/symbols", (request, response) => {
    response.json({
      items: listSymbols(db, {
        bookId: queryString(request.query.bookId),
        equationId: queryString(request.query.equationId),
        query: queryString(request.query.q),
      }),
    });
  });

  app.get("/api/coverage", (request, response) => {
    response.json({ items: getCoverage(db, queryString(request.query.bookId)) });
  });

  app.get("/api/events", (request, response) => {
    const bookId = queryString(request.query.bookId);
    const rows = db.all<Record<string, unknown>>(
      bookId
        ? `SELECT * FROM events WHERE book_id = ? ORDER BY id DESC LIMIT 200`
        : `SELECT * FROM events ORDER BY id DESC LIMIT 200`,
      ...(bookId ? [bookId] : []),
    );
    response.json({
      items: rows.map((row) => ({
        id: Number(row.id),
        at: String(row.at),
        level: String(row.level),
        kind: String(row.kind),
        bookId: (row.book_id as string | null) ?? null,
        targetId: (row.target_id as string | null) ?? null,
        message: String(row.message),
        data: row.data_json ? JSON.parse(String(row.data_json)) : null,
      })),
    });
  });

  app.get("/api/reports/summary", (request, response) => {
    const bookId = queryString(request.query.bookId);
    if (!bookId) {
      response.status(400).json({ error: "bookId is required." });
      return;
    }
    const detail = getBookDetail(db, bookId);
    if (!detail) {
      response.status(404).json({ error: "Book not found." });
      return;
    }
    const coverage = detail.coverage;
    const coverageRow = coverage.find((row) => row.selectedSection === null);
    response.json({
      bookId,
      status: detail.status,
      coverage: coverageRow ?? null,
      taskCounts: detail.tasks.reduce<Record<string, number>>((acc, task) => {
        acc[task.status] = (acc[task.status] ?? 0) + 1;
        return acc;
      }, {}),
    });
  });

  app.use("/api", (_request, response) => {
    response.status(404).json({ error: "API route not found." });
  });

  const webRoot = path.join(config.projectRoot, "dist", "web");
  if (fs.existsSync(webRoot)) {
    app.use(express.static(webRoot));
    app.get("*", (_request, response) => {
      response.sendFile(path.join(webRoot, "index.html"));
    });
  } else {
    app.get("*", (_request, response) => {
      response.type("text/plain").send(
        "The web UI has not been built. Run 'npm run build:web', or use 'npm run dev:web' with the API server running.",
      );
    });
  }

  await new Promise<void>((resolve, reject) => {
    const server = app.listen(port, host, () => {
      console.log(`textbook-lean control center: http://${host}:${port}`);
      console.log(`workspace: ${config.workspacePath}`);
      resolve();
    });
    server.on("error", reject);
  });
}
