from __future__ import annotations

from typing import Protocol

from ortools.sat.python import cp_model

from solver.types import SolverContext


class HardConstraintFn(Protocol):
    def __call__(
        self, model: cp_model.CpModel, x: dict, context: SolverContext
    ) -> None: ...


class SoftConstraintFn(Protocol):
    def __call__(
        self, model: cp_model.CpModel, x: dict, context: SolverContext
    ) -> list: ...


_hard_constraints: list[tuple[str, HardConstraintFn]] = []
_soft_constraints: list[tuple[str, SoftConstraintFn]] = []


def register_constraint(kind: str = "hard"):
    """Decorator to register a constraint function.

    Usage:
        @register_constraint(kind="hard")
        def my_constraint(model, x, context): ...
    """

    def decorator(fn):  # type: ignore[no-untyped-def]
        if kind == "hard":
            _hard_constraints.append((fn.__name__, fn))
        elif kind == "soft":
            _soft_constraints.append((fn.__name__, fn))
        else:
            raise ValueError(f"Unknown constraint kind: {kind}")
        return fn

    return decorator


def get_hard_constraints() -> list[tuple[str, HardConstraintFn]]:
    return list(_hard_constraints)


def get_soft_constraints() -> list[tuple[str, SoftConstraintFn]]:
    return list(_soft_constraints)
