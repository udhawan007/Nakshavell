import base64
import io
import sys
from pathlib import Path
from openpyxl import load_workbook
sys.path.insert(0,str(Path("assets").resolve()))
from workbook import run
jhd=run(dict(action="jhd",name="Example",text="1\n1\n2000\n17.300000\n-5.300000\n-77.120000\n28.360000"))
assert (jhd["clock"],jhd["fixedOffset"],jhd["latitude"],jhd["longitude"])==("17:30:00","5.5","28.599999999999998","77.2") or (
    jhd["clock"]=="17:30:00" and float(jhd["fixedOffset"])==5.5 and abs(float(jhd["latitude"])-28.6)<1e-9 and abs(float(jhd["longitude"])-77.2)<1e-9)
xml="<BirthData><BirthInfo><FirstName>Example</FirstName><BirthDate>2451545.0</BirthDate><TimeZone>-5.5</TimeZone><Longitude>-77.2</Longitude><Latitude>28.6</Latitude></BirthInfo></BirthData>"
r=run(dict(action="plxml",name="example",text=xml))[0]
assert r["day"]=="2000-01-01" and r["clock"]=="17:30:00"
r["events"]=[{"day":"2010-01-01","text":"=example"}]
out=run(dict(action="excel",charts=[r]))
wb=load_workbook(io.BytesIO(base64.b64decode(out["data"])))
assert wb["Life events"]["C2"].data_type=="s" and wb["Charts"]["A2"].value=="Example"
print("JHora, BirthData XML, and Excel checks passed")
