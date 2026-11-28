# MixedCast

MixedCast studies C++ downcasts that GitHub CodeQL suppresses when both compatible and incompatible allocations reach the same cast. The artifact contains the expanded CodeQL query, frozen candidate packets, the Pi-based refinement agent, a modern TCD port, compact machine-readable results, and sanitizer evidence for the confirmed findings.

The evaluation analyzed 497 mixed-source cast locations from five pinned projects. In the primary campaign, the agent completed 446 candidates within its fixed budget: 440 were ruled out, three OGRE casts were confirmed with UBSan/vptr, two candidates were marked feasible but unconfirmed, and one remained inconclusive. Fifty-one candidates exceeded the budget. A post-run manual audit of 26 decisions reproduced all three accepted confirmations and found two unsupported labels—one misclassified ruled-out cast (`hermes-0006`) in the deterministic 20-candidate sample and one unsupported feasible label (`chakracore-0136`)—as well as overstated route-level claims on `scummvm-0199`.

## Main results

| Outcome | Candidates |
|---|---:|
| Confirmed bugs | 3 |
| Feasible, unconfirmed | 2 |
| Ruled out by the automated run | 440 |
| Inconclusive | 1 |
| Budget exceeded | 51 |
| **Total** | **497** |

The three accepted confirmations are:

- `ogre-0008`: `VertexPoseKeyFrame` downcast to `VertexMorphKeyFrame` at `OgreAnimationTrack.cpp:704`.
- `ogre-0009`: `VertexMorphKeyFrame` downcast to `VertexPoseKeyFrame` at `OgreAnimationTrack.cpp:710`.
- `ogre-0010`: `Bone` downcast to `SceneNode` at `OgreSceneNode.cpp:68`.

The first two require the supported `OGRE_ASSERT_MODE=0` release configuration. Their parser reachability is established from source, while the published harnesses directly invoke the same OGRE APIs. The third finding is reproducible through the public `Node::addChild(Node*)` API, but this artifact does not claim an untrusted-input path or exploitability.

Five ScummVM candidates produced sanitizer evidence only after crossing the frozen token budget. They are excluded from the primary counts. The compact audit records two exact production-sink confirmations among those rejected runs.

## What is included

```text
agent/                         Frozen Pi agent implementation and controls
baselines/tcd-modern/          Analyzer, patches, tests, and compact TCD results
build/docker-analysis/final/   Dataset manifest and 497 candidate packets
method/type-confusion-codeql/  Expanded CodeQL query pack
reproduction/ogre/             Containerized reproduction for the three confirmations
results/agent/                 Accepted result packets and aggregate metrics
results/confirmed/             Harness source and UBSan output
results/controls/              Safe and unsafe synthetic-control results
scripts/                       Bundle validation and result summarization
```

The 446 accepted `result.json` ledgers are included because they are the core machine-readable output, not conversational logs. Full model transcripts, temporary build trees, and unsuccessful command output are intentionally omitted.

## Source and dependency policy

This repository does **not** vendor third-party project source trees, CodeQL distributions or official query packs, LLVM, SVF, Node modules, CodeQL databases, BQRS files, bitcode modules, Docker images, or model-session transcripts. These items are large, redistributable elsewhere, or unnecessary for checking the published conclusions.

The small query pack under `method/type-confusion-codeql/` is MixedCast's own analysis code. Upstream CodeQL is downloaded separately. Pinned repositories and revisions are recorded in `build/docker-analysis/final/manifest.json`:

| Component | Version or revision | Upstream |
|---|---|---|
| CodeQL CLI | 2.27.1 | <https://github.com/github/codeql-cli-binaries> |
| `codeql/cpp-queries` | 1.9.0 | <https://github.com/github/codeql> |
| `codeql/cpp-all` | 12.1.1 | <https://github.com/github/codeql> |
| ChakraCore | `c3ead3f8a6e0bb8e32e043adc091c68cba5935e9` | <https://github.com/chakra-core/ChakraCore> |
| Hermes | `8eff1a6ac16c336ca7cf7ad4cc947e420bfc8ef2` | <https://github.com/facebook/hermes> |
| ScummVM | `dee22f64869d2bc0045a77be75072372403faf39` | <https://github.com/scummvm/scummvm> |
| OpenSceneGraph | `2e4ae2ea94595995c1fc56860051410b0c0be605` | <https://github.com/openscenegraph/OpenSceneGraph> |
| OGRE | `4e06404ff4d4dafba52ac8b923fa5231de111136` | <https://github.com/OGRECave/ogre> |
| LLVM/Clang | `3f42567af3d3728c243f5f428629e220c2e37436` | <https://github.com/llvm/llvm-project> |
| SVF | `59c5b688e09538b084a01c3a54e8ef438b0d8203` | <https://github.com/SVF-tools/SVF> |
| Pi SDK packages | 0.85.1 | npm packages recorded in `agent/package-lock.json` |

