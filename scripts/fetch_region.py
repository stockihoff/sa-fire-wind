"""Mirror the VIC and NSW incident feeds for the area around Mildura into region.json.

Run by .github/workflows/region.yml every 10 minutes. The web app reads these feeds
directly when the browser allows it, and falls back to this copy when it doesn't.
Only features within RADIUS_KM of Mildura are kept, so the file stays small.
"""
import gzip
import json
import math
import sys
import time
import urllib.request

CENTRE = (-34.185, 142.163)  # Mildura
RADIUS_KM = 250
FEEDS = {
    "vic": "https://emergency.vic.gov.au/public/osom-geojson.json",
    "nsw": "https://www.rfs.nsw.gov.au/feeds/majorIncidents.json",
}
UA = "Mozilla/5.0 (sa-fire-wind; github.com/stockihoff/sa-fire-wind)"


def km(lat, lon):
    r = math.radians
    a = math.sin(r(lat - CENTRE[0]) / 2) ** 2 + math.cos(r(lat)) * math.cos(r(CENTRE[0])) * math.sin(r(lon - CENTRE[1]) / 2) ** 2
    return 12742 * math.asin(math.sqrt(a))


def point(geom):
    """A representative [lon, lat] for any GeoJSON geometry."""
    if not geom:
        return None
    t = geom.get("type")
    if t == "Point":
        return geom["coordinates"][:2]
    if t == "GeometryCollection":
        pts = [g for g in geom.get("geometries", []) if g.get("type") == "Point"]
        return point(pts[0] if pts else (geom.get("geometries") or [None])[0])
    c = geom.get("coordinates")
    while isinstance(c, list) and c and isinstance(c[0], list):
        c = c[0]
    return c[:2] if isinstance(c, list) and len(c) >= 2 else None


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as r:
        raw = r.read()
    if raw[:2] == b"\x1f\x8b":  # some servers send gzip even when not asked
        raw = gzip.decompress(raw)
    return json.loads(raw.decode("utf-8-sig"))


def main(out="region.json"):
    doc = {"at": int(time.time() * 1000), "centre": CENTRE, "radius_km": RADIUS_KM, "errors": {}}
    for name, url in FEEDS.items():
        try:
            fc = fetch(url)
            keep = []
            for f in fc.get("features", []):
                p = point(f.get("geometry"))
                if p and km(p[1], p[0]) <= RADIUS_KM:
                    keep.append(f)
            doc[name] = {"type": "FeatureCollection", "features": keep, "total": len(fc.get("features", []))}
            print(f"{name}: kept {len(keep)} of {len(fc.get('features', []))}")
        except Exception as e:  # keep going; the app shows which source failed
            doc["errors"][name] = str(e)[:200]
            print(f"{name}: failed: {e}", file=sys.stderr)
    with open(out, "w") as f:
        json.dump(doc, f, separators=(",", ":"))


if __name__ == "__main__":
    main(*sys.argv[1:])
