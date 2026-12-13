"""Fail when the served model snapshot is invalid or past its forecast window.

Exit codes:

- ``0`` — snapshot valid and still fresh.
- ``1`` — snapshot valid but stale (last target date + grace has passed).
- ``2`` — snapshot missing or invalid.

The staleness rule mirrors ``ForecastService``: compare today in ``Asia/Jakarta``
against the latest target date plus ``--grace-days``.
"""

from __future__ import annotations

import argparse
import sys
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from app.data.model_store import SNAPSHOT_PATH, ModelSnapshot, ModelSnapshotError, load_snapshot

JAKARTA = ZoneInfo("Asia/Jakarta")


def last_target(snapshot: ModelSnapshot) -> date:
    return max(
        prediction.target_date for station in snapshot.stations.values() for prediction in station.predictions
    )


def is_stale(snapshot: ModelSnapshot, today: date, grace_days: int = 0) -> bool:
    return today > last_target(snapshot) + timedelta(days=max(0, grace_days))


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Periksa kesegaran snapshot model.")
    parser.add_argument("--snapshot", type=Path, default=SNAPSHOT_PATH)
    parser.add_argument("--today", default=None, help="YYYY-MM-DD; default hari ini di Asia/Jakarta")
    parser.add_argument("--grace-days", type=int, default=0)
    args = parser.parse_args(argv)

    if args.today:
        try:
            today = date.fromisoformat(args.today)
        except ValueError:
            print(f"error: --today bukan tanggal YYYY-MM-DD: {args.today!r}", file=sys.stderr)
            return 2
    else:
        today = datetime.now(JAKARTA).date()

    try:
        snapshot = load_snapshot(args.snapshot)
    except (ModelSnapshotError, OSError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2

    target = last_target(snapshot)
    stale = is_stale(snapshot, today, args.grace_days)
    print(f"snapshot:    {args.snapshot}")
    print(f"model:       {snapshot.model} ({snapshot.family})")
    print(f"origin:      {snapshot.origin_date}")
    print(f"generatedAt: {snapshot.generated_at.isoformat()}")
    print(f"fingerprint: {snapshot.fingerprint}")
    print(f"stations:    {len(snapshot.stations)}")
    print(f"lastTarget:  {target}")
    print(f"today:       {today}")
    print(f"stale:       {str(stale).lower()}")
    return 1 if stale else 0


if __name__ == "__main__":
    raise SystemExit(main())
