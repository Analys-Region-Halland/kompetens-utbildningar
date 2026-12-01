// =============================================================================
// VYVÄXEL — flera vyer av samma figur bakom en flikgrupp, t.ex. "Utveckling över tid"
// (linjediagram) och "Länen 2024" (lollipop). Ny 2026-11-17 (översynen av kapitel 01).
//
// Varje vy ritas av en vanlig grafmodul. Växeln lägger sin flikgrupp först i modulens
// flikrad (eller skapar en flikrad om modulen saknar en) och byter hela figuren vid
// klick. Bara den aktiva vyn finns i dokumentet, så figuren räknas som EN figur av
// js/toc.js. En vy ritas första gången den visas och behåller sedan sitt läge (valt
// mått, markerade regioner) när läsaren växlar fram och tillbaka.
//
// Första vyn är den som syns utan klick (grafregel 6.4): lägg jämförelsen över tid där.
// Ge vyerna samma titel, så att figuren behåller sitt id (graf-<titel>) i alla vyer.
//
//   vyvaxel([
//     { label: "Utveckling över tid", render: () => linjediagram(data, { … }) },
//     { label: "Länen 2024",          render: () => lollipop(lan, { horizontal: true, … }) }
//   ], { label: "Visa" })
// =============================================================================

export function vyvaxel(vyer, { label = "Visa", start = 0 } = {}) {
  const hallare = document.createElement("div");
  hallare.className = "graf-vyvaxel";
  const ritade = new Map();

  const flikgrupp = (aktiv) => {
    const grp = document.createElement("div");
    grp.className = "graf-flikgrupp graf-flikgrupp--vy";
    if (label) {
      const etikett = document.createElement("span");
      etikett.className = "graf-flik-etikett";
      etikett.textContent = label;
      grp.appendChild(etikett);
    }
    const lista = document.createElement("div");
    lista.className = "graf-flik-lista";
    lista.setAttribute("role", "tablist");
    lista.setAttribute("aria-label", label || "Välj vy");
    vyer.forEach((v, i) => {
      const knapp = document.createElement("button");
      knapp.type = "button";
      knapp.setAttribute("role", "tab");
      knapp.className = "graf-flik" + (i === aktiv ? " aktiv" : "");
      knapp.setAttribute("aria-selected", i === aktiv ? "true" : "false");
      knapp.textContent = v.label;
      knapp.addEventListener("click", () => { if (i !== aktiv) visa(i); });
      lista.appendChild(knapp);
    });
    grp.appendChild(lista);
    return grp;
  };

  function visa(i) {
    let el = ritade.get(i);
    if (!el) {
      el = vyer[i].render();
      const ram = el.classList && el.classList.contains("graf-container") ? el : el.querySelector(".graf-container");
      if (ram) {
        let rad = ram.querySelector(":scope > .graf-flikar");
        if (!rad) {
          rad = document.createElement("div");
          rad.className = "graf-flikar";
          ram.insertBefore(rad, ram.querySelector(":scope > .graf-legend-chips, :scope > .graf-body"));
        }
        rad.insertBefore(flikgrupp(i), rad.firstChild);
      }
      ritade.set(i, el);
    }
    hallare.replaceChildren(el);
  }

  visa(start);
  return hallare;
}
