// =============================================================================
// VATTENFALL — två sidor (tillgång och efterfrågan) som vattenfall under varandra, och
// nettot mellan dem som en uppställd ekvation. Ny 2026-11-27 för fördjupningen
// utbildningar/ (figuren "Vad driver förändringarna?"), på Robins beställning samma dag:
// "två waterfall barcharts; en uppe och en nere. varje steg har en etikett och siffra på
// förändringen. Det leder, liksom som en ekvation fram till totalt netto till höger om
// grafen i första steget (efterfrågan och tillgång) och sedan det totala nettot."
// Ersätter nettofaktorer.js på sidan (den modulen ligger kvar).
//
//   Tillgång
//    +7 964
//    ▓▓▓▓
//    ▓▓▓▓────░░░░ −3 206
//    ▓▓▓▓    ░░░░────░░░░ −5 106                                    +252
//    ▓▓▓▓            ░░░░────── … ───────────────────────────────── ▓▓▓▓
//   ───────────────────────────────────────────────────────────────────────
//   Examination  Vidareutbildning  Lämnar arbetskraften  …        =  Summa
//
//   Efterfrågan (samma uppställning)                              =  Summa
//   ═══════════════════════════════════════════════════════════════════════
//   Netto                             +252       +4 060
//   Tillgångens summa minus           ▓▓▓▓       ▓▓▓▓
//   efterfrågans summa. Med …      ───▓▓▓▓───────▓▓▓▓──────────── ──────
//                                                                  ░░░░ −3 808
//                                   Tillgång  −  Efterfrågan   =   Netto
//   (▓ grönt = ökar, ░ rött = minskar)
//
// Så är figuren byggd:
//  - Varje sida är ett vattenfall från noll. Stegen står i SCB:s ordning (fältet order),
//    så att varje faktor har samma plats för alla utbildningar, och varje steg börjar där
//    det föregående slutar (tunna förbindelselinjer). Summan står längst till höger efter
//    ett likhetstecken och ritas från noll.
//  - Nettodelen ställer upp ekvationen: tillgångens summa minus efterfrågans summa är lika
//    med nettot. Summorna ritas från en gemensam nollinje, och nettot står rakt under
//    sidornas summor, så att högerkanten kan läsas uppifrån och ned. Alla likhetstecken
//    står i samma lodlinje. Till vänster står vad nettot är och meningen om läget.
//  - Färgen visar riktningen (Robin 2026-11-27: "Ökningen grönt, minskning i rött, likaså
//    för etiketterna"): allt som ökar är grönt och allt som minskar rött, stegen såväl som
//    summorna och nettot, och talen har samma färg som sin stapel. Orden "ökar" och
//    "minskar" färgas i undertiteln i stället för en legend. Paret är valt för att gå att
//    skilja vid rödgrön färgblindhet: en blågrön och en varm röd med samma ljushet, där
//    avståndet i OKLab vid simulerad deuteranopi och protanopi är 11 och 10 (mål minst 8),
//    och båda har kontrasten 4,5:1 mot vitt (_claude_arbete/utbildningar/vattenfall/
//    fargtest.mjs). Ljusare toner för stegen prövades och föll bort: de krympte avståndet
//    till 4 vid protanopi. Tecknet och riktningen bär ändå alltid samma information.
//  - Samma skala (personer per pixel) i alla tre delarna, så att staplarna går att jämföra.
//  - Alla tal står utskrivna, så figuren har ingen axel. Etiketterna kapas aldrig.
//  - Pekaren visar SCB:s egen förklaring av varje steg, summa och nettot med källa och sida
//    (notes, utbildningar/data/prognos-forklaringar.json), och för egna beräkningar en egen
//    förklaring. Över nettot visas också skillnaden mellan tillgång och efterfrågan 2023 och
//    2040, så att det syns vad nettot ändrar.
//  - Ryms etiketterna inte under staplarna (smal skärm) vrids vattenfallen: stegen blir
//    rader med etiketten ovanför stapeln, på en gemensam nollinje, och summan står sist
//    under ett streck. Nettot ställs då upp på tre rader (Tillgång, − Efterfrågan, = Netto).
//
//   vattenfall(steg, {
//     side: "sida", label: "steg", note: "förklaring", value: "värde", order: "ordning",
//     from: "niva_fran", to: "niva_till",
//     sides: ["Tillgång", "Efterfrågan"],
//     upColor: "#12866B", downColor: "#D2442F",
//     notes: [{ nyckel, egen, scb, kalla }],  // förklaringar per steg, sida och "Netto"
//     years: [2023, 2040],
//     balance: "both" | "end" | false,      // meningen om läget första och sista året
//     balancePrefix: "Med uppräkningen",     // inleder meningen när balance är "end"
//     title, subtitle, caption, logo
//   })
//
// Datan är densamma som till nettofaktorer: en rad per steg med sidans start- och slutnivå
// på varje rad (utbildningar/bearbetning_data/prognos_bro.R). Summan är slutnivån minus
// startnivån. Summerar stegen inte exakt dit (avrundning) bör källraden säga det.
// =============================================================================

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import { addExportButton } from "../lib/exportSvg.js";
import { skapaRam, TYP, FARG, matText, tooltipHtml, ritbredd, textFarg } from "../lib/grafRam.js";

