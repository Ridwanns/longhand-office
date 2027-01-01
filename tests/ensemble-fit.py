"""Run with python tests/ensemble-fit.py using the same research environment."""
from pathlib import Path
import sys
import unittest
import pandas as pd
import numpy as np
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from ensemble_fit import BASE, PRIOR, solve, fit_month


class FitTests(unittest.TestCase):
    def test_singular_inputs_shrink_to_prior(self):
        for value in (0., .08, .1):
            x = np.full((60, 4), value)
            x[:, 3] = 0
            np.testing.assert_allclose(solve(x, np.ones(60)), PRIOR, atol=1e-9)

    def test_faces_and_scale(self):
        rng = np.random.default_rng(7)
        x = rng.normal(size=(700, 4))
        y = 2 * x[:, 1] - 3 * x[:, 3]
        np.testing.assert_allclose(solve(x, y), [.05, .9, .05, -1], atol=1e-10)
        np.testing.assert_allclose(solve(x, y, False)[3], 0)
        y = x @ np.array([.5, .15, .35, .1])
        np.testing.assert_allclose(solve(x, y), solve(x * 7, y * 7), atol=1e-10)
        np.testing.assert_allclose(solve(x[:, [2, 0, 1, 3]], y), solve(x, y)[[2, 0, 1, 3]], atol=1e-10)

    def test_maturity_and_lookback(self):
        frame = pd.DataFrame(dict(h=5, variance=.02, origin="2023-12-18",
                                  target=["2023-12-31", "2024-01-01", "2025-12-31", "2026-01-01",
                                          "2026-03-31"], actual=[1., .1, -.1, 5., -6.],
                                  **{k: np.arange(5) * .01 * i for i, k in enumerate(BASE)}))
        ref = fit_month(frame, "2026-01")
        self.assertEqual(ref["n"], 2)
        self.assertEqual(ref["last"], "2025-12-31")
        frame.loc[[0, 3, 4], "actual"] = 1234.
        self.assertEqual(fit_month(frame, "2026-01"), ref)
        with self.assertRaises(ValueError):
            fit_month(frame, "2019-12")


if __name__ == "__main__":
    unittest.main()
