"use strict";
const fields = ["name","day","clock","query","latitude","longitude","zone","occurrence","calendar","clockRule","fixedOffset","notes","tags"];
const sessionKey = "jyotish-desk.chart.";
const newId = () => crypto.randomUUID();
let openCharts = new Map(), active = newId(), events = [], originalTime = null, runningStudy = 0;
const blank = {calendar:"Gregorian",clockRule:"zone",fixedOffset:"0",occurrence:""};
const send = (key,payload) => window.webkit.messageHandlers[key].postMessage(payload);
const status = text => { el("fileStatus").textContent = text; };
function snapshot() {
  return {...Object.fromEntries(fields.map(k=>[k,el(k).value])),id:active,place:placeName,events:events.slice()};
}
function saved() {
  return Object.keys(localStorage).filter(k=>k.startsWith(sessionKey)).map(k=>JSON.parse(localStorage.getItem(k)));
}
function choose(select,value,label) { select.append(new Option(label,value)); }
function refreshLibrary() {
  const q=el("librarySearch").value.toLocaleLowerCase();
  const menu=el("library"); menu.replaceChildren(new Option("Choose a saved chart",""));
  for (const r of saved().sort((a,b)=>a.name.localeCompare(b.name))) {
    if ([r.name,r.tags,r.place,...r.events.map(e=>e.text)].join(" ").toLocaleLowerCase().includes(q)) choose(menu,r.id,(r.name||r.place||"Chart")+" · "+r.day);
  }
}
function tabs() {
  const list=el("sessions"); list.replaceChildren();
  for (const [id,r] of openCharts) {
    const button=node("button",r.name||r.place||"New chart");
    button.disabled=id===active; button.onclick=()=>loadRecord(r); list.append(button);
    if(openCharts.size>1) {
      const close=node("button","×");close.title="Close "+button.textContent;
      close.onclick=()=>{
        const record=id===active?snapshot():openCharts.get(id);
        if(record.day && JSON.stringify(record)!==localStorage.getItem(sessionKey+id) && !confirm("Close this chart and discard its unsaved edits?")) return;
        openCharts.delete(id);
        if(id===active){active="";loadRecord(openCharts.values().next().value);} else tabs();
      };list.append(close);
    }
  }
}
function showEvents() {
  const list=el("eventList");list.replaceChildren();
  for(const event of events) {
    const item=node("li","");const button=node("button",event.day+" · "+event.text);
    button.type="button";button.onclick=()=>{el("eventDate").value=event.day;el("study").value="dashas";studyControls();if(!el("output").hidden) el("runStudy").click();};
    item.append(button);list.append(item);
  }
}
function loadRecord(r) {
  if(active) openCharts.set(active,snapshot());
  if(!openCharts.has(r.id) && openCharts.size>=6) {status("Six charts are open. Close a tab to open another."); return;}
  invalidate(); active=r.id;events=r.events?.slice()||[];placeName=r.place||"";originalTime=null;
  el("day").type=r.calendar==="Julian"?"text":"date";
  for(const k of fields) el(k).value=r[k]??blank[k]??"";
  el("zone").required=el("clockRule").value==="zone";el("place").textContent=placeName;el("matches").replaceChildren();searchVersion++;
  el("eventDate").value=r.day||"";el("studyResults").replaceChildren();showEvents();
  openCharts.set(active,snapshot());tabs();status("");
  if(r.day && r.clock && el("birth").checkValidity()) el("birth").requestSubmit();
}
el("librarySearch").oninput=refreshLibrary;
el("library").onchange=()=>{const r=saved().find(r=>r.id===el("library").value);if(r) loadRecord(r);};
el("newRecord").onclick=()=>loadRecord({id:newId()});
el("saveRecord").onclick=()=>{
  if(!el("birth").reportValidity()) return;
  const r=snapshot();localStorage.setItem(sessionKey+active,JSON.stringify(r));openCharts.set(active,r);tabs();refreshLibrary();status("Saved on this Mac.");
};
el("addEvent").onclick=()=>{
  const day=el("lifeDate").value,text=el("lifeText").value.trim();
  if(!day||!text){status("Enter an event date and description.");return;}
  events.push({day,text});el("lifeText").value="";showEvents();status("Event added. Save the chart to keep it.");
};
el("clockRule").onchange=()=>{el("zone").required=el("clockRule").value==="zone";};
function localParts(date,zone) {
  const parts=new Intl.DateTimeFormat("en-CA",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}).formatToParts(date);
  const p=Object.fromEntries(parts.map(i=>[i.type,i.value]));
  return [p.year+"-"+p.month+"-"+p.day,p.hour+":"+p.minute+":"+p.second];
}
el("now").onclick=()=>{
  const zone=el("zone").value||Intl.DateTimeFormat().resolvedOptions().timeZone;
  try {
    [el("day").value,el("clock").value]=localParts(new Date(),zone);
    el("zone").value=zone;el("clockRule").value="zone";el("calendar").value="Gregorian";el("zone").required=true;
    originalTime=null;invalidate();if(el("birth").checkValidity()) el("birth").requestSubmit();else status("Choose a birthplace to calculate the current chart.");
  } catch(e){status(e.message);}
};
for(const seconds of [1,5,10,15,30,60,120,300,600,3600]) choose(el("step"),seconds,seconds<60?seconds+" seconds":seconds/60+" minutes");
async function shift(delta) {
  if(!originalTime) originalTime=[el("day").value,el("clock").value,el("occurrence").value];
  if(el("calendar").value==="Julian"){status("Use the Gregorian date for clock-step trials.");return;}
  const date=new Date(new Date(currentChart.utc).getTime()+delta*1000);
  if(el("clockRule").value==="zone"){
    const zone=el("zone").value;[el("day").value,el("clock").value]=localParts(date,zone);
    // Resolve which occurrence the target instant belongs to if the clock repeats.
    const first=await send("chart",{day:el("day").value,clock:el("clock").value,zone,occurrence:"first",latitude:Number(el("latitude").value),longitude:Number(el("longitude").value)});
    el("occurrence").value=Math.abs(new Date(first.utc)-date)<1000?"first":"second";
  }else{[el("day").value,el("clock").value]=localParts(new Date(date.getTime()+currentChart.offset*1000),"UTC");}
  invalidate();el("birth").requestSubmit();
}
el("earlier").onclick=()=>shift(-Number(el("step").value)).catch(e=>status(e.message));el("later").onclick=()=>shift(Number(el("step").value)).catch(e=>status(e.message));
el("restore").onclick=()=>{if(originalTime){[el("day").value,el("clock").value,el("occurrence").value]=originalTime;originalTime=null;invalidate();el("birth").requestSubmit();}};
const studies={longitude:"Longitudes, lunar mansions and quarters",variants:"Compare divisional methods and Amsha rulers",boundary:"Exact ascendant boundaries for birth-time trials",panchang:"Panchang · birth calendar",dashas:"Dasha periods and comparison",entry:"Dasha Pravesha · period entry charts",strength:"Planet and house strengths",ashtaka:"Ashtakavarga and contributors",points:"Special ascendants, Upagrahas, Sphutas and Arudhas",yogas:"Calculate Yogas",annual:"Tajaka annual charts",transit:"Transits, stations, ingresses and eclipses",mundane:"Mundane calendar · solar and lunar events",jaimini:"Jaimini and planet details"};
const systems=["Compare systems","Vimshottari","Yogini","Chara","Kalachakra","Narayana","Sthira","Chakra","Nirayana Shoola","Padnavamsha","Mandook","Shasti Hayani","Dwadashottari","Chaturashiti Sama","Dwisaptati Sama","Shodashottari"];
for(const [k,v] of Object.entries(studies)) choose(el("study"),k,v);
for(const name of systems) choose(el("system"),name,name);
el("system").value="Vimshottari";
function studyControls() {
  runningStudy++;
  el("factorLabel").hidden=!["variants","boundary"].includes(el("study").value);
  el("transitControls").hidden=!["transit","mundane"].includes(el("study").value);el("planet1").parentElement.parentElement.hidden=el("study").value==="mundane";
  el("systemLabel").hidden=!["dashas","entry"].includes(el("study").value);el("yearLabel").hidden=el("systemLabel").hidden;el("depthLabel").hidden=el("study").value!=="entry";
  el("timingControls").hidden=!["dashas","entry","annual","transit","mundane"].includes(el("study").value);
  el("studyResults").replaceChildren();el("studyStatus").textContent="";
}
for(const [n,label] of Object.entries(chartNames)) choose(el("factor"),n,"D"+n+" · "+label);
el("factor").value=9;
for(const id of ["planet1","planet2"]) for(const [i,n] of bodies.slice(1,9).entries()) choose(el(id),i,n);
el("planet1").value=1;el("layout").onchange=()=>draw(currentChart);
for(const key of ["study","system","eventDate","planet1","planet2","searchDays","factor","yearLength","depth"]) el(key).onchange=studyControls;
function calculated() {
  if(!el("eventDate").value) el("eventDate").value=el("day").value;
  studyControls();openCharts.set(active,snapshot());tabs();
}
function researchInput(action) {
  return {...snapshot(),...currentChart,latitude:Number(el("latitude").value),longitude:Number(el("longitude").value),action,depth:el("depth").value,yearLength:el("yearLength").value,factor:Number(el("factor").value),planet1:Number(el("planet1").value),planet2:Number(el("planet2").value),days:Number(el("searchDays").value),system:el("system").value,eventDate:el("eventDate").value};
}
el("runStudy").onclick=async()=>{
  const ticket=++runningStudy, chartRevision=revision;
  el("studyResults").replaceChildren();el("studyStatus").textContent="Calculating…";
  try{
    const tables=await send("study",researchInput(el("study").value));
    if(ticket!==runningStudy||chartRevision!==revision) return;
    for(const t of tables){
      const section=node("section","","result"),table=node("table",""),head=node("tr","");
      for(const c of t.columns) head.append(node("th",c));
      table.createTHead().append(head);
      for(const r of t.rows){const row=table.insertRow();for(const v of r)row.append(node("td",v));}
      section.append(node("h3",t.title),table);
      if(el("study").value==="boundary"){
        for(const [direction,utc] of t.rows){
          const button=node("button","Try the "+direction.toLowerCase()+" boundary");
          button.onclick=()=>{const exact=Date.parse(utc.replace(" ","T")+"Z")/1000;
            const seconds=direction==="Earlier"?Math.ceil(exact)-1:Math.floor(exact)+1;
            shift(seconds-new Date(currentChart.utc).getTime()/1000).catch(e=>status(e.message));};
          section.append(button);
        }
      }
      el("studyResults").append(section);
    }
    el("studyStatus").textContent=tables.some(t=>t.rows.length)?"":"No results for this date.";
  }catch(e){if(ticket===runningStudy) el("studyStatus").textContent=e.message;}
};
for(const [n,name] of Object.entries(chartNames)) if(![1,7,9].includes(Number(n))) choose(el("division"),n,"D"+n+" · "+name);
function base64(s){const bytes=new TextEncoder().encode(s);let raw="";for(const b of bytes)raw+=String.fromCharCode(b);return btoa(raw);}
async function write(format,data){
  await send("saveExport",{format,data,name:el("name").value.trim()||"Jyotish charts"});
}
el("pdf").onclick=()=>send("print",{}).catch(e=>status(e.message));
const exportRecords=()=>[...saved().filter(r=>r.id!==active),snapshot()];
el("backup").onclick=()=>write("json",base64(JSON.stringify({format:"Jyotish Desk 1",charts:exportRecords()},null,2))).catch(e=>status(e.message));
el("excel").onclick=async()=>{try{const data=await send("study",{action:"excel",charts:exportRecords()});await write("xlsx",data.data);}catch(e){status(e.message);}};
async function chartImage(){
    const views=el("division").value==="all"?[1,9,7]:[Number(el("division").value)];
    const canvas=document.createElement("canvas");const scale=4;canvas.width=720*scale;canvas.height=(70+540*views.length)*scale;
    const ctx=canvas.getContext("2d");ctx.scale(scale,scale);ctx.fillStyle="#fffdfa";ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle="#302341";ctx.font="24px Georgia";ctx.fillText(el("title").textContent,18,30);ctx.font="15px sans-serif";ctx.fillText(el("subtitle").textContent,18,56);
    for(const [k,v] of views.entries()){const top=68+540*k;
      if(el("layout").value==="North Indian"){
        ctx.fillStyle="#302341";ctx.font="18px Georgia";ctx.fillText("D"+v+" · "+chartNames[v],18,top+20);
        const vector=el("grid").querySelectorAll("svg")[k].cloneNode(true);
        vector.setAttribute("width",570*scale);vector.setAttribute("height",494*scale);
        const img=new Image();img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(new XMLSerializer().serializeToString(vector));
        await img.decode();ctx.drawImage(img,75,top+25,570,494);continue;
      }
      const p=currentChart.vargas[v].map(x=>Math.floor(x/30));
      slots.forEach(([r,c],i)=>{const x=15+(c-1)*172,y=top+(r-1)*130;
        ctx.fillStyle=p[0]===i?"#fbe5ce":"#fffdfa";ctx.fillRect(x,y,172,130);ctx.strokeRect(x,y,172,130);
        ctx.fillStyle="#302341";ctx.font="15px sans-serif";ctx.fillText(signs[i],x+8,y+26);
        const labels=shortNames.filter((_,j)=>p[j]===i);ctx.fillText(labels.slice(0,5).join(" "),x+8,y+57);ctx.fillText(labels.slice(5).join(" "),x+8,y+83);});
      ctx.font="25px Georgia";ctx.fillText("D"+v+" · "+chartNames[v],195,top+263);
    }
    return canvas;
}
el("image").onclick=async()=>{
  try{const canvas=await chartImage();await write("png",canvas.toDataURL().split(",")[1]);
  }catch(e){status(e.message);}
};
el("importRecord").onclick=()=>el("sourceFile").click();
el("sourceFile").onchange=async()=>{
  const file=el("sourceFile").files[0];if(!file)return;
  try{
    const text=await file.text();
    let records;
    if(file.name.toLowerCase().endsWith(".jhd")) records=[await send("study",{action:"jhd",text,name:file.name.slice(0,-4)})];
    else if(file.name.toLowerCase().endsWith(".xml")) records=await send("study",{action:"plxml",text,name:file.name});
    else {
      const data=JSON.parse(text);
      if(data.format==="Jyotish Desk 1" && Array.isArray(data.charts)) records=data.charts;
      else {
        const list=Array.isArray(data)?data:(data.charts||data.records||[data.record||data.chart||data]);
        records=list.map(record=>{
          const b=record.birth||record.chart?.birth;
          if(!b||!b.date||!b.time||b.latitude==null||b.longitude==null||!/^\d{4}-\d{2}-\d{2}$/.test(b.date))throw Error("This chart file has an unrecognized birth-record layout.");
          const standard=String(b.time_standard||"zone").toLowerCase();
          const mode=standard==="fixed"?"offset":standard==="lmt"?"mean":"zone";
          if(mode==="zone" && !b.timezone)throw Error("The imported record needs a confirmed birth time zone.");
          let h=String(b.utc_offset??"0");const off=h.match(/^([+-]?)(\d{1,2}):(\d{2})$/);
          if(off)h=String((off[1]==="-"?-1:1)*(Number(off[2])+Number(off[3])/60));
          if(!Number.isFinite(Number(h)))throw Error("Unsupported recorded offset.");
          return {...blank,name:b.name||record.name||"",day:b.date,clock:b.time,place:b.place||"",zone:b.timezone||"",latitude:String(b.latitude),
              longitude:String(b.longitude),clockRule:mode,fixedOffset:h,calendar:String(b.calendar).toLowerCase()==="julian"?"Julian":"Gregorian",
              occurrence:b.fold===0?"first":b.fold===1?"second":"",notes:String(record.notes||""),tags:[record.tags||""].flat().join(", "),
              events:(record.events||[]).map(e=>({day:e.date||"",text:[e.title||e.type,e.notes].filter(Boolean).join(" · ")}))};
        });
      }
    }
    const imported=records.map(r=>{if(!r||typeof r.day!=="string"||!r.clock||!Number.isFinite(Number(r.latitude))||!Number.isFinite(Number(r.longitude))||!Array.isArray(r.events))throw Error("The chart file is missing required fields.");return {...blank,...r,id:newId()};});
    if(!file.name.toLowerCase().endsWith(".json")){
      const r=imported[0];if(!confirm("Import "+imported.length+" record(s)? First chart: "+r.name+"?\n"+r.day+" at "+r.clock+" · UTC offset "+r.fixedOffset+" hours\n"+r.place+" · "+r.latitude+", "+r.longitude))return;
    }
    for(const r of imported)localStorage.setItem(sessionKey+r.id,JSON.stringify(r));
    refreshLibrary();if(imported.length)loadRecord(imported[0]);status("Imported "+imported.length+" chart(s).");
  }catch(e){status(e.message);}finally{el("sourceFile").value="";}
};
openCharts.set(active,snapshot());tabs();refreshLibrary();studyControls();
function northGrid(rashi,division) {
  const box=node("div","","north");
  const make=(tag,attrs,text="")=>{
    const item=document.createElementNS("http://www.w3.org/2000/svg",tag);
    for(const [name,value] of Object.entries(attrs))item.setAttribute(name,value);
    item.textContent=text;return item;
  };
  const title="D"+division+" · "+chartNames[division];
  const svg=make("svg",{viewBox:"0 0 600 520",width:600,height:520,role:"img","aria-label":title});
  svg.append(make("title",{},title),
    make("rect",{width:600,height:520,fill:"#fffdfa"}),
    make("path",{d:"M300 0 450 130 300 260 150 130Z",fill:"#fbe5ce"}),
    make("path",{d:"M1 1H599V519H1Z M0 0L600 520 M600 0L0 520 M300 0L600 260 300 520 0 260Z",fill:"none",stroke:"#827993","stroke-width":1.4}));
  const spots=[[300,125],[148,50],[68,124],[148,255],[68,390],[148,463],[300,390],[452,463],[532,390],[452,255],[532,124],[452,50]];
  spots.forEach(([x,y],i)=>{
    const sign=(rashi[0]+i)%12;
    const font={"text-anchor":"middle","font-family":"Helvetica Neue, sans-serif",fill:"#2a213c",x};
    svg.append(make("text",{...font,y:y-8,"font-size":18},signs[sign]));
    const labels=shortNames.filter((_,j)=>rashi[j]===sign);
    for(let j=0;j<labels.length;j+=3)svg.append(make("text",{...font,y:y+13+6*j,"font-size":16,"font-weight":650},labels.slice(j,j+3).join(" · ")));
  });
  box.append(node("h3",title),svg);return box;
}
el("calendar").onchange=()=>{const val=el("day").value;el("day").type=el("calendar").value==="Julian"?"text":"date";el("day").value=val;el("day").placeholder="YYYY-MM-DD";};


