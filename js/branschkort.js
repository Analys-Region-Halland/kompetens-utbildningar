// =============================================================================
// BRANSCHKORT — talen för den valda branschen som små kort med hovring (branscher/, 2026-12-01)
//
// Ersätter nyckeltalsrutorna (nyckeltal i fordjupning.js) på branschsidan. Samma formspråk som
// korten på utbildningssidan (js/omradesoversikt.js), Robins beställning 2026-12-01: "ändra
// tabellerna med siffrorna till små kort som i utbildningsrapport men använd också grafer vid hover".
//   • kortet: måttets namn, talet för branschen i mörkt grönblått, under det talet för alla
//     branscher i Halland (eller riket) i ljusare grönblått, och sist en diskret linje med de 15
//     branscherna i rangordning
//   • hovringskortet: talen i rutor (branschen, alla branscher, samma bransch i riket, platsen
//     bland branscherna och bland länen), en graf och en förklaring av måttet med källan.
//     Grafen visar utvecklingen över tid när det finns en serie (SCB:s register 2020–2024,
//     prognosen 2024–2040, platsannonserna sedan 2021) och annars de 15 branscherna i rangordning.
//
//   branschkort(kod, { kort, falt, rubrik })
//     kort    data/branscher-kort.json (branscher/bearbetning_data/kort.R)
//     falt    måtten i raden, nycklar i MATT nedan (högst fyra)
//     rubrik  radens rubrik (branschen och året)
//   yrkesbarometerkort(d, { rubrik })
//     d       branschens rader i data/platsdata-yrkesbarometer.json
//
// Talen räknas i R; här görs bara rangordningen, index för graferna och formatet.
// CSS: style.scss, avsnittet BRANSCHKORT (färgerna) och OMRÅDESÖVERSIKT (formen).
// =============================================================================

import { h, sv, STATUSSKALA } from "./utbildningsprofil.js";
import { medPop, medTips, linjegraf } from "./omradesoversikt.js";

const NB = " ";
// Branschsidans färger: kapitel 02:s grönblå (#00664D) i en mörk ton för branschen och en ljus för
// alla branscher. Samma värden som --ok-omr och --ok-hel under .ok--bransch i style.scss.
const FARG = { omr: "#00664D", lan: "#000000", lanText: "#000000" };
const POPKLASS = "ok-pop--bransch";

const P = (v) => v == null ? "–" : `${sv(v, 1)}<small>${NB}%</small>`;
const PT = (v) => v == null ? "–" : `${v > 0 ? "+" : v < 0 ? "−" : "±"}${sv(Math.abs(v), 1)}<small>${NB}%</small>`;
const TAL = (v) => v == null ? "–" : `${v < 0 ? "−" : ""}${sv(Math.abs(v))}`;
const TT = (v) => v == null ? "–" : `${v > 0 ? "+" : v < 0 ? "−" : "±"}${sv(Math.abs(v))}`;
const KV = (v) => v == null ? "–" : sv(v, 2);
const HEL = (v) => v == null ? "–" : sv(v, 0);
const ren = (s) => String(s).replace(/<[^>]+>/g, "");
const andring = (v) => (!v || v[0] == null || v[v.length - 1] == null) ? null : 100 * (v[v.length - 1] / v[0] - 1);
const index = (v) => v.map((x) => (x == null || v[0] == null) ? null : 100 * x / v[0]);

const KALLA_BAS = "Källa: SCB, sysselsatta efter arbetsställe (dagbefolkning). Serien över tid: SCB:s årliga register (BAS) 2020–2024. Bearbetning: Region Halland.";
const KALLA_ARKIV = "Källa: SCB, bearbetat av Region Halland.";
const KALLA_PROGNOS = "Källa: SCB och Tillväxtverket, bearbetat av Region Halland.";
const KALLA_PLATS = "Källa: Arbetsförmedlingen (platsannonser i Platsbanken, JobTech) och SCB (yrkesregistret). Bearbetning: Region Halland.";

