import * as fs from "node:fs";
import * as path from "node:path";
import {
  createAgentSessionFromServices,
  createAgentSessionRuntime,
  createAgentSessionServices,
  InteractiveMode,
  ModelRuntime,
  resolveCliModel,
  runPrintMode,
  SessionManager,
  SettingsManager,
  type CreateAgentSessionRuntimeFactory,
} from "@earendil-works/pi-coding-agent";
import { enforceBudget } from "./budget.js";
import { validateCompletedRun } from "./completion.js";
import { installSoclaasLoopbackRoute } from "./network.js";
import { projectResources } from "./resources.js";
import type { AgentConfig } from "./types.js";

const activeTools = [
  "read",
  "bash",
  "edit",
  "write",
  "grep",
  "find",
  "ls",
  "type_confusion_ledger",
];

export async function runAgent(config: AgentConfig): Promise<number> {
  const workspace = config.candidate
    ? config.workspace ?? path.join(config.agentRoot, "runs", "manual", `${config.candidate}-${Date.now()}`)
    : undefined;
  if (workspace) fs.mkdirSync(workspace, { recursive: true });
  const stateDir = workspace ? path.join(workspace, ".pi") : path.join(config.agentRoot, ".pi");
  const sessionsDir = path.join(config.agentRoot, "sessions");
  fs.mkdirSync(stateDir, { recursive: true });
  fs.mkdirSync(sessionsDir, { recursive: true });
  if (config.provider === "soclaas") installSoclaasLoopbackRoute();

  const modelRuntime = await ModelRuntime.create({
    authPath: path.join(stateDir, "auth.json"),
    modelsPath: path.join(config.agentRoot, "config", "models.json"),
  });
  const settingsManager = SettingsManager.create(config.projectRoot, stateDir, {
    projectTrusted: false,
  });
  const resolved = resolveCliModel({
    cliProvider: config.provider,
    cliModel: config.model,
    cliThinking: config.thinking,
    modelRuntime,
  });
  if (resolved.error) throw new Error(resolved.error);
  if (resolved.warning) process.stderr.write(`warning: ${resolved.warning}\n`);

  const runtimeFactory: CreateAgentSessionRuntimeFactory = async ({
    cwd,
    sessionManager,
    sessionStartEvent,
  }) => {
    const services = await createAgentSessionServices({
      cwd,
      agentDir: stateDir,
      modelRuntime,
      settingsManager,
      resourceLoaderOptions: projectResources(config.agentRoot),
    });
    return {
      ...(await createAgentSessionFromServices({
        services,
        sessionManager,
        sessionStartEvent,
        model: resolved.model,
        thinkingLevel: resolved.thinkingLevel ?? config.thinking,
        tools: activeTools,
      })),
      services,
      diagnostics: services.diagnostics,
    };
  };

  const sessionManager = SessionManager.create(config.projectRoot, sessionsDir);
  sessionManager.appendCustomEntry("type-confusion-agent", {
    protocolVersion: 2,
    candidate: config.candidate ?? null,
    projectRoot: config.projectRoot,
    workspace: workspace ?? null,
    budget: config.budget,
    resources: {
      extension: path.join(config.agentRoot, "src", "pi-extension.ts"),
      skills: path.join(config.agentRoot, "skills"),
    },
  });

  const runtime = await createAgentSessionRuntime(runtimeFactory, {
    cwd: config.projectRoot,
    agentDir: stateDir,
    sessionManager,
  });
  const initialMessage = config.candidate
    ? `/skill:type-confusion-investigator Analyze candidate ${config.candidate}. Candidate workspace: ${workspace}. Fixed budgets: ${JSON.stringify(config.budget)}.`
    : undefined;

  let modeOwnsRuntime = false;
  try {
    if (config.candidate || config.headless) {
      modeOwnsRuntime = true;
      const guard = enforceBudget(runtime.session, config.budget);
      let exitCode = 1;
      try {
        exitCode = await runPrintMode(runtime, {
          mode: "text",
          initialMessage: initialMessage!,
          initialImages: [],
          messages: [],
        });
      } finally {
        const budgetResult = guard.finish();
        sessionManager.appendCustomEntry("type-confusion-budget", budgetResult.usage);
        if (budgetResult.failure) throw budgetResult.failure;
      }
      if (exitCode !== 0) throw new Error(`Pi print mode exited with status ${exitCode}`);
      await validateCompletedRun(sessionManager, config.projectRoot, config.candidate!, workspace);
      return 0;
    }

    const mode = new InteractiveMode(runtime, {
      migratedProviders: [],
      startupDiagnostics: [...runtime.diagnostics],
      modelFallbackMessage: runtime.modelFallbackMessage,
      initialMessage,
      initialImages: [],
      initialMessages: [],
    });
    modeOwnsRuntime = true;
    await mode.run();
    return 0;
  } finally {
    if (!modeOwnsRuntime) await runtime.dispose();
    await settingsManager.flush();
    for (const error of settingsManager.drainErrors()) {
      process.stderr.write(`settings error: ${String(error)}\n`);
    }
  }
}
