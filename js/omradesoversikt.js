// =============================================================================
// OMRÅDESÖVERSIKT — det valda utbildningsområdet i sammanfattning (utbildningar/, 2026-12-01)
//
// Ersätter tabellen över SCB:s bedömningar per nivå och tabellen Läget i området i
// utbildningsval.js. Förlaga: mockupen _claude_arbete/kpi-mockup/omrade-kpi.html, som Robin
// itererade fram samma dag:
//   • rader om fyra kort, en rad per fråga, med frågan som rubrik
//   • kortet: namnet, talet för området i mörkblått, under det motsvarande tal för hela Halland
//     i ljusblått med gruppen utskriven (alla 20–64 år, hela arbetskraften, alla anställda …),
//     en täckningsrad när måttet bara finns för en del av området, och sist en diskret linje med
//     utbildningsområdena i rangordning
//   • hovringskortet (förlaga: hosrapportens RadKort): talen i rutor (området, hela Halland,
//     samma område i riket, platsen), ett avskalat linjediagram 2019–2024 med start- och
//     slutvärdena vid connectors, definitionen och källan
//   • SCB:s bedömning för 2040 som fyra kort med en ruta per utbildning (rutan väljer den)
//   • områdets text under korten
//
//   omradesoversikt(omrade, { kort, nivaer, texter, onSelect, aiNot })
//     kort     data/omraden-kort.json (bearbetning_data/omraden_kort.R)
//     nivaer   data/omraden-nivaer.json (SCB:s bedömningar av områdets utbildningar)
//     texter   data/omradesbedomningar.json
//     onSelect namn => väljer en utbildning (rutorna i korten för 2040)
//     aiNot    förklaringen av hur texten är skriven, i den understrukna "Om texten"
//
// Talen räknas i R; här görs bara rangordningen, index 2019 = 100 för graferna och formatet.
// CSS: style.scss, avsnittet OMRÅDESÖVERSIKT.
// =============================================================================

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import { h, sv, STATUSSKALA } from "./utbildningsprofil.js";

const NB = " ";
const OMR_FARG = "#00664D", HEL_FARG = "#000000", HEL_TEXT = "#000000";
const P = (v) => v == null ? "–" : `${sv(v, 1)}<small>${NB}%</small>`;
const PT = (v) => v == null ? "–" : `${v > 0 ? "+" : v < 0 ? "−" : "±"}${sv(Math.abs(v), 1)}<small>${NB}%</small>`;
const TAL = (v) => v == null ? "–" : `${v < 0 ? "−" : ""}${sv(Math.abs(v))}`;
const KV = (v) => v == null ? "–" : sv(v, 2);
const ren = (s) => String(s).replace(/<[^>]+>/g, "");

// ── Små förklaringar vid pekaren och hovringskortet: ett element var för hela sidan ──
// (exporterade sedan 2026-12-01: branschsidans kort, js/branschkort.js, använder samma delar)
function singel(klass, roll) {
  let el = document.querySelector("." + klass);
  if (!el) { el = h("div", { class: klass, role: roll }); document.body.appendChild(el); }
  return el;
}
export function medTips(el, html) {
  const tips = singel("ok-tips");
  const flytta = (e) => { tips.style.left = Math.min(e.clientX + 12, innerWidth - tips.offsetWidth - 8) + "px"; tips.style.top = (e.clientY + 14) + "px"; };
  el.addEventListener("mouseenter", (e) => { tips.innerHTML = html; tips.classList.add("ar-synlig"); flytta(e); });
  el.addEventListener("mousemove", flytta);
  el.addEventListener("mouseleave", () => tips.classList.remove("ar-synlig"));
  return el;
}
let popKort = null, popTimer = 0;
// klass: en extra klass på hovringskortet (branschsidans färger, "ok-pop--bransch")
function visaPop(kortEl, html, klass = "") {
  const pop = singel("ok-pop", "tooltip");
  clearTimeout(popTimer);
  const visa = () => {
    if (popKort && popKort !== kortEl) popKort.classList.remove("ar-pekad");
    popKort = kortEl; kortEl.classList.add("ar-pekad");
    pop.className = "ok-pop" + (klass ? " " + klass : "") + (pop.classList.contains("ar-synlig") ? " ar-synlig" : "");
    pop.innerHTML = html;
    // Ovanför kortet om det finns plats, annars under; i sidled vid kortet och inom fönstret
    const r = kortEl.getBoundingClientRect(), b = pop.offsetWidth, hj = pop.offsetHeight;
    pop.style.left = Math.max(8, Math.min(r.left, innerWidth - b - 8)) + "px";
    const top = r.top - hj - 10 > 8 ? r.top - hj - 10 : Math.min(r.bottom + 10, innerHeight - hj - 8);
    pop.style.top = Math.max(8, top) + "px";
    pop.classList.add("ar-synlig");
  };
  // Första kortet efter en kort stund (inte när pekaren bara passerar), sedan direkt
  if (popKort) visa(); else popTimer = setTimeout(visa, 70);
}
function doljPop(kortEl) {
  clearTimeout(popTimer);
  popTimer = setTimeout(() => {
    if (popKort !== kortEl) return;
    singel("ok-pop", "tooltip").classList.remove("ar-synlig"); kortEl.classList.remove("ar-pekad"); popKort = null;
  }, 60);
}
if (!window.__okPop) {
  window.__okPop = true;
  addEventListener("scroll", () => popKort && doljPop(popKort), { passive: true });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && popKort) doljPop(popKort); });
}
export function medPop(el, html, klass = "") {
  el.setAttribute("tabindex", "0");
  el.addEventListener("mouseenter", () => visaPop(el, html, klass));
  el.addEventListener("mouseleave", () => doljPop(el));
  el.addEventListener("focus", () => visaPop(el, html, klass));
  el.addEventListener("blur", () => doljPop(el));
  return el;
}

