import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import type { AgentConfig, ThinkingLevel } from "./types.js";

const thinkingLevels = new Set<ThinkingLevel>([
  "off",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
]);

function positiveInteger(value: string | undefined, fallback: number, name: string): number {
  if (value === undefined) return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) throw new Error(`${name} must be a positive integer`);
  return parsed;
}

export function parseConfig(argv: string[]): AgentConfig {
  const { values } = parseArgs({
    args: argv,
    options: {
      candidate: { type: "string" },
      provider: { type: "string" },
      model: { type: "string" },
      thinking: { type: "string" },
      headless: { type: "boolean" },
      "max-seconds": { type: "string" },
      "max-input-tokens": { type: "string" },
      "max-output-tokens": { type: "string" },
      "max-assistant-turns": { type: "string" },
      "max-tool-calls": { type: "string" },
    },
    strict: true,
    allowPositionals: false,
  });

  if (values.provider && !values.model) throw new Error("--provider requires --model");
  if (values.headless && !values.candidate) throw new Error("--headless requires --candidate");

  const thinking = values.thinking as ThinkingLevel | undefined;
  if (thinking && !thinkingLevels.has(thinking)) {
    throw new Error(`invalid --thinking value: ${thinking}`);
  }

  const agentRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const projectRoot = path.resolve(agentRoot, "..");
  const workspace = process.env.TYPE_CONFUSION_WORKSPACE
    ? path.resolve(process.env.TYPE_CONFUSION_WORKSPACE)
    : undefined;
  if (workspace && !workspace.startsWith(`${path.join(agentRoot, "runs")}${path.sep}`)) {
    throw new Error(`TYPE_CONFUSION_WORKSPACE must be beneath ${path.join(agentRoot, "runs")}`);
  }
  return {
    agentRoot,
    projectRoot,
    candidate: values.candidate,
    provider: values.provider,
    model: values.model,
    thinking,
    headless: values.headless ?? false,
    workspace,
    budget: {
      maxSeconds: positiveInteger(values["max-seconds"], 900, "--max-seconds"),
      maxInputTokens: positiveInteger(values["max-input-tokens"], 2_500_000, "--max-input-tokens"),
      maxOutputTokens: positiveInteger(values["max-output-tokens"], 50_000, "--max-output-tokens"),
      maxAssistantTurns: positiveInteger(values["max-assistant-turns"], 100, "--max-assistant-turns"),
      maxToolCalls: positiveInteger(values["max-tool-calls"], 150, "--max-tool-calls"),
    },
  };
}
