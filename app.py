"""Seatwise local search server."""

import json
import os
from concurrent.futures import FIRST_COMPLETED, ThreadPoolExecutor, wait
from datetime import date, timedelta
from pathlib import Path
from threading import Lock

import requests
from cachetools import TTLCache
from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from cinema.fandango import (
    UPSTREAM_ERRORS,
    fandango_theatres_by_date,
    normalize_showtimes,
    safe_fandango_url,
    seat_map,
)
from cinema.location import geocode_zip, reverse_geocode_zip
from cinema.seat_matching import adjacent_blocks, normalized_seat_layout

app = FastAPI()
pool = ThreadPoolExecutor(max_workers=12)
known = TTLCache(maxsize=50000, ttl=3600)
lock = Lock()


@app.get("/api/zip")
def locate(lat: float = Query(ge=-90, le=90), lon: float = Query(ge=-180, le=180)):
    try:
        return {"zip": reverse_geocode_zip(lat, lon)}
    except (ValueError, *UPSTREAM_ERRORS):
        raise HTTPException(422, "Couldn't find a US ZIP here. Enter it manually.")


@app.get("/api/shows")
def shows(
    start: date,
    end: date,
    zip: str = Query(pattern=r"^\d{5}$"),
    radius: int = Query(ge=1, le=100),
):
    count = (end - start).days + 1
    if not 1 <= count <= 14:
        raise HTTPException(422, "Choose between 1 and 14 days.")
    try:
        place = geocode_zip(zip)
        days = [(start + timedelta(days=i)).isoformat() for i in range(count)]
        area = fandango_theatres_by_date(
            zip, radius, days, (place["lat"], place["lon"])
        )
        options = {}
        for day in days:
            for theater in area[day]:
                for show in normalize_showtimes(theater["rawMovies"]):
                    key = show.pop("showtimeHashCode")
                    if not key or show["date"] != day:
                        continue
                    show["ticketUrl"] = safe_fandango_url(show["ticketUrl"])
                    if key in options:
                        current = options[key]["formats"]
                        current.extend(
                            label for label in show["formats"] if label not in current
                        )
                        continue
                    options[key] = dict(
                        show,
                        id=key,
                        name=theater["name"],
                        address=theater["address"],
                        miles=round(theater["distanceMiles"], 1),
                    )
        with lock:
            for key in options:
                known[key] = True
        return {
            "place": place["label"],
            "shows": list(options.values()),
            "ai": bool(os.getenv("OPENAI_API_KEY")),
        }
    except ValueError as exc:
        raise HTTPException(422, "Check the ZIP code or try another area.") from exc
    except UPSTREAM_ERRORS as exc:
        raise HTTPException(
            502, "Listings are unavailable right now. Try again shortly."
        ) from exc


def read_map(key, refresh):
    try:
        data = (seat_map.refresh if refresh else seat_map)(key)
        seats = data["seats"]
        if not seats:
            return {"id": key, "unavailable": True}
        layout = normalized_seat_layout(data)
        for original, seat in zip(seats, layout["seats"]):
            seat["row"] = original["row"]
            seat["column"] = original["column"]
        return {
            "id": key,
            "layout": layout,
            "runs": adjacent_blocks(seats),
            "checked": data["checked"],
            "room": data.get("auditoriumId"),
        }
    except (ValueError, ZeroDivisionError, *UPSTREAM_ERRORS):
        return {"id": key, "failed": True}


def stream(keys, refresh):
    """Refill each slot as soon as it finishes, regardless of listing order."""
    remaining = iter(keys)
    running = set()
    try:
        while True:
            while len(running) < 6:
                key = next(remaining, None)
                if key is None:
                    break
                running.add(pool.submit(read_map, key, refresh))
            if not running:
                return
            done, running = wait(running, return_when=FIRST_COMPLETED)
            for job in done:
                yield json.dumps(job.result(), separators=(",", ":")) + "\n"
    finally:
        for job in running:
            job.cancel()


class MapRequest(BaseModel):
    ids: list[str] = Field(min_length=1, max_length=60)
    refresh: bool = False


@app.post("/api/maps")
def maps(request: MapRequest):
    keys = list(dict.fromkeys(request.ids))
    with lock:
        if not all(key in known for key in keys):
            raise HTTPException(409, "Reload listings before searching again.")
    return StreamingResponse(
        stream(keys, request.refresh), media_type="application/x-ndjson"
    )


class Prompt(BaseModel):
    text: str = Field(min_length=1, max_length=600)
    today: date


@app.post("/api/assistant")
def interpret(prompt: Prompt):
    key = os.getenv("OPENAI_API_KEY")
    if not key:
        raise HTTPException(503, "Quick search needs an OpenAI API key.")
    instructions = (
        f"Today is {prompt.today}. Extract cinema search preferences from the user. "
        "Return only a JSON object. Omit unspecified fields. Allowed fields: "
        "movie (short title), zip (US), start and end (YYYY-MM-DD), earliest and latest "
        "(HH:MM 24h), radius (miles 1-100), party (1-12 including user), "
        "brand (AMC, Cinemark or Regal), formats (array of all requested formats such as Infinity Vision, IMAX, Dolby Cinema, RPX or Standard), "
        "zone (center, back, anywhere), recline (prefer, require), crowd (maximum % unavailable)."
    )
    try:
        result = requests.post(
            "https://api.openai.com/v1/chat/completions",
            headers={"Authorization": "Bearer " + key},
            json={
                "model": os.getenv("SEATWISE_MODEL", "gpt-4.1-mini"),
                "response_format": {"type": "json_object"},
                "messages": [
                    {"role": "system", "content": instructions},
                    {"role": "user", "content": prompt.text},
                ],
            },
            timeout=20,
        )
        result.raise_for_status()
        return json.loads(result.json()["choices"][0]["message"]["content"])
    except (IndexError, ValueError, *UPSTREAM_ERRORS):
        raise HTTPException(
            502, "Couldn't read those preferences. Check the model or use the filters."
        )


app.mount("/", StaticFiles(directory=Path(__file__).parent / "web", html=True))
