// =============================================================================
// UTBILDNINGSPROFIL — den valda utbildningen i fördjupningen utbildningar/
// (nygjord 2026-11-24 kväll; den förra versionen med sifferrutor ligger i
// utbildningar/_backup-2026-11-24-remake/).
//
// Sidan har tre delar: väljaren (js/utbildningsval.js: områdena, läget i området
// och utbildningarna i det), den sammanfattande bedömningen och ett avsnitt per
// fråga. Den här filen håller det som hör till den valda utbildningen:
//
//   bedomning(B, N, not, val)      den sammanfattande bedömningen som ett kort: namnet, SCB:s
//                                  skala, texten och knapparna som sparar kortet som PNG eller
//                                  SVG (js/bedomningskort.js ritar det sparade kortet)
//   avsnittstext(A, nyckel, del)   texten om utbildningen i ett avsnitt. del = "forst"
//                                  ger första stycket (beskrivningen, före figurerna),
//                                  "rest" de övriga (analysen, efter figurerna)
//   saknas(vad, varfor)            en rad när uppgiften saknas för utbildningen, med valfri förklaring
//
// och små hjälpare som gör om sidans data till figurernas rader, så att
// OJS-cellerna bara läser data och anropar en modul:
//
//   utvecklingsserier(rader)       serienamn som säger vad linjerna är
//   statusrader(N, R0)             arbetsmarknadsstatus: utbildningen och alla utbildningar
//   matchningsrader(N, R0)         matchning: utbildningen i Halland, i riket och alla anställda
//   pendlingsrader(rader)          dag- och nattbefolkningen med läsbara radnamn
//   prognosserier(rader)           tillgång och efterfrågan (SCB:s ord, inte "utbud")
//   prognosgrupper(nyckel)         en rad per prognosgrupp med täckningsgrad och bedömning
//
// Delas med väljaren: h, sv, STATUSSKALA, statusFarg, statusRuta, nivatext.
// CSS: style.scss, avsnittet UTBILDNINGSPROFIL.
// =============================================================================

import { sparaKort, filnamn } from "./bedomningskort.js";

export function h(tag, attrs = {}, ...barn) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "html") el.innerHTML = v;
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const b of barn.flat(Infinity)) {
    if (b == null || b === false) continue;
    el.appendChild(typeof b === "string" || typeof b === "number" ? document.createTextNode(String(b)) : b);
  }
  return el;
}

export const sv = (v, d = 0) => v == null || Number.isNaN(+v) ? "–"
  : Number(v).toLocaleString("sv-SE", { minimumFractionDigits: d, maximumFractionDigits: d });
export const tecken = (v, d = 0) => v == null || Number.isNaN(+v) ? "–"
  : `${v > 0 ? "+" : v < 0 ? "−" : "±"}${sv(Math.abs(v), d)}`;

// SCB:s bedömningsskala, från stor brist till stort överskott, i Region Hallands palett (2026-12-01):
// brist i Röd 1–3, balans i Grå 1, överskott i Blå 3–1. Samma som i kapitel 04 (utbildning/index.qmd).
// Täckningsbanden nedan har manualens ljusaste toner (inga toningar med vitt).
export const STATUSSKALA = [
  { namn: "Stor brist", farg: "#A51300", typ: "brist" },
  { namn: "Brist", farg: "#FF5F4A", typ: "brist" },
  { namn: "Viss brist", farg: "#FFBFC1", typ: "brist" },
  { namn: "Balans", farg: "#83888A", typ: "balans" },
  { namn: "Visst överskott", farg: "#A2D9F8", typ: "overskott" },
  { namn: "Överskott", farg: "#2DB8F6", typ: "overskott" },
  { namn: "Stort överskott", farg: "#004990", typ: "overskott" }
];
// Täckningsgradens fält (tillgången i procent av efterfrågan = 100 + SCB:s balanstal) i SCB:s skala,
// för figuren "Hur står sig utbildningen bland prognoserna?" (2026-12-01, Robin: färglägg även
// brist och överskott som balansen). Tonerna är skalans färger blandade med vitt; under fälten står
// de tre huvudgrupperna i skalans färg. Gränserna är SCB:s huvudregel (inte initial brist).
export function tackningsband(lo = 40, hi = 200) {
  const ton = { "Stor brist": "#FFBFC1", "Brist": "#FEE6E7", "Viss brist": "#FEF8E8", "Balans": "#FFFFFF",
    "Visst överskott": "#E2F6FF", "Överskott": "#E8EBFF", "Stort överskott": "#A2D9F8" };
  const gr = [lo, 70, 85, 90, 110, 115, 130, hi];
  return [
    ...STATUSSKALA.map((s, i) => ({ from: gr[i], to: gr[i + 1], fill: ton[s.namn], namn: s.namn })),
    { from: lo, to: 90, label: "Brist", labelFill: "#A51300" },
    { from: 90, to: 110, label: "Balans", labelFill: "#000000" },
    { from: 110, to: hi, label: "Överskott", labelFill: "#004990" }
  ];
}
export const statusIndex = (b) => { const i = STATUSSKALA.findIndex((s) => s.namn === b); return i < 0 ? 99 : i; };
export const statusFarg = (b) => (STATUSSKALA.find((s) => s.namn === b) || {}).farg || null;

