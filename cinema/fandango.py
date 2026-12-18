"""Fandango upstream client: cached theatre/seat-map fetches and showtime normalization."""

import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from functools import wraps
from urllib.parse import urlsplit

import requests
from cachetools import TLRUCache, cached

from .location import HTTP_SESSION, filter_theatres_within_radius

FANDANGO_USER_AGENT = "Mozilla/5.0 Seatwise/0.1"
FANDANGO_ORIGIN = "https://www.fandango.com"
# Fandango payloads are untyped JSON, so a missing or reshaped field surfaces as one of these.
UPSTREAM_ERRORS = (requests.RequestException, KeyError, AttributeError, TypeError)


CACHE_SECONDS = 300
# Long enough for callers already waiting on a failed fetch to share its error.
FAILURE_CACHE_SECONDS = 2


class UpstreamFailure:
    def __init__(self, error):
        self.error = error


def upstream_cache(maxsize, ttl=CACHE_SECONDS):
    """Cache upstream payloads for a short time; concurrent calls for one key share a fetch.

    A failed fetch is shared too, so callers queued behind it fail together instead of each
    retrying in turn. Refresh invalidates only the requested key.
    """
    condition = threading.Condition()
    cache = TLRUCache(
        maxsize=maxsize,
        ttu=lambda _key, value, now: (
            now + (FAILURE_CACHE_SECONDS if isinstance(value, UpstreamFailure) else ttl)
        ),
    )

    def decorate(fetch):
        @cached(cache, lock=condition, condition=condition)
        def shared(*args):
            try:
                return fetch(*args)
            except UPSTREAM_ERRORS as error:
                return UpstreamFailure(error)

        @wraps(fetch)
        def call(*args):
            result = shared(*args)
            if isinstance(result, UpstreamFailure):
                raise result.error
            return result

        call.cache_clear = shared.cache_clear

        def refresh(*args):
            with condition:
                cache.pop(args, None)
            return call(*args)

        call.refresh = refresh
        return call

    return decorate


def fandango_json(path, params=None, referer="https://www.fandango.com/movie-theaters"):
    response = HTTP_SESSION.get(
        f"{FANDANGO_ORIGIN}{path}",
        params=params,
        headers={
            "User-Agent": FANDANGO_USER_AGENT,
            "Accept": "application/json",
            "Referer": referer,
            "X-Requested-With": "XMLHttpRequest",
        },
        timeout=12,
    )
    response.raise_for_status()
    return response.json()


def safe_fandango_url(value):
    try:
        parts = urlsplit(value)
    except ValueError:
        return ""
    if parts.scheme != "https":
        return ""
    if parts.netloc not in {"www.fandango.com", "tickets.fandango.com"}:
        return ""
    return value


def clean_title(value):
    return re.sub(r"\s+", " ", value).strip()


def normalized_text(value):
    return re.sub(r"[^a-z0-9]+", " ", value.lower()).strip()


FORMAT_LABEL_ALIASES = {
    "35 mm": "35mm",
    "35 mm film": "35mm",
    "35 mm presentation": "35mm",
    "35mm": "35mm",
    "35mm film": "35mm",
    "35mm presentation": "35mm",
    "70 mm": "70mm",
    "70 mm film": "70mm",
    "70 mm presentation": "70mm",
    "70mm": "70mm",
    "70mm film": "70mm",
    "70mm presentation": "70mm",
    "3d": "3D",
    "4dx": "4DX",
    "d box": "D-BOX",
    "dbox": "D-BOX",
    "dolby": "Dolby Cinema",
    "dolby atmos": "Dolby Atmos",
    "dolby cinema": "Dolby Cinema",
    "dolby cinema amc": "Dolby Cinema",
    "dolby cinema at amc": "Dolby Cinema",
    "imax": "IMAX",
    "imax 70": "IMAX 70mm",
    "imax70": "IMAX 70mm",
    "imax 70 mm": "IMAX 70mm",
    "imax 70mm": "IMAX 70mm",
    "imax 70 mm film": "IMAX 70mm",
    "imax 70mm film": "IMAX 70mm",
    "imax laser": "IMAX with Laser",
    "imax with laser": "IMAX with Laser",
    "prime at amc": "PRIME at AMC",
    "reald 3d": "RealD 3D",
    "rpx": "RPX",
    "screenx": "ScreenX",
    "xl at amc": "XL at AMC",
}


def canonical_format_label(value):
    """Collapse equivalent upstream format labels into one public label."""
    cleaned = clean_title(value)
    return FORMAT_LABEL_ALIASES.get(normalized_text(cleaned), cleaned)


# One screening can have a certification, auditorium brand and projection
# format together. Keep them independent of unrelated perks like recliners.
FORMAT_LABEL_ALIASES.update(
    {
        "infinity vision": "Infinity Vision",
        "standard format": "Standard",
        "xd": "Cinemark XD",
        "cinemark xd": "Cinemark XD",
        "digital 3d": "3D",
        "laser at amc": "Laser projection",
        "laser projection": "Laser projection",
        "hdr by barco": "HDR by Barco",
        "4k digital": "4K Digital",
        "dolby digital": "Dolby Digital",
        "acx": "ACX",
        "btx": "BTX",
        "apex": "APEX",
        "xplus": "XPlus",
        "look px": "LOOK PX",
        "mx4d": "MX4D",
    }
)


