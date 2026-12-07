"""NAV-per-share history for the fund detail page and the BDC Value Map.

Two sources, chosen by fund type:

* BDCs (listed and non-traded) tag NAV per share in every 10-Q/10-K as
  us-gaap:NetAssetValuePerShare, which SEC's companyfacts API serves for all
  periods in one request. Quarterly; changes only when a filing lands, so it
  is stored with the cached analysis.
* Interval funds file NPORT-P, which has net assets but no NAV per share or
  share count. Their tickers are share classes that publish a daily NAV,
  available from Nasdaq's fund history. Daily; fetched fresh when stale.

Both return the same shape (see _summarize).
"""

from datetime import date, datetime, timedelta, timezone
from typing import Optional

import httpx

from api.bdc_value_map import DATA_UA as SEC_HEADERS

NAV_HISTORY_VERSION = 1
QUARTERS = 6
DAILY_STALE_AFTER = timedelta(hours=20)
# 10-Qs are due 40-45 days after quarter-end and 10-Ks 60-90, so a periodic
# filer's latest reported NAV is never much more than ~150 days old.
SEC_MAX_AGE_DAYS = 200

NASDAQ_HEADERS = {
    "User-Agent": "Mozilla/5.0 CreditPulse Analyzer",
    "Accept": "application/json",
    "Origin": "https://www.nasdaq.com",
    "Referer": "https://www.nasdaq.com/",
}
REPORT_FORMS = {"10-Q", "10-K", "10-Q/A", "10-K/A"}


def quarter_label(d: str) -> str:
    y, m = int(d[:4]), int(d[5:7])
    return f"Q{(m - 1) // 3 + 1}'{str(y)[2:]}"


def _pct(new: Optional[float], old: Optional[float]) -> Optional[float]:
    if new is None or not old:
        return None
    return round((new / old - 1) * 100, 4)  # display rounds; avoid double rounding


def _summarize(quarter_end: list, daily: Optional[list], source: str, frequency: str,
               share_class: Optional[str] = None) -> Optional[dict]:
    """quarter_end / daily: [{"date": "YYYY-MM-DD", "nav": float}], oldest first."""
    if not quarter_end:
        return None
    for i, q in enumerate(quarter_end):
        q["label"] = quarter_label(q["date"])
        q["changePct"] = _pct(q["nav"], quarter_end[i - 1]["nav"]) if i else None

    latest = (daily or quarter_end)[-1]
    declines = 0
    for i in range(len(quarter_end) - 1, 0, -1):
        if quarter_end[i]["nav"] < quarter_end[i - 1]["nav"]:
            declines += 1
        else:
            break
    return {
        "version": NAV_HISTORY_VERSION,
        "source": source,
        "frequency": frequency,
        "shareClass": share_class,
        "fetchedAt": datetime.now(timezone.utc).isoformat(),
        "quarterEnd": quarter_end,
        "daily": daily,
        "latest": {"date": latest["date"], "nav": latest["nav"]},
        "latestQuarterEnd": quarter_end[-1],
        # Latest vs the last completed quarter-end (daily) or vs the prior quarter (quarterly).
        "changeRecentPct": (_pct(latest["nav"], quarter_end[-1]["nav"]) if daily
                            else quarter_end[-1]["changePct"]),
        "changeWindowPct": _pct(latest["nav"], quarter_end[0]["nav"]),
        "changeQuartersPct": _pct(quarter_end[-1]["nav"], quarter_end[0]["nav"]),
        "consecutiveQuarterlyDeclines": declines,
    }


def sec_quarter_ends(companyfacts: dict, n: int = QUARTERS) -> list:
    """Last n NetAssetValuePerShare points from 10-Q/10-K, one per period end
    (the most recently filed value wins, so restatements apply)."""
    rows = (((companyfacts or {}).get("facts") or {}).get("us-gaap") or {}) \
        .get("NetAssetValuePerShare", {}).get("units", {}).get("USD/shares", [])
    by_end = {}
    for r in rows:
        if r.get("form") not in REPORT_FORMS or r.get("val") is None or not r.get("end"):
            continue
        if r["end"] not in by_end or (r.get("filed") or "") > (by_end[r["end"]].get("filed") or ""):
            by_end[r["end"]] = r
    return [{"date": e, "nav": float(by_end[e]["val"])} for e in sorted(by_end)][-n:]