// En ruta i bedömningens färg; ofylld när SCB inte gör någon bedömning för Halland
export function statusRuta(bedomning) {
  const f = statusFarg(bedomning);
  return h("span", { class: "up-ruta" + (f ? "" : " up-ruta--ingen"), style: f ? `--f:${f}` : null, "aria-hidden": "true" });
}

export const nivatext = (niva) => ({
  "Förgymnasial": "Förgymnasial utbildning", "Gymnasial": "Gymnasial utbildning",
  "Eftergymnasial": "Eftergymnasial utbildning", "Okänd": "Okänd utbildningsnivå"
}[niva] || niva || "");

// =============================================================================
// DEN VALDA UTBILDNINGEN
// =============================================================================
// Den sammanfattande bedömningen är ETT kort, i samma formspråk som utforskaren (omgjort
// 2026-11-30; Robin: namnet låg "utanför" rutan, brödsmulan och dataraden under namnet störde,
// och texten hade för många storlekar; samma dag: vägen ska stå UNDER namnet med luft och inte
// vara grå, logotypen ska finnas i kortet på sidan, och texten under skalan ska bort).
// Uppifrån och ned:
//   • utbildningens namn med logotypen uppe till höger, och under namnet en rad i svart med
//     nivån och området åtskilda av ett streck ("Gymnasial utbildning | Bygg och fastighet",
//     där området är länken tillbaka till valet). Ingen datarad.
//   • SCB:s bedömning för 2040 som ett liggande band med sju steg; utbildningens steg är ifyllt
//     och märkt Halland, rikets steg märkt Riket. Ingen text under bandet.
//   • bedömningens text i EN storlek, i två jämnhöga spalter
//   • fotraden med källan och knapparna som sparar kortet som PNG eller SVG
// Kortet har tre textnivåer: namnet, brödtexten och småtexten.

// Skalans innehåll, för sidans kort och för det sparade kortet. När SCB inte gör någon bedömning
// för Halland säger rubriken det (bandet har då inget ifyllt steg, bara rikets märke).
// Uppgifterna som förut stod under bandet (täckningsgraden, att bedömningen gäller en hel
// prognosgrupp, att efterfrågan är uppräknad) står i bedömningens text och i prognosavsnittet.
const SKALRUBRIK = "SCB:s bedömning för 2040";
function skaladata(N) {
  const har = !!(N && N.bedomning);
  const riket = (N && N.bedomning_riket) || null;
  return {
    rubrik: har ? SKALRUBRIK : `${SKALRUBRIK} saknas för Halland`, har,
    steg: STATUSSKALA.map((s) => ({ namn: s.namn, farg: s.farg, aktiv: har && s.namn === N.bedomning, riket: riket === s.namn }))
  };
}