// ── Linjediagrammet i hovringskortet ──
// Avskalat: inget rutnät och inga axelvärden. Linjerna har en punkt i början och slutet, och
// värdena står i en spalt till vänster och till höger, förbundna med punkten med en tunn
// connector; etiketterna flyttas isär så att de inte krockar. Under ytan en hårlinje med ett streck
// per år och åren vid ändarna. Värdeskalan spänner minst minSpann. Ungefär 7:4.
const SERIESTIL = {
  omr: { farg: OMR_FARG, text: OMR_FARG, bredd: 2.5, streck: null, r: 4, vikt: 700 },
  lan: { farg: HEL_FARG, text: HEL_TEXT, bredd: 1.6, streck: "4 3.5", r: 3, vikt: 650 },
  riket: { farg: "#004990", text: "#004990", bredd: 1.6, streck: null, r: 2.75, vikt: 600 }
};
// Tillägg 2026-12-01 (branschsidan), utan ändring för utbildningssidan:
//   farger  { omr, lan, lanText } byter seriernas färger (standard: utbildningssidans blå)
//   ar      tal (årtal) placeras efter värdet, så att 2024, 2030, 2035, 2040 får rätt avstånd;
//           text (månader) placeras jämnt. Streck per punkt bara när serien har högst 20 punkter.
export function linjegraf({ ar, serier, fmt, minSpann = 0, bredd = 434, hojd = 248, startEn = false, farger = null }) {
  const n = ar.length;
  const STIL = farger ? {
    omr: { ...SERIESTIL.omr, farg: farger.omr, text: farger.omr },
    lan: { ...SERIESTIL.lan, farg: farger.lan, text: farger.lanText || farger.lan },
    riket: SERIESTIL.riket
  } : SERIESTIL;
  const matt = document.createElement("canvas").getContext("2d");
  const textB = (t, vikt) => { matt.font = `${vikt} 11px Arial, sans-serif`; return Math.ceil(matt.measureText(t).width); };
  const ordning = ["riket", "lan", "omr"].map((r) => serier.find((q) => q.roll === r)).filter((q) => q && q.v.some((v) => v != null));
  const alla = ordning.flatMap((q) => q.v.filter((v) => v != null));
  let lo = Math.min(...alla), hi = Math.max(...alla);
  if (hi - lo < minSpann) { const m = (lo + hi) / 2; lo = m - minSpann / 2; hi = m + minSpann / 2; }
  const luft = (hi - lo) * 0.06 || 1; lo -= luft; hi += luft;
  const etik = (i) => ordning.map((q) => ({ q, v: q.v[i], text: fmt(q.v[i]), st: STIL[q.roll] })).filter((e) => e.v != null);
  const omr = ordning[ordning.length - 1];
  const start = startEn && omr.v[0] != null
    ? [{ q: omr, v: omr.v[0], text: sv(omr.v[0], 0), st: { ...SERIESTIL.lan, text: "#000000", farg: "#000000" } }]
    : etik(0);
  const slut = etik(n - 1);
  const V = Math.max(0, ...start.map((e) => textB(e.text, e.st.vikt))) + 20;
  const H = Math.max(0, ...slut.map((e) => textB(e.text, e.st.vikt))) + 20;
  const yta = { x0: V, x1: bredd - H, topp: 8, botten: hojd - 24 };
  const tidstal = ar.every((a) => typeof a === "number") && ar[n - 1] > ar[0];
  const x = (i) => yta.x0 + (tidstal ? (ar[i] - ar[0]) / (ar[n - 1] - ar[0]) : i / (n - 1)) * (yta.x1 - yta.x0);
  const y = d3.scaleLinear().domain([lo, hi]).range([yta.botten, yta.topp]);
  const linje = d3.line().defined((d) => d[1] != null).curve(d3.curveMonotoneX).x((d) => x(d[0])).y((d) => y(d[1]));
  // max-width: på smala skärmar är hovringskortet smalare än grafen, som då skalas ned
  let s = `<svg width="${bredd}" height="${hojd}" viewBox="0 0 ${bredd} ${hojd}" style="display:block;overflow:visible;max-width:100%;height:auto" aria-hidden="true">`;
  const ay = hojd - 15;
  s += `<line x1="${yta.x0}" x2="${yta.x1}" y1="${ay}" y2="${ay}" stroke="#D6D6D6"/>`;
  if (n <= 20) ar.forEach((a, i) => { s += `<line x1="${x(i)}" x2="${x(i)}" y1="${ay - 3}" y2="${ay}" stroke="#D6D6D6"/>`; });
  s += `<text x="${x(0)}" y="${hojd - 2}" text-anchor="middle" font-size="10.5" fill="#000000">${ar[0]}</text>`;
  s += `<text x="${x(n - 1)}" y="${hojd - 2}" text-anchor="middle" font-size="10.5" fill="#000000">${ar[n - 1]}</text>`;
  ordning.forEach((q) => {
    const st = STIL[q.roll];
    s += `<path d="${linje(q.v.map((v, i) => [i, v]))}" fill="none" stroke="${st.farg}" stroke-width="${st.bredd}"${st.streck ? ` stroke-dasharray="${st.streck}"` : ""} stroke-linejoin="round" stroke-linecap="round"/>`;
  });
  const spalt = (lista, i, sida) => {
    const px = x(i);
    const e = lista.map((t) => ({ ...t, py: y(t.v), ly: y(t.v) })).sort((a, b) => a.py - b.py);
    const AV = 14, min = 6, max = hojd - 26;
    for (let k = 1; k < e.length; k++) e[k].ly = Math.max(e[k].ly, e[k - 1].ly + AV);
    const over = e.length ? e[e.length - 1].ly - max : 0;
    if (over > 0) e.forEach((t) => { t.ly -= over; });
    for (let k = e.length - 2; k >= 0; k--) e[k].ly = Math.min(e[k].ly, e[k + 1].ly - AV);
    e.forEach((t) => { if (t.ly < min) t.ly = min; });
    e.forEach((t) => {
      const v = sida === "v";
      const cx0 = v ? px - 5 : px + 5, cx1 = v ? px - 13 : px + 13;
      s += `<path d="M${cx0},${t.py} L${(cx0 + cx1) / 2},${t.py} L${cx1},${t.ly}" fill="none" stroke="${t.st.farg}" stroke-width="1" opacity=".55"/>`;
      s += `<text x="${v ? px - 16 : px + 16}" y="${t.ly + 3.8}" text-anchor="${v ? "end" : "start"}" font-size="11" font-weight="${t.st.vikt}" fill="${t.st.text}" style="font-variant-numeric:tabular-nums">${t.text}</text>`;
    });
  };
  spalt(start, 0, "v");
  spalt(slut, n - 1, "h");
  ordning.forEach((q) => {
    const st = STIL[q.roll];
    [0, n - 1].forEach((i) => { if (q.v[i] != null) s += `<circle cx="${x(i)}" cy="${y(q.v[i])}" r="${st.r}" fill="${st.farg}" stroke="#fff" stroke-width="1.5"/>`; });
  });
  return s + "</svg>";
}

