// =============================================================================
// UTBILDNINGSVAL — valet i fördjupningen utbildningar/ i två steg (2026-12-01)
//
// Uppdelad 2026-12-01 (Robin: "en tydlig kedja som visar hur det hänger ihop Välj område ->
// Välj utbildning och kort om vad respektive innehåller ... splittra upp nuvarande modul ...
// överblickbart, simpelt och cleant"). Förra formen, en yta med tre delar (områdena, området i
// sammanfattning med lägestabellen, utbildningarna): utbildningar/_backup-2026-12-01-omradeskort/.
// Nu fyra delar, var och en i sin egen cell på sidan:
//
//   vagvisare(vald, { antalOmraden, antalUtbildningar })
//       kedjan överst: 1 Välj utbildningsområde → 2 Välj utbildning, med vad varje steg innehåller
//       och vad som är valt; ett klick på steget leder dit
//   viewof vald = utbildningsval(utbildningar, { nyckel, standard })
//       steg 1: områdena i ett rutnät av valknappar och sökningen. Håller valet: värdet är den
//       valda utbildningen, och ett område väljs alltid med sin största utbildning. Valet speglas
//       i adressen (?utbildning=<namn>) och följer med läsaren som brödsmula (område › utbildning).
//       viewof vald.valj(namn, { rullaDit }) väljer en utbildning utifrån.
//   utbildningslista(vald, { utbildningar, nyckel, onSelect })
//       steg 2: områdets utbildningar, en rad per bedömningsgrupp (SCB 2040), utan tal
//   utforskaVidare(vald)
//       sist på sidan: vägarna tillbaka till de två stegen
//
// Områdets sammanfattning (korten, hovringen och texten) ritas av js/omradesoversikt.js.
// CSS: style.scss, avsnittet UTBILDNINGSVAL.
// =============================================================================

import { h, sv, statusIndex, statusRuta } from "./utbildningsprofil.js";

const lasParam = (p) => { try { return new URLSearchParams(location.search).get(p); } catch { return null; } };
const skrivParam = (p, v) => {
  try { const u = new URL(location.href); u.searchParams.set(p, v); history.replaceState(history.state, "", u); } catch { /* file:// */ }
};
const rulla = (sel, drojsmal = 120) => setTimeout(() => {
  const m = document.querySelector(sel);
  if (m) m.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
}, drojsmal);

const PIL_NER = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2.5v10.5M3.5 8.5L8 13l4.5-4.5"/></svg>';
const PIL_UPP = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 13.5V3M3.5 7.5L8 3l4.5 4.5"/></svg>';
const PIL_HOGER = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h15M13.5 6.5L19 12l-5.5 5.5"/></svg>';
const utbildningsord = (n) => n === 1 ? "utbildning" : "utbildningar";

// Quarto ger knappar och rullistor i OJS-celler Bootstraps stil (btn, btn-quarto, form-select) när
// cellen monteras. Den stilen ger bland annat mörk bakgrund när pekaren hålls över en knapp, och
// den läggs bara på första gången, inte när delarna ritas om. Klasserna tas därför bort igen.
function utanBootstrap(rot) {
  if (!("MutationObserver" in window)) return;
  new MutationObserver((andringar) => andringar.forEach((a) => {
    const c = a.target.classList;
    if (c && (c.contains("btn") || c.contains("form-select"))) c.remove("btn", "btn-quarto", "form-select");
  })).observe(rot, { attributes: true, attributeFilter: ["class"], subtree: true });
}

// =============================================================================
// VÄGVISAREN: kedjan Välj utbildningsområde → Välj utbildning
// =============================================================================
// Två steg sida vid sida med en pil emellan (under varandra när det är smalt). Varje steg har
// numret, vad läsaren gör, vad steget innehåller och vad som är valt just nu. Hela steget är en
// länk ned till sitt avsnitt.
export function vagvisare(vald, { antalOmraden = 11, antalUtbildningar = 110, steg1 = "#utbildningar-val", steg2 = "#utbildningar-valj" } = {}) {
  const steg = (nr, rubrik, text, valt, mal) => h("a", { class: "uv-vag-steg", href: mal,
    onclick: (e) => { e.preventDefault(); rulla(mal, 0); } },
    h("span", { class: "uv-vag-nr", "aria-hidden": "true" }, String(nr)),
    h("span", { class: "uv-vag-kropp" },
      h("span", { class: "uv-vag-rubrik" }, rubrik),
      h("span", { class: "uv-vag-text" }, text),
      h("span", { class: "uv-vag-valt" }, h("span", { class: "uv-vag-valt-etikett" }, "Valt nu"), h("strong", {}, valt))));
  // Ramen är containern: stegens placering följer ramens bredd (en containerfråga kan inte styra
  // elementet som själv är containern)
  const rot = h("nav", { class: "uv-vag", "aria-label": "Fördjupningens två steg" },
    steg(1, "Välj utbildningsområde",
      `${sv(antalOmraden)} områden. Området i sammanfattning: hur många som har utbildningarna och vilka de är, om de leder till arbete, om arbetet motsvarar utbildningen, var de arbetar och SCB:s bedömning för 2040.`,
      vald ? vald.omrade : "–", steg1),
    h("span", { class: "uv-vag-pil", html: PIL_HOGER, "aria-hidden": "true" }),
    steg(2, "Välj utbildning",
      `${sv(antalUtbildningar)} utbildningar. Utbildningen i detalj: den sammanfattande bedömningen, utvecklingen, arbetsmarknaden, yrken och branscher, pendlingen och prognosen till 2040.`,
      vald ? vald.utbildning : "–", steg2));
  return h("div", { class: "uv-vag-ram" }, rot);
}

