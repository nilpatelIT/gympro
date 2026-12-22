"""Member segmentation with K-means.

Each member is described by how they use the gym over the last 8 weeks (visits per week, how many
weeks they showed up, share of weekend visits, usual time of day, days since last visit).
K-means groups similar members. The number of groups (k) is chosen automatically: we try k = 3, 4, 5
and keep the one with the best silhouette score (how well separated the groups are).
Each group is then given a plain-English name from its average behaviour.
"""
import numpy as np
from sklearn.cluster import KMeans
from sklearn.decomposition import PCA
from sklearn.metrics import silhouette_score
from sklearn.preprocessing import StandardScaler

FEATURES = ["visitsPerWeek", "activeWeeks", "weekendShare", "avgHour", "daysSinceLastVisit"]
MIN_MEMBERS = 12
K_RANGE = (3, 4, 5)


class NotEnoughData(Exception):
    pass


# name -> (what it means, what staff can do)
INFO = {
    "Power users": ("Come most days of the week and rarely miss a week.", "Ask for referrals, offer a long plan or personal training."),
    "Weekend warriors": ("Do a big share of their visits on Saturday and Sunday.", "Promote weekend classes and flexible weekend-friendly plans."),
    "Early birds": ("Usually train in the early morning.", "Keep morning trainers available and offer a morning-slot bundle."),
    "Evening regulars": ("Usually train after work, in the evening.", "Plan evening group classes and manage the evening rush."),
    "Casual visitors": ("Visit about once or twice a week, with gaps.", "Send a streak challenge or a reminder to build the habit."),
    "Fading members": ("Visits are rare and the last one was a while ago.", "Call this week. They are the most likely to leave."),
    "Regular members": ("Steady visitors with no strong pattern.", "Keep them engaged with new workout plans."),
}


def _name_clusters(centers):
    """centers: array (k, 5) in original units. Returns one distinct name per cluster."""
    k = len(centers)
    col = {f: i for i, f in enumerate(FEATURES)}
    names = [None] * k

    def pick(label, order, ok):
        # order = cluster indices from most to least fitting; first free one that passes the check
        for i in order:
            if names[i] is None and ok(centers[i]):
                names[i] = label
                return

    by = lambda f, rev=False: sorted(range(k), key=lambda i: centers[i][col[f]], reverse=rev)
    pick("Fading members", by("visitsPerWeek"), lambda c: c[col["visitsPerWeek"]] < 1.2 or c[col["daysSinceLastVisit"]] > 21)
    pick("Power users", by("visitsPerWeek", True), lambda c: c[col["visitsPerWeek"]] >= 3.0)
    pick("Weekend warriors", by("weekendShare", True), lambda c: c[col["weekendShare"]] >= 0.40)
    pick("Early birds", by("avgHour"), lambda c: c[col["avgHour"]] < 10.5)
    pick("Evening regulars", by("avgHour", True), lambda c: c[col["avgHour"]] >= 16.0)
    pick("Casual visitors", by("visitsPerWeek"), lambda c: c[col["visitsPerWeek"]] < 2.5)
    for i in range(k):
        if names[i] is None:
            names[i] = "Regular members"
    # two leftovers can both be "Regular members": number them so names stay unique
    seen = {}
    for i, n in enumerate(names):
        seen[n] = seen.get(n, 0) + 1
        if seen[n] > 1:
            names[i] = f"{n} {seen[n]}"
    return names


def segment(members):
    if len(members) < MIN_MEMBERS:
        raise NotEnoughData(
            f"Need at least {MIN_MEMBERS} members with attendance in the last 8 weeks to find segments, found {len(members)}."
        )

    X = np.array([[float(m["features"][f]) for f in FEATURES] for m in members])
    scaler = StandardScaler().fit(X)
    Z = scaler.transform(X)

    tried, best = [], None
    for k in K_RANGE:
        if k >= len(members):
            continue
        km = KMeans(n_clusters=k, n_init=10, random_state=42).fit(Z)
        if len(set(km.labels_)) < 2:
            continue
        score = float(silhouette_score(Z, km.labels_))
        tried.append({"k": k, "silhouette": round(score, 3)})
        if best is None or score > best[0]:
            best = (score, k, km)
    if best is None:
        raise NotEnoughData("The members are too similar to split into groups.")

    score, k, km = best
    centers = scaler.inverse_transform(km.cluster_centers_)
    base_names = _name_clusters(centers)

    # order segments by size, biggest first
    sizes = np.bincount(km.labels_, minlength=k)
    order = list(np.argsort(-sizes))
    new_index = {int(old): new for new, old in enumerate(order)}

    xy = PCA(n_components=2, random_state=42).fit_transform(Z) if Z.shape[1] >= 2 else np.zeros((len(Z), 2))

    col = {f: i for i, f in enumerate(FEATURES)}
    segments = []
    for old in order:
        c = centers[old]
        base = base_names[old].rsplit(" ", 1)[0] if base_names[old][-1].isdigit() else base_names[old]
        desc, action = INFO.get(base, INFO["Regular members"])
        segments.append({
            "id": new_index[int(old)],
            "name": base_names[old],
            "description": desc,
            "action": action,
            "size": int(sizes[old]),
            "center": {
                "visitsPerWeek": round(float(c[col["visitsPerWeek"]]), 1),
                "activeWeeks": round(float(c[col["activeWeeks"]]), 1),
                "weekendShare": round(float(c[col["weekendShare"]]) * 100),
                "avgHour": round(float(c[col["avgHour"]]), 1),
                "daysSinceLastVisit": round(float(c[col["daysSinceLastVisit"]])),
            },
        })

    out = []
    for m, lab, (x, y) in zip(members, km.labels_, xy):
        out.append({"id": m["id"], "segment": new_index[int(lab)], "x": round(float(x), 3), "y": round(float(y), 3)})

    return {
        "segments": segments,
        "members": out,
        "meta": {"k": int(k), "silhouette": round(score, 3), "tried": tried, "clustered": len(members), "features": FEATURES},
    }