// ── Måtten ──
// typ: "andel" (procent, förändring i procentenheter), "kvot", "antal" (bara området i grafen),
// "index" (förändring 2019–2024; grafen som index 2019 = 100 för alla tre)
// ref: jämförelsegruppen i kortets ljusblå rad (platsen bärs av färgen, "här" = i Halland);
// ruta: samma grupp i hovringskortets ruta; lan: gruppen i grafens undertitel
const MATT = {
  totalt_antal: { namn: "Invånare 20–64 år", fmt: TAL, typ: "antal", serie: "totalt_antal", ref: "invånare 20–64 år totalt", ruta: "Invånare 20–64 år", lan: "alla invånare 20–64 år", refPa: false,
    om: (o) => `Invånare i åldern 20–64 år som bor i Halland och vars högsta utbildning hör till någon av områdets ${o.antal_grupper} utbildningsgrupper, oavsett om de arbetar eller inte.` },
  utveckling_pct: { namn: "Förändring av antalet utbildade, 2019–2024", fmt: PT, typ: "index", serie: "totalt_antal", ref: "bland alla 20–64 år", ruta: "Alla 20–64 år", lan: "alla invånare 20–64 år", enhet: "invånare",
    om: () => ["Hur mycket antalet invånare 20–64 år med en utbildning i området har ökat eller minskat mellan 2019 och 2024.",
      "Antalet ändras när nya examineras, när de äldsta fyller 65, när människor flyttar och när någon läser vidare och byter utbildningsgrupp. En ökning är varken bra eller dålig i sig, eftersom det avgörande är hur antalet förhåller sig till efterfrågan."] },
  andel_kvinnor: { namn: "Andel kvinnor", fmt: P, typ: "andel", serie: "andel_kvinnor", ref: "bland alla 20–64 år", ruta: "Alla 20–64 år", lan: "alla invånare 20–64 år", minSpann: 4,
    om: () => ["Andelen kvinnor bland invånarna 20–64 år med en utbildning i området.",
      "En fördelning där inget av könen har mer än 60 procent brukar räknas som jämn. Där det råder brist och det ena könet dominerar sker rekryteringen i praktiken ur en mindre del av befolkningen."] },
  andel_60_64: { namn: "Andel 60–64 år i dagbefolkningen", fmt: P, typ: "andel", serie: "andel_60_64", ref: "bland alla som arbetar här", ruta: "Alla som arbetar här", lan: "alla som arbetar", minSpann: 3,
    om: () => ["Andelen som är 60–64 år bland de förvärvsarbetande med utbildningen som har sin arbetsplats i Halland, oavsett var de bor.",
      "De närmar sig pension, och andelen visar hur många som behöver ersättas de närmaste åren. En hög andel betyder ändå inte brist i sig, eftersom arbetsgivarna kan rekrytera personer med andra utbildningar."] },
  andel_sysselsatta: { namn: "Andel som arbetar", fmt: P, typ: "andel", serie: "andel_sysselsatta", ref: "bland alla 20–64 år", ruta: "Alla 20–64 år", lan: "alla invånare 20–64 år", minSpann: 4,
    om: () => ["Andelen sysselsatta bland invånarna 20–64 år med en utbildning i området. Det är huvudmåttet för hur väl utbildningarna leder till arbete.",
      "Skillnaderna speglar i regel hur efterfrågade utbildningarna är, men också gruppernas ålder och bakgrund."] },
  andel_aktivitet: { namn: "Andel som arbetar eller studerar", fmt: P, typ: "andel", serie: "andel_aktivitet", ref: "bland alla 20–64 år", ruta: "Alla 20–64 år", lan: "alla invånare 20–64 år", minSpann: 4,
    om: () => ["Aktivitetsgraden: andelen som arbetar eller studerar bland invånarna 20–64 år med en utbildning i området.",
      "Den som studerar räknas som aktiv, eftersom studier ofta är ett väntat nästa steg. Skillnaden mot andelen som arbetar visar hur många som studerar."] },
  andel_arbetsloshet: { namn: "Arbetslöshet, andel av arbetskraften", fmt: P, typ: "andel", serie: "andel_arbetsloshet", ref: "i hela arbetskraften", ruta: "Hela arbetskraften", lan: "hela arbetskraften 20–64 år", minSpann: 2,
    om: () => ["De inskrivna arbetslösa hos Arbetsförmedlingen som andel av arbetskraften, alltså av dem som arbetar eller är arbetslösa.",
      "Den som studerar, är föräldraledig eller sjuk räknas inte till arbetskraften och påverkar därför inte måttet. Toppen 2020 är pandemiåret."] },
  deltar: { namn: "Andel i arbetskraften", fmt: P, typ: "andel", serie: "deltar", ref: "bland alla 20–64 år", ruta: "Alla 20–64 år", lan: "alla invånare 20–64 år", minSpann: 4,
    om: (o) => ["Andelen av invånarna 20–64 år med en utbildning i området som arbetar eller är arbetslösa, alltså står till arbetsmarknadens förfogande.",
      `Andelen som arbetar är deltagandet minus de arbetslösa: ${sv(o.varden.deltar, 1)} × (1 − ${sv(o.varden.andel_arbetsloshet, 1)}/100) = ${sv(o.varden.andel_sysselsatta, 1)} procent.`] },
  helt: { namn: "Matchningsgrad: helt matchade", fmt: P, typ: "andel", serie: "helt", ref: "bland alla anställda", ruta: "Alla anställda", lan: "alla anställda", minSpann: 4, tack: true,
    om: () => ["Andelen av de anställda 20–69 år som bor i Halland vars yrke helt motsvarar utbildningens inriktning och nivå, enligt SCB:s klassning. Andelen räknas på de summerade antalen, så att stora utbildningar väger tyngre.",
      "Klassningen bygger på formell utbildning och tar inte hänsyn till erfarenhet."] },
  matchat: { namn: "Helt eller delvis matchade", fmt: P, typ: "andel", serie: "matchat", ref: "bland alla anställda", ruta: "Alla anställda", lan: "alla anställda", minSpann: 4, tack: true,
    om: () => ["Andelen av de anställda 20–69 år som bor i Halland vars yrke helt eller delvis motsvarar utbildningen. Delvis matchad är den vars yrke har rätt inriktning men kräver en annan utbildningsnivå.",
      "Skillnaden mot den helt matchade andelen visar hur många som arbetar inom sitt fält men på en annan nivå än utbildningen."] },
  natt_pct: { namn: "Förändring av den sysselsatta nattbefolkningen, 2019–2024", fmt: PT, typ: "index", serie: "natt", ref: "för alla sysselsatta boende", ruta: "Sysselsatta boende", lan: "hela den sysselsatta nattbefolkningen", enhet: "förvärvsarbetande",
    om: () => ["Den sysselsatta nattbefolkningen är de förvärvsarbetande 20–64 år som bor i Halland, oavsett var de arbetar.",
      "Antalet växer när fler med utbildningen bor i länet eller när en större del av dem arbetar. Ställt mot antalet invånare visar det om de nya utbildade har fått arbete."] },
  dag_pct: { namn: "Förändring av den sysselsatta dagbefolkningen, 2019–2024", fmt: PT, typ: "index", serie: "dag", ref: "för alla som arbetar här", ruta: "Alla som arbetar här", lan: "hela den sysselsatta dagbefolkningen", enhet: "förvärvsarbetande",
    om: () => ["Den sysselsatta dagbefolkningen är de förvärvsarbetande 20–64 år som har sin arbetsplats i Halland, oavsett var de bor: jobben i länet som de utbildade har.",
      "Ökningen är ett tecken på att länets arbetsgivare efterfrågar fler med utbildningarna, men den visar hur många som faktiskt anställdes, inte hur många arbetsgivarna hade velat anställa. Växer dagbefolkningen snabbare än nattbefolkningen har länets egna arbetsgivare tagit en större del av ökningen."] },
  dag24: { namn: "Arbetar i Halland (dagbefolkningen)", fmt: TAL, typ: "antal", serie: "dag", ref: "arbetar här totalt", ruta: "Alla som arbetar här", lan: "alla som arbetar", refPa: false, ingetRiket: true,
    om: () => "De förvärvsarbetande 20–64 år med en utbildning i området som har sin arbetsplats i Halland, oavsett var de bor. Det är de jobb i länet som utbildningarna fyller." },
  pendlingskvot: { namn: "Pendlingskvot", fmt: KV, typ: "kvot", serie: "pendlingskvot", ref: "för alla sysselsatta", ruta: "Alla sysselsatta", lan: "alla sysselsatta", minSpann: 0.06, ingetRiket: true,
    om: (o, lan) => ["Dagbefolkningen delad med nattbefolkningen. En kvot under 1 betyder att fler med utbildningen pendlar ut än in.",
      `Så är det för nästan alla utbildningar, eftersom länet som helhet har ${sv(lan.pendlingskvot, 2)}. Nettopendlingen för området är ${TAL(o.nettopendling)} personer.`] },
  utpendlingsandel: { namn: "Andel av nattbefolkningen som pendlar ut ur länet", fmt: P, typ: "andel", serie: "utpendlingsandel", ref: "bland sysselsatta boende", ruta: "Sysselsatta boende", lan: "hela den sysselsatta nattbefolkningen", minSpann: 4,
    om: () => ["Andelen av de förvärvsarbetande som bor i Halland och har sin arbetsplats i ett annat län.",
      "För riket gäller andelen alla som arbetar i ett annat län än hemlänet. Utpendling är ingen förlust i sig: för många ligger en lämplig arbetsplats i Göteborgsregionen eller i Skåne närmare än i det egna länet."] },
  inpendlingsandel: { namn: "Andel av dagbefolkningen som pendlar in till länet", fmt: P, typ: "andel", serie: "inpendlingsandel", ref: "bland alla som arbetar här", ruta: "Alla som arbetar här", lan: "hela den sysselsatta dagbefolkningen", minSpann: 3, ingetRiket: true,
    om: () => "Andelen av de förvärvsarbetande med arbetsplats i Halland som bor i ett annat län. En hög andel betyder att länets arbetsgivare rekryterar en stor del av arbetskraften utanför länet." }
};
const RADER = [
  ["Hur många och vilka?", ["totalt_antal", "utveckling_pct", "andel_kvinnor", "andel_60_64"]],
  ["Leder utbildningarna till arbete?", ["andel_sysselsatta", "andel_aktivitet", "andel_arbetsloshet", "deltar"]],
  ["Motsvarar arbetet utbildningen, och ökar efterfrågan?", ["helt", "matchat", "natt_pct", "dag_pct"]],
  ["Var arbetar de?", ["dag24", "pendlingskvot", "utpendlingsandel", "inpendlingsandel"]]
];
const MER = '<svg class="ok-kort-mer" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12.5l3.5-4 3 2.5L14 4.5"/><path d="M10.5 4.5H14V8"/></svg>';
const andring = (v) => (v[0] == null || v[v.length - 1] == null) ? null : 100 * (v[v.length - 1] / v[0] - 1);
const index = (v) => v.map((x) => (x == null || v[0] == null) ? null : 100 * x / v[0]);
const antalOrd = (n) => ["", "en", "två", "tre", "fyra", "fem", "sex", "sju", "åtta", "nio", "tio"][n] || sv(n);

