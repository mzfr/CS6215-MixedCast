import * as path from "node:path";
import type { DefaultResourceLoader } from "@earendil-works/pi-coding-agent";

type ResourceOptions = Omit<
  ConstructorParameters<typeof DefaultResourceLoader>[0],
  "cwd" | "agentDir" | "settingsManager"
>;

export function projectResources(agentRoot: string): ResourceOptions {
  return {
    noExtensions: true,
    noSkills: true,
    additionalExtensionPaths: [path.join(agentRoot, "src", "pi-extension.ts")],
    additionalSkillPaths: [path.join(agentRoot, "skills")],
    noPromptTemplates: true,
    noThemes: true,
    noContextFiles: true,
    agentsFilesOverride: () => ({ agentsFiles: [] }),
  };
}
