"""Compute an on-demand study with the independently distributed PyJHora engine."""
import contextlib
import importlib
import json
import sys
from datetime import datetime, timedelta
from pathlib import Path

SIGNS = "Aries Taurus Gemini Cancer Leo Virgo Libra Scorpio Sagittarius Capricorn Aquarius Pisces".split()
PLANETS = "Sun Moon Mars Mercury Jupiter Venus Saturn Rahu Ketu".split()
DASHAS = {"Vimshottari":"graha.vimsottari","Yogini":"graha.yogini","Chara":"raasi.chara",
          "Kalachakra":"raasi.kalachakra","Narayana":"raasi.narayana","Sthira":"raasi.sthira",
          "Chakra":"raasi.chakra","Nirayana Shoola":"raasi.niryaana_shoola","Padnavamsha":"raasi.padhanadhamsa",
          "Mandook":"raasi.mandooka","Shasti Hayani":"graha.shastihayani","Dwadashottari":"graha.dwadasottari",
          "Chaturashiti Sama":"graha.chathuraaseethi_sama","Dwisaptati Sama":"graha.dwisaptati","Shodashottari":"graha.shodasottari"}
VARGAS = [1,2,3,4,7,9,10,12,16,20,24,27,30,40,45,60,81,108,144,150]

def table(title, columns, rows):
    return dict(title=title, columns=columns, rows=list(rows))

def stamp(t):
    if isinstance(t,str): return t
    y,m,d,h = t
    dt = datetime(int(y),int(m),int(d)) + timedelta(seconds=round(h*3600))
    return dt.isoformat(sep=" ")