// ── Kortfabriken: korten och hovringskorten för en enhet (ett område eller en utbildning) ──
//   E      enheten: { varden, riket, serier, nettopendling … }
//   ALLA   alla enheter av samma slag (för platsen och rangordningslinjen)
//   ord    { namn: enhetens namn, id: (o) => nyckel, riket: "Området i riket", riketSerie: "samma område i riket",
//            platsAv: "områdena", tack: { rad, pop } | null }
function kortfabrik(E, ALLA, LAN, AR, ord) {
  const varde = (o, falt) => o.varden[falt];
  const plats = (falt) => 1 + ALLA.filter((o) => varde(o, falt) != null && varde(o, falt) > varde(E, falt)).length;
  const antalMed = (falt) => ALLA.filter((o) => varde(o, falt) != null).length;
  const platsord = (falt) => { const p = plats(falt), n = antalMed(falt); return p === 1 ? "Högst" : p === n ? "Lägst" : null; };
  const namn = ord.namn;

  // Förändringen sedan 2019 i ord
  function sedan(m, S) {
    const a = S.omr[0], b = S.omr[S.omr.length - 1];
    if (a == null || b == null) return "";
    const d = b - a, t = d > 0 ? "+" : d < 0 ? "−" : "±";
    if (m.typ === "andel") return `<b>${t}${sv(Math.abs(d), 1)}</b> procentenheter sedan 2019`;
    if (m.typ === "kvot") return `<b>${t}${sv(Math.abs(d), 2)}</b> sedan 2019`;
    if (m.typ === "antal") return `<b>${t}${sv(Math.abs(d))}</b> sedan 2019 <span class="ok-hel">(${t}${sv(Math.abs(100 * (b / a - 1)), 1)}${NB}%)</span>`;
    return `från ${sv(a)} till <b>${sv(b)}</b> ${m.enhet || "invånare"}`;
  }

  function popHtml(falt, rubrik) {
    const m = MATT[falt], S = E.serier[m.serie];
    const p = plats(falt), po = platsord(falt);
    const visaRiket = !m.ingetRiket && S.riket && S.riket.some((v) => v != null);
    const tal = m.typ === "index"
      ? { omr: PT(varde(E, falt)), lan: PT(LAN[falt]), riket: visaRiket ? PT(andring(S.riket)) : null }
      : { omr: m.fmt(varde(E, falt)), lan: m.fmt(LAN[falt]), riket: visaRiket ? m.fmt(E.riket[falt] ?? S.riket[S.riket.length - 1]) : null };
    const rutor = [
      `<div class="ok-stat ok-stat--omr"><p class="ok-etikett">${namn}${m.typ === "index" ? "" : `, ${AR[AR.length - 1]}`}</p><p class="ok-stort">${tal.omr}</p><p class="ok-under">${sedan(m, S)}</p></div>`,
      `<div class="ok-stat ok-stat--hel"><p class="ok-etikett">${m.ruta}</p><p class="ok-mellan">${tal.lan}</p></div>`,
      tal.riket ? `<div class="ok-stat"><p class="ok-etikett">${ord.riket}</p><p class="ok-mellan">${tal.riket}</p></div>` : null,
      varde(E, falt) == null ? null : `<div class="ok-stat"><p class="ok-etikett">Plats</p><p class="ok-mellan">${p} <small>av ${antalMed(falt)}</small></p>${po ? `<p class="ok-under"><b>${po}</b></p>` : ""}</div>`
    ].filter(Boolean);
    const namnOmr = `<span class="ok-s-omr">${namn}</span>`, namnLan = `<span class="ok-s-lan">${m.lan} i Halland</span>`, namnRiket = `<span class="ok-s-riket">${ord.riketSerie}</span>`;
    let serier, fmt, titel, not;
    if (m.typ === "antal") {
      serier = [{ roll: "omr", v: S.omr }]; fmt = (v) => sv(v);
      titel = "Över tid, 2019–2024"; not = `${namnOmr}, antal`;
    } else if (m.typ === "index") {
      serier = [{ roll: "omr", v: index(S.omr) }, { roll: "lan", v: index(S.lan) }, ...(visaRiket ? [{ roll: "riket", v: index(S.riket) }] : [])];
      fmt = (v) => sv(v, 1); titel = "Över tid, index 2019 = 100";
      not = `${namnOmr} jämfört med ${namnLan}${visaRiket ? ` och ${namnRiket}` : ""}`;
    } else {
      serier = [{ roll: "omr", v: S.omr }, { roll: "lan", v: S.lan }, ...(visaRiket ? [{ roll: "riket", v: S.riket }] : [])];
      fmt = m.typ === "kvot" ? (v) => sv(v, 2) : (v) => sv(v, 1);
      titel = m.typ === "kvot" ? "Över tid, 2019–2024" : "Över tid, 2019–2024, procent";
      not = `${namnOmr} jämfört med ${namnLan}${visaRiket ? ` och ${namnRiket}` : ""}`;
    }
    // Utan axelvärden får en liten förändring inte fylla hela höjden
    const sistaOmr = S.omr[S.omr.length - 1];
    const minSpann = m.typ === "index" ? 6 : m.typ === "antal" ? 0.15 * (sistaOmr || 0) : (m.minSpann || 0);
    const graf = S.omr.some((v) => v != null) ? linjegraf({ ar: AR, serier, fmt, minSpann, startEn: m.typ === "index" }) : "";
    // Texterna är skrivna för ett område; för en enskild utbildning byts orden
    const anpassa = (t) => ord.enhet !== "utbildning" ? t : t
      .replace(/med en utbildning i området/g, "med utbildningen")
      .replace(/vars högsta utbildning hör till någon av områdets \S+ utbildningsgrupper/, "som har utbildningen som sin högsta utbildning")
      .replace("Nettopendlingen för området", "Nettopendlingen för utbildningen")
      .replace(" Andelen räknas på de summerade antalen, så att stora utbildningar väger tyngre.", "")
      .replace("hur väl utbildningarna leder", "hur väl utbildningen leder")
      .replace("som utbildningarna fyller", "som utbildningen fyller")
      .replace("efterfrågar fler med utbildningarna", "efterfrågar fler med utbildningen");
    const om = [].concat(m.om(E, LAN, ord)).map(anpassa);
    return `<p class="ok-pop-kicker">${rubrik}</p>
      <p class="ok-pop-namn">${m.namn}</p>
      <div class="ok-siffror${rutor.length === 3 ? " ok-siffror--tre" : rutor.length === 2 ? " ok-siffror--tva" : ""}">${rutor.join("")}</div>
      ${graf ? `<div class="ok-graf"><p class="ok-graftitel">${titel}</p><p class="ok-grafnot">${not}</p>${graf}</div>` : ""}
      ${m.tack && ord.tack ? ord.tack.pop : ""}
      <div class="ok-pop-text">${om.map((t) => `<p>${t}</p>`).join("")}</div>
      <div class="ok-pop-fot">Källa: SCB, regionala matchningsindikatorer 2019–2024. Bearbetning: Region Halland.</div>`;
  }

  // Många enheter (de 110 utbildningarna): i stället för rangordningens prickar en liten svärm efter
  // värdet, där alla utbildningar syns, den valda mörkblå, hela Halland som ljusblått streck och
  // medianen som mörkt streck (Robin 2026-12-01: "syns inte övriga utbildningar … små beeswarms …
  // Markera medianen"). Mycket sneda mått (största/minsta > 20) ritas på logaritmisk skala.
  // Prickarna staplas i fack om en prickbredd, växelvis över och under mittlinjen, den valda i mitten.
  // svarmplan: lägena i procent av bredden och stegen i fack (k), som både sidans svärm och det
  // sparade kortet (bedomningskort.js) ritar efter
  function svarmplan(ordnade, falt, m) {
    const vals = ordnade.map((o) => varde(o, falt));
    const refV = m.refPa !== false ? LAN[falt] : null;
    let lo = vals[0], hi = vals[vals.length - 1];
    if (refV != null) { lo = Math.min(lo, refV); hi = Math.max(hi, refV); }
    const logg = lo > 0 && hi / lo > 20;
    const sk = (logg ? d3.scaleLog() : d3.scaleLinear()).domain([lo, hi > lo ? hi : lo + 1]).range([1.5, 98.5]).clamp(true);
    const FACK = 56, fack = new Map();
    ordnade.forEach((o) => {
      const b = Math.min(FACK - 1, Math.floor(sk(varde(o, falt)) / 100 * FACK));
      if (!fack.has(b)) fack.set(b, []);
      fack.get(b).push(o);
    });
    let maxHalv = 0;
    const pkt = [];
    fack.forEach((lista) => {
      lista.sort((a, c) => (a === E ? -1 : c === E ? 1 : 0));
      lista.forEach((o, i) => {
        const k = i === 0 ? 0 : i % 2 ? -Math.ceil(i / 2) : i / 2;
        maxHalv = Math.max(maxHalv, Math.abs(k));
        pkt.push({ o, k, x: sk(varde(o, falt)), vald: o === E });
      });
    });
    pkt.sort((a, b) => a.vald - b.vald);
    const med = d3.median(vals);
    return { pkt, maxHalv, med, medX: sk(med), refV, refX: refV != null ? sk(refV) : null };
  }
  function minisvarm(ordnade, falt, m) {
    const p = svarmplan(ordnade, falt, m);
    const steg = Math.min(3.7, 17 / Math.max(1, p.maxHalv));
    const hojd = Math.max(16, Math.round((2 * p.maxHalv + 1) * steg + 6));
    const s = h("div", { class: "ok-svarm", style: `height:${hojd}px` });
    p.pkt.forEach(({ o, k, x, vald }) => s.append(medTips(
      h("span", { class: "ok-svarm-p" + (vald ? " ar-valt" : ""), style: `left:${x.toFixed(2)}%;top:calc(50% + ${(k * steg).toFixed(1)}px)` }),
      `<b>${ord.id(o)}</b><br>${ren(m.fmt(varde(o, falt)))}`)));
    s.append(medTips(h("span", { class: "ok-svarm-med", style: `left:${p.medX.toFixed(2)}%` }), `<b>Medianen för utbildningarna</b><br>${ren(m.fmt(p.med))}`));
    if (p.refX != null) s.append(medTips(h("span", { class: "ok-rang-ref ok-svarm-ref", style: `left:${p.refX.toFixed(2)}%` }), `<b>Hela Halland, ${m.lan}</b><br>${ren(m.fmt(p.refV))}`));
    return s;
  }
  // Kortets innehåll som data, för det sparade kortet
  function kortData(falt) {
    const m = MATT[falt];
    const v = varde(E, falt);
    const ordnade = ALLA.filter((o) => varde(o, falt) != null).sort((a, b) => varde(a, falt) - varde(b, falt));
    const p = v != null && ordnade.length > 1 ? svarmplan(ordnade, falt, m) : null;
    return { namn: m.namn, tal: v == null ? "Uppgift saknas" : ren(m.fmt(v)), saknas: v == null,
      ref: LAN[falt] != null ? { tal: ren(m.fmt(LAN[falt])), text: ren(m.ref) } : null,
      svarm: p ? { pkt: p.pkt.map(({ x, k, vald }) => ({ x, k, vald })), maxHalv: p.maxHalv, medX: p.medX, refX: p.refX } : null };
  }
  function kortEl(falt, rubrik) {
    const m = MATT[falt];
    const v = varde(E, falt);
    const ordnade = ALLA.filter((o) => varde(o, falt) != null).sort((a, b) => varde(a, falt) - varde(b, falt));
    const n = ordnade.length;
    const linje = n > 20 ? minisvarm(ordnade, falt, m) : h("div", { class: "ok-rang" });
    if (n <= 20) ordnade.forEach((o, i) => linje.append(medTips(
      h("span", { class: "ok-rang-p" + (o === E ? " ar-valt" : ""), style: `left:${(100 * i / Math.max(1, n - 1)).toFixed(2)}%` }),
      `<b>${ord.id(o)}</b><br>${ren(m.fmt(varde(o, falt)))}`)));
    if (n <= 20 && m.refPa !== false && LAN[falt] != null && n > 1) {
      const under = ordnade.filter((o) => varde(o, falt) < LAN[falt]).length;
      const pos = Math.max(0, Math.min(1, (under - 0.5) / (n - 1)));
      linje.append(medTips(h("span", { class: "ok-rang-ref", style: `left:${(100 * pos).toFixed(2)}%` }), `<b>Hela Halland, ${m.lan}</b><br>${ren(m.fmt(LAN[falt]))}`));
    }
    const el = h("div", { class: "ok-kort" + (v == null ? " ok-kort--saknas" : ""), "aria-label": m.namn },
      h("span", { html: MER }),
      h("div", { class: "ok-kort-namn" }, m.namn),
      h("div", { class: "ok-kort-tal", html: v == null ? "Uppgift saknas" : m.fmt(v) }),
      h("div", { class: "ok-kort-ref", html: `<b>${ren(m.fmt(LAN[falt]))}</b> ${m.ref}` }),
      m.tack && ord.tack ? ord.tack.rad() : null,
      v == null ? null : linje);
    return medPop(el, popHtml(falt, rubrik));
  }
  return { kortEl, kortData };
}

