"""Churn prediction microservice.   Run:  python app.py   (port 8000)"""
import os

import joblib
import numpy as np
from flask import Flask, jsonify, request
from forecast import NotEnoughData, forecast
from segments import NotEnoughData as SegmentsNotEnoughData, segment as segment_members

app = Flask(__name__)
import hmac

ML_KEY = os.environ.get("ML_KEY", "")


@app.before_request
def require_key():
    # no key set (local dev) = open; /health stays open for Render and UptimeRobot
    if not ML_KEY or request.path == "/health":
        return None
    if not hmac.compare_digest(request.headers.get("X-ML-Key", ""), ML_KEY):
        return jsonify(error="unauthorized"), 401

if not os.path.exists("model.pkl"):
    raise SystemExit("model.pkl not found. Run `python train.py` first.")

bundle = joblib.load("model.pkl")
model, FEATURES = bundle["model"], bundle["features"]
scaler, clf = model[0], model[-1]

# Plain-English reason for each feature, used only when it pushes the risk UP.
REASONS = {
    "daysSinceLastVisit": lambda v: f"No visit in {v:.0f} days" if v < 60 else "No visit in 60+ days",
    "visitsLast30d": lambda v: "No visits in the last 30 days" if v == 0 else f"Only {v:.0f} visit{'s' if v != 1 else ''} in the last 30 days",
    "visitDrop30d": lambda v: f"Visits dropped by {v:.0f} vs the previous month",
    "daysToExpiry": lambda v: f"Expired {-v:.0f} days ago" if v < 0 else f"Membership ends in {v:.0f} days",
    "avgRenewalDelayDays": lambda v: f"Usually renews {v:.0f} days late",
    "membershipCount": lambda v: "First-time member" if v <= 1 else f"Only {v:.0f} memberships so far",
    "hasUnpaidLatest": lambda v: "Latest membership has no payment recorded",
}


def level(p):
    return "High" if p >= 0.65 else "Medium" if p >= 0.35 else "Low"


@app.get("/health")
def health():
    return jsonify(status="ok", features=FEATURES)


@app.post("/predict")
def predict():
    members = (request.get_json(silent=True) or {}).get("members")
    if not isinstance(members, list):
        return jsonify(message="Body must be { members: [...] }"), 400
    if not members:
        return jsonify(predictions=[])

    try:
        X = np.array([[float(m["features"][f]) for f in FEATURES] for m in members])
    except (KeyError, TypeError, ValueError) as e:
        return jsonify(message=f"Bad or missing feature: {e}"), 400

    probs = model.predict_proba(X)[:, 1]
    # contribution of each feature to this member's score = weight x standardised value
    contrib = scaler.transform(X) * clf.coef_[0]

    out = []
    for m, p, row, x in zip(members, probs, contrib, X):
        order = np.argsort(-row)  # biggest risk-raising features first
        factors = [REASONS[FEATURES[i]](x[i]) for i in order[:3] if row[i] > 0.15]
        out.append({"id": m["id"], "riskScore": round(float(p), 3), "riskLevel": level(p), "factors": factors})
    return jsonify(predictions=out)

_lab_cache = None


@app.get("/lab")
def model_lab():
    """Evaluation report. Written by train.py (lab.json); computed on the fly only if the file is missing."""
    global _lab_cache
    if _lab_cache is None:
        if os.path.exists("lab.json"):
            import json
            with open("lab.json") as fh:
                _lab_cache = json.load(fh)
        else:
            from lab import evaluate
            _lab_cache = evaluate()
    return jsonify(_lab_cache)

@app.post("/forecast")
def crowd_forecast():
    body = request.get_json(silent=True) or {}
    try:
        days, counts, hours = body["days"], body["counts"], body["hours"]
        return jsonify(forecast(days, counts, hours))
    except NotEnoughData as e:
        return jsonify(message=str(e)), 422
    except (KeyError, TypeError, ValueError) as e:
        return jsonify(message=f"Bad forecast request: {e}"), 400
    
@app.post("/segments")
def member_segments():
    members = (request.get_json(silent=True) or {}).get("members")
    if not isinstance(members, list):
        return jsonify(message="Body must be { members: [...] }"), 400
    try:
        return jsonify(segment_members(members))
    except SegmentsNotEnoughData as e:
        return jsonify(message=str(e)), 422
    except (KeyError, TypeError, ValueError) as e:
        return jsonify(message=f"Bad segmentation request: {e}"), 400
    
@app.post("/whatif")
def what_if():
    """What would this member's churn risk be if they came in more often, or if the unpaid membership were paid?
    Re-scores the SAME trained model with changed inputs. Nothing is saved."""
    body = request.get_json(silent=True) or {}
    try:
        base = {f: float(body["features"][f]) for f in FEATURES}
        max_visits = min(max(int(body.get("maxVisits", 12)), 1), 20)
    except (KeyError, TypeError, ValueError) as e:
        return jsonify(message=f"Bad what-if request: {e}"), 400

    def risk(feat):
        return float(model.predict_proba(np.array([[feat[f] for f in FEATURES]]))[0, 1])

    def scenario(extra, paid):
        g = dict(base)
        if extra > 0:
            g["visitsLast30d"] = base["visitsLast30d"] + extra
            g["visitDrop30d"] = max(base["visitDrop30d"] - extra, 0.0)  # more visits shrink the drop
            g["daysSinceLastVisit"] = 0.0                                # they have just been in
        if paid:
            g["hasUnpaidLatest"] = 0.0
        p = risk(g)
        return {"visits": extra, "risk": round(p, 3), "level": level(p)}

    curve = [scenario(k, False) for k in range(max_visits + 1)]
    curve_paid = [scenario(k, True) for k in range(max_visits + 1)] if base["hasUnpaidLatest"] >= 0.5 else None
    return jsonify(curve=curve, curvePaid=curve_paid)    

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=int(os.environ.get("PORT", 8000)))