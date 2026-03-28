from __future__ import annotations

import uuid
from dataclasses import dataclass, field
from datetime import date


@dataclass
class DoctorInfo:
    """Lightweight doctor representation for the solver (no PII)."""

    id: uuid.UUID
    tags: set[str] = field(default_factory=set)
    seniority: int = 0


@dataclass
class ShiftTypeInfo:
    """Shift type representation for the solver."""

    id: uuid.UUID
    name: str
    is_night: bool = False
    required_count: int = 1
    required_tags: set[str] = field(default_factory=set)
    min_seniority: int = 0


@dataclass
class LockedAssignment:
    """A manually locked assignment that becomes a hard constraint during re-optimization."""

    doctor_id: uuid.UUID
    day: int
    shift_type_id: uuid.UUID


@dataclass
class SolverContext:
    """All data needed by the solver to build and solve a schedule model."""

    doctors: list[DoctorInfo]
    days: list[int]  # Day indices (0-based offsets from month_start)
    shift_types: list[ShiftTypeInfo]
    availability: dict[tuple[uuid.UUID, int], bool]  # (doctor_id, day) → available
    month_start: date
    holidays: set[date] = field(default_factory=set)
    locked_assignments: list[LockedAssignment] = field(default_factory=list)
    fairness_weights: dict[uuid.UUID, dict[str, int]] = field(
        default_factory=dict
    )  # {doctor_id: {"weekend": N, "night": N, "holiday": N}}
    max_shifts_per_week: int = 3  # 24h on-call + mandatory rest day = max 3/week
    max_solve_time_seconds: float = 10.0
    num_workers: int = 4
    debug: bool = False


@dataclass
class SolverResult:
    """Result returned by the solver engine."""

    status: str  # "OPTIMAL", "FEASIBLE", "INFEASIBLE", "MODEL_INVALID"
    assignments: list[dict]  # [{"doctor_id": UUID, "day": int, "shift_type_id": UUID}]
    objective_value: float | None
    solve_time_seconds: float
    num_conflicts: int
    num_branches: int
    diagnostics: list[str] = field(default_factory=list)  # Human-readable infeasibility reasons
