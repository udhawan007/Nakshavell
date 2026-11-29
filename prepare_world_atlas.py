"""Build the offline atlas from the original GeoNames allCountries archive."""
import csv
import io
import sqlite3
import sys
import unicodedata
from pathlib import Path
from zipfile import ZipFile

def key(text):
    return "".join(c for c in unicodedata.normalize("NFKD", text.casefold()) if not unicodedata.combining(c)).strip()

target = Path("assets/places.sqlite")
tmp = target.with_suffix(".building")
if tmp.exists():
    raise SystemExit("A previous atlas build exists. Check it before restarting.")
with sqlite3.connect(tmp) as db, ZipFile(sys.argv[1]) as archive:
    db.executescript("""
    PRAGMA journal_mode=OFF;
    PRAGMA synchronous=OFF;
    CREATE TABLE place(id INTEGER PRIMARY KEY, name TEXT, ascii TEXT, aliases TEXT, lat REAL, lon REAL, country TEXT, admin1 TEXT, admin2 TEXT, zone TEXT, pop INTEGER, elevation TEXT, code TEXT, modified TEXT);
    CREATE TABLE lookup(term TEXT, id INTEGER, pop INTEGER);
    """)
    records, names = [], []
    def flush():
        db.executemany("INSERT INTO place VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)", records)
        db.executemany("INSERT INTO lookup VALUES (?,?,?)", names)
        records.clear()
        names.clear()
    with archive.open("allCountries.txt") as entry:
        for row in csv.reader(io.TextIOWrapper(entry, encoding="utf8"), delimiter="\t", quoting=csv.QUOTE_NONE):
            if row[6] != "P": continue
            ident, name, ascii_name, aliases, lat, lon = row[:6]
            population = int(row[14] or 0)
            records.append((ident,name,ascii_name,aliases,lat,lon,row[8],row[10],row[11],row[17],population,row[15],row[7],row[18]))
            terms = {key(n) for n in (name, ascii_name, *aliases.split(",")) if n}
            names.extend((term,ident,population) for term in terms if term)
            if len(records) >= 8000: flush()
    flush()
    db.execute("CREATE INDEX by_name ON lookup(term, pop DESC, id)")
    print("Populated places:", db.execute("SELECT count(*) FROM place").fetchone()[0], flush=True)
    print("Indexed names:", db.execute("SELECT count(*) FROM lookup").fetchone()[0], flush=True)
    assert db.execute("PRAGMA quick_check").fetchone()[0] == "ok"
tmp.replace(target)
