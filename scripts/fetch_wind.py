"""Fetch an hourly wind forecast grid for South Australia from Open-Meteo and save it as wind.json.

Run by .github/workflows/wind.yml once an hour. The web app reads the result, so
opening the map doesn't spend the viewer's own Open-Meteo allowance.
"""
import calendar
import json
import sys
import time
import urllib.parse
import urllib.request

BOX = {"w": 128.5, "e": 143.5, "n": -25.5, "s": -38.5, "nx": 12, "ny": 11}  # SA plus the Mildura area
HOURS = 36


def grid_points(box):
    lats, lons = [], []
    for j in range(box["ny"]):
        for i in range(box["nx"]):
            lats.append(round(box["n"] - (box["n"] - box["s"]) * j / (box["ny"] - 1), 2))
            lons.append(round(box["w"] + (box["e"] - box["w"]) * i / (box["nx"] - 1), 2))
    return lats, lons


def fetch(lats, lons):
    q = urllib.parse.urlencode({
        "latitude": ",".join(map(str, lats)),
        "longitude": ",".join(map(str, lons)),
        "hourly": "wind_speed_10m,wind_direction_10m",
        "forecast_hours": HOURS,
        "timezone": "UTC",
        "wind_speed_unit": "kmh",
    })
    req = urllib.request.Request("https://api.open-meteo.com/v1/forecast?" + q,
                                 headers={"User-Agent": "sa-fire-wind (github.com/stockihoff/sa-fire-wind)"})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 429 and attempt < 2:
                time.sleep(60)
                continue
            raise


def main(out="wind.json"):
    lats, lons = grid_points(BOX)
    data = fetch(lats, lons)
    if isinstance(data, dict):
        data = [data]
    if len(data) != len(lats):
        sys.exit(f"expected {len(lats)} points, got {len(data)}")
    t0 = data[0]["hourly"]["time"][0]  # UTC, e.g. 2026-12-21T16:00
    start_ms = calendar.timegm(time.strptime(t0, "%Y-%m-%dT%H:%M")) * 1000
    doc = dict(BOX)
    doc.update({
        "at": int(time.time() * 1000),
        "t0": start_ms,
        "len": len(data[0]["hourly"]["time"]),
        "spd": [[round(v or 0) for v in p["hourly"]["wind_speed_10m"]] for p in data],
        "dir": [[round(v or 0) for v in p["hourly"]["wind_direction_10m"]] for p in data],
    })
    with open(out, "w") as f:
        json.dump(doc, f, separators=(",", ":"))
    print(f"wrote {out}: {len(data)} points x {doc['len']} hours")


if __name__ == "__main__":
    main(*sys.argv[1:])
