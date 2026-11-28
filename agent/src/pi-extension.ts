import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Type, type Static } from "typebox";
import { candidateRoutes, loadCandidate, type CandidatePacket } from "./candidate.js";
import { validateEvidence } from "./evidence.js";

const evidenceSchema = Type.Object({
  kind: Type.Union([
    Type.Literal("source"),
    Type.Literal("runtime"),
    Type.Literal("build"),
    Type.Literal("command"),
    Type.Literal("codeql"),
  ]),
  claim: Type.String({ minLength: 1 }),
  path: Type.Optional(Type.String()),
  line: Type.Optional(Type.Integer({ minimum: 1 })),
  artifact: Type.Optional(Type.String()),
}, { additionalProperties: false });

const routeStateSchema = Type.Union([
  Type.Literal("unresolved"),
  Type.Literal("blocked"),
  Type.Literal("feasible"),
  Type.Literal("confirmed_feasible"),
  Type.Literal("infrastructure_failure"),
]);

const candidateLabelSchema = Type.Union([
  Type.Literal("confirmed_bug"),
  Type.Literal("feasible_unconfirmed"),
  Type.Literal("blocked"),
  Type.Literal("inconclusive"),
  Type.Literal("infrastructure_failure"),
]);

const routeSeedSchema = Type.Object({
  id: Type.String({ minLength: 1 }),
  allocated_type: Type.String({ minLength: 1 }),
  source_path: Type.String({ minLength: 1 }),
  source_line: Type.Integer({ minimum: 1 }),
  path_evidence: Type.Optional(Type.String()),
}, { additionalProperties: false });

const routeSchema = Type.Object({
  ...routeSeedSchema.properties,
  state: routeStateSchema,
  reason: Type.String(),
  evidence: Type.Array(evidenceSchema),
}, { additionalProperties: false });

const ledgerSchema = Type.Object({
  version: Type.Literal(1),
  candidate_id: Type.String({ minLength: 1 }),
  sink: Type.Object({
    path: Type.String({ minLength: 1 }),
    line: Type.Integer({ minimum: 1 }),
    target_type: Type.Optional(Type.String()),
  }, { additionalProperties: false }),
  routes: Type.Array(routeSchema, { minItems: 1 }),
  finished: Type.Boolean(),
  candidate_label: Type.Optional(candidateLabelSchema),
  summary: Type.Optional(Type.String()),
}, { additionalProperties: false });

const toolDetailsSchema = Type.Object({
  action: Type.Union([
    Type.Literal("start"),
    Type.Literal("show"),
    Type.Literal("update"),
    Type.Literal("finish"),
  ]),
  ledger: Type.Union([ledgerSchema, Type.Null()]),
  error: Type.Optional(Type.String()),
}, { additionalProperties: false });

const parametersSchema = Type.Object({
  action: Type.Union([
    Type.Literal("start"),
    Type.Literal("show"),
    Type.Literal("update"),
    Type.Literal("finish"),
  ]),
  candidate_id: Type.Optional(Type.String({ minLength: 1 })),
  route_id: Type.Optional(Type.String({ minLength: 1 })),
  state: Type.Optional(routeStateSchema),
  reason: Type.Optional(Type.String({ minLength: 1 })),
  evidence: Type.Optional(Type.Array(evidenceSchema)),
  candidate_label: Type.Optional(candidateLabelSchema),
  summary: Type.Optional(Type.String({ minLength: 1 })),
}, { additionalProperties: false });

type Evidence = Static<typeof evidenceSchema>;
type RouteState = Static<typeof routeStateSchema>;
type CandidateLabel = Static<typeof candidateLabelSchema>;
type RouteSeed = Static<typeof routeSeedSchema>;
type Ledger = Static<typeof ledgerSchema>;
type ToolDetails = Static<typeof toolDetailsSchema>;
type Parameters = Static<typeof parametersSchema>;