// Sist på sidan: vägarna tillbaka till valet, för den som har läst klart om en utbildning.
export function utforskaVidare(vald, { rullaVal = "#utbildningar-val", rullaUtb = "#utbildningar-valj" } = {}) {
  if (!vald) return h("div");
  const rot = h("div", { class: "uv-vidare" },
    h("div", { class: "uv-vidare-text" },
      h("div", { class: "uv-vidare-rubrik" }, "Utforska vidare"),
      h("div", {}, "Sidan visar ", h("strong", {}, vald.utbildning), " i området ", h("strong", {}, vald.omrade), ".")),
    h("div", { class: "uv-vidare-knappar" },
      h("button", { type: "button", class: "uv-x-ga uv-x-ga--andra", onclick: () => rulla(rullaVal, 0) },
        h("span", { class: "uv-x-ga-pil", html: PIL_UPP }), h("span", {}, "Välj ett annat område")),
      h("button", { type: "button", class: "uv-x-ga", onclick: () => rulla(rullaUtb, 0) },
        h("span", { class: "uv-x-ga-pil", html: PIL_UPP }), h("span", {}, "Välj en annan utbildning i området"))));
  utanBootstrap(rot);
  return rot;
}

// =============================================================================
// STEG 1: områdena och sökningen. Håller valet.
// =============================================================================
export function utbildningsval(utbildningar, {
  nyckel = [], standard = null, param = "utbildning",
  rullaTill = "#utbildningar-bedomning", rullaVal = "#utbildningar-val", rullaUtb = "#utbildningar-valj"
} = {}) {
  const NY = new Map(nyckel.map((r) => [r.utbildning, r]));
  const omradesnamn = [...new Set(utbildningar.map((u) => u.omrade))];
  const iOmrade = (o) => utbildningar.filter((u) => u.omrade === o);
  const ny = (u) => NY.get(u.utbildning) || {};
  const hitta = (v) => utbildningar.find((p) => p.utbildning === v);
  // Områdets största utbildning: den som visas när läsaren väljer ett område
  const storsta = (o) => iOmrade(o).sort((a, b) => (ny(b).senaste || 0) - (ny(a).senaste || 0))[0];

  let vald = hitta(lasParam(param)) || hitta(standard) || utbildningar[0];

  const rot = h("div", { class: "uv-x" });
  const sokfalt = h("input", { class: "uv-sok-falt", type: "search", placeholder: `Sök bland ${utbildningar.length} utbildningar`, "aria-label": "Sök utbildning", autocomplete: "off" });
  const soktraffar = h("div", { class: "uv-sok-traffar", role: "listbox" });
  const railNamn = h("span", { class: "uv-x-railvaxla-namn" });
  // På smal skärm visas bara det valda området, och knappen fäller ut alla
  const railvaxla = h("button", { type: "button", class: "uv-x-railvaxla", "aria-expanded": "false",
    onclick: () => oppnaRail(!rail.classList.contains("ar-oppen")) }, railNamn, h("span", { class: "uv-x-railvaxla-byt" }, "Byt område"));
  const OMRKNAPP = new Map(omradesnamn.map((namn) => [namn,
    h("button", { type: "button", role: "radio", class: "uv-x-omr", onclick: () => { oppnaRail(false); valjOmrade(namn); } },
      h("span", { class: "uv-radio", "aria-hidden": "true" }),
      h("span", { class: "uv-x-omr-namn" }, namn),
      h("span", { class: "uv-x-omr-antal" }, String(iOmrade(namn).length)))]));
  const omradeslista = h("div", { class: "uv-x-omraden", role: "radiogroup", "aria-label": "Utbildningsområde" }, ...OMRKNAPP.values());
  const rail = h("div", { class: "uv-x-topp" },
    h("div", { class: "uv-x-topphuvud" },
      h("span", { class: "uv-x-ledtext" }, "Välj ett område, eller sök direkt efter en utbildning."),
      h("div", { class: "uv-sok" }, sokfalt, soktraffar)),
    railvaxla, omradeslista);
  function oppnaRail(oppen) { rail.classList.toggle("ar-oppen", oppen); railvaxla.setAttribute("aria-expanded", String(oppen)); }
  omradeslista.addEventListener("keydown", (e) => {
    const steg = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!steg) return;
    const knappar = [...OMRKNAPP.values()], i = knappar.indexOf(document.activeElement);
    if (i < 0) return;
    e.preventDefault();
    knappar[(i + steg + knappar.length) % knappar.length].focus();
  });
  function ritaRail() {
    OMRKNAPP.forEach((knapp, namn) => {
      const ar = namn === vald.omrade;
      knapp.classList.toggle("ar-aktiv", ar);
      knapp.setAttribute("aria-checked", String(ar));
    });
    railNamn.textContent = vald.omrade;
  }

  // Sökningen går över alla områden och väljer utbildningen direkt
  function ritaSok() {
    const q = sokfalt.value.trim().toLowerCase();
    if (!q) { soktraffar.replaceChildren(); soktraffar.classList.remove("ar-oppen"); return; }
    const traffar = utbildningar.filter((u) => u.utbildning.toLowerCase().includes(q)).slice(0, 8);
    soktraffar.replaceChildren(...(traffar.length
      ? traffar.map((u) => h("button", { type: "button", class: "uv-sok-traff", role: "option", onclick: () => { sokfalt.value = ""; ritaSok(); valj(u); } },
          statusRuta(ny(u).bedomning), h("span", { class: "uv-sok-namn" }, u.utbildning), h("span", { class: "uv-sok-omr" }, u.omrade)))
      : [h("div", { class: "uv-sok-tomt" }, "Ingen utbildning har det namnet.")]));
    soktraffar.classList.add("ar-oppen");
  }
  sokfalt.addEventListener("input", ritaSok);
  sokfalt.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { const f = soktraffar.querySelector(".uv-sok-traff"); if (f) f.click(); }
    if (e.key === "Escape") { sokfalt.value = ""; ritaSok(); }
  });

  const ark = h("div", { class: "uv-x-ark uv-x-ark--ensam" }, rail);
  rot.append(ark);

  // ── Brödsmulan: valet följer med läsaren ──
  const krummaOmr = h("button", { type: "button", class: "uv-krumma-omr", title: "Byt utbildningsområde", onclick: () => { stangMeny(); rulla(rullaVal, 0); } });
  const krummaNamn = h("span", { class: "uv-krumma-namn" });
  const krummaUtb = h("button", { type: "button", class: "uv-krumma-utb", "aria-haspopup": "listbox", "aria-expanded": "false",
    onclick: (e) => { e.stopPropagation(); krumma.classList.contains("ar-oppen") ? stangMeny() : oppnaMeny(); } },
    krummaNamn, h("span", { class: "uv-krumma-vaxla", "aria-hidden": "true" }, "Byt"));
  const krummaMeny = h("div", { class: "uv-krumma-meny", role: "listbox" });
  const krumma = h("div", { class: "uv-krumma", "aria-label": "Vald utbildning" },
    krummaOmr, h("span", { class: "uv-krumma-pil", "aria-hidden": "true" }, "›"), krummaUtb, krummaMeny);
  function stangMeny() { krumma.classList.remove("ar-oppen"); krummaUtb.setAttribute("aria-expanded", "false"); }
  function oppnaMeny() {
    const lista = iOmrade(vald.omrade).sort((a, b) => (ny(b).senaste || 0) - (ny(a).senaste || 0));
    krummaMeny.replaceChildren(
      h("div", { class: "uv-krumma-rubrik" }, `Utbildningarna i ${vald.omrade.toLowerCase()}`),
      ...lista.map((u) => h("button", { type: "button", role: "option", class: "uv-krumma-val" + (u === vald ? " ar-vald" : ""), "aria-selected": String(u === vald),
        onclick: () => { stangMeny(); valj(u, { rullaDit: false }); } }, statusRuta(ny(u).bedomning), h("span", {}, u.utbildning))),
      h("button", { type: "button", class: "uv-krumma-annat", onclick: () => { stangMeny(); rulla(rullaVal, 0); } }, "Välj ett annat område"));
    krumma.classList.add("ar-oppen"); krummaUtb.setAttribute("aria-expanded", "true");
  }
  document.addEventListener("click", (e) => { if (!krumma.contains(e.target)) stangMeny(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") stangMeny(); });
  const ritaKrumma = () => { krummaOmr.textContent = vald.omrade; krummaNamn.textContent = vald.utbildning; };

  // ── Valen ──
  // Ett område väljs alltid tillsammans med en utbildning i det: den största. Då visar hela
  // sidan samma område. Innehållet byts på plats, sidan rullar inte.
  function valjOmrade(namn) {
    if (namn !== vald.omrade) valj(storsta(namn), { rullaDit: false });
  }
  function valj(p, { rullaDit = true } = {}) {
    if (typeof p === "string") p = hitta(p);
    if (!p) return;
    if (p !== vald) {
      const aterstall = rullaDit ? null : behallLage();
      vald = p;
      ritaRail(); ritaKrumma();
      skrivParam(param, p.utbildning);
      rot.value = vald;
      rot.dispatchEvent(new Event("input", { bubbles: true }));
      if (aterstall) [60, 250, 600].forEach((ms) => setTimeout(aterstall, ms));
    }
    if (rullaDit) rulla(rullaTill);
  }
  // När valet byts utan att sidan ska rulla ritas avsnitten om och får andra höjder. Läsaren ska
  // stå kvar där den var: rubriken närmast ovanför skärmens överkant hålls på plats.
  function behallLage() {
    let ankare = null;
    for (const r of document.querySelectorAll(".kr-rapport-sektion h2, .kr-rapport-sektion h3")) {
      if (r.getBoundingClientRect().top <= 160) ankare = r; else break;
    }
    if (!ankare) return null;
    const fore = ankare.getBoundingClientRect().top;
    return () => { const d = ankare.getBoundingClientRect().top - fore; if (Math.abs(d) > 2) window.scrollBy(0, d); };
  }
  rot.valj = valj;
  rot.valjOmrade = valjOmrade;

  ritaRail(); ritaKrumma();
  rot.value = vald;
  utanBootstrap(rot);

  // Brödsmulan visas när steg 1 har rullat ut ur bild
  requestAnimationFrame(() => {
    const accent = getComputedStyle(rot).getPropertyValue("--accent").trim();
    if (accent) krumma.style.setProperty("--accent", accent);
    if (!document.body.contains(krumma)) document.body.appendChild(krumma);
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(([e]) => krumma.classList.toggle("ar-synlig", !e.isIntersecting && e.boundingClientRect.top < 0)).observe(rot);
    } else krumma.classList.add("ar-synlig");
  });
  return rot;
}

// =============================================================================
// STEG 2: områdets utbildningar
// =============================================================================
// Omgjord 2026-12-01 (Robin: "Vi behöver inte den där tal i listan eller hur många det är ...
// Gör den bara cleanare utifrån bedömningsgrupp"). En rad per bedömningsgrupp i skalans ordning
// (Stor brist, Brist, Viss brist, Balans … och sist Ingen bedömning): gruppens namn med SCB:s
// färg till vänster och områdets utbildningar som klickbara etiketter till höger, de största
// först. Inga tal och inga antal. Den valda utbildningen är ifylld; ett klick visar en annan
// utbildnings bedömning.
export function utbildningslista(vald, { utbildningar = [], nyckel = [], onSelect = null } = {}) {
  if (!vald) return h("div");
  const NY = new Map(nyckel.map((r) => [r.utbildning, r]));
  const ny = (u) => NY.get(u.utbildning) || {};
  const alla = utbildningar.filter((u) => u.omrade === vald.omrade).map((u) => ({ u, n: ny(u) }));
  const bedomningar = [...new Set(alla.map((r) => r.n.bedomning || ""))]
    .sort((a, b) => (a ? statusIndex(a) : 999) - (b ? statusIndex(b) : 999));
  const grupper = bedomningar.map((bed) => {
    const rader = alla.filter((r) => (r.n.bedomning || "") === bed).sort((a, b) => (b.n.senaste || 0) - (a.n.senaste || 0));
    return h("div", { class: "uv-lista-grupp", role: "group", "aria-label": bed || "Ingen bedömning" },
      h("div", { class: "uv-lista-bed" }, statusRuta(bed || null), h("span", {}, bed || "Ingen bedömning")),
      h("div", { class: "uv-lista-utb" }, ...rader.map(({ u }) => {
        const ar = u.utbildning === vald.utbildning;
        return h("button", { type: "button", role: "radio", "aria-checked": String(ar), class: "uv-lista-val" + (ar ? " ar-vald" : ""),
          onclick: () => onSelect && onSelect(u.utbildning) }, u.utbildning);
      })));
  });
  const rot = h("div", { class: "uv-lista" },
    h("p", { class: "uv-lista-ledtext" }, "Utbildningarna i ", h("strong", {}, vald.omrade), ", ordnade efter SCB:s bedömning för 2040. Klicka på en utbildning för att se dess bedömning och statistik."),
    h("div", { class: "uv-lista-grupper", role: "radiogroup", "aria-label": `Utbildningar i området ${vald.omrade}` }, ...grupper));
  utanBootstrap(rot);
  return rot;
}
