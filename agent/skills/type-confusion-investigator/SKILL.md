---
name: type-confusion-investigator
description: Investigate one CodeQL mixed-source C++ type-confusion candidate. Use when asked to analyze a candidate ID, determine whether incompatible allocation-to-cast routes are feasible, or attempt sanitizer confirmation.
---

# Mixed-source type-confusion investigation

Work from the repository root. The frozen input under `build/docker-analysis/final/` is immutable. Use the candidate workspace named in the task for every generated file, extracted source tree, build product, harness, input, and runtime artifact.

## Start from the candidate packet

Call `type_confusion_ledger` with `action: start` and the requested `candidate_id` only. The tool loads the sink and complete incompatible-route set directly from the frozen candidate packet. Do not provide, merge, rename, summarize, or omit routes.

Then locate the candidate in `build/docker-analysis/final/candidates/`. Synthetic control packets instead live under `agent/controls/candidates/`. Check its cast target, compatible allocations, incompatible allocations, snippets, and raw-evidence references. Use the exact route IDs returned by the ledger.

Compatible sources explain why official CodeQL suppressed the cast, but they do not cancel an incompatible feasible route.

## Investigate routes, not just locations

Select an unresolved route and identify the fact that would make it feasible or block it. Read the relevant source rather than relying only on exported snippets. Follow whichever evidence matters for that route, including callers, factory ownership, registrations, runtime tags, visitor dispatch, state transitions, and branch conditions.

Attach observations to the route they support. Each evidence record must make one checkable claim. `source` evidence requires a real source file path and valid line; descriptive strings, URLs, function names, or combined path/comment text are rejected. Look for evidence that contradicts the current hypothesis before settling the route.

Use these states precisely:

- `blocked`: a demonstrated invariant or condition prevents the incompatible allocation and cast from occurring together;
- `feasible`: source evidence supports a complete incompatible execution, but there is no runtime confirmation;
- `confirmed_feasible`: a preserved runtime artifact directly confirms the invalid cast or its resulting corruption;
- `unresolved`: available evidence or budget cannot decide feasibility;
- `infrastructure_failure`: missing source, build failure, dependency failure, or broken tooling prevents analysis.

A CodeQL flow is not by itself proof of feasibility. A failed harness, timeout, or search that found nothing is not proof that a route is blocked.

Call `type_confusion_ledger` after each route decision so the session contains a branch-correct persistent ledger.

## Confirm feasible routes when practical

Use only the supplied isolated candidate workspace for generated files or source patches. Baseline source and the rest of the project are mounted read-only. Do not edit the frozen dataset, baseline outputs, or shared pinned source.

Prefer the smallest existing executable, test, parser, or linked harness that reaches the cast. For polymorphic C++ classes, try UBSan/vptr first:

```text
-fsanitize=undefined,vptr
```

Use ASan when the invalid cast leads to memory corruption:

```text
-fsanitize=address
```

Preserve the harness or input, build flags, commands, exit status, and sanitizer output inside the supplied candidate workspace. `confirmed_feasible` requires runtime evidence whose `artifact` names an existing saved file tied to this candidate. If a valid source-level route cannot be reproduced, keep it `feasible` and record why confirmation failed.

## Finish completely

Every route needs a terminal reason. It is acceptable to finish with unresolved routes when the budget is exhausted, but the reason must name the missing evidence or limit.

Call `type_confusion_ledger` with `finish`. The tool computes the only label consistent with the route states:

- `confirmed_bug` if any route is confirmed;
- `feasible_unconfirmed` if any unconfirmed route is feasible;
- `inconclusive` if unresolved routes remain and none is feasible;
- `infrastructure_failure` if infrastructure failures remain after feasible and unresolved routes are absent;
- `blocked` only when every incompatible route is blocked.

Do not finish with prose instead of the structured submission. After the tool accepts the result, report the label, decisive evidence, remaining uncertainty, dynamic result, and artifact paths concisely.
