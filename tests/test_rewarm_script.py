import importlib.util
import pathlib
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
SPEC = importlib.util.spec_from_file_location(
    "rewarm_analysis_cache", ROOT / "scripts" / "rewarm_analysis_cache.py"
)
rewarm = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(rewarm)


def _subs(rows):
    forms, accs, periods = zip(*rows)
    return {"filings": {"recent": {
        "form": list(forms), "accessionNumber": list(accs), "reportDate": list(periods),
        "filingDate": list(periods),
    }}}


class RewarmDecisionTests(unittest.TestCase):
    def test_interval_fund_uses_latest_nport(self):
        subs = _subs([  # newest first, as EDGAR lists them
            ("NPORT-P", "a3", "2026-09-30"),
            ("N-CSRS", "a2", "2026-06-30"),
            ("NPORT-P", "a1", "2026-06-30"),
        ])
        self.assertEqual(rewarm.latest_sec_period(subs), "2026-09-30")

    def test_bdc_uses_latest_10q(self):
        subs = _subs([("8-K", "b3", "2026-11-05"), ("10-Q", "b2", "2026-09-30")])
        self.assertEqual(rewarm.latest_sec_period(subs), "2026-09-30")

    def test_new_quarter_triggers_recompute(self):
        self.assertTrue(rewarm.needs_rewarm({"latest_period": "2026-06-30"}, "2026-09-30", False))

    def test_current_entry_is_left_alone(self):
        self.assertFalse(rewarm.needs_rewarm({"latest_period": "2026-09-30"}, "2026-09-30", False))
        self.assertTrue(rewarm.needs_rewarm({"latest_period": "2026-09-30"}, "2026-09-30", True))

    def test_entries_without_latest_period_recompute_once(self):
        self.assertTrue(rewarm.needs_rewarm({"latest_period": None}, "2026-09-30", False))
        self.assertTrue(rewarm.needs_rewarm(None, "2026-09-30", False))

    def test_sec_lookup_failure_keeps_cached_entry(self):
        self.assertFalse(rewarm.needs_rewarm({"latest_period": "2026-09-30"}, None, False))


if __name__ == "__main__":
    unittest.main()