`build/docker-analysis/final/full-dataset-SHA256SUMS.txt` records hashes for the complete local dataset, including large files omitted here. Regenerated outputs can be compared against those hashes.

## Quick verification

Requirements: Python 3.10 or newer. These checks do not download dependencies or call a model.

```sh
python3 scripts/validate_bundle.py
python3 scripts/summarize_results.py --check
```

The second command recounts the stored candidate labels, route states, subject totals and budget outcomes, and the official CodeQL locations in `build/docker-analysis/final/official-locations.json`. Those locations are counted in project source only. CodeQL reports one further official warning for Hermes in a standard-library header (`/usr/include/c++/11/bits/move.h:78`), which is excluded, so the paper reports 106 locations where the raw output has 107.

## Reproducing the confirmed OGRE casts

Requirements: Docker with network access and enough space to build OGRE.

```sh
docker build -f reproduction/ogre/Dockerfile -t mixedcast-ogre-confirm .
docker run --rm mixedcast-ogre-confirm
```

The image clones the pinned OGRE revision, builds `OgreMain` with Clang UBSan/vptr and `OGRE_ASSERT_MODE=0`, compiles the three harnesses, and verifies that every run reports the expected dynamic-type mismatch. No OGRE source is stored in this repository.

Preserved source and runtime evidence is also available under `results/confirmed/` for inspection without rebuilding.

## Reproducing the CodeQL candidate set

The root `Dockerfile` pins CodeQL and clones all five subject revisions:

```sh
docker build -t mixedcast-codeql:2.27.1 .
```

`build/docker-analysis/final/reproduce.sh` then runs the whole pipeline inside that image for one or more subjects. For each subject it creates the CodeQL database by tracing the original build command (`subjects/build-<subject>.sh`), runs and decodes the official query and both MixedCast queries (`run-subject-queries.sh`), and finally exports the candidate packets (`export_candidates.py`), counts the official locations (`official_locations.py`) and validates the result (`validate_dataset.py`). Mount the scripts read-only and an empty output directory as the work directory:

```sh
mkdir -p out
docker run --rm -e JOBS=32 \
  -v "$PWD/build/docker-analysis/final:/work/scripts:ro" \
  -v "$PWD/out:/work/final" \
  mixedcast-codeql:2.27.1 /work/scripts/reproduce.sh ogre
```

Omit the subject name to rebuild all five. OGRE is the smallest subject and took about ten minutes on our server, and the rebuild reproduced its published candidate packets and official locations exactly. The large subjects need several hours each and tens of gigabytes of disk. Compare `out/official-locations.json` and `out/candidates/<subject>.json` with the published files. `official_locations.py` counts locations inside the subject's source tree only and lists the excluded ones, which for Hermes is the single standard-library header noted above.

The published candidate packets are sufficient to inspect and validate the reported 497-location corpus without rebuilding those databases. Full BQRS path tables are omitted because Hermes alone contains 2,102,788 path tuples.

## Evidence cited by the ledgers

The accepted ledgers are kept exactly as the campaign wrote them, so their evidence paths point into the campaign's private directory layout. `results/agent/evidence-map.json` maps each of the 522 distinct cited paths to a public location. Of the 18,904 citations, 18,480 resolve to a file or directory in a subject checkout at its pinned revision (written as `<subject>:<path>`), 5 resolve to files in this artifact (the three confirmed bugs' sanitizer reports are mapped to the independent reruns under `results/confirmed/`), and 419 refer to scratch files in candidate workspaces or to shell commands that the bundle does not include.

```sh
python3 scripts/resolve_evidence.py --check
SUBJECTS_ROOT=/path/to/subjects python3 scripts/resolve_evidence.py --check
```

The first command checks that the map covers every cited path and that every published target exists. The second also checks every mapped subject file against your checkouts.

