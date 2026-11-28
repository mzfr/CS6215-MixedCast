# Synthetic controls

The corrected agent was evaluated on two 30-line mixed-source programs with one incompatible route each:

- `control-safe-0001`: the cast and compatible allocation use the same branch predicate; the agent correctly labeled the incompatible route blocked.
- `control-unsafe-0001`: the negated predicate sends a `Dog` object to a `Cat*` cast; the agent compiled it with UBSan/vptr and correctly returned `confirmed_bug`.

Both runs exited with campaign status 0 and persisted exact-route `result.json` files. The source programs are under `baselines/tcd-modern/tests/`.
