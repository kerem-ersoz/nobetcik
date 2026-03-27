---
name: solver-fairness
description: "Fairness tracking and historical weighting for the on-call scheduler. Use when implementing fairness weight calculations, schedule_history aggregation, unfavorable shift detection (weekends, holidays), or the soft objective that balances shift distribution across doctors."
---

# Solver Fairness Skill

## When to Use

- Implementing or modifying fairness weight calculations
- Updating schedule_history aggregates after schedule publication
- Adding new unfavorable shift categories (holidays, specific shift types)
- Tuning the soft objective that balances shift distribution
- Debugging why a doctor keeps getting unfavorable shifts

## How Fairness Works

```
Historical data (schedule_history)
  → Calculate each doctor's cumulative unfavorable shift counts
  → Compute deviation from fair average
  → Convert to weights: doctors with more past unfavorable shifts get lower penalty for new ones
  → Feed weights into solver's soft objective
  → Solver naturally assigns fewer unfavorable shifts to over-burdened doctors
```

## Reference Files

- [Fairness Formula](./references/fairness-formula.md) — Weight calculation and objective construction
- [History Aggregation](./references/history-aggregation.md) — Updating counters after schedule publish
