"""Keep cached fund analyses current (run by .github/workflows/bdc-refresh.yml).

Interval funds and other non-universe tickers are analysed on demand and
cached in Supabase ``analysis_cache`` for 30 days, so a new quarter's filing
would otherwise not appear until a fund's cache entry happened to expire.

For every ticker already in the cache plus every pinned fund in
``INTERVAL_TICKER_CIK``, this checks SEC for the newest NPORT-P (interval
funds) or 10-Q/10-K (BDCs) and recomputes the analysis when that period is
newer than the cached ``latest_period`` (or the entry predates that field,
or --force). Tickers covered by the BDC Value Map refresh are skipped.

Exit status is non-zero when any ticker fails.

    python scripts/rewarm_analysis_cache.py [--force] [--tickers CCLFX,PFLEX] [--dry-run]
"""

import argparse
import asyncio
import os
import sys
import time
import traceback
from pathlib import Path
from typing import Optional

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import httpx  # noqa: E402

from api import analyze as analyzer  # noqa: E402
from api.bdc_universe import active_bdc_universe  # noqa: E402
from scripts.refresh_bdc_value_map import normalize_supabase_url  # noqa: E402

PER_TICKER_TIMEOUT_S = 900


def latest_sec_period(submissions: Optional[dict]) -> Optional[str]:
    """Newest report period the analyser would use for this filer."""
    subs = submissions or {}
    if analyzer.detect_fund_type(subs) == "interval_fund":
        filings = analyzer.get_recent_nport_filings(subs, n=1)
    else:
        filings = analyzer.get_recent_bdc_filings(subs, n=1)
    return filings[-1]["period"] if filings and filings[-1].get("period") else None


def needs_rewarm(cached: Optional[dict], sec_period: Optional[str], force: bool) -> bool:
    if force or not cached:
        return True
    stored = cached.get("latest_period")
    if not stored:
        return True  # cached before latest_period existed: recompute once
    return bool(sec_period and sec_period > stored)


async def list_cached(client, url: str, key: str) -> dict:
    """ticker -> {cik, latest_period} for every analysis_cache row (paged)."""
    out, offset, page = {}, 0, 1000
    while True:
        r = await client.get(
            f"{url}/rest/v1/analysis_cache",
            params={
                "select": "ticker,cik:result_json->>cik,latest_period:result_json->>latest_period",
                "order": "ticker", "limit": str(page), "offset": str(offset),
            },
            headers={"apikey": key, "Authorization": f"Bearer {key}"},
            timeout=30,
        )
        r.raise_for_status()
        rows = r.json()
        for row in rows:
            if row.get("ticker"):
                out[row["ticker"].upper()] = row
        if len(rows) < page:
            return out
        offset += page


def write_summary(results: list, failures: list):
    lines = [
        "## Fund analysis cache re-warm", "",
        f"Recomputed: **{sum(1 for r in results if r['mode'] == 'recomputed')}** · "
        f"current: **{sum(1 for r in results if r['mode'] == 'current')}** · "
        f"retired: **{sum(1 for r in results if r['mode'].startswith('retired'))}** · "
        f"failures: **{len(failures)}**", "",
        "| Ticker | Type | Mode | Latest filing | Score | Seconds |",
        "|---|---|---|---|---|---|",
    ]
    for r in sorted(results, key=lambda r: (r["mode"] != "recomputed", r["ticker"])):
        lines.append(f"| {r['ticker']} | {r.get('type') or ''} | {r['mode']} | {r.get('period') or ''} | "
                     f"{r.get('score') if r.get('score') is not None else ''} | {r.get('seconds', '')} |")
    for f in failures:
        lines.append(f"| {f['ticker']} | | **FAILED** | | | {f['error'][:200]} |")
    text = "\n".join(lines) + "\n"
    print(text)
    path = os.environ.get("GITHUB_STEP_SUMMARY")
    if path:
        with open(path, "a") as fh:
            fh.write(text)


async def main(args) -> int:
    url = normalize_supabase_url(analyzer.SUPABASE_URL)
    key = analyzer.SUPABASE_KEY.strip()
    if not (url and key):
        print("SUPABASE_URL and SUPABASE_KEY must be set (repository secrets).")
        return 2
    analyzer.SUPABASE_URL, analyzer.SUPABASE_KEY = url, key

    bdc_tickers = {u["ticker"] for u in active_bdc_universe()}
    results, failures = [], []
    async with httpx.AsyncClient(follow_redirects=True) as client:
        cached = await list_cached(client, url, key)
        selected = {t.strip().upper() for t in (args.tickers or "").split(",") if t.strip()}
        tickers = selected or (set(cached) | set(analyzer.INTERVAL_TICKER_CIK))
        tickers = sorted(t for t in tickers if t not in bdc_tickers)
        print(f"Checking {len(tickers)} cached/pinned funds (BDC universe handled separately).")

        for ticker in tickers:
            row = cached.get(ticker)
            try:
                # A pinned CIK wins over the cached one, which may predate the pin.
                cik = (analyzer.INTERVAL_TICKER_CIK.get(ticker) or (row or {}).get("cik")
                       or await analyzer.lookup_cik(client, ticker))
                if not cik:
                    raise RuntimeError("CIK not found on SEC EDGAR")
                subs = await analyzer.get_submissions(client, cik)
                fund_type = analyzer.detect_fund_type(subs or {})
                period = latest_sec_period(subs)
                if not needs_rewarm(row, period, args.force):
                    results.append({"ticker": ticker, "type": fund_type, "mode": "current", "period": period})
                    continue
                print(f"- {ticker}: recompute (SEC latest {period}, cached {(row or {}).get('latest_period')})")
                if args.dry_run:
                    results.append({"ticker": ticker, "type": fund_type, "mode": "recompute (dry run)", "period": period})
                    continue
                started = time.monotonic()
                result = await asyncio.wait_for(
                    analyzer.analyze(ticker=ticker, refresh=True), timeout=PER_TICKER_TIMEOUT_S
                )
                results.append({
                    "ticker": ticker, "type": fund_type, "mode": "recomputed",
                    "period": result.get("latest_period") or period,
                    "score": (result.get("credit_score") or {}).get("overallScore"),
                    "seconds": round(time.monotonic() - started),
                })
            except Exception as exc:
                if getattr(exc, "status_code", None) == 404:
                    # Renamed, merged or deregistered tickers (e.g. ORCC -> OBDC)
                    # linger in the cache; nothing to refresh, not a failure.
                    print(f"  - {ticker}: no longer on SEC EDGAR; skipped")
                    results.append({"ticker": ticker, "mode": "retired (not on EDGAR)"})
                    continue
                detail = getattr(exc, "detail", None) or str(exc)
                error = f"{type(exc).__name__}: {detail}"
                print(f"  ! {ticker}: {error}")
                traceback.print_exc()
                failures.append({"ticker": ticker, "error": error})

    write_summary(results, failures)
    return 1 if failures else 0


def parse_args(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--force", action="store_true", help="Recompute every selected fund")
    p.add_argument("--tickers", default="", help="Comma-separated subset, e.g. CCLFX,PFLEX")
    p.add_argument("--dry-run", action="store_true", help="Report what would be recomputed; write nothing")
    return p.parse_args(argv)


if __name__ == "__main__":
    sys.exit(asyncio.run(main(parse_args())))
