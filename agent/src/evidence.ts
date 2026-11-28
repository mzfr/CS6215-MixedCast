import { open, realpath, stat } from "node:fs/promises";
import * as path from "node:path";
import type { CandidatePacket } from "./candidate.js";

export interface EvidenceRecord {
  kind: "source" | "runtime" | "build" | "command" | "codeql";
  claim: string;
  path?: string;
  line?: number;
  artifact?: string;
}

function subjectRoots(projectRoot: string, subject: string): string[] {
  const roots: Record<string, string[]> = {
    ogre: ["sources/ogre", "build/docker-analysis/replacement2/sources/ogre"],
    openscenegraph: ["sources/openscenegraph", "build/docker-analysis/parallel/sources/openscenegraph", "evaluation/confirmation/openscenegraph-0016/src"],
    chakracore: ["sources/chakracore", "sources/ChakraCore-codeql-2024"],
    hermes: ["sources/hermes"],
    scummvm: ["sources/scummvm", "build/docker-analysis/replacement2/sources/scummvm"],
  };
  const envRoot = process.env.SUBJECTS_ROOT ? [path.join(process.env.SUBJECTS_ROOT, subject)] : [];
  return [...envRoot, ...(roots[subject] ?? []).map((root) => path.join(projectRoot, root))];
}

function candidatePaths(projectRoot: string, candidate: CandidatePacket, requested: string): string[] {
  if (path.isAbsolute(requested)) return [requested];
  return [
    path.resolve(projectRoot, requested),
    ...subjectRoots(projectRoot, candidate.subject).map((root) => path.resolve(root, requested)),
  ];
}

async function firstRegularFile(paths: string[]): Promise<string | undefined> {
  for (const candidate of paths) {
    try {
      const resolved = await realpath(candidate);
      if ((await stat(resolved)).isFile()) return resolved;
    } catch {
      // Try the next permitted source root.
    }
  }
  return undefined;
}

async function lineCount(file: string): Promise<number> {
  const handle = await open(file, "r");
  let count = 0;
  try {
    for await (const chunk of handle.readLines()) {
      void chunk;
      count += 1;
    }
  } finally {
    await handle.close();
  }
  return count;
}

function durablePath(projectRoot: string, resolved: string): string {
  const workspace = process.env.TYPE_CONFUSION_WORKSPACE;
  if (workspace && resolved.startsWith(`${path.parse(resolved).root}tmp${path.sep}`)) {
    const mapped = path.join(workspace, "tmp", path.relative(`${path.parse(resolved).root}tmp`, resolved));
    return path.relative(projectRoot, mapped);
  }
  const relative = path.relative(projectRoot, resolved);
  return relative.startsWith("..") ? resolved : relative;
}

export async function validateEvidence(
  projectRoot: string,
  candidate: CandidatePacket,
  evidence: EvidenceRecord[],
): Promise<EvidenceRecord[]> {
  const validated: EvidenceRecord[] = [];
  for (const item of evidence) {
    if (item.kind === "source") {
      if (!item.path || !item.line) throw new Error("source evidence requires path and line");
      const resolved = await firstRegularFile(candidatePaths(projectRoot, candidate, item.path));
      if (!resolved) throw new Error(`source evidence file does not exist: ${item.path}`);
      const lines = await lineCount(resolved);
      if (item.line > lines) throw new Error(`source evidence line ${item.line} exceeds ${lines}: ${item.path}`);
      validated.push({ ...item, path: durablePath(projectRoot, resolved) });
      continue;
    }
    if (item.kind === "runtime") {
      if (!item.artifact) throw new Error("runtime evidence requires artifact");
      const resolved = await firstRegularFile(candidatePaths(projectRoot, candidate, item.artifact));
      if (!resolved) throw new Error(`runtime artifact does not exist: ${item.artifact}`);
      validated.push({ ...item, artifact: durablePath(projectRoot, resolved) });
      continue;
    }
    validated.push(item);
  }
  return validated;
}