const sv0 = (v) => Math.round(+v).toLocaleString("sv-SE");
const medTecken = (v) => { const r = Math.round(+v); return (r > 0 ? "+" : r < 0 ? "−" : "±") + Math.abs(r).toLocaleString("sv-SE"); };
const versal = (t) => t ? t.charAt(0).toLocaleUpperCase("sv-SE") + t.slice(1) : t;
const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Städat 2026-12-01 (Robin: "linjerna blir konstiga. Måste gå att jobba mer med trappsteg"):
// förbindelserna är tunna streckade trappsteg från varje stapels slut till nästa stapels början,
// ett steg som är noll ritas inte som en grå linje (bara talet står kvar), talen har mer luft till
// stapeln så att de aldrig ligger på ett trappsteg, staplarna är något bredare och vikterna lättare.
const STIL = {
  rubrik:       { size: 15, weight: 600 },
  etikett:      { size: 12.5, weight: 400 },
  summaEtikett: { size: 13, weight: 600 },
  varde:        { size: 12.5, weight: 500 },
  summaVarde:   { size: 14, weight: 600 },
  operator:     { size: 17, weight: 300 },
  not:          { size: 12, weight: 400 },
  mening:       { size: 12.5, weight: 400 }
};
const NOLL = "#a3a8a6";       // nollinjen, och färgen för ett steg som är noll
const FORB = "#8e9592";       // trappstegen mellan stegen (streckade)
const FORB_STRECK = "3,3";
const STRECK = "#5f6663";     // strecket över nettot, som i en uppställd addition
const AVDELARE = "#e4e6e2";   // mellan sidorna
const UNDERTEXT = "#3d4341";
const RADH = 15;              // radavstånd i etiketterna
const OVAN = 24;              // plats för talet ovanför den högsta stapeln
const UNDER = 21;             // plats för talet under den lägsta stapeln
const MIN_H = 2;              // en stapel är minst så här tjock
const PLOT_H = 170;           // höjden för den största delen i det breda läget
const EQ = 30;                // luckan för likhetstecknet och minustecknet
const BH = 13;                // stapelns tjocklek i det smala läget

// Radbrytning utan att kapa (brytEtikett i grafRam kapar med "…"). Ett ord som är bredare
// än maxW står kvar på egen rad; bredden kontrolleras sedan mot grannarna.
function brytText(t, maxW, stil) {
  const rader = [];
  let rad = "";
  String(t).split(" ").forEach((o) => {
    const prov = rad ? `${rad} ${o}` : o;
    if (!rad || matText(prov, stil) <= maxW) rad = prov; else { rader.push(rad); rad = o; }
  });
  if (rad) rader.push(rad);
  return rader;
}