def showtime_formats(header, group, showtime):
    """Preserve explicit formats, augmenting them with known auditorium features."""
    labels = {}

    def add(name):
        label = canonical_format_label(name)
        if not label or normalized_text(label) in {"format", "premium format"}:
            return
        labels[label] = None

    for item in showtime.get("filmFormat") or []:
        add(item["filterName"])
    add(header)
    for name in [*group_amenity_names(group), *group["amenityString"].split(",")]:
        key = normalized_text(name)
        if key == "prime 3d at amc":
            add("PRIME at AMC")
            add("3D")
        elif key in FORMAT_LABEL_ALIASES:
            add(name)
    # Prefer the specific label on cards. The broader preset still matches it.
    if "IMAX with Laser" in labels or "IMAX 70mm" in labels:
        labels.pop("IMAX", None)
    if "RealD 3D" in labels:
        labels.pop("3D", None)
    return list(labels) or [header]


def amenity_groups(movie):
    """Yield (format header, amenity group) for every reserved-seating showtime group of a movie.

    General-admission showtimes have no seat map: Fandango rejects seat-map requests for them.
    """
    for variant in movie["variants"]:
        format_name = clean_title(variant["filmFormatHeader"])
        for group in variant["amenityGroups"]:
            if "Reserved seating" in group_amenity_names(group):
                yield format_name, group


def group_amenity_names(group):
    return [clean_title(item["name"]) for item in group["amenities"]]


def fandango_theatres(zip_code, radius, origin, show_date=None):
    """Theatres within radius of origin, nearest first.

    Fandango only searches by ZIP, so this over-fetches around the ZIP and
    filters to the exact circle locally. The raw payload is cached without the
    origin so nearby searches share it.
    """
    fetch_radius = min(max(radius * 2, 25), 100)
    theatres = _fetch_fandango_theatres(zip_code, fetch_radius, show_date)
    return filter_theatres_within_radius(theatres, origin[0], origin[1], radius)


def fandango_theatres_by_date(zip_code, radius, dates, origin):
    """Fetch (and cache) theatre+showtime payloads for many dates in parallel."""
    with ThreadPoolExecutor(max_workers=min(8, len(dates))) as executor:
        theatres = executor.map(
            lambda show_date: fandango_theatres(zip_code, radius, origin, show_date),
            dates,
        )
        return dict(zip(dates, theatres))


@upstream_cache(maxsize=240)
def _fetch_fandango_theatres(zip_code, radius, show_date):
    radius_value = int(radius) if float(radius).is_integer() else radius
    params = {"zipCode": zip_code, "radius": radius_value, "limit": 100}
    if show_date:
        params["date"] = show_date
    data = fandango_json("/napi/theaterswithshowtimes", params)
    theatres = []
    # With no theatres near the ZIP, Fandango sends an error payload without a theaters key.
    for theatre in data.get("theaters", []):
        theatres.append(
            {
                "name": theatre["name"],
                "address": theatre["fullAddress"],
                "latitude": theatre["geo"]["latitude"],
                "longitude": theatre["geo"]["longitude"],
                "rawMovies": [
                    movie
                    for movie in theatre.get("movies", [])
                    if any(amenity_groups(movie))
                ],
            }
        )
    return theatres


def format_runtime(total):
    if total <= 0:
        return ""
    hours, mins = divmod(total, 60)
    if hours and mins:
        return f"{hours}h {mins}m"
    return f"{hours}h" if hours else f"{mins}m"


def format_rating(rating):
    return {"PG13": "PG-13", "NC17": "NC-17"}.get(rating, rating)


def movie_meta(movie):
    return {
        "poster": movie["poster"]["size"]["300"],
        "rating": format_rating(movie["rating"]),
        "runtime": format_runtime(movie["runtime"]),
        "genres": movie["genres"][:2],
    }


def display_showtime_time(value):
    """Turn Fandango's 24-hour ticketing time into a compact display time."""
    hour, minute = (int(part) for part in value.split(":", 1))
    suffix = "AM" if hour < 12 else "PM"
    hour = hour % 12 or 12
    return f"{hour}:{minute:02d} {suffix}"


def normalize_showtimes(movies):
    normalized = []
    for movie in movies:
        movie_title = clean_title(movie["title"])
        meta = movie_meta(movie)
        for format_name, group in amenity_groups(movie):
            amenity_text = clean_title(group["amenityString"])
            for showtime in group["showtimes"]:
                if showtime["type"] != "available" or showtime["expired"]:
                    continue
                show_date, show_time = showtime["ticketingDate"].split("+", 1)
                formats = showtime_formats(format_name, group, showtime)
                normalized.append(
                    {
                        "movieTitle": movie_title,
                        "date": show_date,
                        "time": show_time,
                        "displayTime": display_showtime_time(show_time),
                        "format": formats[0],
                        "formats": formats,
                        "amenities": amenity_text,
                        "openCaptions": any(
                            re.search(r"\bopen[\s-]*caption(?:s|ed|ing)?\b", label, re.I)
                            for label in [format_name, amenity_text, *group_amenity_names(group), *formats]
                        ),
                        "showtimeHashCode": showtime["showtimeHashCode"],
                        "ticketUrl": showtime["ticketingJumpPageURL"],
                        **meta,
                    }
                )
    return normalized


@upstream_cache(maxsize=200, ttl=45)
def seat_map(showtime_hash):
    """A showtime's seat map. General-admission and sold-out showtimes, and auditoriums Fandango
    has no map for, have none; a few theatres list general-admission showtimes as reserved."""
    try:
        result = fandango_json(
            f"/napi/seatMap/{showtime_hash}", referer="https://www.fandango.com/"
        )
        return dict(result, checked=int(time.time()))
    except requests.HTTPError as error:
        response = error.response
        if (
            response.status_code in {404, 410}
            or "GeneralAdmissionShowtimeError" in response.text
        ):
            return {"seats": []}
        raise
