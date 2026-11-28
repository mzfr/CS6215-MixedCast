import type { AgentSession } from "@earendil-works/pi-coding-agent";
import type { AgentBudget } from "./types.js";

export interface BudgetUsage {
  elapsedSeconds: number;
  assistantTurns: number;
  toolCalls: number;
  inputTokens: number;
  outputTokens: number;
}

export function enforceBudget(session: AgentSession, budget: AgentBudget) {
  const started = Date.now();
  const usage: BudgetUsage = {
    elapsedSeconds: 0,
    assistantTurns: 0,
    toolCalls: 0,
    inputTokens: 0,
    outputTokens: 0,
  };
  let failure: Error | undefined;

  const fail = (message: string) => {
    if (failure) return;
    failure = new Error(message);
    void session.abort();
  };
  const check = () => {
    if (usage.assistantTurns > budget.maxAssistantTurns) fail(`assistant-turn budget exceeded: ${usage.assistantTurns}/${budget.maxAssistantTurns}`);
    else if (usage.toolCalls > budget.maxToolCalls) fail(`tool-call budget exceeded: ${usage.toolCalls}/${budget.maxToolCalls}`);
    else if (usage.inputTokens > budget.maxInputTokens) fail(`input-token budget exceeded: ${usage.inputTokens}/${budget.maxInputTokens}`);
    else if (usage.outputTokens > budget.maxOutputTokens) fail(`output-token budget exceeded: ${usage.outputTokens}/${budget.maxOutputTokens}`);
  };

  const unsubscribe = session.subscribe((event) => {
    if (event.type === "tool_execution_start") {
      usage.toolCalls += 1;
      check();
    } else if (event.type === "message_end" && event.message.role === "assistant") {
      usage.assistantTurns += 1;
      const messageUsage = (event.message as any).usage ?? {};
      usage.inputTokens += Number(messageUsage.input ?? 0);
      usage.outputTokens += Number(messageUsage.output ?? 0);
      check();
    }
  });
  const timer = setTimeout(() => fail(`wall-clock budget exceeded: ${budget.maxSeconds}s`), budget.maxSeconds * 1000);

  return {
    finish(): { usage: BudgetUsage; failure?: Error } {
      clearTimeout(timer);
      unsubscribe();
      usage.elapsedSeconds = (Date.now() - started) / 1000;
      return { usage: { ...usage }, ...(failure ? { failure } : {}) };
    },
  };
}
