# Modern TCD forward port

This is a functional forward port of the ISSRE 2019 TCD artifact, not the original LLVM 7 compiler running on a newer OS.

## Pinned stack

- LLVM/Clang 22.1.8: `3f42567af3d3728c243f5f428629e220c2e37436`
- SVF 3.4 development revision: `59c5b688e09538b084a01c3a54e8ef438b0d8203`
- Ubuntu 24.04 image digest: `sha256:534baea6a22c03a63003dbc8dbe78fe34bc0d7e595d9a9dc9834884ff530eb55`
- Modern tool image: `sha256:5f0f62c57267a1ef3dc9cb054863ddf3f8205602b18f5adabce826938c88e5d8`

## Port

The port adds source-type allocation and explicit-cast markers to Clang 22. Because LLVM 22 uses opaque pointers, class names and base-class names are preserved as metadata instead of relying on LLVM structural pointer types. `tcd-modern` uses SVF points-to results to classify each cast as safe, unsafe, or uncertain.

Relevant files:

- `analyzer/tcd-modern.cpp`
- `patches/llvm-22-tcd-markers.patch`
- `patches/svf-3.4-tcd-support.patch`
- `Dockerfile`

The public artifact does not vendor LLVM or SVF source trees. Its Dockerfile clones the pinned revisions and applies the patches above.

Build from the artifact root:

```sh
docker build -t mixedcast-tcd-modern baselines/tcd-modern
```

## Synthetic verification

| Case | Expected | Result |
|---|---|---|
| Only compatible allocation | Safe | Safe |
| Only incompatible allocation | Unsafe | Unsafe |
| Mixed allocations with safe correlated branch | Uncertain | Uncertain |
| Mixed allocations with unsafe correlated branch | Uncertain | Uncertain |

Evidence is under `results/synthetic/`.

## OGRE subject test

- Revision: `4e06404ff4d4dafba52ac8b923fa5231de111136`
- Subject Dockerfile: `subjects/Dockerfile.ogre`
- Extracted OgreMain bitcode: 44 MB
- Bitcode SHA-256: `3eb09ed0bed9e160c827eb9300ccf932c67666dd93c778333377056b20f663da`

Build:

```sh
docker build -f baselines/tcd-modern/subjects/Dockerfile.ogre \
  -t cs6215-tcd-modern-ogre:llvm22 baselines/tcd-modern
```

The original context-sensitive DDA configuration was not usable on OgreMain: budgets of 10,000, 1,000, and 100 all failed to produce the first cast result within their recorded limits. Evidence is in `results/ogre/budget-*.txt`.

The Andersen fallback completed on OgreMain alone in 604 seconds:

| Scope | Time (s) | Casts | Safe | Unsafe | Uncertain |
|---|---:|---:|---:|---:|---:|
| OgreMain (`results/ogre/`) | 604 | 268 | 3 | 0 | 265 |
| OgreMain + RTShaderSystem (`results/ogre-rtss/`) | 765 | 300 | 3 | 0 | 297 |

To reproduce the combined OgreMain + RTShaderSystem bitcode (which covers all 10 CodeQL mixed-source casts in OGRE):

```sh
docker build -f baselines/tcd-modern/subjects/Dockerfile.ogre-rtss \
  -t cs6215-tcd-modern-ogre-rtss:llvm22 baselines/tcd-modern
```

Both results remain highly imprecise, as expected from whole-program inclusion-based points-to analysis, and every one of the 10 CodeQL mixed-source casts in OGRE is classified as `uncertain`. Compact outputs are in `results/ogre/results.jsonl` and `results/ogre-rtss/results.jsonl`. `results/ogre/full-run-SHA256SUMS.txt` and `results/ogre-rtss/SHA256SUMS` record checksums for the complete local runs, including omitted bitcode files.
