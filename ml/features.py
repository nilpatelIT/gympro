# Single source of truth for the model's input columns.
# The Node server (server/services/churnFeatures.js) must send exactly these keys.
FEATURES = [
    "daysSinceLastVisit",    # 0-60    (60 = no visit in the last 60+ days)
    "visitsLast30d",         # visits in the last 30 days
    "visitDrop30d",          # visits in previous 30 days minus last 30 days (0 if not dropping)
    "daysToExpiry",          # -30..60 (negative = already expired)
    "avgRenewalDelayDays",   # 0-40    average days late on past renewals
    "membershipCount",       # 1-6     memberships taken so far
    "hasUnpaidLatest",       # 0/1     latest membership has no paid payment
]