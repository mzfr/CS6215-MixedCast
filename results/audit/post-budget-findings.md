# Post-budget dynamic-evidence audit: `final-corrected-497-glm`

## 1. Run identity and final result

This review covers only budget-rejected candidates `scummvm-0200`, `0201`, `0202`, `0203`, and `0237` from the `final-corrected-497-glm` campaign. All five ended with exit 1 because the frozen input-token budget was exceeded, not because their technical claims were deterministically accepted (each candidate log ends with `input-token budget exceeded`). They remain excluded from the frozen primary counts.

**Overall recommendation:** report these separately as **post-budget preserved evidence**, never as accepted automated results. Two artifacts confirm their exact production sink (`0200`, `0202`); two confirm the underlying shared mechanism but only at a harness-side equivalent operation (`0203`, `0237`); one confirms archive-controlled incompatible objects but not the exact nominated production cast (`0201`).

## 2. Evidence inventory and audit limitations

Reviewed: the five candidate logs; `candidate-outcomes.tsv`; candidate workspaces, harnesses, inputs, sanitizer reports, and extracted/source-tree code; and the frozen-results interpretation in `results/audit/final-campaign-audit.md`. The latter fixes primary automated counts at 440 blocked, 3 confirmed, 2 feasible-unconfirmed, 1 inconclusive, and 51 budget failures, and specifies that audit corrections are reported separately.

No reruns were performed during this post-budget inspection. This audit therefore establishes what the preserved campaign artifacts show rather than independent present-day reproducibility.

## 3. Complete chronological timeline

| Time/stage | Scope | Actor/runtime | Evidence available | Decision/action | Stated reason | Validation/result | Learning and downstream effect |
|---|---|---|---|---|---|---|---|
| 2026-10-17 08:47:58–09:07:28Z | 0200 | Agent, then budget guard | Pink archive/source and constructed harness | Exercise `Actor::deserialize` with incompatible factory objects | Unchecked `Object*`→`Page*` cast | Exact `actor.cpp:44` UBSan reports preserved; run rejected for budget | Exact sink evidence survived but was not admitted |
| 09:07:28–09:23:36Z | 0201 | Agent, then budget guard | Pink archive/source and direct archive harness | Read incompatible object, then reproduce LeadActor cast/use in harness | Model `GamePage::load` behavior | UBSan reports at `harness.cpp:42`, not `game_page.cpp:64`; budget rejection | Mechanism shown, exact sink unconfirmed dynamically |
| 09:23:36–09:40:51Z | 0202 | Agent, then budget guard | Pink archive/source; real `WalkMgr::deserialize` harness | Feed incompatible objects into production function | Unchecked cast at `walk_mgr.cpp:44` | 43 exact sink reports; two inputs stop earlier; budget rejection | Strong exact-sink evidence survived |
| 09:40:51–10:09:14Z | 0203 | Agent, then budget guard | Generic `Array<T>` source and harness | Deserialize `ActionHide` into `Array<GamePage*>`, then call virtual method | Demonstrate generic unchecked reinterpretation | Cast executes in `utils.h:36`, but UBSan fires later at harness call line 42 | Shared generic mechanism shown; candidate-wide route claims exceed one replay |
| 16:18:43–16:35:30Z | 0237 | Agent, then budget guard | Coroutine macros/source and mirrored functions | Reproduce `nullContext` cross-coroutine context reuse under `NDEBUG` | Assert disappears in release and foreign context persists | UBSan fires in mirrored `StandLike`, not production `Stand` | Shared release-only mechanism shown; exact production sink not replayed |

## 4. Agent decisions, corrections, and validation

Each candidate performed source reasoning followed by bounded dynamic harness construction; the runtime budget guard then rejected the session solely for exceeding the input-token cap. No accepted structured result exists for these candidates, and a budget rejection neither refutes nor accepts the technical finding.

Agent claims must be qualified where artifacts differ: `0200` claims “47/48” runtime-confirmed, while the preserved combined log contains 48 exact `actor.cpp:44` reports and its summary list omits `PDAButtonActor`; route accounting is therefore ambiguous. `0202` claims all 45 incompatible types, but preserved files show 43 exact sink reports, with `GamePage` and `PDAButtonActor` aborting earlier.

## 5. Executable checks and fidelity distinction

The executable checks were hand-built UBSan/vptr harnesses. Critical fidelity distinction:

- `0200` and `0202` call the real production functions containing the nominated casts.
- `0201` performs a copied cast and subsequent call in `harness.cpp`; it does not invoke `GamePage::load`.
- `0203` invokes real `Array<GamePage*>::deserialize`; the generic reinterpretation occurs at `utils.h:36`, but UBSan reports only on the later harness-side virtual call.
- `0237` uses the real coroutine macros but mirrored `NewSceneLike`/`StandLike`, not production `NewScene`/`Stand`.

## 6. Per-candidate findings

- **scummvm-0200 — exact sink confirmed.** Production source is `_page = static_cast<Page *>(archive.readObject())` at `engines/pink/objects/actors/actor.cpp:44`. Preserved UBSan output repeatedly names that exact line and concrete incompatible Pink types. Caveats: log/agent route counts conflict, and `PDAButtonActor` is blocked during harness initialization. Grouped under the Pink archive unchecked-cast family.
- **scummvm-0201 — exact sink not dynamically confirmed.** The nominated sink is `GamePage::load`, `game_page.cpp:64`, but `harness.cpp:55-61` reads an object and performs the copied cast itself (`harness.cpp:42`). Demonstrates the shared Pink archive mechanism rather than exact production-sink replay.
- **scummvm-0202 — exact sink confirmed for 43 types.** Harness calls real `WalkMgr::deserialize`; reports name `walk_mgr.cpp:44:15` and the incompatible concrete type. Forty-three types confirm the sink, while `GamePage` and `PDAButtonActor` abort in their deserializers before reaching the cast.
- **scummvm-0203 — real generic sink exercised; one incompatible pairing dynamically demonstrated.** `Array<GamePage*>::deserialize` executes the real `reinterpret_cast<T>` at `utils.h:36`, storing an `ActionHide` object as `GamePage*`; UBSan reports at the subsequent virtual call in `harness.cpp:42`, identifying both types.
- **scummvm-0237 — shared mechanism confirmed in a faithful miniature.** Demonstrates that a foreign `NewSceneLike::CoroContextTag` is downcast as another local `CoroContextTag` under `-DNDEBUG`; source inspection supports the same macro pattern at production `Stand` (`tinlib.cpp:2921-2924`), though production functions were mirrored rather than directly executed.

## 7. Summary accounting

These records do not alter the frozen primary counts (440 ruled out, 3 confirmed, 2 feasible-unconfirmed, 1 inconclusive, 51 budget failures):

- **2 exact production sinks dynamically confirmed post-budget:** `scummvm-0200`, `scummvm-0202` (with route-count caveats).
- **2 shared mechanisms demonstrated without an exact production-sink sanitizer hit:** `scummvm-0203`, `scummvm-0237`.
- **1 equivalent harness operation without invoking the nominated production sink:** `scummvm-0201`.
- **Deduplication:** `0200`–`0203` belong to one Pink archive unchecked-narrowing family with four sink sites; `0237` is a separate coroutine `nullContext` family.