// SCB:s bedömning för 2040 som en skala: alla sju steg syns, utbildningens steg är ifyllt.
// Rikets bedömning märks ut på sitt steg när den finns. Bandet ligger ned när kortet är brett
// och står som en lista när det är smalt (CSS).
function skala(d) {
  return h("div", { class: "up-skala" + (d.har ? "" : " up-skala--saknas") },
    h("div", { class: "up-skala-rubrik" }, d.rubrik),
    h("ol", { class: "up-skala-lista" }, ...d.steg.map((s) =>
      h("li", { class: "up-skala-steg" + (s.aktiv ? " ar-aktiv" : ""), style: `--f:${s.farg}`, "aria-current": s.aktiv ? "true" : null },
        h("span", { class: "up-skala-farg", "aria-hidden": "true" }),
        h("span", { class: "up-skala-namn" }, s.namn),
        s.aktiv || s.riket ? h("span", { class: "up-skala-marken" },
          s.aktiv ? h("span", { class: "up-skala-marke" }, "Halland") : null,
          s.riket ? h("span", { class: "up-skala-marke up-skala-marke--riket" }, "Riket") : null) : null))));
}

const IKON_SPARA = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>';

// bedomning(B, N, not, { logo, kalla, kortnot, accent })
//   B        bedömningens text ({ stycken }), N utbildningens nyckeltal
//   not      anmärkningen under kortet (hur bedömningarna har kommit till)
//   kalla    källraden i kortets fot; kortnot läggs efter källan i det sparade kortet
//   logo     sökväg till logotypen, som står uppe till höger i kortet och i det sparade kortet
//   tal      utfällbar del mellan SCB:s skala och texten ("Tal i korthet om utbildningen",
//            omradesoversikt.js talpanel); ingår inte i det sparade kortet
export function bedomning(B, N, not = null, { logo = null, kalla = null, kortnot = null, accent = null, tal = null } = {}) {
  if (!N) return h("div");
  const st = (B && B.stycken) || [];
  const omrade = String(N.omrade || "");
  const d = skaladata(N);

  // Det sparade kortet har samma innehåll som kortet på sidan (js/bedomningskort.js)
  const kort = { rubrik: "Sammanfattande bedömning", vag: { niva: nivatext(N.niva), omrade }, namn: N.utbildning, skala: d, stycken: st,
    kalla, not: kortnot, logo, accent, filnamn: filnamn(N.utbildning) };
  const status = h("span", { class: "up-kort-status", role: "status" });
  const knapp = (format, text) => h("button", { type: "button", class: "up-kort-knapp", title: `Spara kortet som ${text}`,
    onclick: async (e) => {
      const k = e.currentTarget;
      k.disabled = true; status.textContent = "";
      // "Tal i korthet" följer med i det sparade kortet när raden är utfälld (2026-12-01)
      const medTal = tal && tal.open && typeof tal.talData === "function" ? tal.talData() : null;
      try { await sparaKort({ ...kort, tal: medTal }, format); }
      catch (fel) { console.error("Kortet kunde inte sparas:", fel); status.textContent = "Kortet kunde inte sparas."; }
      finally { k.disabled = false; }
    } }, h("span", { class: "up-kort-ikon", html: IKON_SPARA }), text);

  // Första stycket är själva bedömningen. Det står kvar först i texten under SCB:s skala men är
  // diskret markerat: en liten etikett i kapitlets färg, över båda spalterna och i något kraftigare
  // vikt (Robin 2026-12-01: "kvar på samma ställe bara smakfullt markerad", efter en första version
  // med ingress under namnet som var för mycket). Resten står i två spalter.
  const [forsta, ...ovriga] = st;
  const rot = h("div", { class: "up-kort" },
    h("div", { class: "up-kort-ark" },
      h("div", { class: "up-kort-huvud" },
        h("div", { class: "up-namn" }, N.utbildning),
        // Raden under namnet: nivå | område (Robin 2026-11-30). Strecket ritas i CSS; kommat läses upp.
        h("div", { class: "up-kort-vag" }, h("span", {}, nivatext(N.niva)),
          h("span", { class: "uv-dolt" }, ", "), h("span", { class: "up-kort-skilje", "aria-hidden": "true" }),
          h("a", { href: "#utbildningar-val", title: "Byt område eller utbildning" }, omrade)),
        logo ? h("img", { class: "up-kort-logo", src: logo, alt: "Region Halland" }) : null),
      skala(d),
      tal,
      h("div", { class: "up-kort-text" },
        forsta ? h("div", { class: "up-kort-sammanfattning" },
          h("div", { class: "up-kort-sammanfattning-etikett" }, "Sammanfattande bedömning"),
          h("p", {}, forsta)) : h("p", { class: "up-kort-saknas" }, "Bedömning saknas för den här utbildningen."),
        ovriga.map((s) => h("p", {}, s))),
      h("div", { class: "up-kort-fot" },
        h("span", { class: "up-kort-kalla" }, kalla),
        h("span", { class: "up-kort-spara" }, status, h("span", { class: "up-kort-sparatext" }, "Spara kortet"), knapp("png", "PNG"), knapp("svg", "SVG")))),
    not ? h("div", { class: "up-bedomning-not" }, not) : null);
  utanKnappstil(rot);
  return rot;
}