// ── Måtten ──
// typ    "antal" (bara branschen i grafen), "andel", "kvot", "index" (förändring; grafen som index
//        för branschen, alla branscher och riket)
// serie  nyckel i enhetens serier (saknas: hovringskortet visar rangordningen)
// ref    texten efter talet för alla branscher på kortets andra rad; ruta: samma i hovringskortet;
//        lan: alla branscher i grafens förklaring
// refPa  false: ingen markering för alla branscher på rangordningslinjen (annan skala, till exempel
//        ett antal mot summan)
// bas    serien är BAS och kan skilja en tiondel från kortets tal (arkivets), vilket noten säger
// om     förklaringen i hovringskortet. Där nyckeltalsrutorna hade en förklaring är den överförd
//        ordagrant.
const MATT = {
  antal: { namn: "Sysselsatta i branschen", fmt: TAL, typ: "antal", serie: "dag", ar: "2024", bas: true,
    ref: "i alla branscher", ruta: "Alla branscher", refPa: false, kalla: KALLA_BAS,
    under: (E) => `${P(E.varden.andel)} av alla sysselsatta i Halland`,
    om: () => "Dagbefolkning: personer som arbetar i Halland inom denna bransch, oavsett var de bor. Inkluderar både boende i Halland och inpendlare från andra regioner." },
  kvot: { namn: "Specialiseringskvot", fmt: KV, typ: "kvot", serie: "kvot", ar: "2024", bas: true, ingetRiket: true,
    ref: "betyder samma andel som i riket", ruta: "Riket", kalla: KALLA_BAS,
    om: () => "Specialiseringskvoten (lokaliseringskvot, LQ) beräknas som branschens andel av sysselsättningen i Halland delat med motsvarande andel i riket. En kvot över 1 innebär att branschen är överrepresenterad i regionen, en kvot under 1 att den är underrepresenterad." },
  // Räknad direkt ur BAS-serien, så kortets tal och seriens slut är samma (ingen not om tiondelar)
  forandring_pct: { namn: "Förändring av antalet sysselsatta, 2020–2024", fmt: PT, typ: "index", serie: "dag",
    ref: "i alla branscher", ruta: "Alla branscher", lan: "alla branscher", enhet: "sysselsatta", kalla: KALLA_BAS,
    om: () => "Hur mycket antalet sysselsatta med arbetsplats i Halland (dagbefolkning) i branschen har ökat eller minskat mellan 2020 och 2024, enligt SCB:s årliga register. Talet visar hur många som faktiskt anställdes, inte hur många arbetsgivarna hade velat anställa." },

  prognos_forandring: { namn: "Förändring i antal sysselsatta", fmt: TT, typ: "antal", serie: "prognos", framat: true,
    ref: "i hela ekonomin", ruta: "Hela ekonomin", refPa: false, ingetRiket: true, kalla: KALLA_PROGNOS, graftitel: "Prognosen, 2024–2040",
    om: () => "Prognostiserad förändring av antalet sysselsatta (dagbefolkning) i branschen i Halland mellan 2024 och 2040." },
  prognos_procent: { namn: "Procentuell förändring", fmt: PT, typ: "index", serie: "prognos", framat: true,
    ref: "i hela ekonomin", ruta: "Hela ekonomin", lan: "hela ekonomin", enhet: "sysselsatta", ingetRiket: true, kalla: KALLA_PROGNOS,
    graftitel: "Prognosen, index 2024 = 100",
    om: () => "Procentuell förändring av antalet sysselsatta (dagbefolkning) i branschen i Halland mellan 2024 och 2040." },
  prognos_2040: { namn: "Sysselsatta 2040", fmt: TAL, typ: "antal", serie: "prognos", framat: true,
    ref: "i hela ekonomin", ruta: "Hela ekonomin", refPa: false, ingetRiket: true, kalla: KALLA_PROGNOS, graftitel: "Prognosen, 2024–2040",
    om: () => "Prognostiserat antal sysselsatta (dagbefolkning) i branschen i Halland 2040. Prognosen är en framskrivning av dagens mönster och ingen egen bedömning av branschens framtidsutsikter." },

  andel_kvinnor: { namn: "Andel kvinnor", fmt: P, typ: "andel", serie: "andel_kvinnor", ar: "2024", bas: true, minSpann: 4,
    ref: "bland alla sysselsatta", ruta: "Alla branscher", lan: "alla branscher", kalla: KALLA_BAS,
    om: () => "Andel kvinnor bland de sysselsatta (dagbefolkning) i branschen i Halland. Dagbefolkning = personer som arbetar i Halland, oavsett var de bor." },
  andel_utrikes: { namn: "Andel utlandsfödda", fmt: P, typ: "andel", ar: "2024",
    ref: "bland alla sysselsatta", ruta: "Alla branscher", kalla: KALLA_ARKIV,
    om: () => "Andel utlandsfödda bland de sysselsatta (dagbefolkning) i branschen i Halland. Avser personer födda utanför Sverige." },
  andel_55_64: { namn: "Andel 55–64 år", fmt: P, typ: "andel", ar: "2024",
    ref: "bland alla sysselsatta", ruta: "Alla branscher", kalla: KALLA_ARKIV,
    om: () => "Andel i åldern 55–64 år bland de sysselsatta (dagbefolkning) i branschen i Halland. En hög andel indikerar stora kommande pensionsavgångar." },

  andel_forgymnasial: { namn: "Förgymnasial utbildning", fmt: P, typ: "andel", serie: "andel_forgymnasial", ar: "2024", bas: true, minSpann: 3,
    ref: "bland alla sysselsatta", ruta: "Alla branscher", lan: "alla branscher", kalla: KALLA_BAS,
    om: () => "Andel med förgymnasial utbildning (grundskola eller motsvarande) som högsta utbildningsnivå bland de sysselsatta (dagbefolkning) i branschen i Halland." },
  andel_gymnasial: { namn: "Gymnasial utbildning", fmt: P, typ: "andel", serie: "andel_gymnasial", ar: "2024", bas: true, minSpann: 3,
    ref: "bland alla sysselsatta", ruta: "Alla branscher", lan: "alla branscher", kalla: KALLA_BAS,
    om: () => "Andel med gymnasial utbildning som högsta utbildningsnivå bland de sysselsatta (dagbefolkning) i branschen i Halland." },
  andel_eftergym_kort: { namn: "Eftergymnasial utbildning kortare än 3 år", fmt: P, typ: "andel", serie: "andel_eftergym_kort", ar: "2024", bas: true, minSpann: 3,
    ref: "bland alla sysselsatta", ruta: "Alla branscher", lan: "alla branscher", kalla: KALLA_BAS,
    om: () => "Andel med eftergymnasial utbildning kortare än 3 år (t.ex. yrkeshögskoleutbildning) som högsta utbildningsnivå bland de sysselsatta (dagbefolkning) i branschen i Halland." },
  andel_eftergym_lang: { namn: "Eftergymnasial utbildning 3 år eller längre", fmt: P, typ: "andel", serie: "andel_eftergym_lang", ar: "2024", bas: true, minSpann: 3,
    ref: "bland alla sysselsatta", ruta: "Alla branscher", lan: "alla branscher", kalla: KALLA_BAS,
    om: () => "Andel med eftergymnasial utbildning 3 år eller längre (t.ex. kandidat-, magister- eller masterexamen) som högsta utbildningsnivå bland de sysselsatta (dagbefolkning) i branschen i Halland." },

  andel_helt_eller_delvis: { namn: "Helt eller delvis matchade", fmt: P, typ: "andel", ar: "2023",
    ref: "bland alla sysselsatta", ruta: "Alla branscher", kalla: KALLA_ARKIV,
    om: () => "Andel sysselsatta (dagbefolkning) som har ett yrke som helt eller delvis matchar deras utbildning, dvs. där antingen ämnesinriktning, nivå eller båda stämmer överens." },
  andel_helt_matchade: { namn: "Helt matchade", fmt: P, typ: "andel", ar: "2023",
    ref: "bland alla sysselsatta", ruta: "Alla branscher", kalla: KALLA_ARKIV,
    om: () => "Andel sysselsatta (dagbefolkning) som har ett yrke som helt matchar deras utbildning, dvs. där både ämnesinriktning och utbildningsnivå stämmer överens." },
  andel_delvis_matchade: { namn: "Delvis matchade", fmt: P, typ: "andel", ar: "2023",
    ref: "bland alla sysselsatta", ruta: "Alla branscher", kalla: KALLA_ARKIV,
    om: () => "Andel sysselsatta (dagbefolkning) som har ett yrke som delvis matchar deras utbildning, dvs. där antingen ämnesinriktning eller nivå stämmer, men inte båda." },

  platser: { namn: "Lediga platser under tolv månader", fmt: TAL, typ: "antal", serie: "platser", graf: "index", refPa: false,
    ref: "i alla branscher", ruta: "Alla branscher", lan: "alla branscher", kalla: KALLA_PLATS,
    graftitel: "Över tid, tolv månader i taget, index helåret 2021 = 100",
    under: (E) => `${P(E.varden.plats_andel)} av de lediga platserna i Halland`,
    om: (E) => ["Summan av antalet platser i platsannonser med arbetsplats i Halland, fördelade på branscher efter var yrkets anställda arbetar (SCB:s yrkesregister). En skattning av efterfrågan på branschens yrken, inte en räkning av annonser från branschens arbetsgivare.",
      `${sv(E.varden.andel_karnyrken, 0)} procent av platserna gäller branschens kärnyrken, där minst hälften av de anställda i Halland arbetar i branschen. Arbetsförmedlingens egen branschstatistik, som lägger varje arbetsgivare i en enda näringsgren, redovisar ${sv(E.varden.af_antal)} nya lediga jobb i branschen under tolv månader.`] },
  per1000: { namn: "Lediga platser per 1 000 anställda", fmt: HEL, typ: "tal",
    ref: "i alla branscher", ruta: "Alla branscher", kalla: KALLA_PLATS,
    om: () => "Lediga platser under tolv månader delat med antalet anställda i branschen i Halland (dagbefolkning, SCB:s yrkesregister), gånger 1 000. Måttet sätter flödet av lediga jobb i relation till beståndet av anställda." },
  plats_forandring: { namn: "Förändring mot tolv månader tidigare", fmt: PT, typ: "andel",
    ref: "i alla branscher", ruta: "Alla branscher", kalla: KALLA_PLATS,
    om: () => "Antalet lediga platser de senaste tolv månaderna jämfört med tolvmånadersperioden dessförinnan." },
  plats_kvot: { namn: "Kvot mot riket", fmt: KV, typ: "kvot", ingetRiket: true,
    ref: "betyder som i riket", ruta: "Riket", kalla: KALLA_PLATS,
    om: () => "Lediga platser per 1 000 anställda i Halland delat med samma mått för branschen i riket. Över 1 betyder fler lediga platser i förhållande till antalet anställda än i riket." },

  netto: { namn: "Pendlingsnetto, personer", fmt: TT, typ: "tal", ar: "2023", refPa: false, ingetRiket: true,
    ref: "för alla branscher", ruta: "Alla branscher", kalla: KALLA_ARKIV,
    under: (E) => E.varden.netto > 0 ? "nettoinpendling" : "nettoutpendling",
    om: () => "Pendlingsnetto = dagbefolkning minus nattbefolkning. Positivt värde innebär att fler pendlar in till Halland för att arbeta i branschen än som pendlar ut. Negativt värde innebär nettoutpendling." },
  pendlingskvot: { namn: "Pendlingskvot", fmt: KV, typ: "kvot", ar: "2023", ingetRiket: true,
    ref: "för alla branscher", ruta: "Alla branscher", kalla: KALLA_ARKIV,
    om: () => "Pendlingskvot = dagbefolkning delat med nattbefolkning. En kvot över 1 innebär att fler arbetar i branschen i Halland än som bor här med anställning i branschen (nettoinpendling). En kvot under 1 innebär det motsatta (nettoutpendling)." },
  dag: { namn: "Dagbefolkning: arbetar i Halland", fmt: TAL, typ: "tal", ar: "2023", refPa: false, ingetRiket: true,
    ref: "i alla branscher", ruta: "Alla branscher", kalla: KALLA_ARKIV,
    om: () => "Dagbefolkning: personer som arbetar i Halland inom denna bransch, oavsett var de bor. Inkluderar både boende i Halland och inpendlare." },
  natt: { namn: "Nattbefolkning: bor i Halland", fmt: TAL, typ: "tal", ar: "2023", refPa: false, ingetRiket: true,
    ref: "i alla branscher", ruta: "Alla branscher", kalla: KALLA_ARKIV,
    om: () => "Nattbefolkning: personer som bor i Halland och arbetar inom denna bransch, oavsett var de arbetar. Inkluderar både de som arbetar i Halland och utpendlare." }
};
export const BRANSCHMATT = Object.keys(MATT);

