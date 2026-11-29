const waitFor = async (test, reason) => {
  for(let i=0;i<400;i++){if(test()) return;await new Promise(r=>setTimeout(r,50));}
  throw Error(reason+" "+el("error").textContent+" "+el("studyStatus").textContent);
};
el("query").value="New Delhi";el("query").dispatchEvent(new Event("input",{bubbles:true}));
await waitFor(()=>el("matches").querySelector("button"),"Atlas search");
el("matches").querySelector("button").click();
el("name").value="Synthetic QA";
el("day").value="2000-01-01";el("clock").value="17:30:00";el("birth").requestSubmit();
await waitFor(()=>!el("output").hidden,"Birth chart");
if(!el("instant").textContent.includes("12:00:00 UTC")) throw Error("Incorrect birth time");
for(const n of Object.keys(chartNames)) {
  el("division").value=n;el("division").dispatchEvent(new Event("change"));
  if(el("bodies").children.length!==10 || el("grid").children.length!==1) throw Error("Division "+n);
}
el("layout").value="North Indian";el("layout").dispatchEvent(new Event("change"));
if(!el("grid").querySelector("svg")) throw Error("North Indian diagram");
for (const layout of ["North Indian","South Indian"]){
  el("layout").value=layout;el("layout").dispatchEvent(new Event("change"));
  const png=await chartImage();
  if(png.width!==2880 || png.height!==2440 || !png.toDataURL().startsWith("data:image/png"))throw Error("Chart export "+layout);
}
el("eventDate").value="2025-01-01";
el("system").value="Compare systems";const counts={};
for(const study of Object.keys(studies)){
  el("study").value=study;studyControls();el("runStudy").click();
  await waitFor(()=>el("studyStatus").textContent!=="Calculating…",study);
  const tables=el("studyResults").querySelectorAll("table");
  if(!tables.length)throw Error(study+" "+el("studyStatus").textContent);
  counts[study]=tables[0].rows.length-1;
}
if(counts.dashas!==60)throw Error("Dasha count "+counts.dashas);
const excel=await send("study",{action:"excel",charts:[snapshot()]});
if(!excel.data.startsWith("UEs"))throw Error("Excel format");
el("saveRecord").click();
if(saved().length!==1)throw Error("Chart library save");
el("lifeText").value="Synthetic event";el("lifeDate").value="2010-03-14";el("addEvent").click();el("saveRecord").click();
const record=saved()[0];
if(record.events.length!==1)throw Error("Life event save");
el("newRecord").click();
if(el("day").value)throw Error("New chart form");
loadRecord(record);
await waitFor(()=>!el("output").hidden,"Saved chart reopen");
if(el("name").value!=="Synthetic QA"||el("eventList").children.length!==1)throw Error("Saved details");
el("shalakaGrid").children[0].click();
if(el("shalakaGrid").querySelectorAll(".chosen").length!==25||!el("shalakaVerse").textContent.startsWith("सुनु"))throw Error("Ram Shalaka");
return JSON.stringify(counts);
