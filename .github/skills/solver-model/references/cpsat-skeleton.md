# CP-SAT Model Skeleton

Complete template for the schedule optimization model.

## Engine (`backend/solver/engine.py`)

```python
from ortools.sat.python import cp_model
from solver.registry import get_hard_constraints, get_soft_constraints
from solver.types import SolverContext, SolverResult


def build_and_solve(context: SolverContext) -> SolverResult:
    """
    Build the CP-SAT model and solve for the optimal schedule.

    Args:
        context: Contains doctors, days, shift_types, availability,
                 skill_requirements, locked_assignments, fairness_weights,
                 and solver parameters.

    Returns:
        SolverResult with assignments, solve status, metrics, and
        optional per-doctor fairness breakdown.
    """
    model = cp_model.CpModel()

    # === 1. Decision Variables ===
    # x[(doctor_id, day, shift_type_id)] = 1 if doctor works that shift
    x = {}
    for d in context.doctors:
        for day in context.days:
            for s in context.shift_types:
                var_name = f"x_d{d.id}_day{day}_s{s.id}"
                x[(d.id, day, s.id)] = model.new_bool_var(var_name)

    # === 2. Lock Manual Overrides ===
    for lock in context.locked_assignments:
        model.add(x[(lock.doctor_id, lock.day, lock.shift_type_id)] == 1)

    # === 3. Hard Constraints ===
    for constraint_fn in get_hard_constraints():
        constraint_fn(model, x, context)

    # === 4. Soft Constraints (objective terms) ===
    objective_terms = []
    for constraint_fn in get_soft_constraints():
        terms = constraint_fn(model, x, context)
        objective_terms.extend(terms)

    # === 5. Objective: Minimize total penalty ===
    if objective_terms:
        model.minimize(sum(objective_terms))

    # === 6. Solve ===
    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = context.max_solve_time_seconds
    solver.parameters.num_workers = context.num_workers

    status = solver.solve(model)

    # === 7. Extract Solution ===
    if status in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        assignments = []
        for (doctor_id, day, shift_type_id), var in x.items():
            if solver.value(var) == 1:
                assignments.append({
                    "doctor_id": doctor_id,
                    "day": day,
                    "shift_type_id": shift_type_id,
                })

        return SolverResult(
            status=solver.status_name(status),
            assignments=assignments,
            objective_value=solver.objective_value,
            solve_time_seconds=solver.wall_time,
            num_conflicts=solver.num_conflicts,
            num_branches=solver.num_branches,
        )
    else:
        return SolverResult(
            status=solver.status_name(status),
            assignments=[],
            objective_value=None,
            solve_time_seconds=solver.wall_time,
            num_conflicts=solver.num_conflicts,
            num_branches=solver.num_branches,
        )
```

## Types (`backend/solver/types.py`)

```python
from dataclasses import dataclass, field


@dataclass
class SolverContext:
    doctors: list          # Doctor records with skills/tags
    days: list[int]        # Day indices (0-30 for a month)
    shift_types: list      # Shift type records with skill requirements
    availability: dict     # {(doctor_id, day): bool} — True if available
    skill_map: dict        # {doctor_id: set[str]} — doctor's skills/tags
    shift_skills: dict     # {shift_type_id: set[str]} — required skills per shift
    locked_assignments: list = field(default_factory=list)
    fairness_weights: dict = field(default_factory=dict)  # {doctor_id: {weekend: N, night: N, ...}}
    max_solve_time_seconds: float = 10.0
    num_workers: int = 4
    debug: bool = False


@dataclass
class SolverResult:
    status: str            # "OPTIMAL", "FEASIBLE", "INFEASIBLE", "MODEL_INVALID"
    assignments: list[dict]
    objective_value: float | None
    solve_time_seconds: float
    num_conflicts: int
    num_branches: int
```

## Debug Mode

When `context.debug` is True, call these after solving:

```python
if context.debug:
    logger.info("Solver status: %s", result.status)
    logger.info("Objective: %s", result.objective_value)
    logger.info("Solve time: %.2fs", result.solve_time_seconds)
    logger.info("Conflicts: %d, Branches: %d", result.num_conflicts, result.num_branches)
    model.export_to_file("debug_model.txt")
```
