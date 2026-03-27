"""Fairness weight calculation for the solver's soft objective."""

from __future__ import annotations

from solver.types import SolverContext

FAIRNESS_SCALE = 10  # How aggressively fairness is enforced


def calculate_fairness_weights(
    context: SolverContext,
) -> dict:
    """Calculate per-doctor penalty weights for unfavorable shifts.

    Returns: {doctor_id: {category: weight}}
    Higher weight = higher penalty (doctor has done more than their fair share).
    """
    weights: dict = {}

    for category in ("weekend", "night", "holiday"):
        counts = {
            d.id: context.fairness_weights.get(d.id, {}).get(category, 0)
            for d in context.doctors
        }
        if not counts:
            continue

        total = sum(counts.values())
        fair_avg = total / len(counts)

        for doctor_id, count in counts.items():
            if doctor_id not in weights:
                weights[doctor_id] = {}
            deviation = count - fair_avg
            weights[doctor_id][category] = max(0, int(deviation * FAIRNESS_SCALE))

    return weights