// Raden med en rubrik och korten
const kortrad = (rubrik, innehall) => h("div", { class: "ok-rad" },
  h("div", { class: "ok-rad-rubrik" }, h("span", {}, rubrik), h("span", { class: "ok-rad-linje" })),
  h("div", { class: "ok-kort-rad" }, ...innehall));

// ── Tal i korthet om utbildningen: samma kort för en enskild utbildning (2026-12-01) ──
// Ett urval av måtten i tre rader: hur många och vilka, arbetet och var de arbetar. Platsen räknas
// bland alla utbildningar som har uppgiften. Saknas en uppgift (SCB skyddar små tal eller redovisar
// ingen matchning) står det i kortet.
//   talIKorthet(utbildning, { kort })   kort = data/utbildningar-kort.json
const UTB_RADER = [
  ["Hur många och vilka?", ["totalt_antal", "utveckling_pct", "andel_kvinnor", "andel_60_64"]],
  ["Leder utbildningen till arbete?", ["andel_sysselsatta", "andel_arbetsloshet", "helt", "matchat"]],
  ["Var arbetar de?", ["dag24", "dag_pct", "pendlingskvot", "utpendlingsandel"]]
];
//   Tillägg samma dag (Robin: "lägga till om vanligaste yrken … vanligaste branscherna och
//   täckningsgrad om de har en bedömning"): en rad med de tre vanligaste yrkena och de tre största
//   branscherna, och en rad med SCB:s bedömning för 2040 och täckningsgraden på SCB:s skala.
//     yrken    data/yrken.json, bransch data/bransch.json, konc data/yrken-koncentration.json
//     prognos  utbildningens rad i data/nyckeltal.json (bedomning, tackningsgrad, prognos_namn …)
export function talIKorthet(utbildning, { kort, yrken = [], bransch = [], konc = [], prognos = null } = {}) {
  const ALLA = kort.enheter;
  const U = ALLA.find((u) => u.namn === utbildning);
  if (!U) return h("div");
  const { kortEl } = kortfabrik(U, ALLA, kort.lan, kort.ar, {
    namn: utbildning, id: (o) => o.namn, riket: "Utbildningen i riket", riketSerie: "samma utbildning i riket", tack: null, enhet: "utbildning"
  });
  const arbete = [yrkeskort(utbildning, yrken, konc), branschkort(utbildning, bransch)].filter(Boolean);
  const framtid = prognoskort(prognos);
  return h("div", { class: "ok ok--utb" },
    ...UTB_RADER.map(([rubrik, falt]) => kortrad(rubrik, falt.map((f) => kortEl(f, rubrik)))),
    arbete.length ? kortrad("Vad arbetar de med?", arbete) : null,
    framtid ? kortrad("Hur ser det ut 2040?", [framtid]) : null);
}

