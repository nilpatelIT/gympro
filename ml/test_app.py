"""Smoke and behaviour tests for the ML service.  Run:  python train.py && pytest -q   (from the ml/ folder)"""
from datetime import date, timedelta

import pytest

from app import FEATURES, app

SAFE = {"daysSinceLastVisit": 1, "visitsLast30d": 18, "visitDrop30d": 0, "daysToExpiry": 40,
        "avgRenewalDelayDays": 0, "membershipCount": 5, "hasUnpaidLatest": 0}
RISKY = {"daysSinceLastVisit": 45, "visitsLast30d": 1, "visitDrop30d": 8, "daysToExpiry": 2,
         "avgRenewalDelayDays": 25, "membershipCount": 1, "hasUnpaidLatest": 1}


@pytest.fixture()
def client():
    return app.test_client()


def predict(client, *members):
    body = {"members": [{"id": str(i), "features": f} for i, f in enumerate(members)]}
    return client.post("/predict", json=body)


def test_health_lists_the_model_features(client):
    r = client.get("/health")
    assert r.status_code == 200
    assert r.get_json()["features"] == FEATURES


def test_predict_rejects_a_bad_body(client):
    assert client.post("/predict", json={"nope": 1}).status_code == 400
    assert client.post("/predict", data="not json").status_code == 400


def test_predict_empty_list_is_fine(client):
    assert client.post("/predict", json={"members": []}).get_json() == {"predictions": []}


def test_predict_rejects_a_missing_feature(client):
    bad = dict(SAFE)
    bad.pop("visitsLast30d")
    assert predict(client, bad).status_code == 400


def test_risky_member_scores_higher_than_safe_member(client):
    safe, risky = predict(client, SAFE, RISKY).get_json()["predictions"]
    assert 0 <= safe["riskScore"] <= 1 and 0 <= risky["riskScore"] <= 1
    assert risky["riskScore"] > safe["riskScore"] + 0.3
    assert safe["riskLevel"] == "Low" and risky["riskLevel"] == "High"


def test_risky_member_gets_plain_english_reasons(client):
    risky = predict(client, RISKY).get_json()["predictions"][0]
    assert 1 <= len(risky["factors"]) <= 3
    assert all(isinstance(f, str) and f for f in risky["factors"])


def test_safe_member_gets_no_scary_reasons(client):
    assert predict(client, SAFE).get_json()["predictions"][0]["factors"] == []


def test_whatif_more_visits_never_raise_the_risk(client):
    curve = client.post("/whatif", json={"features": RISKY, "maxVisits": 10}).get_json()["curve"]
    assert len(curve) == 11 and curve[0]["visits"] == 0
    risks = [p["risk"] for p in curve]
    assert risks == sorted(risks, reverse=True)
    assert risks[-1] < risks[0]


def test_whatif_paid_curve_only_when_latest_is_unpaid(client):
    unpaid = client.post("/whatif", json={"features": RISKY}).get_json()
    paid = client.post("/whatif", json={"features": SAFE}).get_json()
    assert unpaid["curvePaid"] is not None and paid["curvePaid"] is None
    assert unpaid["curvePaid"][0]["risk"] < unpaid["curve"][0]["risk"]  # paying lowers the risk


def test_whatif_rejects_missing_features(client):
    assert client.post("/whatif", json={"features": {"visitsLast30d": 3}}).status_code == 400


def test_forecast_needs_two_weeks_of_data(client):
    days = [(date(2026, 1, 1) + timedelta(days=i)).isoformat() for i in range(5)]
    r = client.post("/forecast", json={"days": days, "counts": [], "hours": [6, 7, 8]})
    assert r.status_code == 422


def test_forecast_with_enough_data_returns_a_result(client):
    start = date(2026, 1, 5)
    days = [(start + timedelta(days=i)).isoformat() for i in range(56)]
    hours = list(range(6, 22))
    counts = [{"date": d, "hour": h, "count": 20 if h in (7, 18, 19) else 4} for d in days for h in hours]
    r = client.post("/forecast", json={"days": days, "counts": counts, "hours": hours})
    assert r.status_code == 200 and r.get_json()


def test_segments_need_enough_members(client):
    r = client.post("/segments", json={"members": [{"id": "1"}] * 3})
    assert r.status_code in (400, 422)


def _member(i, visits, weeks, weekend, hour, since):
    return {"id": str(i), "features": {"visitsPerWeek": visits, "activeWeeks": weeks, "weekendShare": weekend,
                                       "avgHour": hour, "daysSinceLastVisit": since}}


def test_segments_separate_three_clear_groups_and_name_them(client):
    members = ([_member(i, 5 + i % 2 * 0.3, 8, 0.2, 18, 1) for i in range(10)]            # train most days
               + [_member(i, 0.5, 2, 0.1, 12, 40) for i in range(10, 20)]                  # barely come
               + [_member(i, 2, 6, 0.7, 9, 3) for i in range(20, 30)])                     # mostly weekends
    out = client.post("/segments", json={"members": members}).get_json()
    assert out["meta"]["k"] in (3, 4, 5) and out["meta"]["silhouette"] > 0.5
    names = [s["name"] for s in out["segments"]]
    assert len(names) == len(set(names)), "every segment gets a different name"
    assert "Fading members" in names
    assert sum(s["size"] for s in out["segments"]) == 30
    assert len(out["members"]) == 30


def test_segments_reject_a_bad_body(client):
    assert client.post("/segments", json={"members": "nope"}).status_code == 400
    
def test_lab_report_is_complete_and_sane(client):
    r = client.get("/lab")
    assert r.status_code == 200
    d = r.get_json()
    assert d["dataset"]["synthetic"] is True
    assert 0.6 < d["production"]["auc"] <= 1
    cm = d["confusion"]
    assert cm["tn"] + cm["fp"] + cm["fn"] + cm["tp"] == d["dataset"]["test"]
    assert any(c["inUse"] for c in d["comparison"])
    by = {c["name"]: c for c in d["comparison"]}
    assert by["Logistic regression (in use)"]["auc"] > by["Last-visit rule (no ML)"]["auc"]
    assert d["stress"][0]["auc"] >= d["stress"][-1]["auc"]    