// Quarto ger knappar i OJS-celler Bootstraps knappstil (btn, btn-quarto) när cellen monteras, vilket
// ger mörk bakgrund när pekaren hålls över dem. Klasserna tas bort igen.
function utanKnappstil(rot) {
  if (!("MutationObserver" in window)) return;
  new MutationObserver((andringar) => andringar.forEach((a) => {
    const c = a.target.classList;
    if (c && c.contains("btn")) c.remove("btn", "btn-quarto");
  })).observe(rot, { attributes: true, attributeFilter: ["class"], subtree: true });
}

// Texten om den valda utbildningen. Före första stycket står utbildningens namn i kapitlets färg,
// så att det syns var den allmänna bakgrunden slutar och texten om just den här utbildningen börjar
// (2026-11-30; det valda står alltid i kapitlets blå).
export function avsnittstext(A, nyckel, del = "alla") {
  const alla = (A && A[nyckel]) || [];
  const st = del === "forst" ? alla.slice(0, 1) : del === "rest" ? alla.slice(1) : alla;
  const vem = st.length && del !== "rest" && A && A.utbildning ? h("div", { class: "kr-avsnittstext-vem" }, A.utbildning) : null;
  return h("div", { class: "kr-avsnittstext" + (st.length ? "" : " kr-avsnittstext--tom") }, vem, ...st.map((s) => h("p", {}, s)));
}

// =============================================================================
// BAKGRUND OCH TOLKNING — den allmänna texten överst i varje avsnitt (2026-11-30)
// =============================================================================
// Panelerna är <details class="kr-bakgrund" data-nyckel="…"> i utbildningar/index.qmd. De står
// öppna första gången. Läsaren fäller ihop dem efter hand, och valet finns kvar när en annan
// utbildning väljs (panelerna ritas inte om) och vid nästa besök (localStorage, per avsnitt).
// Underlaget: GOV.UK (Details: dölj inte det de flesta behöver; Accordion minns öppna delar),
// NN/g (beskrivande etikett, kärnan synlig utan klick), WAI-ARIA (inbyggd <details> ger
// tangentbord och uppläsning). Vid utskrift fälls alla ut.
export function bakgrundspaneler(rot = document) {
  const paneler = [...rot.querySelectorAll("details.kr-bakgrund")];
  const las = (k) => { try { return window.localStorage.getItem("kr-bakgrund:" + k); } catch (e) { return null; } };
  const spara = (k, v) => { try { window.localStorage.setItem("kr-bakgrund:" + k, v); } catch (e) { /* utan lagring gäller valet bara den här visningen */ } };
  paneler.forEach((p) => {
    if (p.dataset.kopplad) return;
    p.dataset.kopplad = "ja";
    const k = p.dataset.nyckel || "";
    const sparat = las(k);
    if (sparat === "stangd") p.open = false; else if (sparat === "oppen") p.open = true;
    p.addEventListener("toggle", () => { if (!p.dataset.utskrift) spara(k, p.open ? "oppen" : "stangd"); });
  });
  if (!window.__krBakgrundUtskrift) {
    window.__krBakgrundUtskrift = true;
    window.addEventListener("beforeprint", () => document.querySelectorAll("details.kr-bakgrund").forEach((p) => {
      p.dataset.utskrift = p.open ? "oppen" : "stangd"; p.open = true; }));
    window.addEventListener("afterprint", () => document.querySelectorAll("details.kr-bakgrund").forEach((p) => {
      p.open = p.dataset.utskrift === "oppen"; setTimeout(() => { delete p.dataset.utskrift; }, 0); }));
  }
  return paneler.length;
}

