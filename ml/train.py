"""Train the churn model.   Run once:  python train.py"""
import joblib
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, precision_score, recall_score, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from features import FEATURES
from synthetic_data import generate

X, y = generate()
X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)

model = make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000, class_weight="balanced"))
model.fit(X_tr, y_tr)

proba = model.predict_proba(X_te)[:, 1]
pred = (proba >= 0.5).astype(int)
print(f"Rows: {len(y)}  |  churn rate: {y.mean():.1%}")
print(f"Accuracy : {accuracy_score(y_te, pred):.3f}")
print(f"Precision: {precision_score(y_te, pred):.3f}")
print(f"Recall   : {recall_score(y_te, pred):.3f}")
print(f"ROC-AUC  : {roc_auc_score(y_te, proba):.3f}")

print("\nLearned weights (+ pushes toward churn, - pushes away):")
coefs = model[-1].coef_[0]
for f, c in sorted(zip(FEATURES, coefs), key=lambda t: -abs(t[1])):
    print(f"  {f:22s} {c:+.2f}")

joblib.dump({"model": model, "features": FEATURES}, "model.pkl")
print("\nSaved model.pkl")

# Model Lab report: computed once at build time so the web service does no heavy work per request.
import json
from lab import evaluate
with open("lab.json", "w") as fh:
    json.dump(evaluate(), fh)
print("Saved lab.json")