"""Real-time parsing and departure computation.

The TaM GTFS-RT feed has a few quirks this module deals with:

* the static GTFS contains each trip twice (``1583583687`` and
  ``U_1583583687-7``); only the prefixed copy is active and it is the one
  referenced by the real-time feed;
* trips that have not left their terminus only carry their first stop, so
  passages further down the line must be estimated from the schedule plus the
  delay announced at the terminus;
* stops are sometimes listed twice, once with times and once as ``SKIPPED``
  without times;
* a few extra runs are unknown to the static GTFS (``U_7-1-T128-1-150301-7``);
* during disruptions the operator publishes replacement runs flagged
  ``ADDED`` next to the regular trips, which it does not cancel. The official
  M'Ticket app ignores them, so they are left out unless asked for.

This module has no Home Assistant dependency.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass, field, replace
from datetime import date, datetime, timedelta
from enum import StrEnum

from google.transit import gtfs_realtime_pb2

from .gtfs_static import StaticData, StopKey

# Passages closer than this at the same stop are considered duplicates.
DUPLICATE_WINDOW = timedelta(seconds=60)
# Real-time data is only matched against scheduled passages around "now", as
# the same GTFS trip id runs every day of its service.
REALTIME_MATCH_WINDOW = timedelta(hours=3)
# Larger terminus delays are considered inconsistent and ignored.
MAX_TERMINUS_DELAY = timedelta(hours=1)
# How many trips back the tram of a trip is looked for along its block.
MAX_BLOCK_LOOKBACK = 2

_StopTimeUpdate = gtfs_realtime_pb2.TripUpdate.StopTimeUpdate
_TripDescriptor = gtfs_realtime_pb2.TripDescriptor


class DepartureSource(StrEnum):
    """Where a departure time comes from."""

    REALTIME = "realtime"
    """Time announced by the real-time feed for this stop."""
    ESTIMATED = "estimated"
    """Scheduled time shifted by the delay announced at the terminus."""
    SCHEDULED = "scheduled"
    """Theoretical time, no real-time information available."""


_SOURCE_RANK = {
    DepartureSource.REALTIME: 0,
    DepartureSource.ESTIMATED: 1,
    DepartureSource.SCHEDULED: 2,
}


@dataclass(frozen=True, slots=True)
class Departure:
    """A tram passage at a stop."""

    time: datetime
    route_id: str
    headsign: str
    source: DepartureSource
    delay: int | None
    """Delay in seconds, when known."""
    trip_id: str
    cut_short: bool = False
    """The trip ends before its usual terminus, at the stop given as headsign."""
    vehicle_id: str | None = None
    """Fleet number of the tram, when known."""
    vehicle_confirmed: bool = False
    """True when the feeds name the tram of this trip, False when it is the
    tram of an earlier trip of the same block, expected to run this one."""


@dataclass(slots=True)
class RealtimeTrip:
    """A trip of the real-time feed."""

    trip_id: str
    route_id: str
    direction_id: int | None
    times: dict[str, tuple[int, int | None]] = field(default_factory=dict)
    """stop_id -> (POSIX timestamp, delay in seconds)"""
    skipped: set[str] = field(default_factory=set)
    last_stop_id: str | None = None
    vehicle_id: str | None = None
    """Fleet number of the tram running the trip, when assigned."""
    added: bool = False
    """Run flagged ADDED by the operator, outside the published timetable."""


@dataclass(slots=True)
class RealtimeSnapshot:
    """Parsed content of a TripUpdate feed."""

    timestamp: int = 0
    trips: list[RealtimeTrip] = field(default_factory=list)
    canceled: set[str] = field(default_factory=set)


def parse_trip_updates(
    payload: bytes, route_ids: set[str] | None = None
) -> RealtimeSnapshot:
    """Parse a GTFS-RT TripUpdate feed, optionally keeping only some routes."""
    feed = gtfs_realtime_pb2.FeedMessage()
    feed.ParseFromString(payload)
    snapshot = RealtimeSnapshot(timestamp=feed.header.timestamp)
    for entity in feed.entity:
        if not entity.HasField("trip_update"):
            continue
        update = entity.trip_update
        descriptor = update.trip
        if route_ids is not None and descriptor.route_id not in route_ids:
            continue
        trip_id = descriptor.trip_id
        if descriptor.schedule_relationship == _TripDescriptor.CANCELED:
            snapshot.canceled.add(trip_id)
            continue
        trip = RealtimeTrip(
            trip_id=trip_id,
            route_id=descriptor.route_id,
            direction_id=(
                descriptor.direction_id if descriptor.HasField("direction_id") else None
            ),
            vehicle_id=update.vehicle.id or None,
            added=descriptor.schedule_relationship == _TripDescriptor.ADDED,
        )
        last_time = 0
        for stu in update.stop_time_update:
            if stu.schedule_relationship == _StopTimeUpdate.SKIPPED:
                trip.skipped.add(stu.stop_id)
                continue
            if stu.schedule_relationship == _StopTimeUpdate.NO_DATA:
                continue
            event = stu.departure if stu.departure.time else stu.arrival
            if not event.time or stu.stop_id in trip.times:
                continue
            delay = event.delay if event.HasField("delay") else None
            trip.times[stu.stop_id] = (event.time, delay)
            if event.time >= last_time:
                last_time = event.time
                trip.last_stop_id = stu.stop_id
        # A stop listed both with times and as skipped is actually served.
        trip.skipped -= trip.times.keys()
        if trip.times or trip.skipped:
            snapshot.trips.append(trip)
    return snapshot


def _regular_trips_canceled(
    static: StaticData, realtime: RealtimeSnapshot, route_id: str
) -> bool:
    """Return whether trips of the line's timetable are canceled.

    Canceled added runs do not count: they are not part of the timetable.
    """
    for trip_id in realtime.canceled:
        trip = static.trips.get(trip_id)
        if trip is not None and trip.route_id == route_id:
            return True
    return False


def compute_departures(
    static: StaticData,
    realtime: RealtimeSnapshot,
    key: StopKey,
    now: datetime,
    limit: int = 10,
    include_added: bool = False,
    vehicles: Mapping[str, str] | None = None,
) -> list[Departure]:
    """Merge real-time and scheduled data into upcoming departures at a stop.

    All the platforms of the stop are considered, the trams of the line
    direction departing from any of them: works may move them to another one.

    Runs flagged ADDED are skipped unless ``include_added`` is set, or some
    regular trips of the line are canceled. During some disruptions the
    operator publishes replacement runs next to the regular trips it keeps
    announcing, and the official app does not show them. When it cancels
    regular trips instead, as when a line is cut in two, the added runs are
    the trams that run, and the official app shows them.

    ``vehicles`` maps trip ids to the fleet number of the tram running them.
    A trip without one is given the tram of the trip run before it in its
    block, as expected rather than confirmed.
    """
    stop_id, route_id, direction_id = key
    platforms = static.stop_platforms(stop_id)
    now_ts = now.timestamp()
    default_headsign = static.direction_label(route_id, direction_id)
    candidates: list[Departure] = []
    # Trips of this line direction present in the real-time feed. The value is
    # the (stop_id, timestamp, delay) announced at the terminus for trips that
    # have not started yet, None for running trips.
    realtime_trips: dict[str, tuple[str, int, int | None] | None] = {}

    show_added = include_added or _regular_trips_canceled(static, realtime, route_id)
    for trip in realtime.trips:
        if trip.added and not show_added:
            continue
        static_trip = static.trips.get(trip.trip_id)
        trip_direction = trip.direction_id
        if trip_direction is None and static_trip is not None:
            trip_direction = static_trip.direction_id
        if trip.route_id != route_id or trip_direction != direction_id:
            continue

        realtime_trips[trip.trip_id] = _terminus_update(static, trip, platforms, now_ts)
        # A trip arrives at its last stop, it does not depart from it.
        end = static.trip_ends.get(trip.trip_id)
        # During works or a demonstration, the operator keeps the trips of the
        # timetable but skips their end: the tram turns back at the last stop
        # it serves, which its destination sign then shows.
        cut_short = (
            end is not None
            and end in trip.skipped
            and trip.last_stop_id is not None
            and trip.last_stop_id != end
        )
        if cut_short:
            end = trip.last_stop_id
        if end is None and len(trip.times) > 1:
            end = trip.last_stop_id
        for platform in platforms:
            if platform not in trip.times or platform == end:
                continue
            timestamp, announced_delay = trip.times[platform]
            if timestamp < now_ts:
                continue
            if cut_short and trip.last_stop_id:
                headsign = static.stop_names.get(trip.last_stop_id, default_headsign)
            elif static_trip is not None and static_trip.headsign:
                headsign = static_trip.headsign
            elif trip.last_stop_id and trip.last_stop_id not in platforms:
                headsign = static.stop_names.get(trip.last_stop_id, default_headsign)
            else:
                headsign = default_headsign
            candidates.append(
                Departure(
                    time=datetime.fromtimestamp(timestamp, static.timezone),
                    route_id=route_id,
                    headsign=headsign,
                    source=DepartureSource.REALTIME,
                    delay=announced_delay,
                    trip_id=trip.trip_id,
                    cut_short=cut_short,
                )
            )

    passages = [
        scheduled
        for platform in platforms
        for scheduled in static.scheduled.get((platform, route_id, direction_id), ())
    ]
    today = now.astimezone(static.timezone).date()
    for day in (today - timedelta(days=1), today, today + timedelta(days=1)):
        services = static.services_on(day)
        if not services:
            continue
        day_start = static.service_day_start(day)
        for scheduled in passages:
            if scheduled.service_id not in services:
                continue
            # GTFS times are read on the wall clock of the service day. On the
            # night of a daylight saving change, that time is turned into an
            # instant before any comparison: two datetimes of the same zone
            # compare and subtract by wall clock, ignoring the change.
            when_ts = (day_start + timedelta(seconds=scheduled.departure)).timestamp()
            source = DepartureSource.SCHEDULED
            delay: int | None = None
            if abs(when_ts - now_ts) <= REALTIME_MATCH_WINDOW.total_seconds():
                if scheduled.trip_id in realtime.canceled:
                    continue
                if scheduled.trip_id in realtime_trips:
                    terminus = realtime_trips[scheduled.trip_id]
                    if terminus is None:
                        # Running trip: either listed above or not stopping here.
                        continue
                    delay = _terminus_delay(static, scheduled.trip_id, terminus, day)
                    if delay is not None:
                        when_ts += delay
                        source = DepartureSource.ESTIMATED
            if when_ts < now_ts:
                continue
            candidates.append(
                Departure(
                    # Back from the instant: a time skipped in spring is shown
                    # in summer time, the repeated hour of autumn told apart.
                    time=datetime.fromtimestamp(when_ts, static.timezone),
                    route_id=route_id,
                    headsign=scheduled.headsign or default_headsign,
                    source=source,
                    delay=delay,
                    trip_id=scheduled.trip_id,
                )
            )

    candidates.sort(key=lambda dep: (dep.time.timestamp(), _SOURCE_RANK[dep.source]))
    departures: list[Departure] = []
    if vehicles:
        candidates = [_with_vehicle(static, dep, vehicles) for dep in candidates]
    for candidate in candidates:
        if (
            departures
            and candidate.time.timestamp() - departures[-1].time.timestamp()
            < DUPLICATE_WINDOW.total_seconds()
        ):
            if _SOURCE_RANK[candidate.source] < _SOURCE_RANK[departures[-1].source]:
                departures[-1] = candidate
            continue
        departures.append(candidate)
    return departures[:limit]


def _with_vehicle(
    static: StaticData, departure: Departure, vehicles: Mapping[str, str]
) -> Departure:
    """Name the tram of a departure, confirmed or expected from its block."""
    if (vehicle_id := vehicles.get(departure.trip_id)) is not None:
        return replace(departure, vehicle_id=vehicle_id, vehicle_confirmed=True)
    trip_id: str | None = departure.trip_id
    for _ in range(MAX_BLOCK_LOOKBACK):
        if (trip_id := static.previous_trips.get(trip_id or "")) is None:
            break
        if (vehicle_id := vehicles.get(trip_id)) is not None:
            return replace(departure, vehicle_id=vehicle_id)
    return departure


def _terminus_update(
    static: StaticData,
    trip: RealtimeTrip,
    platforms: tuple[str, ...],
    now_ts: float,
) -> tuple[str, int, int | None] | None:
    """Return the terminus update of a trip that has not started yet."""
    if (
        len(trip.times) != 1
        or not trip.times.keys().isdisjoint(platforms)
        or not trip.skipped.isdisjoint(platforms)
    ):
        return None
    ((first_stop, (timestamp, delay)),) = trip.times.items()
    if timestamp < now_ts - 60:
        return None
    start = static.trip_starts.get(trip.trip_id)
    if start is not None and start[0] != first_stop:
        return None
    return first_stop, timestamp, delay


def _terminus_delay(
    static: StaticData,
    trip_id: str,
    terminus: tuple[str, int, int | None],
    day: date,
) -> int | None:
    """Return the delay of a trip at its terminus, in seconds."""
    _stop_id, timestamp, delay = terminus
    if delay is None and (start := static.trip_starts.get(trip_id)) is not None:
        scheduled = static.service_day_start(day) + timedelta(seconds=start[1])
        delay = int(timestamp - scheduled.timestamp())
    if delay is None or abs(delay) > MAX_TERMINUS_DELAY.total_seconds():
        return None
    return delay


def service_day_bounds(
    static: StaticData, key: StopKey, day: date
) -> tuple[datetime, datetime] | None:
    """Return the first and last scheduled departures of a service day at a stop.

    A departure after midnight belongs to the service day of the evening
    before, as written in the GTFS (24:30). None when nothing runs that day.
    """
    stop_id, route_id, direction_id = key
    services = static.services_on(day)
    if not services:
        return None
    day_start = static.service_day_start(day)
    times = [
        (day_start + timedelta(seconds=scheduled.departure)).timestamp()
        for platform in static.stop_platforms(stop_id)
        for scheduled in static.scheduled.get((platform, route_id, direction_id), ())
        if scheduled.service_id in services
    ]
    if not times:
        return None
    return (
        datetime.fromtimestamp(min(times), static.timezone),
        datetime.fromtimestamp(max(times), static.timezone),
    )


def current_service_day(static: StaticData, key: StopKey, now: datetime) -> date:
    """Return the service day running at a stop: the day before until its last tram."""
    today = now.astimezone(static.timezone).date()
    yesterday = today - timedelta(days=1)
    bounds = service_day_bounds(static, key, yesterday)
    if bounds is not None and bounds[1].timestamp() >= now.timestamp():
        return yesterday
    return today