// Samma innehåll som data, för det sparade kortet (bedomningskort.js ritar det när raden är utfälld,
// Robin 2026-12-01: "spara ner bild på hela utbildningen även med tal i korthet utfälld")
export function talIKorthetData(utbildning, { kort, yrken = [], bransch = [], konc = [], prognos = null } = {}) {
  const ALLA = kort.enheter;
  const U = ALLA.find((u) => u.namn === utbildning);
  if (!U) return null;
  const { kortData } = kortfabrik(U, ALLA, kort.lan, kort.ar, {
    namn: utbildning, id: (o) => o.namn, riket: "Utbildningen i riket", riketSerie: "samma utbildning i riket", tack: null, enhet: "utbildning"
  });
  const listor = [yrkesdata(utbildning, yrken, konc), branschdata(utbildning, bransch)].filter(Boolean)
    .map((l) => ({ namn: l.namn, fot: l.fot ? ren(l.fot) : null, poster: l.poster.map((p) => ({ namn: p.namn, andel: p.andel, tal: ren(p.tal) })) }));
  const N = prognos;
  const steg = N && N.bedomning ? STATUSSKALA.find((s) => s.namn.toLowerCase() === String(N.bedomning).toLowerCase()) : null;
  return {
    rader: UTB_RADER.map(([rubrik, falt]) => ({ rubrik, kort: falt.map((f) => kortData(f)) })),
    listor,
    prognos: N && N.bedomning && N.tackningsgrad != null ? {
      bedomning: steg ? steg.namn : N.bedomning, farg: steg ? steg.farg : "#83888A",
      tack: `${sv(N.tackningsgrad, 0)}${NB}%`, tackV: +N.tackningsgrad, noter: prognosnoter(N),
      granser: PROGNOS_GRANSER, skala: STATUSSKALA.map((s) => ({ farg: s.farg, aktiv: s === steg }))
    } : null
  };
}

// Ett kort med en kort rangordnad lista: namnet, talet och en tunn stapel för andelen
const listkort = (namn, poster, fot) => h("div", { class: "ok-kort ok-kort--lista" },
  h("div", { class: "ok-kort-namn" }, namn),
  h("ol", { class: "ok-lista" }, ...poster.map((p, i) => h("li", {},
    h("span", { class: "ok-lista-nr" }, String(i + 1)),
    h("span", { class: "ok-lista-namn" }, p.namn),
    h("span", { class: "ok-lista-tal", html: p.tal }),
    p.andel != null ? h("span", { class: "ok-lista-stapel", style: `--a:${Math.max(1.5, Math.min(100, p.andel))}%` }) : null))),
  fot ? h("div", { class: "ok-lista-fot", html: fot }) : null);