## Running the agent

Requirements: Node.js 22, Bubblewrap on Linux, the subject source trees at their pinned revisions, and credentials for a compatible model provider. Check out each subject under one directory, named `chakracore`, `hermes`, `scummvm`, `openscenegraph` and `ogre`, and point `SUBJECTS_ROOT` at that directory. Checkouts under `sources/<subject>` in the artifact root are also found without it.

The campaign ran every candidate through the sandboxed batch wrapper, which mounts the file system read-only and makes only the candidate workspace and the session store writable:

```sh
npm ci --prefix agent --ignore-scripts
export SUBJECTS_ROOT=/path/to/subjects
AGENT_PROVIDER=YOUR_PROVIDER AGENT_MODEL=YOUR_MODEL \
  agent/scripts/run-candidate-batch.sh ogre-0001
```

For debugging only, a single candidate can also run without the sandbox:

```sh
npm --prefix agent run build
npm --prefix agent start -- --candidate ogre-0001 \
  --provider YOUR_PROVIDER --model YOUR_MODEL --thinking off
```

The original campaign used `soclaas/glm-5.3-flash` with `--thinking off` (which `agent/config/models.json` maps to `low` reasoning effort) and these per-candidate limits:

```text
900 seconds
2,500,000 cumulative input tokens
50,000 output tokens
100 assistant turns
150 tool calls
```

The frozen `soclaas` profile uses NUS's institutional SoCLaaS service (`https://soclaas-api.comp.nus.edu.sg/v1`, which requires NUS network/VPN access and an API key in `$SOCLAAS_API_KEY`). Because our experiment host reached SoCLaaS through a local TLS tunnel, `agent/config/models.json` points the `soclaas` provider at port `18444` and `agent/src/network.ts` routes that hostname to `127.0.0.1` when `--provider soclaas` is selected. To run directly against SoCLaaS without a local tunnel—or against any other OpenAI-compatible provider—add a provider entry in `agent/config/models.json` with your endpoint URL and API-key environment variable, and select it with `--provider` and `--model`. A different model or provider is a replication rather than a bit-for-bit replay and may produce different labels. Do not place credentials in the repository.

The complete 497-candidate campaign is expensive: the recorded sequential run took 31.95 hours, made 24,452 model calls, and consumed 541,167,765 cumulative input tokens. The published outputs should normally be checked with the quick-verification commands rather than rerun casually.

## Reproducing modern TCD

The modern port uses LLVM/Clang 22.1.8 and SVF 3.4. Its Dockerfile fetches the pinned upstream revisions and applies the published patches:

```sh
docker build -t mixedcast-tcd-modern baselines/tcd-modern
docker build -f baselines/tcd-modern/subjects/Dockerfile.ogre \
  -t mixedcast-tcd-modern-ogre baselines/tcd-modern
docker build -f baselines/tcd-modern/subjects/Dockerfile.ogre-rtss \
  -t mixedcast-tcd-modern-ogre-rtss baselines/tcd-modern
```

The compact recorded outputs are under `baselines/tcd-modern/results/`. Andersen WaveDiff completed on OgreMain alone (`results/ogre/`) in 604 seconds with 3 safe, 0 unsafe, and 265 uncertain casts, and across OgreMain + RTShaderSystem (`results/ogre-rtss/`, covering all 10 CodeQL mixed-source casts in OGRE) in 765 seconds (12.8 minutes) with 3 safe, 0 unsafe, and 297 uncertain casts. Context-sensitive runs did not return the first cast under the tested 10,000-, 1,000-, or 100-step budgets.

## Result interpretation

- Candidate counts are not bug counts.
- `blocked` in the JSON ledger means that the automated run claimed every incompatible route was impossible. The paper uses “ruled out” for readability.
- Failed proof-of-concept generation is not evidence of safety.
- UBSan/vptr confirms an invalid dynamic type; it does not by itself establish exploitability.
- The immutable automated counts and the post-run audit are reported separately. See `results/audit/final-campaign-audit.md`.

## Large omitted material

The private research workspace retains the complete CodeQL databases and BQRS output, instrumented builds, full candidate workspaces, model sessions, and raw logs. Those objects total tens of gigabytes and are not required to inspect the published evidence. The public bundle intentionally contains no file larger than 10 MiB and no credentials.