const MER = '<svg class="ok-kort-mer" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12.5l3.5-4 3 2.5L14 4.5"/><path d="M10.5 4.5H14V8"/></svg>';

// Raden med rubriken och korten; antalet kort styr spalterna (tre kort står i tre spalter)
const kortrad = (rubrik, kort) => h("div", { class: "ok-rad" },
  rubrik ? h("div", { class: "ok-rad-rubrik" }, h("span", {}, rubrik), h("span", { class: "ok-rad-linje" })) : null,
  h("div", { class: `ok-kort-rad ok-kort-rad--${Math.min(4, kort.length)}` }, ...kort));

// ── Rangordningen i hovringskortet: de 15 branscherna som tunna staplar ──
// Bara namnen står i figuren (Robin 2026-12-01 om graferna: "bara namnet i figuren"); talen står
// i rutorna ovanför. Linjen för alla branscher (eller riket) är streckad och namngiven överst.
const matCanvas = document.createElement("canvas").getContext("2d");
function rangGraf({ rader, vald, refV, refNamn, bredd = 434 }) {
  const RAD = 15, TOPP = refV != null ? 16 : 4, ETIKETT = 200;
  const hojd = TOPP + rader.length * RAD + 4;
  const vals = rader.map((r) => r.v).concat(refV != null ? [refV] : []);
  const lo = Math.min(0, ...vals), hi = Math.max(0, ...vals);
  const x0 = ETIKETT + 10, x1 = bredd - 6;
  const x = (v) => x0 + (v - lo) / ((hi - lo) || 1) * (x1 - x0);
  const kapa = (t, max) => {
    matCanvas.font = "600 10.5px Arial, sans-serif";
    if (matCanvas.measureText(t).width <= max) return t;
    while (t.length > 3 && matCanvas.measureText(t + "…").width > max) t = t.slice(0, -1);
    return t.trimEnd() + "…";
  };
  let s = `<svg width="${bredd}" height="${hojd}" viewBox="0 0 ${bredd} ${hojd}" style="display:block;overflow:visible;max-width:100%;height:auto" aria-hidden="true">`;
  if (lo < 0) s += `<line x1="${x(0)}" x2="${x(0)}" y1="${TOPP - 2}" y2="${hojd - 2}" stroke="#D6D6D6"/>`;
  rader.forEach((r, i) => {
    const y = TOPP + i * RAD, ar = r.namn === vald;
    const a = Math.min(x(0), x(r.v)), b = Math.max(x(0), x(r.v));
    s += `<text x="0" y="${y + 10}" text-anchor="start" font-size="10.5" font-weight="${ar ? 650 : 400}" fill="${ar ? FARG.omr : "#000000"}">${kapa(r.namn, ETIKETT - 4)}</text>`;
    s += `<rect x="${a}" y="${y + 3}" width="${Math.max(1.5, b - a)}" height="${ar ? 9 : 7}" rx="1.5" fill="${ar ? FARG.omr : "#C1E8C4"}" transform="translate(0 ${ar ? -1 : 0})"/>`;
  });
  if (refV != null) {
    const rx = x(refV);
    s += `<line x1="${rx}" x2="${rx}" y1="${TOPP - 3}" y2="${hojd - 2}" stroke="${FARG.lan}" stroke-width="1.5" stroke-dasharray="3 2.5"/>`;
    s += `<text x="${rx}" y="${TOPP - 6}" text-anchor="${rx > bredd - 60 ? "end" : rx < x0 + 40 ? "start" : "middle"}" font-size="10.5" font-weight="600" fill="${FARG.lanText}">${refNamn}</text>`;
  }
  return s + "</svg>";
}

