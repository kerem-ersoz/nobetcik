from __future__ import annotations

import logging

from ortools.sat.python import cp_model

import solver.constraints  # noqa: F401 — triggers constraint registration
from solver.registry import get_hard_constraints, get_soft_constraints
from solver.types import SolverContext, SolverResult

logger = logging.getLogger(__name__)


def build_and_solve(context: SolverContext) -> SolverResult:
    """Build the CP-SAT model and solve for the optimal schedule."""
    model = cp_model.CpModel()

    # === 1. Decision Variables ===
    # x[(doctor_id, day, shift_type_id)] = 1 if doctor works that shift
    x: dict = {}
    for d in context.doctors:
        for day in context.days:
            for s in context.shift_types:
                var_name = f"x_d{d.id}_day{day}_s{s.id}"
                x[(d.id, day, s.id)] = model.new_bool_var(var_name)

    # === 2. Lock Manual Overrides ===
    for lock in context.locked_assignments:
        model.add(x[(lock.doctor_id, lock.day, lock.shift_type_id)] == 1)

    # === 3. Hard Constraints ===
    for name, constraint_fn in get_hard_constraints():
        if context.debug:
            logger.info("Applying hard constraint: %s", name)
        constraint_fn(model, x, context)

    # === 4. Soft Constraints (objective terms) ===
    objective_terms: list = []
    for name, constraint_fn in get_soft_constraints():
        if context.debug:
            logger.info("Applying soft constraint: %s", name)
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
                assignments.append(
                    {
                        "doctor_id": doctor_id,
                        "day": day,
                        "shift_type_id": shift_type_id,
                    }
                )

        result = SolverResult(
            status=solver.status_name(status),
            assignments=assignments,
            objective_value=solver.objective_value,
            solve_time_seconds=solver.wall_time,
            num_conflicts=solver.num_conflicts,
            num_branches=solver.num_branches,
        )
    else:
        result = SolverResult(
            status=solver.status_name(status),
            assignments=[],
            objective_value=None,
            solve_time_seconds=solver.wall_time,
            num_conflicts=solver.num_conflicts,
            num_branches=solver.num_branches,
        )

    if context.debug:
        logger.info("Solver status: %s", result.status)
        logger.info("Objective: %s", result.objective_value)
        logger.info("Solve time: %.2fs", result.solve_time_seconds)
        logger.info(
            "Conflicts: %d, Branches: %d", result.num_conflicts, result.num_branches
        )
        logger.info("Assignments: %d", len(result.assignments))

    return result
