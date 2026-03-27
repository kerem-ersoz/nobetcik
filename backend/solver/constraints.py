"""Hard and soft constraints for the on-call scheduling solver.

Each constraint is a standalone function registered via the registry decorator.
The engine auto-discovers and applies all registered constraints.
"""

from __future__ import annotations

from datetime import timedelta

from ortools.sat.python import cp_model

from solver.fairness import calculate_fairness_weights
from solver.registry import register_constraint
from solver.types import SolverContext


# ---------------------------------------------------------------------------
# Hard constraints
# ---------------------------------------------------------------------------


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
def one_shift_per_day(
    model: cp_model.CpModel, x: dict, context: SolverContext
) -> None:
    """Each doctor works at most one shift per day."""
    for d in context.doctors:
        for day in context.days:
            model.add(
                sum(x[(d.id, day, s.id)] for s in context.shift_types) <= 1
            )


@register_constraint(kind="hard")
def required_staffing(
    model: cp_model.CpModel, x: dict, context: SolverContext
) -> None:
    """Each shift type must have exactly its required_count doctors each day."""
    for day in context.days:
        for s in context.shift_types:
            model.add(
                sum(x[(d.id, day, s.id)] for d in context.doctors)
                == s.required_count
            )


@register_constraint(kind="hard")
def skill_coverage(
    model: cp_model.CpModel, x: dict, context: SolverContext
) -> None:
    """Shifts with required_tags must be staffed by doctors who have those tags."""
    for day in context.days:
        for s in context.shift_types:
            if not s.required_tags:
                continue
            for tag in s.required_tags:
                qualified = [d for d in context.doctors if tag in d.tags]
                if not qualified:
                    continue
                # At least one qualified doctor must be assigned
                model.add(
                    sum(x[(d.id, day, s.id)] for d in qualified) >= 1
                )


@register_constraint(kind="hard")
def min_seniority(
    model: cp_model.CpModel, x: dict, context: SolverContext
) -> None:
    """Doctors below the shift's min_seniority cannot be assigned to that shift."""
    for s in context.shift_types:
        if s.min_seniority <= 0:
            continue
        for d in context.doctors:
            if d.seniority < s.min_seniority:
                for day in context.days:
                    model.add(x[(d.id, day, s.id)] == 0)


@register_constraint(kind="hard")
def no_back_to_back(
    model: cp_model.CpModel, x: dict, context: SolverContext
) -> None:
    """Doctors cannot work a night shift followed by any shift the next day."""
    night_type_ids = [s.id for s in context.shift_types if s.is_night]
    if not night_type_ids:
        return

    for d in context.doctors:
        for i in range(len(context.days) - 1):
            day = context.days[i]
            next_day = context.days[i + 1]
            for ns in night_type_ids:
                for s in context.shift_types:
                    model.add(x[(d.id, day, ns)] + x[(d.id, next_day, s.id)] <= 1)


@register_constraint(kind="hard")
def max_shifts_per_week(
    model: cp_model.CpModel, x: dict, context: SolverContext
) -> None:
    """Doctors cannot exceed maximum shifts per 7-day rolling window."""
    max_per_week = context.max_shifts_per_week
    for d in context.doctors:
        for start in range(0, len(context.days), 7):
            week_days = context.days[start : start + 7]
            model.add(
                sum(
                    x[(d.id, day, s.id)]
                    for day in week_days
                    for s in context.shift_types
                )
                <= max_per_week
            )


# ---------------------------------------------------------------------------
# Soft constraints
# ---------------------------------------------------------------------------


@register_constraint(kind="soft")
def fairness_penalty(
    model: cp_model.CpModel, x: dict, context: SolverContext
) -> list:
    """Penalize assigning unfavorable shifts to over-burdened doctors."""
    weights = calculate_fairness_weights(context)
    terms = []

    for d in context.doctors:
        doc_weights = weights.get(d.id, {})

        for day in context.days:
            for s in context.shift_types:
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


@register_constraint(kind="soft")
def even_distribution(
    model: cp_model.CpModel, x: dict, context: SolverContext
) -> list:
    """Minimize the spread of total shift counts across doctors.

    Uses auxiliary variables to track each doctor's total shifts and penalizes
    deviation from the average.
    """
    if not context.doctors or not context.days:
        return []

    total_needed = sum(s.required_count for s in context.shift_types) * len(context.days)
    avg = total_needed // len(context.doctors)

    terms = []
    for d in context.doctors:
        doc_total = sum(
            x[(d.id, day, s.id)]
            for day in context.days
            for s in context.shift_types
        )
        # Slack variable for deviation above average
        slack = model.new_int_var(0, len(context.days), f"slack_dist_d{d.id}")
        model.add(doc_total - avg <= slack)
        terms.append(slack)  # Penalty per unit of over-assignment

    return terms


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _is_weekend(day: int, context: SolverContext) -> bool:
    actual_date = context.month_start + timedelta(days=day)
    return actual_date.weekday() >= 5


def _is_holiday(day: int, context: SolverContext) -> bool:
    actual_date = context.month_start + timedelta(days=day)
    return actual_date in context.holidays
