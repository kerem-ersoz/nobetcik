"""CP-SAT based on-call scheduling solver."""

from solver.engine import build_and_solve
from solver.types import SolverContext, SolverResult

__all__ = ["build_and_solve", "SolverContext", "SolverResult"]
