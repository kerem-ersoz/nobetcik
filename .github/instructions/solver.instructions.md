---
description: "Use when writing or modifying OR-Tools CP-SAT solver code, constraint functions, or the optimization model. Covers variable naming, constraint patterns, registry usage, and debug output."
applyTo: "backend/solver/**"
---

# OR-Tools CP-SAT Solver Patterns

## Variable Naming

- Decision variables: `x[(doctor_id, day, shift_type_id)]` — always use `NewBoolVar` with a descriptive name string: `f"x_d{doctor_id}_day{day}_s{shift_type_id}"`
- Auxiliary variables for soft constraints: prefix with `aux_` or `slack_`
- Objective terms: prefix with `obj_`

## Constraint Registration

All constraints are registered via the constraint registry (`solver/registry.py`). Never add constraints directly to the model in `engine.py`.

```python
# Each constraint is a standalone function that registers itself
@register_constraint(kind="hard")
def no_back_to_back(model: cp_model.CpModel, vars: dict, context: SolverContext) -> None:
    """Doctors cannot work consecutive shifts without minimum rest."""
    # ... add constraints to model
```

- Hard constraints: must be satisfied or the model is infeasible
- Soft constraints: violations are penalized in the objective function
- Document the rationale for each constraint in a docstring

## Model Building

1. Create decision variables
2. Register and apply hard constraints
3. Register and apply soft constraints (each returns objective terms)
4. Sum all objective terms → `model.Minimize(total)`
5. Set solver time limit (`model.AddDecisionStrategy` or `solver.parameters.max_time_in_seconds`)

## Time-Limited Solving

Always use `solver.parameters.max_time_in_seconds` (default: 10s). The solver returns the best solution found within the limit. Check `solver.StatusName()` — `OPTIMAL` or `FEASIBLE` are acceptable; `INFEASIBLE` means hard constraints conflict.

## Debug Mode

When `SOLVER_DEBUG=true`:
- Log every constraint added (name, parameter count, affected variable count)
- After solving, log: objective value, solve time, status, number of conflicts, branches, gap from optimal
- Export model as proto text: `model.ExportToFile("debug_model.txt")`
- Return per-doctor fairness breakdown in the response (not just the schedule)

## Do Not

- Do not use `NewIntVar` where `NewBoolVar` suffices — binary variables are faster
- Do not hardcode constraint parameters — pass them via `SolverContext`
- Do not catch solver exceptions silently — let them propagate for debugging
