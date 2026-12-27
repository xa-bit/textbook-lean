import { SCHEMA_VERSION } from "./schemas.js";
import type { TextbookDb } from "./db.js";
import { getLatestVerification } from "./semantic.js";
import {
  loadDerivationChainLinks,
  type ChainCandidateLink,
} from "./read-models.js";
import type { ChainProposalFile, ChainSequenceStep } from "./chain-proposals.js";

/**
 * A node-level Lean gate for candidate paths.
 *
 * A path passes when every equation node on it has a latest kernel-verified
 * declaration. This is deliberately weaker than proving that each proposed
 * operation is a valid implication between the two equation statements.
 */
export interface ChainVerificationNode {
  equationId: string;
  equationNumber: string | null;
  lineStart: number | null;
  declarationId: string | null;
  theoremName: string | null;
  verificationId: string | null;
  kernelVerified: boolean;
  exitCode: number | null;
  checkedAt: string | null;
}

export interface VerifiedChainPath {
  pathId: string | null;
  edges: Array<{
    id: string;
    sourceEquationNumber: string | null;
    targetEquationNumber: string | null;
    relation: string;
    origin: string;
  }>;
  nodes: ChainVerificationNode[];
}

export interface ChainVerificationTarget {
  targetEquationNumber: string;
  targetEquationId: string;
  sequenceOutcome: ChainSequenceStep["outcome"];
  accepted: boolean;
  reason: string;
  selectedPath: VerifiedChainPath | null;
}

export interface ChainVerificationReport {
  schemaVersion: string;
  bookId: string;
  generatedAt: string;
  verificationLevel: "path_nodes_kernel_verified";
  stepImplicationsVerified: false;
  note: string;
  sourceSequence: {
    throughEquationNumber: string | null;
    stepCount: number;
  };
  candidateLinkCount: number;
  totals: {
    targets: number;
    accepted: number;
    rejected: number;
    roots: number;
    linked: number;
    unlinked: number;
  };
  targets: ChainVerificationTarget[];
}

export interface ChainVerificationDependencies {
  db: TextbookDb;
  bookId: string;
  sequenceFile: ChainProposalFile;
  generatedAt?: string;
}

/**
 * Find one shortest candidate path from a root to `targetEquationId` whose
 * nodes all pass `isVerified`. Returns null when no such path exists.
 * The search is over candidate edges only; it never establishes an implication.
 */
export function findKernelVerifiedChainPath(
  links: ChainCandidateLink[],
  targetEquationId: string,
  isVerified: (equationId: string) => boolean,
): ChainCandidateLink[] | null {
  if (!isVerified(targetEquationId)) return null;
  const incoming = new Map<string, ChainCandidateLink[]>();
  for (const link of links) {
    if (link.status === "rejected") continue;
    const bucket = incoming.get(link.target.id) ?? [];
    bucket.push(link);
    incoming.set(link.target.id, bucket);
  }
  for (const bucket of incoming.values()) {
    bucket.sort((a, b) => (
      (a.source.lineStart ?? Number.MAX_SAFE_INTEGER) - (b.source.lineStart ?? Number.MAX_SAFE_INTEGER)
      || a.id.localeCompare(b.id)
    ));
  }

  const queue: string[] = [targetEquationId];
  const seen = new Set<string>([targetEquationId]);
  const parent = new Map<string, ChainCandidateLink>();
  while (queue.length > 0) {
    const current = queue.shift()!;
    const incomingHere = incoming.get(current) ?? [];
    if (incomingHere.length === 0) {
      const path: ChainCandidateLink[] = [];
      let cursor = current;
      while (cursor !== targetEquationId) {
        const edge = parent.get(cursor);
        if (!edge) return null;
        path.push(edge);
        cursor = edge.target.id;
      }
      return path;
    }
    for (const edge of incomingHere) {
      if (!isVerified(edge.source.id) || seen.has(edge.source.id)) continue;
      seen.add(edge.source.id);
      parent.set(edge.source.id, edge);
      queue.push(edge.source.id);
    }
  }
  return null;
}