def is_current(quarter_end: list, today: Optional[date] = None, max_age_days: int = SEC_MAX_AGE_DAYS) -> bool:
    """At least two points and the latest within max_age_days. Multi-class
    non-traded BDCs (e.g. BCRED) tag NAV/share per share class, which
    companyfacts omits, leaving only a few years-old undimensioned values."""
    if len(quarter_end) < 2:
        return False
    today = today or date.today()
    return (today - date.fromisoformat(quarter_end[-1]["date"])).days <= max_age_days


async def sec_nav_history(client: httpx.AsyncClient, cik: str) -> Optional[dict]:
    r = await client.get(
        f"https://data.sec.gov/api/xbrl/companyfacts/CIK{str(cik).zfill(10)}.json",
        headers=SEC_HEADERS, timeout=30,
    )
    r.raise_for_status()
    quarter_end = sec_quarter_ends(r.json())
    if not is_current(quarter_end):
        return None
    return _summarize(quarter_end, None, "sec", "quarterly")


def daily_quarter_ends(daily: list, n: int = QUARTERS) -> list:
    """Last NAV on or before each of the last n calendar quarter-ends."""
    if not daily:
        return []
    last = date.fromisoformat(daily[-1]["date"])
    ends, y, q = [], last.year, (last.month - 1) // 3  # q = most recent completed quarter
    while len(ends) < n:
        if q == 0:
            y, q = y - 1, 4
        ends.append(date(y, q * 3, 31 if q in (1, 4) else 30))
        q -= 1
    out = []
    for end in reversed(ends):
        prior = [p for p in daily if p["date"] <= end.isoformat()]
        if prior:
            out.append({"date": end.isoformat(), "nav": prior[-1]["nav"]})
    return out


async def nasdaq_nav_history(client: httpx.AsyncClient, ticker: str) -> Optional[dict]:
    start = (date.today() - timedelta(days=560)).isoformat()
    r = await client.get(
        f"https://api.nasdaq.com/api/quote/{ticker}/historical",
        params={"assetclass": "mutualfunds", "fromdate": start,
                "todate": date.today().isoformat(), "limit": "9999"},
        headers=NASDAQ_HEADERS, timeout=20,
    )
    r.raise_for_status()
    rows = (((r.json().get("data") or {}).get("tradesTable") or {}).get("rows")) or []
    daily = []
    for row in rows:
        try:
            d = datetime.strptime(row["date"], "%m/%d/%Y").date().isoformat()
            daily.append({"date": d, "nav": float(str(row["close"]).replace("$", "").replace(",", ""))})
        except (KeyError, ValueError, TypeError):
            continue
    daily.sort(key=lambda p: p["date"])
    quarter_end = daily_quarter_ends(daily)
    if quarter_end:  # keep the daily line to the quarter-end window
        daily = [p for p in daily if p["date"] >= quarter_end[0]["date"]]
    share_class = None
    try:
        info = await client.get(f"https://api.nasdaq.com/api/quote/{ticker}/info",
                                params={"assetclass": "mutualfunds"}, headers=NASDAQ_HEADERS, timeout=15)
        share_class = ((info.json().get("data") or {}).get("companyName")) or None
    except Exception:
        pass
    return _summarize(quarter_end, daily, "nasdaq", "daily", share_class)


async def get_nav_history(client: httpx.AsyncClient, ticker: str, cik: str, fund_type: str) -> Optional[dict]:
    """Best-effort: never raises; None when no source has data."""
    # BDCs: reported NAV/share from SEC first. Interval funds, and BDCs whose
    # SEC series is missing or out of date (multi-class non-traded BDCs):
    # the share class's daily NAV from Nasdaq, when the ticker is listed there.
    # A ticker that is all digits was looked up by CIK and has no share class.
    sources = ([] if fund_type == "interval_fund" else [lambda: sec_nav_history(client, cik)])
    if not ticker.isdigit():
        sources.append(lambda: nasdaq_nav_history(client, ticker))
    for source in sources:
        try:
            nav = await source()
        except Exception as exc:
            print(f"nav_history source failed for {ticker}: {type(exc).__name__}: {exc}")
            continue
        if nav:
            return nav
    return None


def is_stale(nav: Optional[dict]) -> bool:
    """Missing, an older shape, or a daily series fetched over DAILY_STALE_AFTER ago."""
    if not nav or nav.get("version") != NAV_HISTORY_VERSION:
        return True
    if nav.get("frequency") != "daily":
        return False
    try:
        fetched = datetime.fromisoformat(nav["fetchedAt"])
    except (KeyError, TypeError, ValueError):
        return True
    return datetime.now(timezone.utc) - fetched > DAILY_STALE_AFTER
