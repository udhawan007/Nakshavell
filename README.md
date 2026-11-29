# Nakshavell

Nakshavell is an offline-first Vedic astrology app for macOS. Enter a birth date, local time and birthplace to draw a chart, compare traditional calculations, or explore how the sky changes over time.

## Using the app

1. Enter the birth details and select a town from the offline search results.
2. Click **Calculate chart**. Choose the North Indian or South Indian layout, then select a chart division or compare three charts together.
3. Open the **Research workbench** to calculate timing periods, planetary strengths, annual charts, transits or traditional planetary patterns.
4. Use **Save chart** to keep a record, or export a chart picture, spreadsheet or JSON backup. The print dialog also supports PDF.

The app offers 20 chart divisions and 15 timing systems. It supports birth dates from 1550 through 2650, with Gregorian and Julian calendar entry. Standard calculations and place search work locally. The optional online place search sends the entered place name to Open-Meteo. The feature inventory tracks implementation coverage and comparisons that still need testing. [Feature coverage](FEATURE-COVERAGE.csv)

## Build on a Mac

The development build was tested on Apple Silicon. Install the Xcode Command Line Tools and uv. From the repository root, create the Python environment that the build packages inside the app.

```sh
uv python install 3.11
uv venv --managed-python --python 3.11 research-runtime
uv pip install --python research-runtime/bin/python PyJHora==5.0.6 openpyxl==3.1.5 tzdata==2026.6
```

Download the worldwide place data and build the local search database. The database takes about 1.3 GB. Place counts depend on the date of the GeoNames download.

```sh
curl -fL --retry 3 https://download.geonames.org/export/dump/allCountries.zip -o allCountries.zip
research-runtime/bin/python prepare_world_atlas.py allCountries.zip
./build.sh
open "build/Nakshavell.app"
```

The build uses Swift, AppKit and WebKit for the Mac window, C for planetary positions, and Python for the research tools. It signs the app locally for development.

## Check the build

```sh
research-runtime/bin/python verify.py
research-runtime/bin/python qa/files.py
./qa/build-window.sh
build/qa/WindowCheck.app/Contents/MacOS/Nakshavell "$PWD/qa/window.js"
```

These checks cover sample Sun and Moon positions, skipped and repeated clock times, file formats, and the Mac interface. The window test uses synthetic birth details.

## Data and credits

- Planet and Moon positions use Swiss Ephemeris tables derived from NASA/JPL DE441. The repository includes the C sources, their licence notice and six planetary data files. [Swiss Ephemeris](https://github.com/aloistr/swisseph) · [Included licence notice](vendor/libswe/LICENSE)
- The atlas builder selects populated places from GeoNames and indexes names and aliases for offline lookup. [GeoNames data and attribution](https://www.geonames.org/export/)
- Traditional research calculations use PyJHora. Historical clock rules use the IANA time-zone database through the tzdata package. [PyJHora](https://github.com/naturalstupid/PyJHora) · [IANA time zones](https://www.iana.org/time-zones)