export function verifyOrderedChainSequence(deps: ChainVerificationDependencies): ChainVerificationReport {
  const { db, bookId, sequenceFile } = deps;
  const steps = sequenceFile.sequence?.steps ?? [];
  if (steps.length === 0) throw new Error("The sequence file has no ordered sequence steps to verify.");
  if (sequenceFile.bookId !== bookId) throw new Error("The sequence file belongs to a different book.");

  const links = loadDerivationChainLinks(db, bookId);
  const nodeCache = new Map<string, ChainVerificationNode>();
  const equationRows = new Map<string, {
    id: string;
    equation_number: string | null;
    line_start: number | null;
    lean_declaration_id: string | null;
  } | null>();

  const nodeFor = (equationId: string): ChainVerificationNode => {
    const cached = nodeCache.get(equationId);
    if (cached) return cached;
    const equation = db.get<{
      id: string;
      equation_number: string | null;
      line_start: number | null;
      lean_declaration_id: string | null;
    }>(
      `SELECT id, equation_number, line_start, lean_declaration_id
       FROM equations WHERE id = ?`,
      equationId,
    );
    if (!equation) throw new Error(`Unknown equation node: ${equationId}`);
    const declaration = equation.lean_declaration_id
      ? db.get<{ id: string; name: string }>(
        `SELECT id, name FROM lean_declarations WHERE id = ?`,
        equation.lean_declaration_id,
      )
      : undefined;
    const verification = declaration ? getLatestVerification(db, declaration.id) : undefined;
    const node: ChainVerificationNode = {
      equationId,
      equationNumber: equation.equation_number,
      lineStart: equation.line_start,
      declarationId: declaration?.id ?? null,
      theoremName: declaration?.name ?? null,
      verificationId: verification?.id ?? null,
      kernelVerified: Boolean(verification?.kernelVerified),
      exitCode: verification?.exitCode ?? null,
      checkedAt: verification?.checkedAt ?? null,
    };
    nodeCache.set(equationId, node);
    return node;
  };

  const equationByNumber = (equationNumber: string) => {
    if (equationRows.has(equationNumber)) return equationRows.get(equationNumber);
    const row = db.get<{
      id: string;
      equation_number: string | null;
      line_start: number | null;
      lean_declaration_id: string | null;
    }>(
      `SELECT id, equation_number, line_start, lean_declaration_id
       FROM equations WHERE book_id = ? AND equation_number = ?`,
      bookId,
      equationNumber,
    ) ?? null;
    equationRows.set(equationNumber, row);
    return row;
  };

  const targets: ChainVerificationTarget[] = steps.map((step) => {
    const row = equationByNumber(step.targetEquationNumber);
    if (!row) throw new Error(`The sequence target is absent from the book: ${step.targetEquationNumber}`);
    const targetNode = nodeFor(row.id);
    const isVerified = (equationId: string) => nodeFor(equationId).kernelVerified;
    const edges = findKernelVerifiedChainPath(links, row.id, isVerified);
    const zeroEdgeRoot = edges?.length === 0 && step.outcome === "root";
    const pathAccepted = edges !== null && (edges.length > 0 || zeroEdgeRoot);
    const accepted = step.outcome !== "unlinked" && pathAccepted && targetNode.kernelVerified;
    let reason = "no candidate path has every node kernel-verified";
    if (step.outcome === "unlinked") reason = "the ordered extraction marked this target unlinked";
    else if (accepted) reason = edges!.length === 0 ? "declared root with a kernel-verified theorem" : "a candidate path has kernel-verified theorems at every node";
    else if (!targetNode.kernelVerified) reason = "the target's latest declaration is not kernel-verified";

    const pathNodes = new Set<string>();
    for (const edge of edges ?? []) {
      pathNodes.add(edge.source.id);
      pathNodes.add(edge.target.id);
    }
    if (accepted && edges?.length === 0) pathNodes.add(row.id);
    const nodes = [...pathNodes].map(nodeFor).filter((node) => node.kernelVerified);

    return {
      targetEquationNumber: step.targetEquationNumber,
      targetEquationId: row.id,
      sequenceOutcome: step.outcome,
      accepted,
      reason,
      selectedPath: accepted ? {
        pathId: edges!.length > 0 ? edges!.map((edge) => edge.id).join(">") : null,
        edges: edges!.map((edge) => ({
          id: edge.id,
          sourceEquationNumber: edge.source.equationNumber,
          targetEquationNumber: edge.target.equationNumber,
          relation: edge.relation,
          origin: edge.origin,
        })),
        nodes,
      } : null,
    };
  }).filter(Boolean) as ChainVerificationTarget[];

  const accepted = targets.filter((target) => target.accepted).length;
  return {
    schemaVersion: SCHEMA_VERSION,
    bookId,
    generatedAt: deps.generatedAt ?? new Date().toISOString(),
    verificationLevel: "path_nodes_kernel_verified",
    stepImplicationsVerified: false,
    note: "At least one candidate root-to-target path has a latest kernel-verified Lean theorem at every node. This checks equation-node coverage only; it does not prove that the operations on candidate edges are valid implications or that their assumptions agree.",
    sourceSequence: {
      throughEquationNumber: sequenceFile.sequence?.throughEquationNumber ?? null,
      stepCount: steps.length,
    },
    candidateLinkCount: links.length,
    totals: {
      targets: targets.length,
      accepted,
      rejected: targets.length - accepted,
      roots: targets.filter((target) => target.sequenceOutcome === "root").length,
      linked: targets.filter((target) => target.sequenceOutcome === "linked").length,
      unlinked: targets.filter((target) => target.sequenceOutcome === "unlinked").length,
    },
    targets,
  };
}
