import { readFile } from "node:fs/promises";
import * as path from "node:path";

export interface CandidateSource {
  path: string;
  line: number;
  allocated_type: string;
  compatibility: "compatible" | "incompatible";
}

export interface CandidatePacket {
  id: string;
  subject: string;
  sink: {
    path: string;
    line: number;
    target_types?: string[];
  };
  sources: CandidateSource[];
  incompatible_source_count: number;
  path_evidence?: { bqrs?: string; note?: string };
}

export interface CandidateRouteSeed {
  id: string;
  allocated_type: string;
  source_path: string;
  source_line: number;
  path_evidence?: string;
}

function subjectFromCandidateId(candidateId: string): string {
  const match = /^(.*)-\d{4}$/.exec(candidateId);
  if (!match) throw new Error(`invalid candidate id: ${candidateId}`);
  return match[1]!;
}

export async function loadCandidate(projectRoot: string, candidateId: string): Promise<CandidatePacket> {
  const subject = subjectFromCandidateId(candidateId);
  const candidateFile = subject.startsWith("control-")
    ? path.join(projectRoot, "agent", "controls", "candidates", `${subject}.json`)
    : path.join(projectRoot, "build", "docker-analysis", "final", "candidates", `${subject}.json`);
  const candidates = JSON.parse(await readFile(candidateFile, "utf8")) as CandidatePacket[];
  const candidate = candidates.find((item) => item.id === candidateId);
  if (!candidate) throw new Error(`candidate ${candidateId} not found in ${candidateFile}`);
  if (candidate.subject !== subject) throw new Error(`candidate ${candidateId} has unexpected subject ${candidate.subject}`);
  return candidate;
}

export function candidateRoutes(candidate: CandidatePacket): CandidateRouteSeed[] {
  const seen = new Set<string>();
  const routes: CandidateRouteSeed[] = [];
  for (const source of candidate.sources) {
    if (source.compatibility !== "incompatible") continue;
    const identity = JSON.stringify([source.path, source.line, source.allocated_type]);
    if (seen.has(identity)) continue;
    seen.add(identity);
    routes.push({
      id: `${candidate.id}-route-${String(routes.length + 1).padStart(4, "0")}`,
      allocated_type: source.allocated_type,
      source_path: source.path,
      source_line: source.line,
      ...(candidate.path_evidence?.bqrs ? { path_evidence: candidate.path_evidence.bqrs } : {}),
    });
  }
  if (routes.length === 0) throw new Error(`candidate ${candidate.id} has no incompatible routes`);
  if (routes.length !== candidate.incompatible_source_count) {
    throw new Error(
      `candidate ${candidate.id} route count ${routes.length} does not match frozen count ${candidate.incompatible_source_count}`,
    );
  }
  return routes;
}
