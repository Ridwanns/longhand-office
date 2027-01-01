"""A three-model constrained ridge stack. All fitting uses mature labels only."""
from itertools import combinations
import numpy as np
from scipy.optimize import minimize

BASE = ["DampedAR", "Adaptive", "Shrinkage"]
FLOOR = .05
PRIOR = np.array([1 / 3, 1 / 3, 1 / 3, 0.])
RIDGE = 1 / 12


def design(frame):
    s2 = frame.h.to_numpy() * frame.variance.to_numpy()
    return np.column_stack((frame[BASE], np.minimum(s2, .5 * np.sqrt(s2))))


def quadratic(x, y, ridge):
    # Work relative to the equal mix. Removing the common forecast from all
    # three columns changes no solution on the simplex, and improves conditioning.
    mean = x[:, :3].mean(axis=1)
    a = x.copy()
    a[:, :3] -= mean[:, None]
    a[np.ptp(x[:, :3], axis=1) == 0, :3] = 0  # identical experts, including round-off
    gram = a.T @ a
    scale = np.array([np.trace(gram[:3, :3]) / 2] * 3 + [gram[3, 3]])
    # If a whole block is unidentifiable, the penalty simply fixes its prior.
    penalty = ridge * np.where(scale > 0, scale, 1.)
    return gram + np.diag(penalty), a.T @ (y - mean) + penalty * PRIOR


def solve(x, y, calibrated=True, ridge=RIDGE, verify=True):
    if not len(x) or not np.isfinite(x).all() or not np.isfinite(y).all() or not ridge > 0:
        raise ValueError("Invalid training sample or regularization")
    q, r = quadratic(x, y, ridge)
    objective = lambda w: w @ q @ w / 2 - r @ w
    candidates = []
    limits = [-1., 1.] if calibrated else [0.]
    # Fix any subset of weights at their floor. Eliminate the last free
    # weight by summing to one. Test the free bias and both of its bounds.
    for n in (1, 2, 3):
        for free in combinations(range(3), n):
            for b in (limits + [None] if calibrated else limits):
                v = np.array([FLOOR] * 3 + [b or 0.])
                v[free[-1]] += 1 - 3 * FLOOR
                directions = [np.eye(4)[j] - np.eye(4)[free[-1]] for j in free[:-1]]
                if b is None:
                    directions.append(np.eye(4)[3])
                if directions:
                    d = np.array(directions).T
                    v += d @ np.linalg.solve(d.T @ q @ d, d.T @ (r - q @ v))
                if min(v[:3]) >= FLOOR - 1e-12 and abs(v[3]) <= 1 + 1e-12:
                    candidates.append(v)
    w = min(candidates, key=objective)
    # Convex optimality certificate over all vertices of simplex x interval.
    grad = q @ w - r
    vertices = [np.r_[FLOOR + (1 - 3 * FLOOR) * e, b] for e in np.eye(3) for b in limits]
    if min((v - w) @ grad for v in vertices) < -1e-10 * max(1, np.linalg.norm(r)):
        raise ArithmeticError("Failed first-order optimality certificate")
    if verify:
        scale = max(np.max(abs(q)), np.max(abs(r)))
        alt = minimize(lambda v: objective(v) / scale, PRIOR, jac=lambda v: (q @ v - r) / scale,
                       bounds=[(FLOOR, 1.)] * 3 + [(min(limits), max(limits))],
                       constraints={"type": "eq", "fun": lambda v: v[:3].sum() - 1,
                                    "jac": lambda v: np.array([1., 1., 1., 0.])},
                       method="SLSQP", options={"ftol": 1e-13, "maxiter": 200})
        if not alt.success or abs(objective(alt.x) - objective(w)) > 1e-9 * scale:
            raise ArithmeticError("Mismatch with SciPy SLSQP")
    return w


def fit_month(training, month):
    year, mm = month.split("-")
    start = f"{int(year) - 2}-{mm}-01"
    sample = training[(training.target >= start) & (training.target < month + "-01")]
    if sample.empty or (sample.origin >= sample.target).any():
        raise ValueError("Invalid training dates")
    x, y = design(sample), sample.actual.to_numpy()
    return dict(n=len(y), first=sample.target.min(), last=sample.target.max(),
                Ensemble=solve(x, y).tolist(), Stack=solve(x, y, False).tolist(),
                Half=solve(x, y, ridge=RIDGE / 2).tolist(), Double=solve(x, y, ridge=RIDGE * 2).tolist())
