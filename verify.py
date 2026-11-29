"""Exercise the app's native calculation entry point with synthetic birth details."""
import json
from pathlib import Path
import subprocess
import time

binary = Path("build/Nakshavell.app/Contents/MacOS/Nakshavell").resolve()
base = dict(day="2000-01-01", clock="17:30", zone="Asia/Kolkata",
            latitude=28.614, longitude=77.209, occurrence="")

def run(error=None, **change):
    result = subprocess.run([binary, "--calculate"], input=json.dumps(base | change),
                            capture_output=True, text=True)
    if error:
        assert result.returncode and error in result.stderr, result
        return
    assert result.returncode == 0, result.stderr
    return json.loads(result.stdout)

start = time.perf_counter()
chart = run()
assert chart["utc"] == "2000-01-01T12:00:00Z"
assert len(chart["positions"]) == 10
# Tropical apparent longitudes from NASA Horizons, geocentric, quantity 31.
# Add the engine's Lahiri offset to compare the same coordinate systems.
offset = 23.85322248602912
for index, expected in [(1,280.3689092), (2,223.3237860)]:
    difference = abs(chart["positions"][index] + offset - expected) * 3600
    print("Sun" if index == 1 else "Moon", "difference in arcseconds:", round(difference, 3))
    assert difference < 5
assert abs(abs(chart["positions"][8] - chart["positions"][9]) - 180) < 1e-9
fold = dict(day="2024-11-03", clock="01:30", zone="America/New_York")
run("twice", **fold)
assert run(**fold, occurrence="first")["utc"] == "2024-11-03T05:30:00Z"
assert run(**fold, occurrence="second")["utc"] == "2024-11-03T06:30:00Z"
run("skipped", day="2024-03-10", clock="02:30", zone="America/New_York")
run("valid date", day="1900-02-29")
run("time zone", zone="invalid/zone")
run("latitude", latitude=90)
for day in ["1550-01-01","1800-01-01","2000-02-29","2650-12-31"]:
    assert len(run(day=day)["positions"]) == 10
print("All chart and clock checks passed in", round(time.perf_counter()-start, 2), "seconds")

assert run(day="1900-02-29",calendar="Julian")["utc"].startswith("1900-03-13")
assert run(clockRule="offset",fixedOffset=5.5,zone="")["utc"] == chart["utc"]