// =============================================================================
// OMRÅDET I SAMMANFATTNING — ett kort i samma formspråk som utbildningens bedömning (2026-11-30)
// =============================================================================
// omradeskort(T, K, { logo, kalla, not, onSelect, vald })
//   T   områdets text ({ omrade, stycken }, utbildningar/data/omradesbedomningar.json)
//   K   områdets utbildningar per nivå och SCB:s bedömning (utbildningar/data/omraden-nivaer.json;
//       räknas i bearbetning_data/omraden_provning.R)
// Uppifrån och ned: områdets namn och raden om antal utbildningar och invånare, en tabell över
// hur SCB bedömer områdets utbildningar för 2040 (en rad per nivå, en kolumn per steg på skalan,
// en ruta per utbildning: rutan väljer utbildningen), texten i två spalter och foten.
export function omradeskort(T, K, { logo = null, kalla = null, not = null, onSelect = null, vald = null } = {}) {
  if (!K) return h("div");
  const st = (T && T.stycken) || [];
  const tabell = omradestabell(K, { onSelect, vald });
  const rot = h("div", { class: "up-kort up-kort--omrade" },
    h("div", { class: "up-kort-ark" },
      h("div", { class: "up-kort-huvud" },
        h("div", { class: "up-namn" }, K.omrade),
        h("div", { class: "up-kort-vag" }, h("span", {}, `${sv(K.antal_utbildningar)} utbildningar`),
          h("span", { class: "uv-dolt" }, ", "), h("span", { class: "up-kort-skilje", "aria-hidden": "true" }),
          h("span", {}, `${sv(K.invanare)} invånare 20–64 år`)),
        logo ? h("img", { class: "up-kort-logo", src: logo, alt: "Region Halland" }) : null),
      tabell,
      h("div", { class: "up-kort-text" },
        st.length ? st.map((s) => h("p", {}, s)) : h("p", { class: "up-kort-saknas" }, "Sammanfattning saknas för det här området.")),
      h("div", { class: "up-kort-fot" }, h("span", { class: "up-kort-kalla" }, kalla))),
    not ? h("div", { class: "up-bedomning-not" }, not) : null);
  utanKnappstil(rot);
  return rot;
}

// Tabellen över hur SCB bedömer områdets utbildningar för 2040: en rad per nivå, en kolumn per
// steg på skalan och en ruta per utbildning (rutan väljer utbildningen). Används av utforskaren
// (js/utbildningsval.js, del 2) och av omradeskort.
export function omradestabell(K, { onSelect = null, vald = null } = {}) {
  const ruta =(namn, farg) => h("button", { type: "button", class: "up-omr-ruta" + (farg ? "" : " up-omr-ruta--utan") + (namn === vald ? " ar-vald" : ""),
    style: farg ? `--f:${farg}` : null, title: namn, "aria-label": namn, onclick: onSelect ? () => onSelect(namn) : null });
  const rad = (n) => h("tr", {},
    h("th", { scope: "row", class: "up-omr-niva" }, nivatext(n.niva).replace(/ utbildning$/, ""), h("span", { class: "up-omr-antal" }, ` ${sv(n.antal)} ${n.antal === 1 ? "utbildning" : "utbildningar"}`)),
    ...n.steg.map((s) => h("td", { class: s.utbildningar.length ? null : "ar-tom", "data-steg": s.bedomning },
      s.utbildningar.length ? h("span", { class: "up-omr-rutor" }, ...s.utbildningar.map((u) => ruta(u, statusFarg(s.bedomning)))) : null,
      s.utbildningar.length ? h("span", { class: "up-omr-tal" }, String(s.utbildningar.length)) : null)),
    h("td", { class: "up-omr-utan" + (n.utan.length ? "" : " ar-tom"), "data-steg": "Ingen bedömning" },
      n.utan.length ? h("span", { class: "up-omr-rutor" }, ...n.utan.map((u) => ruta(u, null))) : null,
      n.utan.length ? h("span", { class: "up-omr-tal" }, String(n.utan.length)) : null));
  return h("div", { class: "up-skala up-omr" },
    h("div", { class: "up-skala-rubrik" }, K.antal_bedomda
      ? `SCB:s bedömning för 2040 av områdets ${sv(K.antal_utbildningar)} utbildningar. Varje ruta är en utbildning, och ett klick på rutan väljer den`
      : `SCB gör ingen bedömning för 2040 för områdets ${sv(K.antal_utbildningar)} utbildningar i Halland. Varje ruta är en utbildning, och ett klick på rutan väljer den`),
    h("table", { class: "up-omr-tabell" },
      h("thead", {}, h("tr", {}, h("th", { scope: "col" }, h("span", { class: "uv-dolt" }, "Nivå")),
        ...STATUSSKALA.map((s) => h("th", { scope: "col", style: `--f:${s.farg}` }, h("span", { class: "up-omr-band", "aria-hidden": "true" }), s.namn)),
        h("th", { scope: "col", class: "up-omr-utan" }, h("span", { class: "up-omr-band up-omr-band--utan", "aria-hidden": "true" }), "Ingen bedömning"))),
      h("tbody", {}, ...K.nivaer.map(rad))));
}

