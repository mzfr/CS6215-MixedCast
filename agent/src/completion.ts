import { mkdir, writeFile } from "node:fs/promises";
import * as path from "node:path";
import type { SessionManager } from "@earendil-works/pi-coding-agent";
import { candidateRoutes, loadCandidate } from "./candidate.js";

function routeIdentity(route: { source_path: string; source_line: number; allocated_type: string }): string {
  return JSON.stringify([route.source_path, route.source_line, route.allocated_type]);
}

export async function validateCompletedRun(
  manager: SessionManager,
  projectRoot: string,
  candidateId: string,
  workspace?: string,
): Promise<unknown> {
  const finished: any[] = [];
  for (const entry of manager.getBranch()) {
    if (entry.type !== "message") continue;
    const message = entry.message;
    if (message.role !== "toolResult" || message.toolName !== "type_confusion_ledger") continue;
    const details = message.details as any;
    const ledger = details?.ledger;
    if (details?.action === "finish" && ledger?.finished) finished.push(ledger);
  }
  if (finished.length !== 1) {
    throw new Error(`candidate ${candidateId} requires exactly one accepted finished ledger; found ${finished.length}`);
  }

  const ledger = finished[0]!;
  if (ledger.candidate_id !== candidateId) {
    throw new Error(`finished ledger belongs to ${ledger.candidate_id}, expected ${candidateId}`);
  }
  const candidate = await loadCandidate(projectRoot, candidateId);
  const expected = new Set(candidateRoutes(candidate).map(routeIdentity));
  const actual = new Set((ledger.routes as any[]).map(routeIdentity));
  if (expected.size !== actual.size || [...expected].some((identity) => !actual.has(identity))) {
    throw new Error(`finished ledger route set does not match frozen candidate ${candidateId}`);
  }

  if (workspace) {
    await mkdir(workspace, { recursive: true });
    await writeFile(path.join(workspace, "result.json"), `${JSON.stringify(ledger, null, 2)}\n`);
  }
  return ledger;
}