function copyLedger(ledger: Ledger | undefined): Ledger | null {
  return ledger ? structuredClone(ledger) : null;
}

function required(value: string | undefined, name: string): string {
  if (!value?.trim()) throw new Error(`${name} is required`);
  return value;
}

function expectedLabel(routes: Ledger["routes"]): CandidateLabel {
  if (routes.some((route) => route.state === "confirmed_feasible")) return "confirmed_bug";
  if (routes.some((route) => route.state === "feasible")) return "feasible_unconfirmed";
  if (routes.some((route) => route.state === "unresolved")) return "inconclusive";
  if (routes.some((route) => route.state === "infrastructure_failure")) return "infrastructure_failure";
  return "blocked";
}

function validateRouteConclusion(state: RouteState, reason: string, evidence: Evidence[]): void {
  required(reason, "reason");
  if (["blocked", "feasible", "confirmed_feasible"].includes(state) && evidence.length === 0) {
    throw new Error(`${state} requires at least one evidence record`);
  }
  if (state === "confirmed_feasible" && !evidence.some((item) => item.kind === "runtime")) {
    throw new Error("confirmed_feasible requires runtime evidence");
  }
}

function summarize(ledger: Ledger | undefined): string {
  if (!ledger) return "No active type-confusion ledger.";
  const counts = new Map<RouteState, number>();
  for (const route of ledger.routes) counts.set(route.state, (counts.get(route.state) ?? 0) + 1);
  const states = [...counts.entries()].map(([state, count]) => `${state}=${count}`).join(", ");
  const suffix = ledger.finished ? `; final=${ledger.candidate_label}` : "; unfinished";
  return `${ledger.candidate_id}: ${ledger.routes.length} incompatible route(s); ${states}${suffix}`;
}