def run(q):
    if q["action"]=="excel":
        from io import BytesIO
        import base64
        from openpyxl import Workbook
        book=Workbook(); sheet=book.active;sheet.title="Charts"
        keys=["name","day","clock","place","latitude","longitude","zone","calendar","clockRule","fixedOffset","tags","notes"]
        sheet.append(keys)
        events=book.create_sheet("Life events"); events.append(["Chart","Date","Description"])
        for r in q["charts"]:
            sheet.append([r.get(k,"") for k in keys])
            for cell in sheet[sheet.max_row]: cell.data_type="s"
            for event in r["events"]:
                events.append([r["name"],event["day"],event["text"]])
                for cell in events[events.max_row]: cell.data_type="s"
        out=BytesIO();book.save(out)
        return {"data":base64.b64encode(out.getvalue()).decode()}
    if q["action"]=="plxml":
        import xml.etree.ElementTree as ET
        text=q["text"]
        if len(text)>8_000_000 or "<!DOCTYPE" in text.upper(): raise ValueError("Unsupported XML document.")
        root=ET.fromstring(text)
        infos=[e for e in root.iter() if e.tag.split("}")[-1]=="BirthInfo"]
        if not infos: raise ValueError("No BirthInfo records were found.")
        result=[]
        for element in infos:
            v={e.tag.split("}")[-1]:(e.text or "").strip() for e in element}
            jd=float(v["BirthDate"]);lat=float(v["Latitude"]);lon=-float(v["Longitude"])
            if not 2200000<jd<2800000 or not -90<lat<90 or not -180<=lon<=180: raise ValueError("Invalid birth date or coordinates.")
            # The Julian day identifies the exact instant even if legacy DST conventions differ.
            offset=-float(v["TimeZone"]) if float(v.get("DST") or 0)==0 else 0
            if abs(offset)>18: raise ValueError("Invalid birth offset.")
            moment=datetime(1970,1,1)+timedelta(seconds=round((jd-2440587.5)*86400+offset*3600))
            result.append(dict(name=" ".join(filter(None,[v.get("FirstName"),v.get("LastName")])) or q["name"],day=moment.date().isoformat(),
                clock=moment.time().isoformat(),latitude=str(lat),longitude=str(lon),zone="",fixedOffset=str(offset),clockRule="offset",
                calendar="Gregorian",place=", ".join(filter(None,[v.get("City"),v.get("State"),v.get("Country")])),events=[],tags="",
                notes="Clock shown in UTC because the source has a separate daylight-saving field." if float(v.get("DST") or 0) else ""))
        return result
    if q["action"]=="jhd":
        import math
        rows=q["text"].strip().splitlines()
        if len(rows)<7: raise ValueError("The JHora record is incomplete.")
        def unpack(value):
            x=abs(float(value));h=int(x);minutes=(x-h)*100
            if minutes>=60.000001: raise ValueError("Invalid packed minutes in JHora file.")
            return math.copysign(h+minutes/60,float(value))
        month,day,year=map(int,rows[:3])
        seconds=round(unpack(rows[3])*3600)
        if not 0<=seconds<86400: raise ValueError("Invalid birth time.")
        return {"name":q["name"],"day":datetime(year,month,day).date().isoformat(),"clock":f"{seconds//3600:02}:{seconds//60%60:02}:{seconds%60:02}",
                "latitude":str(unpack(rows[6])),"longitude":str(-unpack(rows[5])),"zone":"","fixedOffset":str(-unpack(rows[4])),
                "clockRule":"offset","calendar":"Gregorian","place":", ".join(rows[12:14]),"events":[],"tags":"","notes":""}
    import swisseph as swe
    from jhora import utils, const
    from jhora.panchanga import drik
    from jhora.horoscope.chart import charts
    utils.set_language("en")
    drik.set_planet_list(True, False)
    drik.set_ayanamsa_mode("LAHIRI")
    swe.set_ephe_path(str(Path(__file__).resolve().parent/"ephe"))
    # The research library accepts local Julian days and a separate UTC offset.
    utc = datetime.fromisoformat(q["utc"].replace("Z","+00:00"))
    local = utc + timedelta(seconds=q["offset"])
    dob, tob = drik.Date(local.year,local.month,local.day),(local.hour,local.minute,local.second)
    jd = utils.julian_day_number(dob,tob)
    place = drik.Place(q.get("place") or "Birthplace",q["latitude"],q["longitude"],q["offset"]/3600)
    pp = [[person, [int(lon//30), lon%30]] for person,lon in zip(["L",*range(9)],q["positions"])]
    action = q["action"]
    if action == "vargas":
        results = {}
        for n in VARGAS:
            converted = charts.divisional_positions_from_rasi_positions(pp, n, chart_method=1)
            results[n] = [int(sign)*30+float(deg) for _,(sign,deg) in converted]
        return results
    if action in ("dashas","entry"):
        chosen = q.get("system","Vimshottari")
        date = datetime.fromisoformat(q["eventDate"])
        at = utils.julian_day_number((date.year,date.month,date.day),(12,0,0))
        result = []
        entry_tables=[]
        # Use the engine's fixed-year branch with the user's requested length.
        year_length=float(q.get("yearLength",365.25))
        if year_length not in (365.25,360): raise ValueError("Unknown Dasha year.")
        const.average_gregorian_year=year_length
        const.dhasa_year_duration_default=const.DHASA_YEAR_DURATION.GREGORIAN_YEAR
        systems = DASHAS if chosen=="Compare systems" else [chosen]
        for name in systems:
            module = DASHAS[name]
            engine = importlib.import_module("jhora.horoscope.dhasa."+module)
            periods = engine.get_running_dhasa_for_given_date(at,jd,place,dhasa_level_index=4)
            for lords,start,end in periods or []:
                bounds=[datetime.fromisoformat(" ".join(stamp(x).split(" ")[:2])) for x in [start,end]]
                if not bounds[0] <= date.replace(hour=12) < bounds[1]: continue
                labels = PLANETS if module.startswith("graha.") else SIGNS
                if action=="entry" and len(lords)==int(q.get("depth",1)):
                    value=stamp(start).split(" ")
                    moment=datetime.fromisoformat(" ".join(value[:2]))
                    enter=utils.julian_day_number((moment.year,moment.month,moment.day),(moment.hour,moment.minute,moment.second))
                    positions=charts.divisional_chart(enter,place)
                    entry_tables.append(table(name+" entry · "+stamp(start),["Body","Sign","Degrees"],
                        (["Ascendant" if k=="L" else PLANETS[k],SIGNS[int(sign)],round(deg,5)] for k,(sign,deg) in positions if k=="L" or k in range(9))))
                result.append([name," / ".join(labels[int(i)] for i in lords),stamp(start),stamp(end)])
        if action=="entry": return entry_tables
        return [table("Periods at noon on "+q["eventDate"],["System","Period rulers","Starts · birth offset","Ends · birth offset"],result)]
    if action == "panchang":
        rows=[]
        for name, func, labels in [("Lunar day",drik.tithi,utils.TITHI_LIST),("Lunar mansion",drik.nakshatra,utils.NAKSHATRA_LIST),("Yoga",drik.yogam,utils.YOGAM_LIST),("Half lunar day",drik.karana,utils.KARANA_LIST)]:
            number=int(func(jd,place)[0]); rows.append([name,labels[number-1]])
        rows.extend([["Weekday from sunrise",utils.DAYS_LIST[drik.vaara(jd,place)]],["Sunrise",drik.sunrise(jd,place)[1]],["Sunset",drik.sunset(jd,place)[1]]])
        return [table("Panchang at birth",["Measure","Value"],rows)]
    if action == "strength":
        from jhora.horoscope.chart import strength
        shad=strength.shad_bala(jd,place); bhava=strength.bhava_bala(jd,place)
        return [table("Shadbala",["Planet","Position","Time","Direction","Motion","Natural","Aspect","Total","Rupas"],
                      ([PLANETS[i],*[round(float(row[i]),3) for row in shad[:8]]] for i in range(7))),
                table("Bhava Bala",["House","Total","Rupas","Relative strength"],([i+1,*[round(float(row[i]),3) for row in bhava]] for i in range(12))),
                table("Vimshopaka · sixteen divisions",["Planet","Score"],([PLANETS[i],v[-1]] for i,v in charts.vimsopaka_shodhasavarga_of_planets(jd,place).items()))]
    if action == "ashtaka":
        from jhora.horoscope.chart import ashtakavarga
        houses=utils.get_house_planet_list_from_planet_positions(pp)
        bav,sav,prastara=ashtakavarga.get_ashtaka_varga(houses)
        names=PLANETS[:7]+["Ascendant"]
        result=[table("Ashtakavarga",["Contributor",*SIGNS],[[name,*row] for name,row in zip(names,bav)]+[["SAV",*sav]])]
        for name, matrix in zip(names,prastara):
            result.append(table("Prastara · "+name,["From",*SIGNS],([label,*r] for label,r in zip(names+["Total"],matrix))))
        return result
    if action == "points":
        groups=[]
        for title,func in [("Upagrahas",charts.special_planet_longitudes),("Special ascendants",charts.special_lagna_longitudes),("Sphutas",charts.sphuta_longitudes),("Arudha Padas",charts.arudha_lagna_longitudes)]:
            rows=func(dob,tob,place)
            names={**utils._drik_upagrahas,**utils._special_lagnas,**utils._sphutas}
            groups.append(table(title,["Point","Sign","Degrees"],([names.get(k,k),SIGNS[int(s)],round(float(deg),5)] for k,(s,deg) in rows)))
        return groups
    if action == "yogas":
        from jhora.horoscope.chart import yoga
        found,count,total=yoga.get_yoga_details(jd,place)
        return [table(f"{count} matching Yogas from {total} catalogue rules",["Yoga","Rule","Traditional interpretation"],([v[1],v[2],v[3]] for v in found.values()))]
    if action == "variants":
        from jhora import const
        n=int(q.get("factor",9))
        if n not in VARGAS: raise ValueError("Choose a supported chart.")
        count=const.varga_option_dict.get(n,(1,1))[0]
        names=["Ascendant",*PLANETS]
        variants=[charts.divisional_positions_from_rasi_positions(pp,n,chart_method=i+1) for i in range(count)]
        columns=["Body",*["Method "+str(i+1) for i in range(count)]]
        rows=[[name,*[SIGNS[int(v[k][1][0])] for v in variants]] for k,name in enumerate(names)]
        result=[table("D"+str(n)+" · construction comparison",columns,rows)]
        deities=json.loads((Path(const._LANGUAGE_PATH)/"amsa_rulers_en.json").read_text())
        if str(n) in deities:
            rulers=charts.amsa_rulers(pp,n)
            result.append(table("Amsha rulers",["Body","Ruler"],([names[k],deities[str(n)][int(rulers[body])-1]] for k,(body,_) in enumerate(pp))))
        return result
    if action=="longitude":
        rows=[]
        for i,lon in enumerate(q["positions"]):
            nak=int(lon*27/360); pada=int(lon*108/360)%4+1
            rows.append([(["Ascendant"]+PLANETS)[i],round(lon,7),SIGNS[int(lon//30)],round(lon%30,7),utils.NAKSHATRA_LIST[nak],pada])
        return [table("Longitude calculator",["Point","Longitude","Sign","Degree in sign","Nakshatra","Pada"],rows)]
    if action=="boundary":
        n=int(q.get("factor",9))
        if n not in VARGAS: raise ValueError("Choose a supported division.")
        start=utc.timestamp()/86400+2440587.5
        def rising(t):
            angle=swe.houses_ex(t,place.latitude,place.longitude,b'W',swe.FLG_SIDEREAL)[1][0]
            point=charts.divisional_positions_from_rasi_positions([["L",(int(angle//30),angle%30)]],n,chart_method=1)[0]
            return int(point[1][0])
        base=rising(start);result=[]
        for direction in [-1,1]:
            # A rolling one-second bracket also handles the unequal D30 subdivisions.
            last=start
            for sec in range(1,86401):
                trial=start+direction*sec/86400
                if rising(trial)!=base:
                    inside,last_out=last,trial
                    for _ in range(12):
                        mid=(inside+last_out)/2
                        if rising(mid)==base:inside=mid
                        else:last_out=mid
                    moment=datetime.fromtimestamp((last_out-2440587.5)*86400,utc.tzinfo)
                    result.append(["Earlier" if direction<0 else "Later",moment.strftime("%Y-%m-%d %H:%M:%S.%f")[:-3],SIGNS[rising(trial)]])
                    break
                last=trial
        return [table("D"+str(n)+" ascendant boundaries around birth",["Direction","UTC instant","Sign beyond boundary"],result)]
    if action == "jaimini":
        from jhora.horoscope.chart import house
        body=lambda k: PLANETS[k] if isinstance(k,int) else str(k)
        role=["Atmakaraka","Amatyakaraka","Bhratrikaraka","Matrikaraka","Putrakaraka","Gnatikaraka","Darakaraka"]
        order=sorted(range(7), key=lambda k:-pp[k+1][1][1])
        yoga_points=charts.planets_in_pushkara_navamsa_bhaga(pp)
        khara9=charts.get_64th_navamsa(charts.divisional_positions_from_rasi_positions(pp,9))
        khara3=charts.get_22nd_drekkana(charts.divisional_positions_from_rasi_positions(pp,3))
        arg,obstacle=house.get_argala(utils.get_house_planet_list_from_planet_positions(pp),separator="/")
        def arguments(cells):
            return ", ".join(body(int(v)) for cell in cells for v in cell.split("/") if v.isdigit()) or "None"
        states=["Bala · infant","Kumara · youth","Yuva · adult","Vriddha · old","Mrita · dormant"]
        ages=[]
        for k,(sign,deg) in pp[1:8]:
            step=min(4,int(deg//6))
            ages.append([body(k),states[step if sign%2==0 else 4-step]])
        war=[]
        jd_ut=utc.timestamp()/86400+2440587.5
        for a in range(2,7):
            for b in range(a+1,7):
                separation=abs((q["positions"][a+1]-q["positions"][b+1]+180)%360-180)
                if separation<=1:
                    war.append([body(a),body(b),round(separation,6)])
        return [table("Seven Chara Karakas",["Role","Planet"],zip(role,[body(i) for i in order])),
                table("Baladi Avastha",["Planet","Age state"],ages),
                table("Planetary war candidates within one degree",["First planet","Second planet","Angular separation"],war),
                table("Jaimini significators",["Name","Planet"],[["Brahma",body(house.brahma(pp))],["Rudra",body(house.rudra(pp)[0])],["Maheshwara",body(house.maheshwara_from_planet_positions(pp))]]),
                table("Argala",["House","Intervening planets","Obstructing planets"],([i+1,arguments(arg[i]),arguments(obstacle[i])] for i in range(12))),
                table("Khara Grahas",["Body","64th Navamsha","Lord","22nd Drekkana","Lord"],
                      ([body(i),SIGNS[a],body(b),SIGNS[khara3[i][0]],body(khara3[i][1])] for i,(a,b) in khara9.items())),
                table("Pushkara",["Condition","Planets"],zip(["Navamsha","Bhaga"],[", ".join(body(i) for i in group) or "None" for group in yoga_points])),
                table("Mrityu Bhaga",["Body","Sign","Distance in degrees"],([body(i),SIGNS[s],round(float(d),5)] for i,s,d in charts.planets_in_mrityu_bhaga(dob,tob,place,pp)))]
    if action in ("transit","mundane"):
        from datetime import timezone
        day=datetime.fromisoformat(q["eventDate"]).replace(tzinfo=timezone.utc)
        start=day.timestamp()/86400+2440587.5
        flags=swe.FLG_SWIEPH|swe.FLG_SIDEREAL|swe.FLG_SPEED
        bodies=[swe.SUN,swe.MOON,swe.MARS,swe.MERCURY,swe.JUPITER,swe.VENUS,swe.SATURN,swe.TRUE_NODE]
        ids=[int(q.get("planet1",1)),int(q.get("planet2",0))]
        if ids[0]==ids[1] or any(i not in range(8) for i in ids): raise ValueError("Choose two different bodies.")
        def pos(t,k):
            vals,actual=swe.calc_ut(t,bodies[k],flags)
            if not (actual & swe.FLG_SWIEPH): raise ValueError("A planetary data file is missing.")
            return vals
        def clock(t):
            return datetime.fromtimestamp((t-2440587.5)*86400,timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
        def delta(t):
            return (pos(t,ids[0])[0]-pos(t,ids[1])[0])%360
        results=[]
        count=int(q.get("days",30))
        if not 1<=count<=366: raise ValueError("Search between 1 and 366 days.")
        a,b=ids
        checks=[("Sign entry",lambda t:int(pos(t,a)[0]//30)),("Nakshatra entry",lambda t:int(pos(t,a)[0]*27//360)),
                ("Navamsha entry",lambda t:int(pos(t,a)[0]*9//30)),("Station",lambda t:pos(t,a)[3]>=0),
                ("Aspect",lambda t:delta(t)>=180),("Shared sign",lambda t:int(pos(t,a)[0]//30)==int(pos(t,b)[0]//30))]
        if action=="mundane":
            a,b=0,1
            def phase(t): return (pos(t,1)[0]-pos(t,0)[0])%360
            checks=[("Solar ingress",lambda t:int(pos(t,0)[0]//30)),
                    ("Solar mansion",lambda t:int(pos(t,0)[0]*27//360)),
                    ("Lunar day begins",lambda t:int(phase(t)//12))]
        prev=[fn(start) for _,fn in checks]
        for step in range(1,count*8+1):
            end=start+step/8
            for i,(label,fn) in enumerate(checks):
                val=fn(end)
                if val==prev[i]:continue
                lo,hi=end-1/8,end
                while hi-lo>0.5/86400:
                    mid=(lo+hi)/2
                    if fn(mid)==prev[i]:lo=mid
                    else:hi=mid
                when=hi
                desc=label
                if label=="Aspect": desc="Opposition" if 90<delta(when)<270 else "Conjunction"
                if label=="Shared sign": desc="Begin sharing a sign" if val else "Stop sharing a sign"
                if label=="Sign entry":desc+=" · "+SIGNS[val]
                if label=="Nakshatra entry":desc+=" · "+utils.NAKSHATRA_LIST[val]
                if label=="Navamsha entry":desc+=" · "+SIGNS[val%12]
                if label=="Station":desc+=" · "+("direct" if val else "retrograde")
                if label=="Solar ingress":desc="Solar ingress · "+SIGNS[val]+(" · sidereal new year" if val==0 else "")
                if label=="Solar mansion":
                    if val!=5:
                        prev[i]=val;continue
                    desc="Ardra Pravesha"
                if label=="Lunar day begins":
                    desc="Tithi "+str(val+1)+(" · new Moon and bright fortnight" if val==0 else " · full Moon and dark fortnight" if val==15 else "")
                results.append([clock(when),desc,PLANETS[a]+(" / "+PLANETS[b] if i>=4 else "")])
                prev[i]=val
        out=[table("Natal and transit positions · "+clock(start)+" UTC",["Body","Natal sign","Transit sign","Transit degrees"],
                   ([name,SIGNS[pp[k+1][1][0]],SIGNS[int(pos(start,k)[0]//30)],round(pos(start,k)[0]%30,5)] for k,name in enumerate(PLANETS[:8]))),
             table("Events in the selected interval",["Universal time","Event","Bodies"],sorted(results))]
        eclipse=[]
        for label,fn in [("Solar eclipse · global maximum",swe.sol_eclipse_when_glob),("Lunar eclipse · global maximum",swe.lun_eclipse_when)]:
            _,times=fn(start,swe.FLG_SWIEPH)
            eclipse.append([label,clock(times[0])])
        out.append(table("Next eclipses worldwide",["Event","Universal time"],eclipse))
        return out[1:] if action=="mundane" else out
    if action == "annual":
        from jhora.horoscope.transit import tajaka
        year=int(q["eventDate"][:4]); age=year-local.year
        if age<0: raise ValueError("Choose a year on or after the birth year.")
        out=[]
        for n in [1,9]:
            positions, moment=tajaka.annual_chart(jd,place,n,years=age+1)
            out.append(table(f"Annual D{n} · {moment[0][0]}-{moment[0][1]:02}-{moment[0][2]:02} {moment[1]}",["Body","Sign","Degrees"],
                   (["Ascendant" if k=="L" else PLANETS[k],SIGNS[int(s)],round(float(d),5)] for k,(s,d) in positions if k=="L" or k in range(9))))
        from jhora.horoscope.dhasa.annual import patyayini
        from jhora.horoscope.chart import strength
        solar=drik.next_solar_date(jd,place,years=age+1)
        y,m,d,h=utils.jd_to_gregorian(solar)
        entry=datetime(y,m,d)+timedelta(seconds=round(h*3600))
        ed=drik.Date(entry.year,entry.month,entry.day);et=(entry.hour,entry.minute,entry.second)
        out.append(table("Annual rulers",["Measure","Value"],[["Muntha",SIGNS[(int(pp[0][1][0])+age)%12]],["Year lord",PLANETS[tajaka.lord_of_the_year(jd,place,age+1)]]]))
        out.append(table("Sahams",["Point","Sign","Degrees"],([utils._sahams.get(k,k),SIGNS[int(sign)],round(deg,5)] for k,(sign,deg) in charts.saham_longitudes(ed,et,place))))
        periods=patyayini.get_dhasa_antardhasa(ed,et,place,dhasa_level_index=1)
        out.append(table("Patyayini periods",["Ruler","Start at birth offset","Duration in years"],([("Ascendant" if lords[0]=="L" else PLANETS[lords[0]]),stamp(begin),round(duration,6)] for lords,begin,duration in periods)))
        return out
    raise ValueError("Unknown study")

if __name__ == "__main__":
    try:
        with contextlib.redirect_stdout(sys.stderr):
            result=run(json.load(sys.stdin))
        print(json.dumps(result,default=lambda x:x.item(),allow_nan=False))
    except Exception as error:
        print(json.dumps({"error":str(error) or type(error).__name__}))
        sys.exit(1)
