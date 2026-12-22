# SA Fire & Wind

A personal map of South Australia that layers live CFS incidents and warning areas with animated wind and tap-anywhere weather.

- Fire incidents and CAP warnings: SA Country Fire Service public feeds (CC BY-NC-ND, personal non-commercial use)
- Wind and weather: [Open-Meteo](https://open-meteo.com)
- Map: © OpenStreetMap contributors; dark and satellite tiles © Esri

Not an official warning service. Keep the Alert SA app installed for notifications.

## Wind data

`.github/workflows/wind.yml` runs `scripts/fetch_wind.py` once an hour. It saves an SA-wide wind forecast grid to `wind.json` on the `wind-data` branch, and the app reads it from there. If that file is more than 3 hours old, the app asks Open-Meteo directly instead. GitHub pauses scheduled workflows after 60 days without commits to `main`; re-enable it from the Actions tab if that happens.

## VIC and NSW near Mildura

`.github/workflows/region.yml` runs `scripts/fetch_region.py` every 10 minutes (GitHub may run it later than that). It copies VicEmergency and NSW RFS incidents within about 250 km of Mildura into `region.json` on the `region-data` branch, and the app reads it from there. The VicEmergency file is not an official public feed and may change without notice; the NSW RFS feed updates about every 30 minutes.