// varfor: en kort förklaring efter beskedet, till exempel att SCB inte redovisar så små tal
export function saknas(vad, varfor = null) {
  return h("p", { class: "kr-saknas" }, h("strong", {}, vad), " saknas för den här utbildningen.", varfor ? ` ${varfor}` : null);
}

// =============================================================================
// FIGURERNAS RADER
// =============================================================================
const UTB = "Utbildningen i Halland", UTB_RIKET = "Utbildningen i riket", ALLA = "Alla utbildningar i Halland";
export const SERIER = { UTB, UTB_RIKET, ALLA };

// Utvecklingen 2019–2024: linjerna heter efter vad de visar
export function utvecklingsserier(rader) {
  const namn = { "Halland": UTB, "Riket": UTB_RIKET, "Samtliga utbildningar i Halland": ALLA };
  return rader.map((r) => ({ ...r, serie: namn[r.serie] || r.serie }));
}

// Arbetsmarknadsstatus: hela gruppen 20–64 år delad i fyra, utbildningen och alla utbildningar
// Hela gruppen i tre delar: arbetar, studerar och varken arbetar eller studerar (2026-12-01).
// De arbetslösa redovisas inte som andel av hela gruppen: arbetslösheten anges bara som andel av
// arbetskraften (Robin: "arbetslöshetsmåttet ska endast referera till andelen av arbetskraften i
// arbetslöshet"). Den tredje delen är de arbetslösa och övriga utanför arbetskraften tillsammans.
export const STATUSGRUPPER = ["Arbetar", "Studerar", "Varken arbetar eller studerar"];
export function statusrader(N, R0) {
  const rad = (namn, r) => r.syss == null ? [] : [["Arbetar", r.syss], ["Studerar", r.stud],
    ["Varken arbetar eller studerar", r.arbl == null || r.ovr == null ? null : r.arbl + r.ovr]]
    .filter(([, v]) => v != null).map(([grupp, andel]) => ({ rad: namn, grupp, andel }));
  return [...rad(UTB, N), ...rad(ALLA, R0)];
}

// Matchningen: anställda 20–69 år efter om yrket motsvarar utbildningen
export const MATCHGRUPPER = ["Helt matchade", "Delvis matchade", "Inte matchade"];
export const ALLA_ANSTALLDA = "Alla anställda i Halland";
export function matchningsrader(N, R0) {
  const rad = (namn, helt, delvis, ej) => helt == null ? [] : [
    { rad: namn, grupp: "Helt matchade", andel: helt },
    { rad: namn, grupp: "Delvis matchade", andel: delvis },
    { rad: namn, grupp: "Inte matchade", andel: ej }];
  const riket = N.helt_riket != null && N.matchat_riket != null
    ? rad(UTB_RIKET, N.helt_riket, N.matchat_riket - N.helt_riket, 100 - N.matchat_riket) : [];
  return [...rad(UTB, N.helt, N.delvis, N.ej), ...riket, ...rad(ALLA_ANSTALLDA, R0.helt, R0.delvis, R0.ej)];
}