// De tre vanligaste yrkena. Andelen räknas på de förvärvsarbetande i koncentrationsmåttet (samma
// nämnare som andelen i de tre vanligaste yrkena, bearbetning_data/yrken_koncentration.R).
function yrkesdata(utbildning, yrken, konc) {
  const d = yrken.filter((r) => r.utbildning === utbildning).sort((a, b) => a.rang - b.rang).slice(0, 3);
  if (!d.length) return null;
  const Y = konc.find((r) => r.utbildning === utbildning);
  const nam = Y && Y.natt ? Y.natt : null;
  const poster = d.map((r) => ({ namn: r.yrke, andel: nam ? 100 * r.antal / nam : null,
    tal: nam ? `${sv(100 * r.antal / nam, 0)}<small>${NB}%</small>` : sv(r.antal) }));
  const fot = Y && Y.andel_topp3 != null
    ? `<b>${sv(Y.andel_topp3, 0)}${NB}%</b> arbetar i något av de tre${d[0].omfattar ? `. Uppgiften gäller ${d[0].omfattar}` : ""}`
    : d[0].omfattar ? `Uppgiften gäller ${d[0].omfattar}` : null;
  return { namn: "Vanligaste yrkena", poster, fot };
}
const yrkeskort = (...a) => { const d = yrkesdata(...a); return d ? listkort(d.namn, d.poster, d.fot) : null; };

// De tre största branscherna, andel av de förvärvsarbetande med känd bransch (bearbetning_data/bransch.R)
function branschdata(utbildning, bransch) {
  const d = bransch.filter((r) => r.utbildning === utbildning).sort((a, b) => a.rang - b.rang).slice(0, 3);
  if (!d.length) return null;
  const summa = d3.sum(d, (r) => +r.andel);
  return { namn: "Största branscherna", poster: d.map((r) => ({ namn: r.bransch, andel: +r.andel, tal: `${sv(r.andel, 0)}<small>${NB}%</small>` })),
    fot: `<b>${sv(summa, 0)}${NB}%</b> arbetar i någon av de tre` };
}
const branschkort = (...a) => { const d = branschdata(...a); return d ? listkort(d.namn, d.poster, d.fot) : null; };

// SCB:s bedömning för 2040 och täckningsgraden, med en liten skala i SCB:s färger och en markör.
// Gränserna är huvudregelns (som i figuren över prognosgrupperna).
const PROGNOS_GRANSER = [60, 70, 85, 90, 110, 115, 130, 160];
const prognosnoter = (N) => [
  N.uppraknad ? "Räknat med den brist som SCB bedömer råder redan i dag (efterfrågan +15 procent)." : null,
  N.aggregerad && N.prognos_namn ? `Prognosen gäller gruppen ${N.prognos_namn.toLowerCase()}.` : null
].filter(Boolean);
function prognoskort(N) {
  if (!N || !N.bedomning || N.tackningsgrad == null) return null;
  const steg = STATUSSKALA.find((s) => s.namn.toLowerCase() === String(N.bedomning).toLowerCase());
  const gr = PROGNOS_GRANSER, lo = gr[0], hi = gr[gr.length - 1];
  const pos = (v) => 100 * (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo);
  const noter = prognosnoter(N);
  return h("div", { class: "ok-kort ok-kort--prognos", style: steg ? `--s:${steg.farg}` : null },
    h("div", { class: "ok-prognos-del" },
      h("div", { class: "ok-kort-namn" }, "SCB:s bedömning för 2040"),
      h("div", { class: "ok-prognos-status" }, h("span", { class: "ok-prognos-prick" }), steg ? steg.namn : N.bedomning)),
    h("div", { class: "ok-prognos-del" },
      h("div", { class: "ok-kort-namn" }, "Täckningsgrad 2040"),
      h("div", { class: "ok-kort-tal", html: `${sv(N.tackningsgrad, 0)}<small>${NB}%</small>` }),
      h("div", { class: "ok-prognos-forkl" }, "Tillgången i procent av efterfrågan")),
    h("div", { class: "ok-prognos-skala" },
      h("div", { class: "ok-prognos-band" }, ...STATUSSKALA.map((s, i) => h("span", {
        class: s === steg ? "ar-aktiv" : null, title: s.namn,
        style: `left:${pos(gr[i])}%;width:${pos(gr[i + 1]) - pos(gr[i])}%;--f:${s.farg}` }))),
      h("span", { class: "ok-prognos-marker", style: `left:${pos(N.tackningsgrad)}%` }),
      h("div", { class: "ok-prognos-ticks" },
        h("span", { style: `left:${pos(90)}%` }, "90"), h("span", { style: `left:${pos(100)}%` }, "100"), h("span", { style: `left:${pos(110)}%` }, "110")),
      h("div", { class: "ok-prognos-andar" }, h("span", {}, "Brist"), h("span", {}, "Överskott"))),
    noter.length ? h("div", { class: "ok-prognos-not" }, noter.join(" ")) : null);
}

// "Tal i korthet om utbildningen": en utfällbar rad i bedömningskortet, mellan SCB:s skala och texten
// (Robin 2026-12-01: "som ett alternativ … ytterst smakfullt integrerad"; först en egen panel under
// kortet). Fälld eller inte följer med när läsaren byter utbildning (raden ritas om men minns läget).
let talOppen = false;
const PIL = '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 6l4.5 4.5L12.5 6"/></svg>';
const IKON_KORT = '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="1.5" y="1.5" width="5.5" height="5.5" rx="1.3"/><rect x="9" y="1.5" width="5.5" height="5.5" rx="1.3"/><rect x="1.5" y="9" width="5.5" height="5.5" rx="1.3"/><rect x="9" y="9" width="5.5" height="5.5" rx="1.3"/></svg>';
// Robin samma dag: titeln centrerad, ingen grå förklaring, och tydligare att raden går att klicka på:
// pilen står i en liten rund knapp som pulserar svagt så länge raden är stängd.
export function talpanel(utbildning, opt = {}) {
  const d = h("details", { class: "ok-talpanel" },
    h("summary", { "aria-label": "Tal i korthet om utbildningen, visa eller dölj" },
      h("span", { class: "ok-talpanel-ikon", html: IKON_KORT }),
      h("span", { class: "ok-talpanel-titel" }, "Tal i korthet om utbildningen"),
      h("span", { class: "ok-talpanel-pil", html: PIL })),
    h("div", { class: "ok-talpanel-kropp" }, talIKorthet(utbildning, opt)));
  d.open = talOppen;
  d.addEventListener("toggle", () => { talOppen = d.open; });
  // Det sparade kortet (bedomning i utbildningsprofil.js) tar med talen när raden är utfälld
  d.talData = () => talIKorthetData(utbildning, opt);
  return d;
}

