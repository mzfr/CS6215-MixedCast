export type ThinkingLevel = "off" | "minimal" | "low" | "medium" | "high" | "xhigh" | "max";

export interface AgentBudget {
  maxSeconds: number;
  maxInputTokens: number;
  maxOutputTokens: number;
  maxAssistantTurns: number;
  maxToolCalls: number;
}

export interface AgentConfig {
  agentRoot: string;
  projectRoot: string;
  candidate?: string;
  provider?: string;
  model?: string;
  thinking?: ThinkingLevel;
  headless: boolean;
  workspace?: string;
  budget: AgentBudget;
}
