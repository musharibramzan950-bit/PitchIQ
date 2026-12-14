"""Train, validate on 2024/25, report 2025/26 backtest, then refit for local use."""

import hashlib
import json

import numpy as np
from sklearn.linear_model import LogisticRegression, PoissonRegressor
from sklearn.preprocessing import StandardScaler
from threadpoolctl import threadpool_limits

from backend.model import FEATURES, LEAGUES, ROOT, components, replay


def flatten(estimator, scaler):
    """Fold standardization into the parameters for dependency-free inference."""
    coefficients = np.atleast_2d(estimator.coef_) / scaler.scale_
    offsets = estimator.intercept_ - coefficients @ scaler.mean_
    return np.column_stack((coefficients, offsets)).tolist()


def fit(rows):
    inputs = [v for m, x, y in rows for v in (x, y)]
    goals = [g for m, x, y in rows for g in m.goals]
    outcomes = [c for m, x, y in rows for c in (m.outcome, 2 - m.outcome)]
    scaler = StandardScaler().fit(inputs)
    design = scaler.transform(inputs)
    reg = PoissonRegressor(alpha=0.05, max_iter=500, tol=1e-8).fit(design, goals)
    clf = LogisticRegression(C=0.01, max_iter=500, tol=1e-8).fit(design, outcomes)
    model = {"goals": flatten(reg, scaler)[0], "result": flatten(clf, scaler)}
    # Verify that the exported functions reproduce sklearn predictions.
    for index in (0, len(rows) // 2, len(rows) - 1):
        _, x, y = rows[index]
        home, away, _, result = components(model, x, y)
        reference = design[2 * index : 2 * index + 2]
        np.testing.assert_allclose(
            [home[1] / home[0], away[1] / away[0]], reg.predict(reference)
        )
        np.testing.assert_allclose(result, clf.predict_proba(reference)[0], atol=1e-6)
    return model


def predictions(model, rows):
    data = np.array([components(model, x, y)[2:] for _, x, y in rows])
    return data[:, 0], data[:, 1], np.array([m.outcome for m, _, _ in rows])


def loss(p, labels):
    return float(-np.log(p[np.arange(len(labels)), labels]).mean())


def measure(p, labels, baseline):
    return {
        "matches": len(labels),
        "correct": int(sum(p.argmax(1) == labels)),
        "accuracy": float((p.argmax(1) == labels).mean()),
        "logLoss": loss(p, labels),
        "brier": float(((np.eye(3)[labels] - p) ** 2).sum(1).mean()),
        "baselineAccuracy": float((labels == baseline.argmax()).mean()),
        "baselineLoss": loss(np.tile(baseline, (len(labels), 1)), labels),
    }


def train():
    rows = list(replay({}))
    tuning = [r for r in rows if r[0].year == 2024]
    test = [r for r in rows if r[0].year == 2025]
    train_rows = [r for r in rows if r[0].year < 2025]
    a, b, labels = predictions(fit([r for r in rows if r[0].year < 2024]), tuning)
    weight = min(np.linspace(0, 1, 21), key=lambda w: loss(a * (1 - w) + b * w, labels))
    a, b, labels = predictions(fit(train_rows), test)
    p = a * (1 - weight) + b * weight
    baseline = np.bincount([m.outcome for m, _, _ in train_rows]) / len(train_rows)
    summary = measure(p, labels, baseline)
    summary["byLeague"] = {}
    for code in LEAGUES:
        mask = np.array([m.league == code for m, _, _ in test])
        summary["byLeague"][code] = measure(p[mask], labels[mask], baseline)
    summary["calibration"] = []
    for low, high in [
        (0, 0.4),
        (0.4, 0.5),
        (0.5, 0.6),
        (0.6, 0.7),
        (0.7, 0.8),
        (0.8, 1),
    ]:
        mask = (p.max(1) >= low) & (p.max(1) < high)
        if mask.any():
            summary["calibration"].append(
                {
                    "count": int(mask.sum()),
                    "predicted": float(p[mask].max(1).mean()),
                    "actual": float((p[mask].argmax(1) == labels[mask]).mean()),
                }
            )
    model = fit(rows)
    model.update(
        weight=round(float(weight), 2),
        features=FEATURES,
        evaluation=summary,
        total=len(rows),
        through=rows[-1][0].date,
        sha256=hashlib.sha256((ROOT / "data/matches.csv").read_bytes()).hexdigest(),
    )
    path = ROOT / "data/model.json"
    path.with_suffix(".tmp").write_text(json.dumps(model, indent=2), encoding="utf8")
    path.with_suffix(".tmp").replace(path)
    print(json.dumps(summary, indent=2))
    print(f"Saved {path}, classifier weight {weight:.0%}")


if __name__ == "__main__":
    with threadpool_limits(1):
        train()
