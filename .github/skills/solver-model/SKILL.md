---
name: solver-model
description: "OR-Tools CP-SAT optimization model for on-call scheduling. Use when building or modifying the solver engine, adding constraints (hard or soft), defining decision variables, configuring solve parameters, or debugging infeasible models."
---

# Solver Model Skill

## When to Use

- Building the initial CP-SAT model for schedule generation
- Adding or modifying hard constraints (availability, skill coverage, rest periods)
- Adding or modifying soft constraints (fairness, preferences)
- Debugging infeasible models (conflicting constraints)
- Tuning solve parameters (time limits, search strategy)
- Adding lock support for manual overrides during re-optimization

## Architecture

```
solver/
  engine.py        → Model builder: creates vars, applies constraints, solves, extracts solution
  registry.py      → Constraint registry: pluggable hard/soft constraint functions
  constraints.py   → Individual constraint implementations (registered via decorator)
  fairness.py      → Historical fairness weight calculator (see solver-fairness skill)
  types.py         → SolverContext, SolverResult, constraint type definitions
```

## Procedure: Adding a New Constraint

1. Define the constraint function in `constraints.py`
2. Decorate with `@register_constraint(kind="hard")` or `@register_constraint(kind="soft")`
3. The engine automatically discovers and applies registered constraints
4. Add unit test: small roster (5 doctors × 7 days) that triggers the constraint
5. Test with `make solver-debug` to see the constraint in the log output

## Reference Files

- [CP-SAT Model Skeleton](./references/cpsat-skeleton.md) — Complete model builder template
- [Constraint Registry](./references/constraint-registry.md) — Pluggable constraint registration pattern
