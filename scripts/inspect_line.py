"""Print what the TaM real-time feeds say about one line, for debugging.

    python scripts/inspect_line.py 2

For each trip of the line: its stops in the feed, with their times and
whether they are skipped, next to the stops of the timetable; then the
alerts of the line.
"""

from __future__ import annotations

import argparse
from datetime import UTC, datetime
from pathlib import Path
import urllib.request

from google.transit import gtfs_realtime_pb2
from live_board import load_pure_modules

const, gtfs_static, _departures, _fleet = load_pure_modules()
_STU = gtfs_realtime_pb2.TripUpdate.StopTimeUpdate
_TRIP = gtfs_realtime_pb2.TripDescriptor


def _feed(url: str) -> gtfs_realtime_pb2.FeedMessage:
    feed = gtfs_realtime_pb2.FeedMessage()
    with urllib.request.urlopen(url, timeout=30) as response:
        feed.ParseFromString(response.read())
    return feed


def _time(value: int) -> str:
    return (
        datetime.fromtimestamp(value, UTC).astimezone().strftime("%H:%M:%S")
        if value
        else "-"
    )


def _text(translated: gtfs_realtime_pb2.TranslatedString) -> str:
    return " / ".join(translation.text for translation in translated.translation)


def _print_board(static, route_ids: set[str], stop_name: str) -> None:
    """Print the departures at a stop, without and with the added runs."""
    with urllib.request.urlopen(const.DEFAULT_TRIP_UPDATES_URL, timeout=30) as resp:
        payload = resp.read()
    snapshot = _departures.parse_trip_updates(payload, set(static.routes))
    added = {trip.trip_id for trip in snapshot.trips if trip.added}
    now = datetime.now(static.timezone)
    for route_id in route_ids:
        for direction_id in (0, 1):
            stops = static.line_stops.get((route_id, direction_id), [])
            stop_id = next(
                (stop for stop in stops if static.stop_names.get(stop) == stop_name),
                None,
            )
            if stop_id is None:
                continue
            key = (stop_id, route_id, direction_id)
            label = static.direction_label(route_id, direction_id)
            for include_added in (False, True):
                print(
                    f"\n=== Board {stop_name} towards {label} at {now:%H:%M:%S},"
                    f" added runs {'shown' if include_added else 'hidden'}"
                )
                for dep in _departures.compute_departures(
                    static, snapshot, key, now, 10, include_added
                ):
                    minutes = int((dep.time - now).total_seconds() // 60)
                    print(
                        f"  {dep.time:%H:%M:%S} {minutes:>3} min {dep.headsign:<24}"
                        f" {dep.source.value:<9}"
                        f" {'ADDED' if dep.trip_id in added else 'regular':<7}"
                        f" {'CUT SHORT' if dep.cut_short else ''} {dep.trip_id}"
                    )


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("line", help="short name of the line, e.g. 2")
    parser.add_argument("--gtfs", type=Path, default=Path("/tmp/tam_gtfs.zip"))
    parser.add_argument("--stop", help="also print the board of this stop name")
    args = parser.parse_args()
    if not args.gtfs.exists():
        urllib.request.urlretrieve(const.DEFAULT_GTFS_URL, args.gtfs)
    static = gtfs_static.parse_static(args.gtfs)
    route_ids = {
        r.route_id for r in static.routes.values() if r.short_name == args.line
    }
    name = static.stop_names

    feed = _feed(const.DEFAULT_TRIP_UPDATES_URL)
    print(f"TripUpdate feed at {_time(feed.header.timestamp)}, routes {route_ids}")
    for entity in feed.entity:
        if not entity.HasField("trip_update"):
            continue
        update = entity.trip_update
        trip = update.trip
        if trip.route_id not in route_ids:
            continue
        known = static.trips.get(trip.trip_id)
        print(
            f"\n=== {trip.trip_id} dir={trip.direction_id}"
            f" {_TRIP.ScheduleRelationship.Name(trip.schedule_relationship)}"
            f" vehicle={update.vehicle.id or '-'}"
            f" timetable_headsign={known.headsign if known else '(unknown trip)'}"
            f" timetable_end={name.get(static.trip_ends.get(trip.trip_id, ''), '?')}"
        )
        for stu in update.stop_time_update:
            event = stu.departure if stu.departure.time else stu.arrival
            stop = name.get(stu.stop_id, "?")
            print(
                f"  {stu.stop_id:>6} {stop:<28}"
                f" {_STU.ScheduleRelationship.Name(stu.schedule_relationship):<9}"
                f" arr={_time(stu.arrival.time)} dep={_time(stu.departure.time)}"
                f" delay={event.delay if event.HasField('delay') else '-'}"
            )

    if args.stop:
        _print_board(static, route_ids, args.stop)

    alerts = _feed(const.DEFAULT_ALERTS_URL)
    print("\n=== Alerts of the line")
    for entity in alerts.entity:
        alert = entity.alert
        routes = {informed.route_id for informed in alert.informed_entity}
        if routes & route_ids or not any(routes):
            stops = [
                name.get(informed.stop_id, informed.stop_id)
                for informed in alert.informed_entity
                if informed.stop_id
            ]
            print(
                f"- {entity.id}: {_text(alert.header_text)}"
                f" | {_text(alert.description_text)[:300]} | stops={stops}"
            )


if __name__ == "__main__":
    main()
