// =============================================================================
// ÅLDERSINFO: liten infoknapp under en figur (2026-12-07)
// =============================================================================
// Rapporten redovisar dagbefolkningen för 20–64 år där det går. Där källan har ett
// annat åldersspann sägs det med en liten knapp i figurens fot: etiketten syns alltid
// ("Gäller 15–74 år"), förklaringen fälls ut vid klick.
//
// Användning i en OJS-cell (ingen beräkning, bara en inramning av figuren):
//   import { medInfo } from "../js/lib/aldersinfo.js";
//   medInfo(lollipop(data, opts), { etikett: "Gäller 16–69 år", text: "Yrkesregistret …" })
//
// Fungerar med alla moduler som bygger på skapaRam (grafRam.js): knappen läggs i
// .graf-footer före källraden. Saknas foten läggs den sist i noden.

let lopnr = 0;

export function medInfo(node, { etikett, text } = {}) {
  if (!node || !etikett) return node;
  const id = `graf-info-${++lopnr}`;

  const rad = document.createElement("div");
  rad.className = "graf-info";

  const knapp = document.createElement("button");
  knapp.type = "button";
  knapp.className = "graf-info-knapp";
  knapp.setAttribute("aria-expanded", "false");
  knapp.setAttribute("aria-controls", id);
  const ikon = document.createElement("span");
  ikon.className = "graf-info-i";
  ikon.setAttribute("aria-hidden", "true");
  ikon.textContent = "i";
  const namn = document.createElement("span");
  namn.textContent = etikett;
  knapp.append(ikon, namn);
  rad.append(knapp);

  if (text) {
    const forklaring = document.createElement("p");
    forklaring.className = "graf-info-text";
    forklaring.id = id;
    forklaring.hidden = true;
    forklaring.textContent = text;
    rad.append(forklaring);
    knapp.addEventListener("click", () => {
      const oppen = knapp.getAttribute("aria-expanded") === "true";
      knapp.setAttribute("aria-expanded", oppen ? "false" : "true");
      forklaring.hidden = oppen;
    });
  } else {
    knapp.disabled = true;
  }

  const fot = node.querySelector ? node.querySelector(".graf-footer") : null;
  if (fot) {
    const kalla = fot.querySelector(".graf-caption");
    if (kalla) fot.insertBefore(rad, kalla); else fot.append(rad);
  } else if (node.append) {
    rad.classList.add("graf-info--fri");
    node.append(rad);
  }
  return node;
}
