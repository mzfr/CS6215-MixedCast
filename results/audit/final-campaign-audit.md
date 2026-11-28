# Primary campaign audit

This is a post-campaign human/reviewer audit. It does not alter the immutable automated `result.json` outputs.

## Selection

- Audited every accepted non-blocked result: three confirmed, two feasible-unconfirmed, and one inconclusive candidate.
- Audited 20 accepted blocked candidates selected by the deterministic rule in `blocked-sample.txt` (four per subject).
- The blocked sample contains 285 incompatible routes.

## Confirmed findings

All three `confirmed_bug` labels are supported. Independent reruns of the preserved harnesses again exited 1 with UBSan/vptr at the exact sinks; outputs are preserved under `results/confirmed/ogre-0008/` through `results/confirmed/ogre-0010/`.

- `ogre-0008`: confirmed `VertexPoseKeyFrame` to `VertexMorphKeyFrame` mismatch at `OgreAnimationTrack.cpp:704`. Requires supported `OGRE_ASSERT_MODE=0`; serializer reachability is source-proven, while the harness directly invokes the same API sequence.
- `ogre-0009`: confirmed `VertexMorphKeyFrame` to `VertexPoseKeyFrame` mismatch at `OgreAnimationTrack.cpp:710`. Same assertion-mode and direct-harness caveats.
- `ogre-0010`: confirmed `Bone` to `SceneNode` mismatch at `OgreSceneNode.cpp:68` through public `Node::addChild(Node*)`. This is an API-contract/misuse finding; no untrusted-input route was established.

## Other accepted non-blocked results

- `scummvm-0199`: candidate-level `feasible_unconfirmed` is defensible because archive-controlled class selection reaches an unchecked cast. The automated result overstates all 46 routes: each selected class must also deserialize successfully. One valid incompatible serialized object or prior-object reference is still needed for runtime confirmation.
- `chakracore-0168`: `inconclusive` is supported. The exported path evidence lacks enough concrete call-site identity to resolve its 74 routes.
- `chakracore-0136`: `feasible_unconfirmed` is not established by the cited evidence. The result separately shows deferred-deserialized nested proxies and a debugger-created eval body calling `SetIsNonUserCode`, but does not show one FunctionBody satisfying both conditions. Treat this as an automated classification error or downgrade it to inconclusive in the audited interpretation.

## Blocked sample

- 19/20 sampled candidate labels were supported.
- 272/285 sampled route conclusions were supported.
- `hermes-0006` is not supported as `blocked`. `JSObject::directProps()` deliberately executes the downcast on generic `JSObject` subclasses and relies on oversized fixed-offset storage. In-bounds layout explains why the idiom may be operationally safe, but it does not prove allocation and cast cannot co-occur. All 13 routes therefore violate the ledger's stated blockage criterion. This also exposes a taxonomy gap for deliberate layout-based casts that are dynamically type-incompatible but intended as trailing storage.

## Audited interpretation

The immutable automated counts remain the primary experiment: 440 blocked, 3 confirmed, 2 feasible-unconfirmed, 1 inconclusive, and 51 budget failures. The audit found:

- all three confirmed labels reproducible;
- one unsupported feasible label (`chakracore-0136`);
- one false blocked label in the 20-candidate blocked sample (`hermes-0006`);
- one feasible candidate with route-level overstatement (`scummvm-0199`).

The paper should report automated results and audit corrections separately rather than silently rewriting the frozen outputs.

## Post-budget evidence

A separate audit of `scummvm-0200`, `0201`, `0202`, `0203`, and `0237` is preserved in `results/audit/post-budget-findings.md`. These candidates remain excluded from primary counts. Preserved evidence confirms exact production sinks for `scummvm-0200` and `scummvm-0202`; the other three corroborate shared mechanisms without exact production-sink replay. Candidates `0200` through `0203` are one Pink archive unchecked-narrowing family rather than four independent root causes.