// Pendlingen: de som bor i länet och arbetar (nattbefolkningen) och de som arbetar i länet (dagbefolkningen)
export const PENDLINGSGRUPPER = ["Bor och arbetar i Halland", "Pendlar ut", "Pendlar in", "Nettopendling"];
export const PENDLINGSRADER = ["Bor i Halland och arbetar", "Arbetar i Halland", "Nettopendling"];
// Tredje stapeln (Robin 2026-12-01): nettopendlingen, inpendlare minus utpendlare, som kan vara
// negativ och då ritas åt vänster från noll (stapladeStaplar, diverging). Färgen följer tecknet:
// grönt när fler pendlar in, rött när fler pendlar ut (pendlingsfarger).
export function pendlingsrader(rader) {
  const grupp = { "Bor och arbetar i Halland": "Bor och arbetar i Halland", "Utpendlare": "Pendlar ut", "Inpendlare": "Pendlar in" };
  const ut = rader.map((r) => ({
    rad: /^Natt/.test(r.stapel) ? PENDLINGSRADER[0] : PENDLINGSRADER[1],
    grupp: grupp[r.grupp] || r.grupp, antal: r.antal
  }));
  const summa = (g) => ut.filter((r) => r.grupp === g).reduce((s, r) => s + (+r.antal || 0), 0);
  if (ut.some((r) => r.grupp === "Pendlar in") && ut.some((r) => r.grupp === "Pendlar ut"))
    ut.push({ rad: PENDLINGSRADER[2], grupp: "Nettopendling", antal: summa("Pendlar in") - summa("Pendlar ut") });
  return ut;
}
// Förändringen i antal personer (senaste året minus första, invånare 20–64 år) för fliken "Antal
// personer" i svärmen över förändringen (2026-12-01). Ger raderna med fältet antal_forandring,
// medianen bland utbildningarna och den valda utbildningens plats (1 = störst ökning).
export function forandringAntal(alla, utbildning) {
  const rader = alla.map((r) => ({ ...r, antal_forandring: r.senaste != null && r.forsta != null ? r.senaste - r.forsta : null }));
  const med = rader.filter((r) => r.antal_forandring != null).map((r) => r.antal_forandring).sort((a, b) => a - b);
  const median = med.length ? (med.length % 2 ? med[(med.length - 1) / 2] : (med[med.length / 2 - 1] + med[med.length / 2]) / 2) : null;
  const v = rader.find((r) => r.utbildning === utbildning);
  const rang = v && v.antal_forandring != null ? med.filter((x) => x > v.antal_forandring).length + 1 : null;
  return { rader, median, rang, av: med.length };
}
export function pendlingsfarger(rader) {
  const n = rader.find((r) => r.grupp === "Nettopendling");
  return { "Bor och arbetar i Halland": "#00664D", "Pendlar ut": "#FF7E00", "Pendlar in": "#2DB8F6",
    // Minus i Röd 2 och plus i Grön 1: olika ljushet, så att de skiljs åt också utan färgseende
    "Nettopendling": n && n.antal < 0 ? "#FF5F4A" : "#00664D" };
}

// Prognosen: SCB:s ord är tillgång, och det är det ordet texterna använder
export function prognosserier(rader) {
  return rader.map((r) => ({ ...r, serie: r.serie === "Utbud" ? "Tillgång" : r.serie }));
}

