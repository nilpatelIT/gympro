"""Synthetic training data for the churn model.

A new gym has no churn history, so we simulate members whose behaviour follows
realistic patterns (fewer visits, longer gaps, late renewals -> more likely to
leave), add noise, and draw the churn label from a probability.
Replace this with real labelled history once the gym has some.
"""
import numpy as np

from features import FEATURES


def generate(n=5000, seed=42):
    rng = np.random.default_rng(seed)

    engagement = rng.beta(2, 2, n)                 # hidden: how keen the member is (0-1)
    trend = rng.uniform(0.2, 1.4, n)               # <1 = visits are dropping
    prev = rng.poisson(2 + 18 * engagement)
    last = rng.poisson((2 + 18 * engagement) * trend)

    days_since = np.where(
        last == 0,
        rng.uniform(14, 60, n),
        np.minimum(rng.exponential(30 / np.maximum(last, 1)), 30),
    )
    drop = np.maximum(prev - last, 0)
    to_expiry = rng.integers(-30, 61, n)
    count = rng.choice([1, 2, 3, 4, 5, 6], n, p=[0.35, 0.25, 0.18, 0.11, 0.07, 0.04])
    delay = np.where(count > 1, np.minimum(rng.exponential(5, n), 40), 0)
    unpaid = (rng.random(n) < 0.08).astype(int)

    # "True" behaviour used to label the data (the model never sees this formula)
    logit = (
        -0.3
        + 0.06 * days_since
        - 0.10 * last
        + 0.06 * drop
        - 0.02 * to_expiry
        + 0.06 * delay
        - 0.15 * count
        + 1.0 * unpaid
        + rng.normal(0, 0.5, n)                    # noise: real people are unpredictable
    )
    churned = (rng.random(n) < 1 / (1 + np.exp(-logit))).astype(int)

    cols = {
        "daysSinceLastVisit": days_since.round(),
        "visitsLast30d": last,
        "visitDrop30d": drop,
        "daysToExpiry": to_expiry,
        "avgRenewalDelayDays": delay.round(1),
        "membershipCount": count,
        "hasUnpaidLatest": unpaid,
    }
    X = np.column_stack([cols[f] for f in FEATURES]).astype(float)
    return X, churned