el("bodies").onclick=event=>{
  const row=event.target.closest("tr");
  if(!row)return;
  const idx=[...el("bodies").children].indexOf(row);
  if(idx<0)return;
  const views=el("division").value==="all"?[1,9,7]:[Number(el("division").value)];
  for(const [i,grid] of [...el("grid").querySelectorAll(".chart-grid")].entries()){
    [...grid.querySelectorAll(".cell")].forEach((cell,s)=>cell.classList.toggle("tracked",s===Math.floor(currentChart.vargas[views[i]][idx]/30)));
  }
  [...el("bodies").children].forEach(x=>x.classList.toggle("tracked",x===row));
};

el("pasteRecord").onclick=()=>{
  const lines=el("pasted").value.trim().split(/\r?\n/), values={};
  for(const line of lines){
    const match=line.match(/^([^:\t]+?)\s*(?::|\t)\s*(.*)$/);
    if(match) values[match[1].toLowerCase().trim()]=match[2].trim();
  }
  const day=values.date||values["birth date"],clock=values.time||values["birth time"];
  const zone=values["time zone"]||values.timezone;
  const lat=values.latitude,lon=values.longitude;
  const error=el("pasteStatus");
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day||"")||!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(clock||"")||
     !zone||!lat||!lon||!Number.isFinite(+lat)||!Number.isFinite(+lon)||Math.abs(+lat)>=90||Math.abs(+lon)>180){
    error.textContent="A single date, exact clock time, time zone, and numeric coordinates are required.";return;
  }
  if(/unknown time|time unknown|time range|unconfirmed|placeholder noon/i.test(el("pasted").value)){
    error.textContent="The record describes an uncertain time. Confirm it with the original source first.";return;
  }
  try{new Intl.DateTimeFormat("en",{timeZone:zone});}catch(e){error.textContent="The time-zone name is unrecognized.";return;}
  const preview=[values.name||"Birth chart",day,clock,zone,lat+", "+lon].join(" · ");
  if(!confirm("Open the following birth record?\n"+preview))return;
  loadRecord({...blank,id:newId(),name:values.name||"",day,clock,latitude:lat,longitude:lon,zone,
    place:values.place||"",notes:[values.source||values["data source"],values["rodden rating"]].filter(Boolean).join(" · "),events:[]});
  error.textContent="Record opened for review.";
};
