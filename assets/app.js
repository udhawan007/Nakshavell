"use strict";
const el = id => document.getElementById(id);
const signs = ["Aries","Taurus","Gemini","Cancer","Leo","Virgo","Libra","Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"];
const bodies = ["Ascendant","Sun","Moon","Mars","Mercury","Jupiter","Venus","Saturn","Rahu","Ketu"];
const shortNames = ["Asc","Su","Mo","Ma","Me","Ju","Ve","Sa","Ra","Ke"];
const slots = [[1,2],[1,3],[1,4],[2,4],[3,4],[4,4],[4,3],[4,2],[4,1],[3,1],[2,1],[1,1]];
let placeName = "";
let revision = 0;
function invalidate() {
  revision++;
  el("output").hidden = true;
  el("title").textContent = "Birth chart";
  el("subtitle").textContent = "Enter a date, time and birthplace to calculate your chart.";
  el("error").textContent = "";
}
el("birth").addEventListener("input", invalidate);
function clearPlace() {
  placeName = "";
  for (const key of ["zone","latitude","longitude"]) el(key).value = "";
  el("place").textContent = "";
}
let searchVersion = 0;
async function findPlace(online=false) {
  const version = ++searchVersion;
  if(!online) clearPlace();
  const q = el("query").value.trim();
  const list = el("matches");
  list.replaceChildren();
  if (q.length < 2) return;
  let matches;
  try {
    if(online){
      list.textContent="Looking up place…";
      const params=new URLSearchParams({name:q,count:"12",language:"en",format:"json"});
      const response=await fetch("https://geocoding-api.open-meteo.com/v1/search?"+params);
      if(!response.ok)throw Error("Online lookup failed. The offline atlas remains available.");
      matches=((await response.json()).results||[]).map(r=>[r.name,r.country||r.country_code,r.latitude,r.longitude,r.timezone||"",r.admin1||""]);
    }else matches=await window.webkit.messageHandlers.atlas.postMessage(q);
  }
  catch (error) { if (searchVersion === version) list.textContent = error.message; return; }
  if (version !== searchVersion) return;
  for (const [name,country,lat,lon,zone,region] of matches) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = name + ", " + country;
    const info = document.createElement("small");
    info.textContent = [region,lat,lon,zone].join(" · ");
    button.append(info);
    button.onclick = () => {
      invalidate();
      placeName = name + ", " + country;
      el("query").value = name;
      el("place").textContent = placeName + " · " + zone;
      el("latitude").value = lat;
      el("longitude").value = lon;
      el("zone").value = zone;
      list.replaceChildren();
      if (!zone) el("manual").open = true;
    };
    list.append(button);
  }
  if (!matches.length) list.textContent = "No city found. Enter coordinates and time zone below.";
}
el("query").addEventListener("input",()=>findPlace());
el("onlinePlace").onclick=()=>findPlace(true);
for (const key of ["latitude","longitude","zone"]) {
  el(key).oninput = () => {
    placeName = ""; el("query").value = ""; el("place").textContent = ""; el("matches").replaceChildren();
  };
  el(key).addEventListener("invalid", () => { el("manual").open = true; });
}
function node(tag, text, className) {
  const item = document.createElement(tag);
  item.textContent = text;
  if (className) item.className = className;
  return item;
}
const chartNames = {1:"Rashi",2:"Hora",3:"Drekkana",4:"Chaturthamsha",7:"Saptamsha",9:"Navamsha",10:"Dashamsha",12:"Dwadashamsha",16:"Shodashamsha",20:"Vimshamsha",24:"Chaturvimshamsha",27:"Nakshatramsha",30:"Trimshamsha",40:"Khavedamsha",45:"Akshavedamsha",60:"Shashtiamsha",81:"Nava Navamsha",108:"Ashtottaramsha",144:"Dwadasa Dwadasamsha",150:"Nadiamsha"};
let currentChart;
el("division").onchange = () => { if (currentChart) draw(currentChart); };

