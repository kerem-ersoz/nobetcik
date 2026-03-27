# Fairness Formula

How to calculate fairness weights and construct the soft objective.

## Concept

The goal: over time, every doctor should have approximately equal numbers of unfavorable shifts (weekends, nights, holidays). The solver uses historical data to bias current assignments toward under-burdened doctors.

## Weight Calculation (`backend/solver/fairness.py`)

```python
from solver.types import SolverContext


def calculate_fairness_weights(context: SolverContext) -> dict:
    """
    Calculate per-doctor penalty weights for unfavorable shifts.

    Returns: {doctor_id: {shift_category: weight}}
    where higher weight = higher penalty for assigning this category to this doctor
    (i.e., doctor has already done more than their fair share)
    """
    weights = {}

    for category in ["weekend", "night", "holiday"]:
        # Get historical counts for all doctors
        counts = {
            d.id: context.fairness_weights.get(d.id, {}).get(category, 0)
            for d in context.doctors
        }

        if not counts:
            continue

        # Fair average = total unfavorable shifts / number of doctors
        total = sum(counts.values())
        fair_avg = total / len(counts) if counts else 0

        for doctor_id, count in counts.items():
            if doctor_id not in weights:
                weights[doctor_id] = {}

            # Deviation from fair average
            # Positive = doctor has done MORE than fair share → higher penalty
            # Negative = doctor has done LESS than fair share → lower penalty (or even incentive)
            deviation = count - fair_avg

            # Weight: linearly proportional to deviation
            # Scale factor controls how aggressively fairness is enforced
            FAIRNESS_SCALE = 10  # Tunable parameter
            weights[doctor_id][category] = max(0, int(deviation * FAIRNESS_SCALE))

    return weights
```

## Soft Objective Construction

```python
from solver.registry import register_constraint


@register_constraint(kind="soft")
def fairness_penalty(model, x, context):
    """
    Penalize assigning unfavorable shifts to doctors who already have
    more than their fair share historically.
    """
    weights = calculate_fairness_weights(context)
    terms = []

    for d in context.doctors:
        doc_weights = weights.get(d.id, {})

        for day in context.days:
            for s in context.shift_types:
                # Determine which categories this shift falls into
                penalty = 0
                if _is_weekend(day, context):
                    penalty += doc_weights.get("weekend", 0)
                if s.is_night:
                    penalty += doc_weights.get("night", 0)
                if _is_holiday(day, context):
                    penalty += doc_weights.get("holiday", 0)

                if penalty > 0:
                    terms.append(x[(d.id, day, s.id)] * penalty)

    return terms


def _is_weekend(day: int, context: SolverContext) -> bool:
    """Check if a day index falls on a weekend."""
    from datetime import timedelta
    actual_date = context.month_start + timedelta(days=day)
    return actual_date.weekday() >= 5  # Saturday=5, Sunday=6


def _is_holiday(day: int, context: SolverContext) -> bool:
    """Check if a day is an admin-defined holiday."""
    from datetime import timedelta
    actual_date = context.month_start + timedelta(days=day)
    return actual_date in context.holidays
```

## Tuning

- `FAIRNESS_SCALE`: higher = more aggressive balancing, lower = more flexibility for other objectives
- The weight is floored at 0 — doctors with fewer historical shifts get weight 0 (no extra penalty), not a negative incentive. This prevents the solver from being forced to assign unfavorable shifts to under-burdened doctors when better solutions exist.
- After several months, counts naturally converge. If a new doctor joins, they'll have count=0 and low weights, so the solver will preferentially assign them unfavorable shifts to catch up.
