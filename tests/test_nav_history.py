import unittest
from datetime import datetime, timedelta, timezone

from api import nav_history as nh
from api.bdc_value_map import value_map_snapshot_from_analysis


def _fact(end, val, filed, form="10-Q"):
    return {"end": end, "val": val, "filed": filed, "form": form}


def _facts(rows):
    return {"facts": {"us-gaap": {"NetAssetValuePerShare": {"units": {"USD/shares": rows}}}}}


class SecQuarterEndsTests(unittest.TestCase):
    def test_last_six_quarters_latest_filing_wins(self):
        rows = [
            _fact("2025-03-31", 7.25, "2025-05-01"),
            _fact("2025-06-30", 6.60, "2025-08-01"),
            _fact("2025-06-30", 6.56, "2026-11-04"),  # restated in a later filing
            _fact("2025-09-30", 6.45, "2025-11-01"),
            _fact("2025-12-31", 6.21, "2026-02-01"),
            _fact("2026-03-31", 6.05, "2026-05-01"),
            _fact("2026-06-30", 5.71, "2026-08-25", form="10-K"),
            _fact("2026-09-30", 5.36, "2026-11-04"),
            _fact("2026-10-31", 5.30, "2026-11-20", form="8-K"),  # not a periodic report
        ]
        q = nh.sec_quarter_ends(_facts(rows))
        self.assertEqual([p["date"] for p in q],
                         ["2025-06-30", "2025-09-30", "2025-12-31", "2026-03-31", "2026-06-30", "2026-09-30"])
        self.assertEqual(q[0]["nav"], 6.56)
        self.assertEqual(q[-1]["nav"], 5.36)

    def test_stale_or_short_series_is_not_current(self):
        from datetime import date
        today = date(2026, 12, 7)
        bcred_like = [{"date": "2021-09-30", "nav": 25.9}, {"date": "2022-09-30", "nav": 24.62}]
        self.assertFalse(nh.is_current(bcred_like, today))
        self.assertFalse(nh.is_current([{"date": "2026-09-30", "nav": 5.36}], today))
        self.assertTrue(nh.is_current([{"date": "2026-06-30", "nav": 5.71},
                                       {"date": "2026-09-30", "nav": 5.36}], today))

    def test_missing_tag_returns_empty(self):
        self.assertEqual(nh.sec_quarter_ends({"facts": {}}), [])


class DailyQuarterEndsTests(unittest.TestCase):
    def test_last_value_on_or_before_each_quarter_end(self):
        daily = [
            {"date": "2026-03-30", "nav": 10.50}, {"date": "2026-03-31", "nav": 10.54},
            {"date": "2026-06-29", "nav": 10.47},  # 6/30 not a trading day in this series
            {"date": "2026-09-30", "nav": 10.40}, {"date": "2026-10-01", "nav": 10.18},
            {"date": "2026-12-04", "nav": 10.26},
        ]
        q = nh.daily_quarter_ends(daily, n=3)
        self.assertEqual(q, [{"date": "2026-03-31", "nav": 10.54},
                             {"date": "2026-06-30", "nav": 10.47},
                             {"date": "2026-09-30", "nav": 10.40}])


class SummarizeTests(unittest.TestCase):
    def test_quarterly_summary(self):
        q = [{"date": d, "nav": v} for d, v in [("2025-06-30", 6.56), ("2025-09-30", 6.45),
                                               ("2026-06-30", 5.71), ("2026-09-30", 5.36)]]
        s = nh._summarize(q, None, "sec", "quarterly")
        self.assertEqual(s["latest"], {"date": "2026-09-30", "nav": 5.36})
        self.assertEqual(s["quarterEnd"][-1]["label"], "Q3'26")
        self.assertAlmostEqual(s["changeRecentPct"], -6.13, places=2)
        self.assertAlmostEqual(s["changeQuartersPct"], -18.29, places=2)
        self.assertEqual(s["consecutiveQuarterlyDeclines"], 3)

    def test_daily_summary_compares_latest_to_last_quarter_end(self):
        q = [{"date": "2026-06-30", "nav": 10.47}, {"date": "2026-09-30", "nav": 10.40}]
        daily = [{"date": "2026-09-30", "nav": 10.40}, {"date": "2026-12-04", "nav": 10.26}]
        s = nh._summarize(q, daily, "nasdaq", "daily", "Fund Class I")
        self.assertEqual(s["latest"]["nav"], 10.26)
        self.assertAlmostEqual(s["changeRecentPct"], -1.35, places=2)
        self.assertEqual(s["shareClass"], "Fund Class I")

    def test_no_points_is_none(self):
        self.assertIsNone(nh._summarize([], None, "sec", "quarterly"))


class StalenessTests(unittest.TestCase):
    def test_quarterly_never_stale_daily_expires(self):
        q = [{"date": "2026-06-30", "nav": 1.0}, {"date": "2026-09-30", "nav": 1.0}]
        quarterly = nh._summarize([dict(p) for p in q], None, "sec", "quarterly")
        daily = nh._summarize([dict(p) for p in q], [dict(q[-1])], "nasdaq", "daily")
        self.assertFalse(nh.is_stale(quarterly))
        self.assertFalse(nh.is_stale(daily))
        daily["fetchedAt"] = (datetime.now(timezone.utc) - timedelta(days=2)).isoformat()
        self.assertTrue(nh.is_stale(daily))
        self.assertTrue(nh.is_stale(None))
        self.assertTrue(nh.is_stale({"version": 0}))


class ValueMapNavTests(unittest.TestCase):
    ROW = {"ticker": "PSEC", "legalName": "PROSPECT CAPITAL CORP", "cik": "0001287032",
           "exchange": "Nasdaq", "peerGroup": "Diversified middle-market",
           "managementStructure": "Externally managed"}

    def test_reported_nav_beats_computed(self):
        q = [{"date": "2025-06-30", "nav": 6.56}, {"date": "2026-09-30", "nav": 5.36}]
        analysis = {"summary": {"net_assets": 2_400_000_000},
                    "nav_history": nh._summarize(q, None, "sec", "quarterly")}
        snap = value_map_snapshot_from_analysis(self.ROW, analysis,
                                                {"price": 1.27, "sharesOutstanding": 465_000_000})
        self.assertEqual(snap["latestNavPerShare"], 5.36)
        self.assertEqual(snap["navPerShareSource"], "reported")
        self.assertEqual(snap["navQuarterEndDate"], "2026-09-30")
        self.assertAlmostEqual(snap["navChange6qPct"], -18.29, places=2)
        self.assertAlmostEqual(snap["actualPriceToNav"], 1.27 / 5.36)

    def test_falls_back_to_computed_without_history(self):
        analysis = {"summary": {"net_assets": 2_400_000_000}}
        snap = value_map_snapshot_from_analysis(self.ROW, analysis,
                                                {"price": 1.27, "sharesOutstanding": 465_000_000})
        self.assertAlmostEqual(snap["latestNavPerShare"], 2_400_000_000 / 465_000_000)
        self.assertEqual(snap["navPerShareSource"], "computed")
        self.assertIsNone(snap["navChange6qPct"])


if __name__ == "__main__":
    unittest.main()