export function vattenfall(data, {
  side = "sida", label = "steg", note = "förklaring", value = "värde", order = "ordning",
  from = "niva_fran", to = "niva_till",
  sides = ["Tillgång", "Efterfrågan"],
  upColor = "#12866B", downColor = "#D2442F",
  directionTerms = ["ökar", "minskar"],                                         // orden som färgas i undertiteln
  notes = null,
  genitive = ["tillgångens", "efterfrågans"],                                   // förklaringen av nettot
  subject = "Tillgången", object = "efterfrågan",                               // meningen om läget
  years = [2023, 2040],
  format = sv0, formatDiff = medTecken,
  sumLabel = "Summa", netLabel = "Netto",
  balance = "both", balancePrefix = null,
  unit = ["person", "personer"],
  title = null, subtitle = null, caption = null,
  width = null, logo = null, altText = null, info = null
} = {}) {
  const W = width || ritbredd(780);
  const ram = skapaRam({ title, subtitle, caption });
  const avlasning = ram.avlasning();
  // Riktningsorden i undertiteln ersätter legenden. Namnen skiljer sig från orden, så att
  // orden behåller sitt skiftläge mitt i meningen (namnIText i grafRam).
  ram.setNycklar([
    { namn: "Ökning", farg: upColor, form: "ruta", valfri: true, termer: [directionTerms[0]] },
    { namn: "Minskning", farg: downColor, form: "ruta", valfri: true, termer: [directionTerms[1]] }
  ]);
  const fyll = (v) => (Math.round(v) > 0 ? upColor : Math.round(v) < 0 ? downColor : NOLL);
  const TEXT = { upp: textFarg(upColor), ned: textFarg(downColor) };
  const talFarg = (v) => (Math.round(v) > 0 ? TEXT.upp : Math.round(v) < 0 ? TEXT.ned : FARG.text);
  const forkl = new Map((notes || []).map((n) => [n.nyckel, n]));

  // ── Sidorna: stegen i ordning, där varje steg börjar där det föregående slutar ──
  const paneler = sides.map((s) => {
    const rader = data.filter((d) => d[side] === s);
    if (!rader.length) return null;
    const start = +rader[0][from], slut = +rader[0][to];
    const steg = rader.map((d, i) => ({ namn: String(d[label]), not: d[note] || null, v: +d[value], ord: d[order] != null ? +d[order] : i }))
      .sort((a, b) => a.ord - b.ord);
    let ack = 0;
    steg.forEach((st) => { st.a = ack; ack += st.v; st.b = ack; });
    return { namn: s, start, slut, summa: slut - start, rest: slut - start - ack, steg };
  }).filter(Boolean);
  if (paneler.length < 2) return ram.container.node();
  const [T, E] = paneler;
  const netto = T.summa - E.summa;
  // Ekvationens tre led: de två summorna och nettot
  const led = [
    { namn: T.namn, op: null, v: T.summa },
    { namn: E.namn, op: "−", v: E.summa },
    { namn: netLabel, op: "=", v: netto }
  ];

  // ── Meningen om läget första och sista året, och vad nettot är ──
  const antal = (n) => `${format(n)} ${Math.round(n) === 1 ? unit[0] : unit[1]}`;
  const lage = (g, medObjekt) => {
    const n = Math.abs(Math.round(g));
    if (n === 0) return `lika stor${medObjekt ? ` som ${object}` : ""}`;
    return `${antal(n)} ${g > 0 ? "större" : "mindre"}${medObjekt ? ` än ${object}` : ""}`;
  };
  const g0 = T.start - E.start, g1 = T.slut - E.slut;
  const mening = balance === "both" ? `${subject} var ${lage(g0, true)} ${years[0]} och beräknas bli ${lage(g1, false)} ${years[1]}.`
    : balance === "end" ? `${balancePrefix ? `${balancePrefix} beräknas ${subject.charAt(0).toLocaleLowerCase("sv-SE")}${subject.slice(1)} bli` : `${subject} beräknas bli`} ${lage(g1, true)} ${years[1]}.`
    : null;
  // Över nettot: läget båda åren, så att det syns vad nettot ändrar
  const bada = `${subject} var ${lage(g0, true)} ${years[0]} och beräknas ${balancePrefix ? `${balancePrefix.charAt(0).toLocaleLowerCase("sv-SE")}${balancePrefix.slice(1)} ` : ""}bli ${lage(g1, false)} ${years[1]}.`;
  const nettoNot = `${versal(genitive[0])} ${sumLabel.toLowerCase()} minus ${genitive[1]} ${sumLabel.toLowerCase()} från ${years[0]} till ${years[1]}.`;

  // ── Läget: kolumner när etiketterna ryms under staplarna, annars rader ──
  const kant = W < 520 ? 14 : 22;
  const m = (t, st) => matText(t, st) * 1.02 + 1;
  const totW = Math.max(88, m(sumLabel, STIL.summaEtikett) + 14, m(netLabel, STIL.summaEtikett) + 14, ...led.map((l) => m(formatDiff(l.v), STIL.summaVarde) + 14));
  // Etiketterna under kolumnerna: radbrutna i kolumnens bredd, och ett ord som inte går att bryta
  // får gå något ut i luckan så länge det håller avstånd till grannens etikett. Ryms de inte i
  // 12,5 pixlar prövas 12 innan figuren byter till radläget.
  const bredPlan = (p, stil) => {
    const n = p.steg.length, sW = (W - 2 * kant - totW - EQ) / n;
    const rader = p.steg.map((s) => brytText(s.namn, sW - 12, stil));
    const bredd = rader.map((r) => Math.max(...r.map((t) => m(t, stil))));
    let ok = sW >= 66 && bredd[0] / 2 <= sW / 2 + kant - 4 && bredd[n - 1] / 2 <= sW / 2 + EQ / 2 - 9;
    for (let i = 0; i < n - 1; i++) if ((bredd[i] + bredd[i + 1]) / 2 + 9 > sW) ok = false;
    p.steg.forEach((s) => { if (m(formatDiff(s.v), STIL.varde) > sW - 8) ok = false; });
    return { sW, rader, ok, stil };
  };
  const planer = paneler.map((p) => {
    const a = bredPlan(p, STIL.etikett);
    return a.ok ? a : bredPlan(p, { ...STIL.etikett, size: 12 });
  });
  // Nettodelen: summorna i kolumner lika breda som tillgångens steg, texten till vänster
  const sWn = Math.min(130, planer[0].sW);
  const textW = W - 2 * kant - totW - 2 * EQ - 2 * sWn - 18;
  const etikNetto = led.map((l) => (l.op ? m(l.op, STIL.operator) + 6 : 0) + m(l.namn, STIL.summaEtikett));
  const bred = W >= 560 && planer.every((p) => p.ok) && Math.max(etikNetto[0], etikNetto[1]) <= sWn + EQ - 16;
  const textVanster = textW >= 170;

  const svg = ram.svg(W, 400);
  const gAlla = svg.append("g").attr("class", bred ? "vf-bred" : "vf-smal");
  const text = (g, x, y, t, st, { anchor = "start", fill = FARG.ink, halo = null } = {}) => {
    const el = g.append("text").attr("x", x).attr("y", y)
      .attr("text-anchor", anchor).attr("font-family", TYP.ui).attr("font-size", st.size).attr("font-weight", st.weight)
      .attr("fill", fill).style("font-variant-numeric", "tabular-nums").text(t);
    if (halo) el.attr("stroke", halo).attr("stroke-width", 4).attr("stroke-linejoin", "round").style("paint-order", "stroke");
    return el;
  };
  const linje = (g, x1, x2, y1, y2, farg, bredd = 1) => g.append("line").attr("x1", x1).attr("x2", x2).attr("y1", y1).attr("y2", y2).attr("stroke", farg).attr("stroke-width", bredd);
  const traff = (g, x, y, w, h, html, mark = null) => g.append("rect").attr("x", x).attr("y", y).attr("width", w).attr("height", h).attr("fill", "transparent")
    .on("pointerenter", () => { if (mark) mark.attr("stroke", FARG.ink).attr("stroke-width", 1.2); avlasning.visa(html); })
    .on("pointerleave", () => { if (mark) mark.attr("stroke", null); avlasning.rensa(); });

  // ── Avläsningen: värdet, och under det SCB:s förklaring med källa ──
  const STYCKE = "color:#3d4341;font-size:11.5px;line-height:1.4;margin:0 0 5px";
  // fore: före förklaringen (nivåerna); efterEgen: efter den egna förklaringen (läget båda åren)
  const forklaring = (nyckel, fore = [], efterEgen = []) => {
    const n = forkl.get(nyckel);
    const delar = fore.filter(Boolean).map((t) => `<div style="${STYCKE}">${esc(t)}</div>`);
    if (n && n.egen) delar.push(`<div style="${STYCKE}">${esc(n.egen)}</div>`);
    efterEgen.filter(Boolean).forEach((t) => delar.push(`<div style="${STYCKE}">${esc(t)}</div>`));
    if (n && n.scb) delar.push(`<div style="${STYCKE}"><span style="font-weight:600;color:#1f2422">SCB:</span> ”${esc(n.scb)}”</div>`);
    if (n && n.kalla) delar.push(`<div style="font-size:10.5px;line-height:1.35">${esc(n.kalla)}</div>`);
    return delar.length ? delar.join("") : null;
  };
  const ttSteg = (p, s) => tooltipHtml(`${p.namn}: ${s.namn}`,
    [{ namn: s.not ? versal(s.not) : "Förändring", varde: formatDiff(s.v), farg: fyll(s.v) }],
    { extra: forklaring(s.namn) });
  const ttSumma = (p) => tooltipHtml(`${p.namn} ${years[0]} till ${years[1]}`,
    [...p.steg.map((s) => ({ namn: s.namn, varde: formatDiff(s.v), farg: fyll(s.v) })), { namn: sumLabel, varde: formatDiff(p.summa), farg: fyll(p.summa), fokus: true }],
    { extra: forklaring(p.namn, [`Från ${format(p.start)} år ${years[0]} till ${format(p.slut)} år ${years[1]}.${Math.abs(p.rest) >= 0.5 ? " Stegen är avrundade och summerar inte exakt." : ""}`]) });
  const ttNetto = tooltipHtml(`${netLabel} ${years[0]} till ${years[1]}`, [
    { namn: `${T.namn}, ${sumLabel.toLowerCase()}`, varde: formatDiff(T.summa), farg: fyll(T.summa) },
    { namn: `${E.namn}, ${sumLabel.toLowerCase()}`, varde: formatDiff(E.summa), farg: fyll(E.summa) },
    { namn: netLabel, varde: formatDiff(netto), farg: fyll(netto), fokus: true }], { extra: forklaring(netLabel, [], [bada]) });

  const omfang = (v) => Math.max(0, ...v) - Math.min(0, ...v);
  let y = 2;

  if (bred) {
    // ══ Brett läge: stegen som kolumner, summan längst till höger ══
    const bw = Math.round(Math.min(60, Math.max(28, Math.min(...planer.map((p) => p.sW), sWn) * 0.62)));
    const xEq = W - kant - totW - EQ / 2;            // alla likhetstecken i samma lodlinje
    const cxTot = W - kant - totW / 2;
    const k = PLOT_H / Math.max(1, ...paneler.map((p) => omfang([...p.steg.map((s) => s.b), p.summa])), omfang(led.map((l) => l.v)));
    const stapel = (yv, v0, v1) => {
      let y0 = yv(Math.max(v0, v1)), h = yv(Math.min(v0, v1)) - y0;
      if (h < MIN_H) { y0 -= (MIN_H - h) / 2; h = MIN_H; }
      return { y0, h };
    };
    // Talet ovanför en stapel som ökar och under en som minskar, i stapelns färg
    const tal = (g, cx, st, v, stil) => text(g, cx, Math.round(v) >= 0 ? st.y0 - 8 : st.y0 + st.h + stil.size + 5, formatDiff(v), stil, { anchor: "middle", fill: talFarg(v), halo: "#fff" });

    const panel = (p, plan, y0) => {
      const g = gAlla.append("g").attr("class", "vf-sida");
      const n = p.steg.length, sW = plan.sW, cx = (i) => kant + sW * (i + 0.5);
      const varden = [...p.steg.map((s) => s.b), p.summa];
      const hi = Math.max(0, ...varden), lo = Math.min(0, ...varden);
      const yNoll = y0 + 30 + OVAN + hi * k, yv = (v) => yNoll - v * k;
      const yEtik = yNoll - lo * k + UNDER + 8;      // etiketternas överkant
      const botten = yEtik + Math.max(1, ...plan.rader.map((r) => r.length)) * RADH;
      text(g, kant, y0 + 18, p.namn, STIL.rubrik, { fill: FARG.ink });
      linje(g, kant, W - kant, yNoll, yNoll, NOLL).attr("class", "vf-noll");
      // trappstegen: från stegets slut till nästa stegs början, och från sista steget till summan.
      // Ett steg som är noll har ingen stapel: trappsteget går rakt igenom.
      p.steg.forEach((s, i) => linje(g, cx(i) + (Math.round(s.v) === 0 ? -bw / 2 : bw / 2), i < n - 1 ? cx(i + 1) - bw / 2 : cxTot - bw / 2, yv(s.b), yv(s.b), FORB)
        .attr("class", "vf-forb").attr("stroke-dasharray", FORB_STRECK));
      p.steg.forEach((s, i) => {
        const st = stapel(yv, s.a, s.b);
        const r = g.append("rect").attr("class", "vf-stapel").attr("x", cx(i) - bw / 2).attr("y", st.y0).attr("width", bw).attr("height", st.h).attr("rx", 1.5)
          .attr("fill", Math.round(s.v) === 0 ? "none" : fyll(s.v));
        tal(g, cx(i), st, s.v, STIL.varde);
        plan.rader[i].forEach((t, j) => text(g, cx(i), yEtik + 12 + j * RADH, t, plan.stil, { anchor: "middle", fill: UNDERTEXT }));
        traff(g, kant + i * sW, y0 + 26, sW, botten - y0 - 26, ttSteg(p, s), r);
      });
      text(g, xEq, yEtik + 13, "=", STIL.operator, { anchor: "middle", fill: FARG.text });
      const st = stapel(yv, 0, p.summa);
      const r = g.append("rect").attr("class", "vf-summa").attr("x", cxTot - bw / 2).attr("y", st.y0).attr("width", bw).attr("height", st.h).attr("rx", 1.5).attr("fill", fyll(p.summa));
      tal(g, cxTot, st, p.summa, STIL.summaVarde);
      text(g, cxTot, yEtik + 12, sumLabel, STIL.summaEtikett, { anchor: "middle", fill: FARG.ink });
      traff(g, W - kant - totW, y0 + 26, totW, botten - y0 - 26, ttSumma(p), r);
      return botten;
    };

    const nettodel = (y0) => {
      const g = gAlla.append("g").attr("class", "vf-netto");
      linje(g, kant, W - kant, y0, y0, STRECK);
      const top = y0 + 8;
      const cx = [xEq - EQ / 2 - sWn - EQ - sWn / 2, xEq - EQ / 2 - sWn / 2, cxTot];
      const hi = Math.max(0, ...led.map((l) => l.v)), lo = Math.min(0, ...led.map((l) => l.v));
      const yNoll = top + 30 + OVAN + hi * k, yv = (v) => yNoll - v * k;
      const yEtik = yNoll - lo * k + UNDER + 8;
      text(g, kant, top + 18, netLabel, STIL.rubrik, { fill: FARG.ink });
      linje(g, cx[0] - sWn / 2, W - kant, yNoll, yNoll, NOLL).attr("class", "vf-noll");
      led.forEach((l, i) => {
        const st = stapel(yv, 0, l.v);
        const r = g.append("rect").attr("class", "vf-summa").attr("x", cx[i] - bw / 2).attr("y", st.y0).attr("width", bw).attr("height", st.h).attr("rx", 1.5).attr("fill", fyll(l.v));
        tal(g, cx[i], st, l.v, STIL.summaVarde);
        text(g, cx[i], yEtik + 12, l.namn, STIL.summaEtikett, { anchor: "middle", fill: FARG.ink });
        if (l.op) text(g, i === 1 ? cx[0] + (sWn + EQ) / 2 : xEq, yEtik + 13, l.op, STIL.operator, { anchor: "middle", fill: FARG.text });
        traff(g, i === 2 ? W - kant - totW : cx[i] - sWn / 2, top + 26, i === 2 ? totW : sWn, yEtik + RADH - top - 26, ttNetto, r);
      });
      let botten = yEtik + RADH;
      // Vad nettot är och meningen om läget: till vänster om ekvationen, eller under den
      const xt = kant, wt = textVanster ? textW : W - 2 * kant;
      let yt = textVanster ? top + 42 : botten + 22;
      brytText(nettoNot, wt, STIL.not).forEach((t) => { text(g, xt, yt, t, STIL.not, { fill: FARG.text }); yt += 16; });
      if (mening) { yt += 5; brytText(mening, wt, STIL.mening).forEach((t) => { text(g, xt, yt, t, STIL.mening, { fill: UNDERTEXT }); yt += 17; }); }
      return Math.max(botten, yt - 12);
    };

    y = panel(T, planer[0], y);
    linje(gAlla, kant, W - kant, y + 14, y + 14, AVDELARE);
    y = panel(E, planer[1], y + 22);
    y = nettodel(y + 18);
  } else {
    // ══ Smalt läge: stegen som rader på en gemensam nollinje, summan sist under ett streck ══
    const alla = [...paneler.flatMap((p) => [...p.steg.map((s) => s.b), p.summa]), netto];
    const lo = Math.min(0, ...alla), hi = Math.max(0, ...alla);
    const talW = Math.max(...paneler.flatMap((p) => p.steg.map((s) => m(formatDiff(s.v), STIL.varde))), ...led.map((l) => m(formatDiff(l.v), STIL.summaVarde)));
    const xs = d3.scaleLinear().domain([lo, hi === lo ? lo + 1 : hi]).range([kant, W - kant - talW - 8]);
    const x0 = xs(0);
    const stapel = (v0, v1) => {
      let a = xs(Math.min(v0, v1)), w = xs(Math.max(v0, v1)) - a;
      if (w < MIN_H) { a -= (MIN_H - w) / 2; w = MIN_H; }
      return { a, w };
    };
    // Etikett med operator först ("− Efterfrågan", "= Summa"): operatorn grå, namnet mörkt
    const opEtikett = (g, x, yy, op, namn) => {
      const el = text(g, x, yy, "", STIL.summaEtikett, { halo: "#fff" });
      if (op) el.append("tspan").attr("fill", FARG.text).attr("font-weight", 400).text(`${op} `);
      el.append("tspan").attr("fill", FARG.ink).text(namn);
      return el;
    };

    const panel = (p, y0) => {
      const g = gAlla.append("g").attr("class", "vf-sida");
      const gL = g.append("g"), gS = g.append("g"), gT = g.append("g");
      text(gT, kant, y0 + 18, p.namn, STIL.rubrik, { fill: FARG.ink });
      let yy = y0 + 30;
      const rader = p.steg.map((s) => {
        const etik = brytText(s.namn, W - 2 * kant, STIL.etikett);
        const by = yy + etik.length * RADH + 5;
        etik.forEach((t, j) => text(gT, kant, yy + 12 + j * RADH, t, STIL.etikett, { fill: UNDERTEXT, halo: "#fff" }));
        const st = stapel(s.a, s.b);
        const r = gS.append("rect").attr("class", "vf-stapel").attr("x", st.a).attr("y", by).attr("width", st.w).attr("height", BH).attr("rx", 1.5).attr("fill", fyll(s.v));
        text(gT, st.a + st.w + 6, by + BH / 2 + 4.4, formatDiff(s.v), STIL.varde, { fill: talFarg(s.v), halo: "#fff" });
        traff(g, kant, yy, W - 2 * kant, by + BH + 6 - yy, ttSteg(p, s), r);
        yy = by + BH + 11;
        return { by, s };
      });
      // strecket och summan
      linje(gL, kant, W - kant, yy + 1, yy + 1, AVDELARE);
      opEtikett(gT, kant, yy + 19, "=", sumLabel);
      const by = yy + 27, sh = BH + 3;
      const st = stapel(0, p.summa);
      const r = gS.append("rect").attr("class", "vf-summa").attr("x", st.a).attr("y", by).attr("width", st.w).attr("height", sh).attr("rx", 1.5).attr("fill", fyll(p.summa));
      text(gT, st.a + st.w + 7, by + sh / 2 + 5, formatDiff(p.summa), STIL.summaVarde, { fill: talFarg(p.summa), halo: "#fff" });
      traff(g, kant, yy + 4, W - 2 * kant, by + sh + 4 - yy - 4, ttSumma(p), r);
      // förbindelserna: från stegets slut ned till nästa steg, och från sista steget ned till summan
      rader.forEach((rd, i) => {
        const nasta = i < rader.length - 1 ? rader[i + 1].by : by;
        linje(gL, xs(rd.s.b), xs(rd.s.b), rd.by + BH, nasta, FORB).attr("class", "vf-forb").attr("stroke-dasharray", FORB_STRECK);
      });
      linje(gL, x0, x0, y0 + 28, by + sh + 5, NOLL).attr("class", "vf-noll");
      return by + sh + 6;
    };

    const nettodel = (y0) => {
      const g = gAlla.append("g").attr("class", "vf-netto");
      const gL = g.append("g"), gS = g.append("g"), gT = g.append("g");
      linje(gL, kant, W - kant, y0, y0, STRECK);
      text(gT, kant, y0 + 26, netLabel, STIL.rubrik, { fill: FARG.ink });
      let yy = y0 + 46;
      brytText(nettoNot, W - 2 * kant, STIL.not).forEach((t) => { text(gT, kant, yy, t, STIL.not, { fill: FARG.text }); yy += 16; });
      yy += 2;
      const forsta = yy;
      led.forEach((l) => {
        opEtikett(gT, kant, yy + 12, l.op, l.namn);
        const by = yy + RADH + 5, sh = BH + 3;
        const st = stapel(0, l.v);
        const r = gS.append("rect").attr("class", "vf-summa").attr("x", st.a).attr("y", by).attr("width", st.w).attr("height", sh).attr("rx", 1.5).attr("fill", fyll(l.v));
        text(gT, st.a + st.w + 7, by + sh / 2 + 5, formatDiff(l.v), STIL.summaVarde, { fill: talFarg(l.v), halo: "#fff" });
        traff(g, kant, yy, W - 2 * kant, by + sh + 4 - yy, ttNetto, r);
        yy = by + sh + 10;
      });
      linje(gL, x0, x0, forsta + 16, yy - 6, NOLL).attr("class", "vf-noll");
      if (mening) { yy += 10; brytText(mening, W - 2 * kant, STIL.mening).forEach((t) => { text(gT, kant, yy, t, STIL.mening, { fill: UNDERTEXT }); yy += 17; }); yy -= 12; }
      return yy;
    };

    y = panel(T, y);
    y = panel(E, y + 20);
    y = nettodel(y + 16);
  }

  const H = Math.ceil(y + 8);
  svg.attr("viewBox", `0 0 ${W} ${H}`);
  const alt = altText || [title,
    ...paneler.map((p) => `${p.namn}: ${p.steg.map((s) => `${s.namn} ${formatDiff(s.v)}`).join(", ")}. ${sumLabel} ${formatDiff(p.summa)}.`),
    `${netLabel}: ${T.namn.toLowerCase()} ${formatDiff(T.summa)} minus ${E.namn.toLowerCase()} ${formatDiff(E.summa)} är ${formatDiff(netto)}.`, mening].filter(Boolean).join(" ");
  svg.attr("aria-label", alt).attr("role", "img");
  addExportButton(ram.container, svg.node(), { title, subtitle, caption, width: W, height: H, altText: alt, info, logo });
  return ram.container.node();
}