// Prognosen med växlare för initial brist (2026-12-01, som knappen "+15% uppräkn." i den publicerade
// utbildningsrapporten). För de utbildningar där SCB bedömer brist redan i dag ger den två mått till
// linjediagrammets toggle: först efterfrågan uppräknad med 15 procent (åskådliggör den initiala
// bristen), sedan SCB:s egen framskrivning. Båda kallar serien "Efterfrågan", så att färgen och
// etiketten står kvar när läsaren växlar. Utan uppräkning: null (grafen visar en enda serie av varje).
export function prognosmatt(rader, { med = {}, utan = {}, bedomning = null } = {}) {
  const d = prognosserier(rader);
  if (!d.some((r) => r.serie === "Efterfrågan utan uppräkning")) return null;
  const tillgang = d.filter((r) => r.serie === "Tillgång");
  const medData = [...tillgang, ...d.filter((r) => r.serie === "Efterfrågan")];
  const utanData = [...tillgang, ...d.filter((r) => r.serie === "Efterfrågan utan uppräkning").map((r) => ({ ...r, serie: "Efterfrågan" }))];
  return [
    { label: "Med initial brist", yLabel: "Antal personer", ruta: prognosruta(medData, { bedomning, not: "Efterfrågan uppräknad med 15 procent" }), ...med, data: medData },
    { label: "SCB:s framskrivning", yLabel: "Antal personer", ruta: prognosruta(utanData, { bedomning, not: "Utan uppräkning: dagens brist ingår inte" }), ...utan, data: utanData }
  ];
}

// Rutan i prognosgrafen (2026-12-01, Robin: "Skriv ut SCB:s bedömning först och sedan kvoterna och
// talen"): överst SCB:s bedömning för 2040 med skalans färg, under den täckningsgraden (tillgången i
// procent av efterfrågan) och skillnaden i antal personer, brist eller överskott. Räknas här och inte
// i OJS-cellen. rader: serierna Tillgång och Efterfrågan. Linjediagrammet placerar rutan (ruta).
export function prognosruta(rader, { ar = 2040, not = null, bedomning = null } = {}) {
  const t = rader.find((r) => r.serie === "Tillgång" && +r["år"] === ar);
  const e = rader.find((r) => r.serie === "Efterfrågan" && +r["år"] === ar);
  if (!t || !e || !+e.antal) return null;
  const kvot = 100 * t.antal / e.antal, diff = Math.round(t.antal - e.antal);
  const typ = diff === 0 ? "lika" : diff < 0 ? "brist" : "overskott";
  const steg = STATUSSKALA.find((s) => s.namn.toLowerCase() === String(bedomning || "").toLowerCase());
  // "i brist"/"i överskott" bara när talet går åt samma håll som SCB:s bedömning; annars (balans, eller
  // framskrivningen utan uppräkning) en neutral formulering, så att rutan inte säger emot sig själv
  const samma = steg && steg.typ === (typ === "brist" ? "brist" : typ === "overskott" ? "overskott" : "-");
  const etikett = typ === "lika" ? "personer i skillnad"
    : samma ? (typ === "brist" ? "personer i brist" : "personer i överskott")
    : (typ === "brist" ? "färre än efterfrågan" : "fler än efterfrågan");
  const tal = (v, n, kl = "") => `<div class="gr-tal"><div class="gr-tal-v${kl}">${v}</div><div class="gr-tal-n">${n}</div></div>`;
  return `${steg ? `<div class="gr-status" style="--s:${steg.farg}">
      <div class="gr-etikett">SCB:s bedömning ${ar}</div>
      <div class="gr-bedomning"><span class="gr-prick"></span>${steg.namn}</div></div>` : `<div class="gr-etikett gr-etikett--ensam">${ar}</div>`}
    <div class="gr-talrad">
      ${tal(`${sv(kvot, 0)}<span class="gr-enhet">%</span>`, "täckningsgrad")}
      ${tal(`${diff < 0 ? "−" : diff > 0 ? "+" : "±"}${sv(Math.abs(diff))}`, etikett,
        diff < 0 ? " gr-tal-v--minus" : diff > 0 ? " gr-tal-v--plus" : "")}
    </div>
    ${not ? `<div class="gr-not">${not}</div>` : ""}`;
}

// Prognosgrupperna: en rad per grupp som SCB bedömer för Halland. Flera av de 110
// utbildningarna kan dela prognosgrupp, och då ska gruppen bara stå en gång.
export function prognosgrupper(nyckel) {
  const grupper = new Map();
  nyckel.forEach((r) => {
    if (r.prognos_kod && !grupper.has(r.prognos_kod)) grupper.set(r.prognos_kod,
      { prognos_kod: r.prognos_kod, prognosgrupp: r.prognos_namn, tackningsgrad: r.tackningsgrad, bedomning: r.bedomning });
  });
  return [...grupper.values()];
}
