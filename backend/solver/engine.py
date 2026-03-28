from __future__ import annotations

import logging

from ortools.sat.python import cp_model

import solver.constraints  # noqa: F401 — triggers constraint registration
from solver.registry import get_hard_constraints, get_soft_constraints
from solver.types import SolverContext, SolverResult

logger = logging.getLogger(__name__)


def diagnose_infeasibility(context: SolverContext) -> list[str]:
    """Analyze constraints and return human-readable reasons for infeasibility."""
    reasons: list[str] = []
    num_days = len(context.days)

    # Build availability map: how many days each doctor is available
    avail_per_doctor: dict = {}
    for d in context.doctors:
        available_days = sum(
            1 for day in context.days
            if context.availability.get((d.id, day), True)
        )
        avail_per_doctor[d.id] = available_days

    # With no-back-to-back (24h shifts), effective capacity is ceil(available_days / 2)
    effective_capacity = {
        did: (avail // 2) for did, avail in avail_per_doctor.items()
    }

    # Also cap by max_shifts_per_week: ~(max_per_week / 7) * num_days
    max_monthly = int(context.max_shifts_per_week / 7 * num_days) + 1
    for did in effective_capacity:
        effective_capacity[did] = min(effective_capacity[did], max_monthly)

    total_capacity = sum(effective_capacity.values())

    for s in context.shift_types:
        total_needed = s.required_count * num_days

        # Check total staffing
        if s.required_tags:
            qualified = [d for d in context.doctors if s.required_tags.issubset(d.tags)]
            qualified_capacity = sum(effective_capacity.get(d.id, 0) for d in qualified)
            tag_str = ", ".join(sorted(s.required_tags))

            if len(qualified) == 0:
                reasons.append(
                    f"'{s.name}' nöbeti '{tag_str}' etiketli doktor gerektiriyor "
                    f"ama bu etikete sahip hiç doktor yok."
                )
            elif qualified_capacity < total_needed:
                reasons.append(
                    f"'{s.name}' nöbeti için {total_needed} atama gerekiyor ({num_days} gün × {s.required_count}) "
                    f"ama '{tag_str}' etiketli sadece {len(qualified)} doktor var "
                    f"(toplam kapasite: ~{qualified_capacity} nöbet)."
                )
        else:
            if total_capacity < total_needed:
                reasons.append(
                    f"'{s.name}' nöbeti için {total_needed} atama gerekiyor ({num_days} gün × {s.required_count}) "
                    f"ama {len(context.doctors)} doktorun toplam kapasitesi ~{total_capacity} nöbet."
                )

        # Check min_seniority
        if s.min_seniority > 0:
            eligible = [d for d in context.doctors if d.seniority >= s.min_seniority]
            eligible_capacity = sum(effective_capacity.get(d.id, 0) for d in eligible)
            if len(eligible) == 0:
                reasons.append(
                    f"'{s.name}' nöbeti en az {s.min_seniority} yıl kıdem gerektiriyor "
                    f"ama hiçbir doktor bu kıdeme sahip değil."
                )
            elif eligible_capacity < total_needed:
                reasons.append(
                    f"'{s.name}' nöbeti en az {s.min_seniority} yıl kıdem gerektiriyor — "
                    f"sadece {len(eligible)} uygun doktor var (kapasite: ~{eligible_capacity}, gereken: {total_needed})."
                )

    # Check overall staffing across all shift types
    total_slots = sum(s.required_count for s in context.shift_types) * num_days
    if total_capacity < total_slots:
        reasons.append(
            f"Toplam {total_slots} atama gerekiyor ama tüm doktorların toplam kapasitesi ~{total_capacity}. "
            f"Daha fazla doktor ekleyin veya nöbet sayısını azaltın."
        )

    # Check for heavily blocked doctors
    heavily_blocked = [
        (d, avail_per_doctor[d.id])
        for d in context.doctors
        if avail_per_doctor[d.id] < num_days * 0.3
    ]
    if len(heavily_blocked) > len(context.doctors) * 0.5:
        reasons.append(
            f"{len(heavily_blocked)} doktor ayın %70'inden fazlasında müsait değil. "
            f"Uygunluk kısıtlarını gözden geçirin."
        )

    if not reasons:
        reasons.append(
            "Kısıtlamalar birlikte uygulanamıyor. "
            "Nöbet tipi gereksinimlerini, doktor sayısını veya uygunluk kısıtlarını gözden geçirin."
        )

    return reasons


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
        diagnostics = diagnose_infeasibility(context)
        result = SolverResult(
            status=solver.status_name(status),
            assignments=[],
            objective_value=None,
            solve_time_seconds=solver.wall_time,
            num_conflicts=solver.num_conflicts,
            num_branches=solver.num_branches,
            diagnostics=diagnostics,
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
