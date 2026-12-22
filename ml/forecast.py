"""Gym crowd forecast: expected check-ins for every (weekday, hour).

Two models are compared on the most recent weeks of data (a time-based split, never random):
  1. baseline       - average check-ins for that weekday + hour
  2. random forest  - learns weekday, hour, weekend and a weekly trend
The one with the lower test error (MAE) is used for the final forecast.
"""
from datetime import date

import numpy as np
from sklearn.ensemble import RandomForestRegressor

DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
MIN_DAYS = 14        # need at least two weeks of attendance to forecast
TEST_DAYS = 14       # last two weeks are held out to compare the models
MIN_TRAIN_DAYS = 21


class NotEnoughData(Exception):
    pass


def _matrix(days, counts, hours):
    """One row per (active day, open hour): [week, weekday, hour, count, date]. Missing cells are zeros."""
    lookup = {(c["date"], int(c["hour"])): float(c["count"]) for c in counts}
    first = date.fromisoformat(days[0])
    rows = []
    for d in days:
        dd = date.fromisoformat(d)
        week = (dd - first).days / 7.0
        for h in hours:
            rows.append((week, dd.weekday(), h, lookup.get((d, h), 0.0), d))
    return rows


def _features(week, weekday, hour):
    return [week, weekday, hour, 1 if weekday >= 5 else 0]


class Baseline:
    def fit(self, rows):
        by_cell, by_hour = {}, {}
        for _, wd, h, y, _ in rows:
            by_cell.setdefault((wd, h), []).append(y)
            by_hour.setdefault(h, []).append(y)
        self.cell = {k: float(np.mean(v)) for k, v in by_cell.items()}
        self.hour = {k: float(np.mean(v)) for k, v in by_hour.items()}
        self.overall = float(np.mean([r[3] for r in rows]))
        return self

    def predict(self, week, wd, h):
        return self.cell.get((wd, h), self.hour.get(h, self.overall))

    def predict_batch(self, pts):
        return [self.predict(w, wd, h) for w, wd, h in pts]


class Forest:
    def fit(self, rows):
        X = [_features(w, wd, h) for w, wd, h, _, _ in rows]
        y = [r[3] for r in rows]
        self.m = RandomForestRegressor(n_estimators=60, min_samples_leaf=3, random_state=42, n_jobs=1).fit(X, y)
        return self

    def predict(self, week, wd, h):
        return float(self.m.predict([_features(week, wd, h)])[0])

    def predict_batch(self, pts):
        return [float(v) for v in self.m.predict([_features(w, wd, h) for w, wd, h in pts])]


def _mae(model, rows):
    preds = model.predict_batch([(w, wd, h) for w, wd, h, _, _ in rows])
    return float(np.mean([abs(p - r[3]) for p, r in zip(preds, rows)]))


def forecast(days, counts, hours):
    days = sorted(set(days))
    hours = sorted(int(h) for h in hours)
    if len(days) < MIN_DAYS:
        raise NotEnoughData(
            f"Not enough attendance history yet: need at least {MIN_DAYS} days with check-ins, found {len(days)}. "
            "Import more attendance from the fingerprint machine."
        )

    rows = _matrix(days, counts, hours)
    last = date.fromisoformat(days[-1])

    # --- compare the two models on the last 2 weeks (time-based split) ---
    metrics = {"testDays": 0, "maeBaseline": None, "maeForest": None}
    chosen = "baseline"
    test_days = [d for d in days if (last - date.fromisoformat(d)).days < TEST_DAYS]
    train_days = [d for d in days if d not in set(test_days)]
    if len(train_days) >= MIN_TRAIN_DAYS and len(test_days) >= 5:
        tr = [r for r in rows if r[4] in set(train_days)]
        te = [r for r in rows if r[4] in set(test_days)]
        mae_b = _mae(Baseline().fit(tr), te)
        mae_f = _mae(Forest().fit(tr), te)
        metrics = {"testDays": len(test_days), "maeBaseline": round(mae_b, 3), "maeForest": round(mae_f, 3)}
        chosen = "forest" if mae_f < mae_b else "baseline"

    # --- refit on everything and forecast a typical upcoming week ---
    model = (Forest() if chosen == "forest" else Baseline()).fit(rows)
    next_week = (last - date.fromisoformat(days[0])).days / 7.0 + 1
    pts = [(next_week, wd, h) for wd in range(7) for h in hours]
    flat = model.predict_batch(pts)
    grid = [[max(0.0, flat[wd * len(hours) + i]) for i in range(len(hours))] for wd in range(7)]

    peak = max(max(r) for r in grid)
    week_avg = [float(np.mean([grid[wd][i] for wd in range(7)])) for i in range(len(hours))]
    active = [i for i, v in enumerate(week_avg) if v >= 0.15 * max(week_avg)] or list(range(len(hours)))

    def level(v):
        if peak < 0.5:
            return "Quiet"
        return "Busy" if v >= 0.66 * peak else "Moderate" if v >= 0.33 * peak else "Quiet"

    insights = []
    for wd in range(7):
        row = grid[wd]
        busiest = max(range(len(hours)), key=lambda i: row[i])
        quietest = min(active, key=lambda i: (row[i], i))
        insights.append({
            "day": DAY_NAMES[wd],
            "busiestHour": hours[busiest], "busiestValue": round(row[busiest], 1),
            "quietestHour": hours[quietest], "quietestValue": round(row[quietest], 1),
        })

    return {
        "hours": hours,
        "days": DAY_NAMES,
        "grid": [[round(v, 1) for v in r] for r in grid],
        "levels": [[level(v) for v in r] for r in grid],
        "activeHours": [hours[i] for i in active],
        "insights": insights,
        "meta": {
            "model": chosen,
            "historyDays": len(days),
            "firstDate": days[0],
            "lastDate": days[-1],
            **metrics,
        },
    }