// ── Kortfabriken för en bransch ──
function fabrik(K, kod) {
  const ALLA = K.enheter, LAN = K.lan;
  const E = ALLA.find((e) => e.kod === kod);
  const varde = (o, f) => o.varden[f];
  const plats = (f) => 1 + ALLA.filter((o) => varde(o, f) != null && varde(o, f) > varde(E, f)).length;
  const antalMed = (f) => ALLA.filter((o) => varde(o, f) != null).length;
  const platsord = (f) => { const p = plats(f), n = antalMed(f); return p === 1 ? "Högst" : p === n ? "Lägst" : null; };

  // Förändringen över seriens år i ord, under branschens tal
  function sedan(m, S, ar) {
    if (!S || !S.omr) return "";
    const a = S.omr[0], b = S.omr[S.omr.length - 1];
    if (a == null || b == null) return "";
    const d = b - a, t = d > 0 ? "+" : d < 0 ? "−" : "±", nar = m.framat ? `till ${ar[ar.length - 1]}` : `sedan ${ar[0]}`;
    if (m.typ === "andel") return `<b>${t}${sv(Math.abs(d), 1)}</b> procentenheter ${nar}`;
    if (m.typ === "kvot") return `<b>${t}${sv(Math.abs(d), 2)}</b> ${nar}`;
    if (m.typ === "antal" && m.serie !== "prognos") return `<b>${t}${sv(Math.abs(d))}</b> ${nar} <span class="ok-hel">(${t}${sv(Math.abs(100 * (b / a - 1)), 1)}${NB}%)</span>`;
    return `från ${sv(a)} år ${ar[0]} till <b>${sv(b)}</b> år ${ar[ar.length - 1]}`;
  }

  function popHtml(f, rubrik) {
    const m = MATT[f], S = m.serie ? E.serier[m.serie] : null;
    const ar = (S && S.ar) || K.ar;
    const p = plats(f), po = platsord(f), lr = E.lan_rang && E.lan_rang[f];
    const riketV = m.ingetRiket ? null : E.riket[f] != null ? E.riket[f] : (m.typ === "index" && S && S.riket) ? andring(S.riket) : null;
    const under = m.under ? m.under(E) : sedan(m, S, ar);
    const rutor = [
      `<div class="ok-stat ok-stat--omr"><p class="ok-etikett">${E.namn}${m.ar ? `, ${m.ar}` : ""}</p><p class="ok-stort">${m.fmt(varde(E, f))}</p>${under ? `<p class="ok-under">${under}</p>` : ""}</div>`,
      LAN[f] != null ? `<div class="ok-stat ok-stat--hel"><p class="ok-etikett">${m.ruta}</p><p class="ok-mellan">${m.fmt(LAN[f])}</p></div>` : null,
      riketV != null ? `<div class="ok-stat"><p class="ok-etikett">Branschen i riket</p><p class="ok-mellan">${m.fmt(riketV)}</p></div>` : null,
      varde(E, f) == null ? null : `<div class="ok-stat"><p class="ok-etikett">Plats</p><p class="ok-mellan">${p} <small>av ${antalMed(f)}</small></p>${po || lr ? `<p class="ok-under">${po ? `<b>${po}</b>` : ""}${po && lr ? " · " : ""}${lr ? `${lr} av 21 bland länen` : ""}</p>` : ""}</div>`
    ].filter(Boolean);
    const namnOmr = `<span class="ok-s-omr">${E.namn}</span>`;
    let graf = "", titel = "", not = "";
    if (S && S.omr && S.omr.some((v) => v != null)) {
      const namnLan = `<span class="ok-s-lan">${m.lan || m.ruta.toLowerCase()} i Halland</span>`, namnRiket = `<span class="ok-s-riket">samma bransch i riket</span>`;
      const harLan = S.lan && S.lan.some((v) => v != null), harRiket = S.riket && S.riket.some((v) => v != null);
      let serier, fmt;
      if (m.typ === "index" || m.graf === "index") {
        serier = [{ roll: "omr", v: index(S.omr) }, ...(harLan ? [{ roll: "lan", v: index(S.lan) }] : []), ...(harRiket ? [{ roll: "riket", v: index(S.riket) }] : [])];
        fmt = (v) => sv(v, 1); titel = m.graftitel || `Över tid, index ${ar[0]} = 100`;
        not = `${namnOmr}${harLan ? ` jämfört med ${namnLan}` : ""}${harRiket ? ` och ${namnRiket}` : ""}`;
      } else if (m.typ === "antal") {
        serier = [{ roll: "omr", v: S.omr }]; fmt = (v) => sv(v);
        titel = m.graftitel || `Över tid, ${ar[0]}–${ar[ar.length - 1]}`; not = `${namnOmr}, antal sysselsatta`;
      } else {
        serier = [{ roll: "omr", v: S.omr }, ...(harLan ? [{ roll: "lan", v: S.lan }] : []), ...(harRiket ? [{ roll: "riket", v: S.riket }] : [])];
        fmt = m.typ === "kvot" ? (v) => sv(v, 2) : (v) => sv(v, 1);
        titel = `Över tid, ${ar[0]}–${ar[ar.length - 1]}${m.typ === "andel" ? ", procent" : ""}`;
        not = harLan || harRiket ? `${namnOmr}${harLan ? ` jämfört med ${namnLan}` : ""}${harRiket ? ` och ${namnRiket}` : ""}` : namnOmr;
      }
      const sista = S.omr[S.omr.length - 1];
      const minSpann = (m.typ === "index" || m.graf === "index") ? 6 : m.typ === "antal" ? 0.15 * Math.abs(sista || 0) : m.typ === "kvot" ? 0.06 : (m.minSpann || 0);
      graf = linjegraf({ ar, serier, fmt, minSpann, startEn: m.typ === "index" || m.graf === "index", farger: FARG });
      if (m.bas) not += `. Serien är SCB:s årliga register, och sista året kan skilja någon tiondel från talet ovan`;
    } else if (varde(E, f) != null) {
      const rader = ALLA.filter((o) => varde(o, f) != null).sort((a, b) => varde(b, f) - varde(a, f)).map((o) => ({ namn: o.namn, v: varde(o, f) }));
      const refV = m.refPa !== false && LAN[f] != null ? LAN[f] : null;
      graf = rangGraf({ rader, vald: E.namn, refV, refNamn: m.ruta });
      titel = `De 15 branscherna i Halland${m.ar ? `, ${m.ar}` : ""}`;
      not = `${namnOmr} bland branscherna${refV != null ? `. Den streckade linjen är <span class="ok-s-lan">${m.ruta.toLowerCase()}</span>` : ""}`;
    }
    const om = [].concat(m.om(E, LAN));
    return `<p class="ok-pop-kicker">${rubrik}</p>
      <p class="ok-pop-namn">${m.namn}</p>
      <div class="ok-siffror${rutor.length === 3 ? " ok-siffror--tre" : rutor.length === 2 ? " ok-siffror--tva" : ""}">${rutor.join("")}</div>
      ${graf ? `<div class="ok-graf"><p class="ok-graftitel">${titel}</p><p class="ok-grafnot">${not}</p>${graf}</div>` : ""}
      <div class="ok-pop-text">${om.map((t) => `<p>${t}</p>`).join("")}</div>
      <div class="ok-pop-fot">${m.kalla}</div>`;
  }

  function kortEl(f, rubrik) {
    const m = MATT[f];
    const v = varde(E, f);
    const ordnade = ALLA.filter((o) => varde(o, f) != null).sort((a, b) => varde(a, f) - varde(b, f));
    const n = ordnade.length;
    const linje = h("div", { class: "ok-rang" });
    ordnade.forEach((o, i) => linje.append(medTips(
      h("span", { class: "ok-rang-p" + (o === E ? " ar-valt" : ""), style: `left:${(100 * i / Math.max(1, n - 1)).toFixed(2)}%` }),
      `<b>${o.namn}</b><br>${ren(m.fmt(varde(o, f)))}`)));
    if (m.refPa !== false && LAN[f] != null && n > 1) {
      const under = ordnade.filter((o) => varde(o, f) < LAN[f]).length;
      const pos = Math.max(0, Math.min(1, (under - 0.5) / (n - 1)));
      linje.append(medTips(h("span", { class: "ok-rang-ref", style: `left:${(100 * pos).toFixed(2)}%` }), `<b>${m.ruta}</b><br>${ren(m.fmt(LAN[f]))}`));
    }
    const el = h("div", { class: "ok-kort" + (v == null ? " ok-kort--saknas" : ""), "aria-label": m.namn },
      h("span", { html: MER }),
      h("div", { class: "ok-kort-namn" }, m.namn),
      h("div", { class: "ok-kort-tal", html: v == null ? "Uppgift saknas" : m.fmt(v) }),
      LAN[f] != null && m.ref ? h("div", { class: "ok-kort-ref", html: `<b>${ren(m.fmt(LAN[f]))}</b> ${m.ref}` }) : null,
      v == null ? null : linje);
    return medPop(el, popHtml(f, rubrik), POPKLASS);
  }
  return { E, kortEl };
}