export function omradesoversikt(omrade, { kort, nivaer = [], texter = [], onSelect = null, aiNot = null } = {}) {
  const OMR = kort.omraden;
  const O = OMR.find((o) => o.omrade === omrade);
  if (!O) return h("div");
  const LAN = kort.lan, AR = kort.ar;
  const K = nivaer.find((k) => k.omrade === omrade);
  const T = texter.find((t) => t.omrade === omrade);

  // Täckningen för matchningen: en kort rad i kortet, den längre förklaringen i den understrukna delen
  const utan = (O.utan_matchning || []).map((u) => u.toLowerCase()).join(", ");
  const harTack = O.grupper_matchning < O.antal_grupper;
  const tackForklaring = `SCB redovisar ingen matchning för ${utan}. Andelen räknas därför på de ${O.grupper_matchning} utbildningar som har uppgift. De har ${sv(O.invanare_matchning)} av områdets ${sv(O.varden.totalt_antal)} invånare 20–64 år, alltså ${sv(O.tackning_matchning, 1)} procent.`;
  const tack = harTack ? {
    rad: () => h("div", { class: "ok-kort-tack" },
      medTips(h("span", { class: "ok-understruken", tabindex: "0" }, `Gäller ${O.grupper_matchning} av ${O.antal_grupper} utbildningar`), tackForklaring),
      `, ${sv(O.tackning_matchning, 1)}${NB}% av invånarna`),
    pop: `<div class="ok-pop-tack"><b>Gäller ${O.grupper_matchning} av ${O.antal_grupper} utbildningar</b>, med ${sv(O.tackning_matchning, 1)} procent av områdets invånare. SCB redovisar ingen matchning för ${utan}.</div>`
  } : null;
  const { kortEl } = kortfabrik(O, OMR, LAN, AR, {
    namn: omrade, id: (o) => o.omrade, riket: "Området i riket", riketSerie: "samma område i riket", tack, enhet: "område"
  });

  // SCB:s bedömning för 2040: fyra kort med en ruta per utbildning
  const PROGNOS_OM = {
    "Brist": "Tillgången på utbildade beräknas bli mindre än efterfrågan, så att arbetsgivarna får svårt att rekrytera. Här ingår stor brist, brist och viss brist.",
    "Balans": "Tillgången och efterfrågan beräknas bli ungefär lika stora. Det kan ändå finnas mindre obalanser inom balansens ram.",
    "Överskott": "Tillgången beräknas bli större än efterfrågan, så att fler konkurrerar om samma jobb. Det betyder inte att de utbildade blir arbetslösa. Här ingår visst överskott, överskott och stort överskott.",
    "Ingen bedömning": "SCB gör ingen bedömning för Halland för de här utbildningarna. Läget i dag finns i korten ovanför och för varje utbildning under steg 2."
  };
  const typer = { brist: "Brist", balans: "Balans", overskott: "Överskott" };
  const prognos = ["Brist", "Balans", "Överskott", "Ingen bedömning"].map((namn) => ({
    namn,
    delar: namn === "Ingen bedömning"
      ? [{ namn, farg: null, utb: (K ? K.nivaer.flatMap((nv) => nv.utan) : []) }]
      : STATUSSKALA.filter((s) => typer[s.typ] === namn).map((s) => ({ namn: s.namn, farg: s.farg,
          utb: K ? K.nivaer.flatMap((nv) => (nv.steg.find((st) => st.bedomning === s.namn) || { utbildningar: [] }).utbildningar) : [] }))
            .filter((d) => d.utb.length)
  }));
  function prognoskort(p) {
    const n = p.delar.reduce((s, d) => s + d.utb.length, 0);
    const flera = p.delar.length > 1;
    const lista = n ? `<ul class="ok-pop-lista">${p.delar.flatMap((d) => d.utb.map((u) => `<li><i class="${d.farg ? "" : "utan"}" style="--f:${d.farg || "#fff"}"></i><span>${u}${flera ? ` <span class="ok-svag">(${d.namn.toLowerCase()})</span>` : ""}</span></li>`)).join("")}</ul>` : "";
    const html = `<p class="ok-pop-kicker">SCB:s bedömning för 2040</p>
      <p class="ok-pop-namn">${p.namn}: ${n} ${n === 1 ? "utbildning" : "utbildningar"}</p>
      <div class="ok-pop-text ok-pop-text--forst"><p>${PROGNOS_OM[p.namn]} Bedömningen är SCB:s och ett scenario som bygger på att historiska mönster håller i sig, inte en förutsägelse.</p></div>
      ${lista}<div class="ok-pop-fot">Källa: SCB, Regionala Trender och Prognoser 2025. Klicka på en ruta för att välja utbildningen.</div>`;
    return medPop(h("div", { class: "ok-kort", "aria-label": `${p.namn}: ${n}` },
      h("span", { html: MER }),
      h("div", { class: "ok-kort-namn" }, p.namn),
      h("div", { class: "ok-kort-tal" }, String(n), h("small", {}, n === 1 ? " utbildning" : " utbildningar")),
      h("div", { class: "ok-rutor" }, ...p.delar.flatMap((d) => d.utb.map((u) => medTips(
        h("button", { type: "button", class: "ok-ruta" + (d.farg ? "" : " ok-ruta--utan"), style: d.farg ? `--f:${d.farg}` : null,
          "aria-label": `${u}: ${d.namn.toLowerCase()}`, onclick: onSelect ? () => onSelect(u) : null }),
        `<b>${u}</b><br>${d.namn}`))))), html);
  }

  const rad = (rubrik, innehall) => h("div", { class: "ok-rad" },
    h("div", { class: "ok-rad-rubrik" }, h("span", {}, rubrik), h("span", { class: "ok-rad-linje" })),
    h("div", { class: "ok-kort-rad" }, ...innehall));

  // Underrubriken: området i hela meningar, och nyckeln till kortens färger
  const nivaord = (K ? K.nivaer : []).filter((nv) => nv.antal > 0).map((nv) => {
    const ord = { "Gymnasial": "gymnasial", "Eftergymnasial": "eftergymnasial", "Förgymnasial": "förgymnasial" }[nv.niva];
    return ord ? `${antalOrd(nv.antal)} ${ord}${nv.antal > 1 ? "a" : ""}` : `${antalOrd(nv.antal)} med okänd nivå`;
  });
  const nivalista = nivaord.length > 1 ? `${nivaord.slice(0, -1).join(", ")} och ${nivaord[nivaord.length - 1]}` : nivaord[0] || "";
  const inom = omrade === "Övrigt" ? "i området Övrigt" : `inom ${omrade.toLowerCase()}`;
  const underrad = `Utbildningsområdet rymmer ${O.antal_grupper} utbildningar${nivalista ? `, ${nivalista}` : ""}. Korten sammanfattar statistiken över alla personer i Halland som har sin högsta utbildning ${inom}. Det stora talet i varje kort gäller <span class="ok-c-omr">${omrade}</span>. Under det står <span class="ok-c-hel">motsvarande tal för hela Halland</span>, räknat på samma grupp som måttet gäller: alla invånare i åldern 20–64 år, alla sysselsatta, hela arbetskraften eller alla anställda. Håller man pekaren över ett kort visas mer: hur måttet har utvecklats sedan 2019, jämförelsen med samma område i riket, områdets plats bland utbildningsområdena och en förklaring av vad som mäts.`;

  const st = (T && T.stycken) || [];
  const rot = h("div", { class: "ok" },
    h("div", { class: "ok-namn" }, omrade),
    h("p", { class: "ok-underrad", html: underrad }),
    ...RADER.map(([rubrik, falt]) => rad(rubrik, falt.map((f) => kortEl(f, rubrik)))),
    rad("SCB:s bedömning för 2040", prognos.map(prognoskort)),
    h("div", { class: "ok-text" },
      h("div", { class: "ok-rad-rubrik" }, h("span", {}, "Om området"), h("span", { class: "ok-rad-linje" }),
        aiNot ? medTips(h("span", { class: "ok-understruken ok-om-texten", tabindex: "0" }, "Om texten"), aiNot) : null),
      st.length ? st.map((s) => h("p", {}, s)) : h("p", {}, "Beskrivning saknas för det här området.")));
  return rot;
}
