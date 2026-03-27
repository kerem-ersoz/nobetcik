# Constraint Registry

Pluggable constraint registration pattern. Each constraint is a standalone function that self-registers.

## Registry (`backend/solver/registry.py`)

```python
from typing import Callable, Protocol
from ortools.sat.python import cp_model
from solver.types import SolverContext

# Type for hard constraints (no return value)
class HardConstraintFn(Protocol):
    def __call__(
        self, model: cp_model.CpModel, x: dict, context: SolverContext
    ) -> None: ...

# Type for soft constraints (returns list of objective terms)
class SoftConstraintFn(Protocol):
    def __call__(
        self, model: cp_model.CpModel, x: dict, context: SolverContext
    ) -> list: ...

_hard_constraints: list[HardConstraintFn] = []
_soft_constraints: list[SoftConstraintFn] = []


def register_constraint(kind: str = "hard"):
    """Decorator to register a constraint function."""
    def decorator(fn):
        if kind == "hard":
            _hard_constraints.append(fn)
        elif kind == "soft":
            _soft_constraints.append(fn)
        else:
            raise ValueError(f"Unknown constraint kind: {kind}")
        return fn
    return decorator


def get_hard_constraints() -> list[HardConstraintFn]:
    return list(_hard_constraints)


def get_soft_constraints() -> list[SoftConstraintFn]:
    return list(_soft_constraints)
```

## Example Constraints (`backend/solver/constraints.py`)

```python
from solver.registry import register_constraint
from solver.types import SolverContext
from ortools.sat.python import cp_model


@register_constraint(kind="hard")
def respect_availability(
    model: cp_model.CpModel, x: dict, context: SolverContext
) -> None:
    """Doctors cannot be assigned to shifts on days they're unavailable."""
    for d in context.doctors:
        for day in context.days:
            if not context.availability.get((d.id, day), True):
                for s in context.shift_types:
                    model.add(x[(d.id, day, s.id)] == 0)


@register_constraint(kind="hard")
def skill_coverage(
    model: cp_model.CpModel, x: dict, context: SolverContext
) -> None:
    """Each shift must be staffed by doctors with the required skills."""
    for day in context.days:
        for s in context.shift_types:
            required_skills = context.shift_skills.get(s.id, set())
            for skill in required_skills:
                qualified = [
                    d for d in context.doctors
                    if skill in context.skill_map.get(d.id, set())
                ]
                # At least one qualified doctor must be assigned
                model.add(
                    sum(x[(d.id, day, s.id)] for d in qualified) >= 1
                )


@register_constraint(kind="hard")
def no_back_to_back(
    model: cp_model.CpModel, x: dict, context: SolverContext
) -> None:
    """Doctors cannot work a night shift followed by a day shift the next day."""
    night_type_ids = [s.id for s in context.shift_types if s.is_night]
    day_type_ids = [s.id for s in context.shift_types if not s.is_night]

    for d in context.doctors:
        for day in context.days[:-1]:
            for ns in night_type_ids:
                for ds in day_type_ids:
                    model.add(
                        x[(d.id, day, ns)] + x[(d.id, day + 1, ds)] <= 1
                    )


@register_constraint(kind="hard")
def max_shifts_per_week(
    model: cp_model.CpModel, x: dict, context: SolverContext
) -> None:
    """Doctors cannot exceed maximum shifts per 7-day window."""
    max_per_week = 5  # Configurable via context
    for d in context.doctors:
        for week_start in range(0, len(context.days), 7):
            week_days = context.days[week_start:week_start + 7]
            model.add(
                sum(
                    x[(d.id, day, s.id)]
                    for day in week_days
                    for s in context.shift_types
                ) <= max_per_week
            )


@register_constraint(kind="soft")
def fairness_penalty(
    model: cp_model.CpModel, x: dict, context: SolverContext
) -> list:
    """Penalize deviation from fair distribution of unfavorable shifts."""
    # See solver-fairness skill for the weight calculation
    terms = []
    # ... fairness objective terms ...
    return terms
```

## Adding a New Constraint

1. Write the function in `constraints.py`
2. Add `@register_constraint(kind="hard")` or `@register_constraint(kind="soft")`
3. Import `constraints` module in `engine.py` (ensures registration runs)
4. The engine automatically picks it up — no changes to `engine.py`
5. Add a focused unit test for the new constraint