export default function typeConfusionAgent(pi: ExtensionAPI) {
  let ledger: Ledger | undefined;
  let packet: CandidatePacket | undefined;
  let expectedCandidate: string | undefined;
  let completionPrompts = 0;

  const reconstruct = async (ctx: ExtensionContext) => {
    ledger = undefined;
    packet = undefined;
    expectedCandidate = undefined;
    for (const entry of ctx.sessionManager.getBranch()) {
      if (entry.type === "custom" && entry.customType === "type-confusion-agent") {
        expectedCandidate = (entry.data as { candidate?: string } | undefined)?.candidate;
      }
      if (entry.type !== "message") continue;
      const message = entry.message;
      if (message.role !== "toolResult" || message.toolName !== "type_confusion_ledger") continue;
      const details = message.details as ToolDetails | undefined;
      if (details?.ledger) ledger = structuredClone(details.ledger);
    }
    if (ledger) packet = await loadCandidate(ctx.cwd, ledger.candidate_id);
  };

  pi.on("session_start", async (_event, ctx) => { await reconstruct(ctx); });
  pi.on("session_tree", async (_event, ctx) => { await reconstruct(ctx); });

  pi.on("agent_end", async () => {
    if (!expectedCandidate || ledger?.finished || completionPrompts >= 3) return;
    completionPrompts += 1;
    pi.sendMessage({
      customType: "type-confusion-completion-required",
      content: ledger
        ? `Candidate ${expectedCandidate} is unfinished. Resolve or explicitly mark every remaining route, then call type_confusion_ledger with action finish. Prose does not complete the run.`
        : `Candidate ${expectedCandidate} has no ledger. Call type_confusion_ledger with action start and candidate_id ${expectedCandidate}; the tool loads the frozen routes. Complete and finish the ledger before ending.`,
      display: true,
    }, { deliverAs: "followUp", triggerTurn: true });
  });

  pi.registerTool({
    name: "type_confusion_ledger",
    label: "Type-confusion route ledger",
    promptSnippet: "Track every incompatible allocation-to-cast route and submit the candidate result",
    promptGuidelines: [
      "Start one ledger with only the candidate ID; the tool loads the complete immutable route list from the frozen candidate packet.",
      "Update every loaded incompatible route with cited evidence, and finish only after every route has a reasoned terminal state.",
      "Use confirmed_feasible only with runtime evidence. A timeout or failed harness remains unresolved or infrastructure_failure, never blocked.",
    ],
    description: "Maintain the branch-local investigation ledger for one mixed-source C++ type-confusion candidate. Start with candidate_id only; the tool loads every incompatible route from the frozen packet. Then show state, update one loaded route, and finish with a validated candidate label.",
    executionMode: "sequential",
    parameters: parametersSchema,
    async execute(_toolCallId, input: Parameters, signal, _onUpdate, ctx) {
      signal?.throwIfAborted();
      try {
        if (input.action === "start") {
          if (ledger && !ledger.finished) throw new Error(`candidate ${ledger.candidate_id} is already active in this session`);
          const candidateId = required(input.candidate_id, "candidate_id");
          if (expectedCandidate && candidateId !== expectedCandidate) {
            throw new Error(`this session is bound to ${expectedCandidate}, not ${candidateId}`);
          }
          packet = await loadCandidate(ctx.cwd, candidateId);
          const routes = candidateRoutes(packet);
          ledger = {
            version: 1,
            candidate_id: candidateId,
            sink: {
              path: packet.sink.path,
              line: packet.sink.line,
              ...(packet.sink.target_types?.[0] ? { target_type: packet.sink.target_types[0] } : {}),
            },
            routes: routes.map((route: RouteSeed) => ({ ...route, state: "unresolved", reason: "", evidence: [] })),
            finished: false,
          };
        } else if (input.action === "show") {
          if (!ledger) throw new Error("no active ledger; start one after reading a candidate packet");
        } else if (input.action === "update") {
          if (!ledger) throw new Error("no active ledger");
          if (ledger.finished) throw new Error(`candidate ${ledger.candidate_id} is already finished`);
          const routeId = required(input.route_id, "route_id");
          if (!input.state) throw new Error("state is required");
          const reason = required(input.reason, "reason");
          if (!packet) packet = await loadCandidate(ctx.cwd, ledger.candidate_id);
          const evidence = await validateEvidence(ctx.cwd, packet, input.evidence ?? []);
          validateRouteConclusion(input.state, reason, evidence);
          const route = ledger.routes.find((candidate) => candidate.id === routeId);
          if (!route) throw new Error(`unknown route id: ${routeId}`);
          route.state = input.state;
          route.reason = reason;
          route.evidence = structuredClone(evidence);
        } else if (input.action === "finish") {
          if (!ledger) throw new Error("no active ledger");
          if (ledger.finished) throw new Error(`candidate ${ledger.candidate_id} is already finished`);
          for (const route of ledger.routes) {
            if (!route.reason.trim()) throw new Error(`route ${route.id} has no terminal reason`);
            validateRouteConclusion(route.state, route.reason, route.evidence);
          }
          const calculated = expectedLabel(ledger.routes);
          if (!input.candidate_label) throw new Error(`candidate_label is required; expected ${calculated}`);
          if (input.candidate_label !== calculated) {
            throw new Error(`candidate_label ${input.candidate_label} conflicts with route states; expected ${calculated}`);
          }
          const summary = required(input.summary, "summary");
          ledger.finished = true;
          ledger.candidate_label = calculated;
          ledger.summary = summary;
        }

        const details: ToolDetails = { action: input.action, ledger: copyLedger(ledger) };
        return {
          content: [{ type: "text" as const, text: summarize(ledger) }],
          details,
        };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        throw new Error(`Ledger rejected: ${message}`);
      }
    },
  });

  pi.registerCommand("type-confusion-status", {
    description: "Show the mixed-source candidate ledger in this session",
    handler: async (_args, ctx) => {
      ctx.ui.notify(summarize(ledger), ledger?.finished ? "info" : "warning");
    },
  });
}
