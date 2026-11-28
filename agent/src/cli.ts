#!/usr/bin/env node
import { parseConfig } from "./config.js";
import { runAgent } from "./runtime.js";

const usage = `Usage: type-confusion-agent [options]

Options:
  --candidate ID                Start by investigating one candidate
  --provider NAME --model NAME  Select a Pi model
  --thinking LEVEL              off|minimal|low|medium|high|xhigh|max
  --headless                    Run once in Pi print mode; requires --candidate
  --max-seconds N               Wall-clock budget (default: 900)
  --max-input-tokens N          Input-token budget (default: 2500000)
  --max-output-tokens N         Output-token budget (default: 50000)
  --max-assistant-turns N       Assistant-turn budget (default: 100)
  --max-tool-calls N            Tool-call budget (default: 150)
  --help                        Show this help

All Pi state, authentication, sessions, extensions, and skills stay under ./agent.
`;

async function main(): Promise<number> {
  const argv = process.argv.slice(2);
  if (argv.includes("--help") || argv.includes("-h")) {
    process.stdout.write(usage);
    return 0;
  }
  return runAgent(parseConfig(argv));
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