export function branschkort(kod, { kort, falt = [], rubrik = "" } = {}) {
  const { E, kortEl } = fabrik(kort, kod);
  if (!E) return h("div");
  return h("div", { class: "ok ok--bransch" }, kortrad(rubrik, falt.filter((f) => MATT[f]).map((f) => kortEl(f, rubrik || E.namn))));
}

// ── Yrkesbarometern: ett kort per rekryteringsläge med branschens yrken ──
// Samma grupper som nyckeltalsrutan hade. Kortet: läget, antalet yrken och namnen; hovringskortet:
// för varje yrke möjligheterna till arbete, efterfrågan om fem år och andelen i branschen.
const YB_GRUPPER = [
  // Samma färger som Yrkesbarometerns lägen i kapitel 01 (matchning/_efterfragan.qmd)
  { rubrik: "Brist", lagen: ["brist"], farg: "#A51300" },
  { rubrik: "Stora möjligheter till arbete, men arbetslöshet, deltid eller många som lämnar yrket", kort: "Stora möjligheter, men hinder", lagen: ["paradox"], farg: "#FF7E00" },
  { rubrik: "Balans", lagen: ["balans"], farg: "#83888A" },
  { rubrik: "Överskott", lagen: ["överskott"], farg: "#2DB8F6" }
];
export function yrkesbarometerkort(d, { rubrik = "" } = {}) {
  const grupper = YB_GRUPPER.map((g) => ({ ...g, poster: d.filter((r) => g.lagen.includes(r.rekryteringssituation)) })).filter((g) => g.poster.length);
  if (!grupper.length) return h("div", { class: "ok ok--bransch" }, kortrad(rubrik, []),
    h("p", { class: "ok-tom" }, "Yrkesbarometern har ingen bedömning för Hallands län av yrken som hör till den här branschen."));
  const kort = grupper.map((g) => {
    const n = g.poster.length;
    const lista = `<ul class="ok-yb-pop">${g.poster.map((r) => `<li><b>${r.yrke}</b><span>Möjligheter till arbete: ${r.jobbmojligheter}. Efterfrågan om fem år bedöms ${r.prognos}. ${sv(r.andel_i_branschen, 0)} procent av yrkesgruppens anställda i Halland arbetar i branschen.</span></li>`).join("")}</ul>`;
    const html = `<p class="ok-pop-kicker">${rubrik}</p>
      <p class="ok-pop-namn">${g.rubrik}: ${n} ${n === 1 ? "yrke" : "yrken"}</p>
      <div class="ok-pop-text ok-pop-text--forst"><p>Arbetsförmedlingens bedömning för Hallands län av de yrken där en stor del av yrkesgruppen (minst 40 procent) arbetar i branschen.</p></div>
      ${lista}<div class="ok-pop-fot">Källa: Arbetsförmedlingen, Yrkesbarometern ${d[0].omgang}, och SCB (yrkesregistret). Bearbetning: Region Halland.</div>`;
    return medPop(h("div", { class: "ok-kort ok-kort--yb", style: `--f:${g.farg}`, "aria-label": `${g.rubrik}: ${n}` },
      h("span", { html: MER }),
      h("div", { class: "ok-kort-namn" }, h("span", { class: "ok-yb-prick" }), g.kort || g.rubrik),
      h("div", { class: "ok-kort-tal" }, String(n), h("small", {}, n === 1 ? " yrke" : " yrken")),
      h("ul", { class: "ok-yb-lista" }, ...g.poster.map((r) => h("li", {}, r.yrke)))), html, POPKLASS);
  });
  return h("div", { class: "ok ok--bransch" }, kortrad(rubrik, kort));
}
