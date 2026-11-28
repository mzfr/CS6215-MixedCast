# MixedCast agent

This directory contains the frozen TypeScript implementation used by the primary campaign. It uses Pi's in-process SDK rather than invoking a Pi CLI subprocess. Candidate scope is loaded from immutable packets under `build/docker-analysis/final/candidates/`, and the `type_confusion_ledger` tool requires exact route reconciliation before a result is accepted.

## Install and build

From the artifact root:

```sh
npm ci --prefix agent --ignore-scripts
npm --prefix agent run build
```

The package is pinned to Pi SDK version 0.85.1 in `package-lock.json`.

## Model configuration

`config/models.json` records the institutional NUS SoCLaaS provider (`https://soclaas-api.comp.nus.edu.sg/v1`) used for the experiment and reads its API key from `$SOCLAAS_API_KEY` (no credentials are stored in the repository). On our experiment host, SoCLaaS was reached through a local TLS tunnel on port `18444`, so the frozen `soclaas` profile points at `https://soclaas-api.comp.nus.edu.sg:18444/v1` and `src/network.ts` routes that hostname to `127.0.0.1` when `--provider soclaas` is used.

SoCLaaS requires NUS network/VPN access and an API key. To run directly against SoCLaaS without a local tunnel, or to use any other accessible Pi / OpenAI-compatible provider, add a provider entry in `config/models.json` with your endpoint URL and key environment variable and pass it via `--provider` and `--model` (any provider name other than `soclaas` bypasses the loopback hook). Never commit provider keys.

The frozen campaign used:

```text
provider: soclaas
model: glm-5.3-flash
thinking: off
```

## Run one candidate

The candidate runner expects the pinned source tree to be available for source evidence and a writable workspace beneath `agent/runs/`:

```sh
TYPE_CONFUSION_WORKSPACE="$PWD/agent/runs/manual/workspaces/ogre-0001" \
node agent/dist/cli.js \
  --candidate ogre-0001 \
  --provider YOUR_PROVIDER \
  --model YOUR_MODEL \
  --thinking off
```

The batch wrapper adds Bubblewrap isolation:

```sh
BATCH_RUN_ID=replication agent/scripts/run-candidate-batch.sh ogre-0001
```

The public bundle intentionally omits subject checkouts, model sessions, candidate build trees, and full logs. Use the repository links and revisions in the top-level README to obtain source. The accepted frozen outputs can be checked without rerunning the model:

```sh
python3 scripts/summarize_results.py --check
```

## Completion guarantees

A status-0 run requires:

- exactly one accepted finished ledger;
- every frozen incompatible route represented exactly once;
- evidence paths that resolve to real files;
- runtime artifacts for `confirmed_feasible` routes; and
- a persisted candidate-workspace `result.json`.

Budget-exceeded runs remain failures even if they generated a harness or printed a conclusion.
