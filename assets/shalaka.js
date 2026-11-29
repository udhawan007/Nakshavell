const syllables = ["सु","प्र","उ","बि","हो","मु","ग","ब","सु","नु","बि","घ","धि","इ","द","र","रु","फ","सि","सि","रहिं","बस","हि","मं","ल","न","ल","य","न","अं","सुज","सो","ग","सु","कु","म","स","ग","त","न","इ","ल","धा","बे","नो","त्य","र","न","कु","जो","म","रि","र","र","अ","की","हो","सं","रा","य","पु","सु","थ","सी","जे","इ","ग","म","सं","क","रे","हो","स","स","नि","त","र","त","र","स","हुँ","ह","ब","ब","प","चि","स","हिं","स","तु","म","का","⊤","र","र","म","मि","मी","म्हा","⊤","जा","हू","हीं","⊤","⊤","ता","रा","रे","री","हृ","का","फ","खा","जू","ई","र","रा","पू","द","ल","नि","को","जो","गो","न","मु","जि","यँ","ने","मनि","क","ज","प","स","ल","हि","रा","मि","स","रि","ग","द","न्मु","ख","म","खि","जि","म","त","जं","सिं","ख","नु","न","को","मि","निज","र्क","ग","धु","ध","सु","का","स","र","गु","ब","म","अ","रि","नि","म","ल","⊤","न","ढ़","ती","न","क","भ","ना","पु","व","अ","⊤","र","ल","⊤","ए","तु","र","न","नु","वै","थ","सि","हुँ","सु","म्ह","रा","र","स","स","र","त","न","ख","⊤","ज","⊤","र","⊤","⊤","ला","धी","⊤","री","⊤","हू","हीं","खा","जू","ई","रा","रे"];
// The traditional 15 × 15 Ramcharitmanas grid. Each ninth cell belongs to one verse.
// Grid reference: https://www.drikpanchang.com/prashnavali/rama-shalaka.html
const shalaka = document.getElementById("shalakaGrid");
for (const [index, part] of syllables.entries()) {
  const button = document.createElement("button");
  button.textContent = part;
  button.type = "button";
  button.onclick = () => {
    const sequence = Array.from({length:25},(_,j)=>(index+j*9)%225);
    for(const [i,cell] of [...shalaka.children].entries()) cell.classList.toggle("chosen",sequence.includes(i));
    const first=index%9;
    const verse=Array.from({length:25},(_,j)=>syllables[first+j*9]).join("").replaceAll("⊤","ा");
    document.getElementById("shalakaVerse").textContent=verse;
  };
  shalaka.append(button);
}
