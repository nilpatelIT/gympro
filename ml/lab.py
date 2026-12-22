"""Model Lab: evaluation of the churn model, so its quality can be inspected instead of taken on trust."""
import numpy as np
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (accuracy_score, confusion_matrix, f1_score, precision_score,
                             recall_score, roc_auc_score, roc_curve)
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from features import FEATURES
from synthetic_data import generate

IDX = {f: i for i, f in enumerate(FEATURES)}


def _scores(y, proba, thr=0.5):
    pred = (proba >= thr).astype(int)
    return {
        "accuracy": round(float(accuracy_score(y, pred)), 3),
        "precision": round(float(precision_score(y, pred, zero_division=0)), 3),
        "recall": round(float(recall_score(y, pred, zero_division=0)), 3),
        "f1": round(float(f1_score(y, pred, zero_division=0)), 3),
        "auc": round(float(roc_auc_score(y, proba)), 3),
    }


def _rule_score(X):
    """The 'no ML' baseline an owner would use by hand: the longer since the last visit, the likelier to leave."""
    return np.clip(X[:, IDX["daysSinceLastVisit"]] / 60.0, 0, 1)


def evaluate():
    X, y = generate()
    X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)

    candidates = {
        "Last-visit rule (no ML)": None,
        "Logistic regression (in use)": make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000, class_weight="balanced")),
        "Random forest": RandomForestClassifier(n_estimators=150, min_samples_leaf=5, class_weight="balanced", random_state=42, n_jobs=1),
        "Gradient boosting": GradientBoostingClassifier(random_state=42),
    }
    cv = StratifiedKFold(5, shuffle=True, random_state=42)
    comparison, prod = [], None
    for name, est in candidates.items():
        if est is None:
            proba = _rule_score(X_te)
            row = {"name": name, **_scores(y_te, proba), "cvAucMean": None, "cvAucStd": None}
        else:
            est.fit(X_tr, y_tr)
            proba = est.predict_proba(X_te)[:, 1]
            cvs = cross_val_score(est, X_tr, y_tr, cv=cv, scoring="roc_auc", n_jobs=1)
            row = {"name": name, **_scores(y_te, proba), "cvAucMean": round(float(cvs.mean()), 3), "cvAucStd": round(float(cvs.std()), 3)}
        row["inUse"] = "in use" in name
        comparison.append(row)
        if row["inUse"]:
            prod, prod_proba, prod_est = row, proba, est

    fpr, tpr, _ = roc_curve(y_te, prod_proba)
    keep = np.unique(np.linspace(0, len(fpr) - 1, 40).astype(int))
    roc = [{"fpr": round(float(fpr[i]), 3), "tpr": round(float(tpr[i]), 3)} for i in keep]

    tn, fp, fn, tp = confusion_matrix(y_te, (prod_proba >= 0.5).astype(int)).ravel()

    thresholds = []
    for t in [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8]:
        s = _scores(y_te, prod_proba, t)
        thresholds.append({"threshold": t, "precision": s["precision"], "recall": s["recall"], "f1": s["f1"],
                           "flagged": int((prod_proba >= t).sum())})

    # Calibration: when the model says "70% risk", do about 70% of those members really churn?
    # class_weight="balanced" inflates probabilities, so the model OVER-states risk (predicted > observed).
    bins = np.linspace(0, 1, 11)
    calibration = []
    for lo, hi in zip(bins[:-1], bins[1:]):
        m = (prod_proba >= lo) & (prod_proba < hi if hi < 1 else prod_proba <= hi)
        if m.sum() >= 10:
            calibration.append({"predicted": round(float(prod_proba[m].mean()), 3), "observed": round(float(y_te[m].mean()), 3), "n": int(m.sum())})

    # Noise stress test: flip a share of the test labels and see how AUC falls.
    rng = np.random.default_rng(7)
    stress = []
    for share in [0.0, 0.05, 0.10, 0.20, 0.30]:
        y_noisy = y_te.copy()
        flip = rng.random(len(y_noisy)) < share
        y_noisy[flip] = 1 - y_noisy[flip]
        stress.append({"labelNoise": share, "auc": round(float(roc_auc_score(y_noisy, prod_proba)), 3)})

    clf = prod_est[-1]
    weights = sorted(
        [{"feature": f, "weight": round(float(w), 3)} for f, w in zip(FEATURES, clf.coef_[0])],
        key=lambda d: -abs(d["weight"]),
    )

    return {
        "dataset": {
            "synthetic": True,
            "rows": int(len(y)), "train": int(len(y_tr)), "test": int(len(y_te)),
            "churnRate": round(float(y.mean()), 3),
            "features": FEATURES,
            "note": "Labels come from documented behaviour rules plus noise (ml/synthetic_data.py), not from real renewals. "
                    "Scores show how well the model recovers those rules, not real-world accuracy.",
        },
        "production": {**{k: prod[k] for k in ("accuracy", "precision", "recall", "f1", "auc")}, "threshold": 0.5},
        "comparison": comparison,
        "roc": roc,
        "confusion": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)},
        "thresholds": thresholds,
        "calibration": calibration,
        "stress": stress,
        "weights": weights,
    }