function drawGrid(positions, division) {
  const rashi = positions.map(p => Math.floor(p / 30));
  if(el("layout").value==="North Indian") return northGrid(rashi,division);
  const grid = node("div","","chart-grid");
  const center = node("div",chartNames[division],"center");
  center.append(node("small","D"+division+" · Lahiri"));
  grid.append(center);
  signs.forEach((sign,i) => {
    const cell = node("div","","cell" + (rashi[0] === i ? " asc" : ""));
    cell.style.gridArea = slots[i].join(" / ");
    cell.append(node("small",sign),node("span",shortNames.filter((_,j) => rashi[j] === i).join(" · ")));
    grid.append(cell);
  });
  return grid;
}

function draw(chart) {
  currentChart = chart;
  const compare = el("division").value === "all";
  const divisions = compare ? [1,9,7] : [Number(el("division").value)];
  const grid = el("grid");
  grid.replaceChildren();
  grid.classList.toggle("compare", compare);
  // For classical D7 and D9, multiplying the longitude reproduces their sign sequences.
  const charts = divisions.map(division => chart.vargas[division]);
  charts.forEach((positions,i) => grid.append(drawGrid(positions, divisions[i])));
  const labels = compare ? ["Body or point","D1 sign","D9 sign","D7 sign"] :
    ["Body or point","Sign","Degree in D"+divisions[0]+" sign","House"];
  el("columns").replaceChildren(...labels.map(label => node("th",label)));
  const rows = el("bodies");
  rows.replaceChildren();
  bodies.forEach((name,i) => {
    const row = node("tr","");
    row.append(node("td",name));
    if (compare) {
      for (const positions of charts) row.append(node("td", signs[Math.floor(positions[i]/30)]));
    } else {
      const positions = charts[0];
      const sign = Math.floor(positions[i]/30);
      const arc = Math.floor((positions[i] % 30)*3600);
      const angle = Math.floor(arc/3600)+"° "+Math.floor(arc/60)%60+"′ "+(arc%60)+"″";
      const house = 1+(sign-Math.floor(positions[0]/30)+12)%12;
      for (const value of [signs[sign],angle,house]) row.append(node("td",value));
    }
    rows.append(row);
  });
  el("title").textContent = el("name").value.trim() || "Birth chart";
  el("subtitle").textContent = [el("day").value,el("clock").value,placeName || el("latitude").value+", "+el("longitude").value].join(" · ");
  el("instant").textContent = el("zone").value + " · Universal time " + chart.utc.replace("T"," ").replace("Z"," UTC");
  el("output").hidden = false;
}
el("birth").onsubmit = async event => {
  event.preventDefault();
  const ticket = ++revision;
  el("error").textContent = "";
  try {
    const chart = await window.webkit.messageHandlers.chart.postMessage({
      day:el("day").value, clock:el("clock").value, zone:el("zone").value.trim(),
      calendar:el("calendar").value, clockRule:el("clockRule").value, fixedOffset:Number(el("fixedOffset").value), occurrence:el("occurrence").value, latitude:Number(el("latitude").value), longitude:Number(el("longitude").value)
    });
    if (ticket !== revision) return;
    chart.vargas = await window.webkit.messageHandlers.study.postMessage({...chart, action:"vargas", latitude:Number(el("latitude").value),longitude:Number(el("longitude").value)});
    if (ticket === revision) { draw(chart); calculated(); }
  } catch (error) {
    if (ticket !== revision) return;
    el("error").textContent = error.message || String(error);
    if (el("error").textContent.includes("twice")) el("repeated").open = true;
  }
};

const preview = drawGrid([], 1);
const previewTitle = preview.querySelector(".center");
previewTitle.replaceChildren(node("span","Rashi"),node("small","Chart preview"));
el("chartPreview").append(preview);
