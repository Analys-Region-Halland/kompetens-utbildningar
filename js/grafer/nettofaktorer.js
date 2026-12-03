// =============================================================================
// NETTOFAKTORER — vad som ökar och vad som minskar två sidor (tillgång och efterfrågan),
// summan per sida och nettot mellan dem. Ny 2026-11-24 för fördjupningen utbildningar/
// (figuren "Vad driver förändringarna?"). Ersätter prognosbro.js, som ritade stegen som
// en bro. Utgår från Robins egen figur i den förra rapporten (nettofaktorer.png i
// projektmappen): en kolumn per sida, varje faktor som en klubba från en nollinje med
// etiketten ovanför, minus åt vänster och plus åt höger.
//
//   Tillgång                         Efterfrågan
//        minskar │ ökar                   minskar │ ökar
//                │ Examination                    │ Utbildningsväxling
//                │────────────● +4 601            │──────● +1 648
//   Lämnar arbetskraften
//   −2 628 ●─────│
//   ─────────────┼──────────────     ─────────────┼─────────────
//                │ Summa                          │ Summa
//                │███ +1 244                      │██████ +2 197
//   ─────────────┼──────────────────────────────────────────────
//                │ Netto
//                │ tillgångens +1 244 minus efterfrågans +2 197
//                │    ●━━━○ −953
//
//   Tillgången var 232 personer större än efterfrågan 2023 och beräknas bli 721 personer mindre 2040.
//
// Det som skiljer den från förlagan, och varför:
//  - Samma skala i båda kolumnerna (antal personer per pixel), så att längderna går att
//    jämföra mellan tillgång och efterfrågan. Kolumnerna får olika bredd efter innehållet.
//  - Faktorerna står i storleksordning, från den som ökar mest till den som minskar mest.
//  - Summan ritas som en stapel under ett streck, som i en uppställd addition, på samma
//    nollinje som faktorerna. De två summorna står på samma höjd.
//  - Nettot (första sidans summa minus den andras) är en rad till på första sidans nollinje,
//    under ett streck över hela bredden. Uträkningen står i ord och färg, och hanteln visar
//    den: punkten är den egna summan (rakt under stapelns slut) och ringen den andra sidans
//    summa på samma skala. Bandet mellan dem är nettot. Sist en mening om läget första och
//    sista året (startnivåernas och slutnivåernas skillnad).
//  - Färgen visar sidan, inte tecknet. Tecknet syns i läget (vänster eller höger om
//    nollinjen), i orden ovanför nollinjen och i talet.
//  - Alla tal står utskrivna, så figuren har varken axel eller stödlinjer.
//
//   nettofaktorer(steg, {
//     side: "sida", label: "steg", note: "förklaring", value: "värde",
//     from: "niva_fran", to: "niva_till",
//     sides: ["Tillgång", "Efterfrågan"],
//     colors: { "Tillgång": "#00664D", "Efterfrågan": "#FF7E00" },
//     years: [2023, 2040],
//     balance: "both" | "end" | false,      // meningen om läget första och sista året
//     balancePrefix: "Med uppräkningen",     // inleder meningen när balance är "end"
//     title, subtitle, caption, logo
//   })
//
// Datan har en rad per faktor med sidans start- och slutnivå på varje rad
// (utbildningar/bearbetning_data/prognos_bro.R). Summan är slutnivån minus startnivån.
// Summerar faktorerna inte exakt dit (avrundning) bör källraden säga det.
// På smal skärm står kolumnerna under varandra på en gemensam nollinje.
// =============================================================================

import { addExportButton } from "../lib/exportSvg.js";
import { skapaRam, TYP, FARG, matText, tooltipHtml, ritbredd, textFarg } from "../lib/grafRam.js";

const sv0 = (v) => Math.round(+v).toLocaleString("sv-SE");
const medTecken = (v) => { const r = Math.round(+v); return (r > 0 ? "+" : r < 0 ? "−" : "±") + Math.abs(r).toLocaleString("sv-SE"); };

const STIL = {
  rubrik:   { size: 15.5, weight: 600 },
  riktning: { size: 11.5, weight: 400 },
  etikett:  { size: 13, weight: 600 },
  varde:    { size: 12.5, weight: 500 },
  summa:    { size: 13, weight: 600 },
  summaTal: { size: 15, weight: 600 },
  not:      { size: 12, weight: 400 },
  notFet:   { size: 12, weight: 600 },
  mening:   { size: 12.5, weight: 400 }
};
const LINJE = "#000000";        // nollinjen och summastrecket
const R_PKT = 5.5;              // klubbans punkt
const PAD0 = 9;                 // etikettens avstånd från nollinjen
const LUFT = 7;                 // talets avstånd från punkten eller stapelns slut
const MIN_LANGD = 3.5;          // ett tal som inte är noll hamnar minst så här långt från nollinjen
const RAD = 44;                 // radhöjd: etikett + klubba
const STAPEL = 12;              // summastapelns höjd

// Radbrytning av löpande text utan att kapa (brytEtikett i grafRam kapar med "…")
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

export function nettofaktorer(data, {
  side = "sida", label = "steg", note = "förklaring", value = "värde", from = "niva_fran", to = "niva_till",
  sides = ["Tillgång", "Efterfrågan"],
  colors = { "Tillgång": "#00664D", "Efterfrågan": "#FF7E00" },
  sideTerms = { "Tillgång": ["tillgången"], "Efterfrågan": ["efterfrågan"] },   // orden som färgas i undertiteln
  genitive = ["tillgångens", "efterfrågans"],                                   // orden som färgas i nettots förklaring
  subject = "Tillgången", object = "efterfrågan",                               // meningen om läget
  years = [2023, 2040],
  format = sv0, formatDiff = medTecken,
  directions = ["minskar", "ökar"],
  sumLabel = "Summa", netLabel = "Netto",
  balance = "both", balancePrefix = null,
  unit = ["person", "personer"],
  title = null, subtitle = null, caption = null,
  width = null, logo = null, altText = null, info = null
} = {}) {
  const W = width || ritbredd(780);
  const ram = skapaRam({ title, subtitle, caption });
  const avlasning = ram.avlasning();
  ram.setNycklar(sides.map((s) => ({ namn: s, farg: colors[s], form: "ruta", valfri: true, termer: sideTerms[s] || [s] })));

  // ── Sidorna: faktorerna i storleksordning, summan ur nivåerna ──
  const arNoll = (v) => Math.round(v) === 0;
  const paneler = sides.map((s) => {
    const rader = data.filter((d) => d[side] === s);
    if (!rader.length) return null;
    const start = +rader[0][from], slut = +rader[0][to];
    const steg = rader.map((d) => ({ namn: String(d[label]), not: d[note] || null, v: +d[value] })).sort((a, b) => b.v - a.v);
    const farg = colors[s] || FARG.bla;
    return { namn: s, farg, text: textFarg(farg), start, slut, summa: slut - start, steg };
  }).filter(Boolean);
  if (paneler.length < 2) return ram.container.node();
  const [T, E] = paneler;
  const netto = T.summa - E.summa;
  const bada0 = arNoll(T.summa) && arNoll(E.summa);
  const nettoVanster = !bada0 && Math.max(Math.round(T.summa), Math.round(E.summa)) <= 0;   // båda summorna negativa: nettoraden står till vänster om nollinjen
  // Nettots uträkning i ord, på en rad om den ryms och annars på två: "tillgångens +1 244" / "minus efterfrågans +2 197"
  const uttryck = [`${genitive[0]} ${formatDiff(T.summa)}`, `minus ${genitive[1]} ${formatDiff(E.summa)}`];

  // ── Bredden varje sida behöver till vänster och höger om sin nollinje, vid skalan k ──
  const b = (t, st) => matText(t, st) * 1.02 + 1;
  const langd = (v, k) => arNoll(v) ? 0 : Math.max(Math.abs(v) * k, MIN_LANGD);
  const behov = (p, k, medNetto) => {
    let L = 12, R = 12;
    const lagg = (neg, ext) => { if (neg) L = Math.max(L, ext); else R = Math.max(R, ext); };
    p.steg.forEach((s) => lagg(Math.round(s.v) < 0, Math.max(PAD0 + b(s.namn, STIL.etikett), langd(s.v, k) + R_PKT + LUFT + b(formatDiff(s.v), STIL.varde))));
    if (p.steg.some((s) => Math.round(s.v) < 0)) L = Math.max(L, PAD0 + b(directions[0], STIL.riktning));
    if (p.steg.some((s) => Math.round(s.v) >= 0)) R = Math.max(R, PAD0 + b(directions[1], STIL.riktning));
    lagg(Math.round(p.summa) < 0, Math.max(PAD0 + b(sumLabel, STIL.summa), langd(p.summa, k) + LUFT + b(formatDiff(p.summa), STIL.summaTal)));
    if (medNetto) {
      const lagst = Math.min(0, T.summa, E.summa), hogst = Math.max(0, T.summa, E.summa);
      const tal = R_PKT + 2 + LUFT + b(formatDiff(netto), STIL.summaTal);
      const etik = PAD0 + Math.max(b(netLabel, STIL.summa), ...uttryck.map((r) => b(r, STIL.notFet)));
      L = Math.max(L, langd(lagst, k) + (nettoVanster ? tal : R_PKT + 4), nettoVanster ? etik : 0);
      R = Math.max(R, langd(hogst, k) + (nettoVanster ? R_PKT + 4 : tal), nettoVanster ? 0 : etik);
    }
    return { L, R };
  };

  // ── Skalan: så stor som bredden tillåter, samma för båda sidorna ──
  const kant = W < 520 ? 14 : 22, MELLAN = 44;
  const maxAbs = Math.max(1, ...paneler.flatMap((p) => [...p.steg.map((s) => Math.abs(s.v)), Math.abs(p.summa)]));
  const losK = (f, tak) => {
    if (f(0) > W) return null;
    if (f(tak) <= W) return tak;
    let lo = 0, hi = tak;
    for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (f(m) <= W) lo = m; else hi = m; }
    return lo;
  };
  const brett = (k) => { const t = behov(T, k, true), e = behov(E, k, false); return t.L + t.R + e.L + e.R + MELLAN + 2 * kant; };
  const smalt = (k) => { const t = behov(T, k, true), e = behov(E, k, false); return Math.max(t.L, e.L) + Math.max(t.R, e.R) + 2 * kant; };
  const kBrett = W >= 600 ? losK(brett, 300 / maxAbs) : null;
  const staplad = kBrett == null || kBrett * maxAbs < 70;      // kolumnerna under varandra när klubborna annars blir för korta
  const k = staplad ? (losK(smalt, 260 / maxAbs) ?? 0) : kBrett;
  const bT = behov(T, k, true), bE = behov(E, k, false);

  // ── Kolumnernas läge: x0 (vänsterkant), w (bredd), noll (nollinjens x) ──
  let lageT, lageE;
  if (staplad) {
    const L = Math.max(bT.L, bE.L), R = Math.max(bT.R, bE.R), over = Math.max(0, W - 2 * kant - L - R);
    lageT = lageE = { x0: kant, w: W - 2 * kant, noll: kant + L + over / 2, L, R };
  } else {
    const over = Math.max(0, W - brett(k));
    lageT = { x0: kant, w: bT.L + bT.R + over / 2, noll: kant + bT.L + over / 4, L: bT.L, R: bT.R };
    lageE = { x0: lageT.x0 + lageT.w + MELLAN, w: bE.L + bE.R + over / 2, noll: lageT.x0 + lageT.w + MELLAN + bE.L + over / 4, L: bE.L, R: bE.R };
  }
  const xv = (lage, v) => lage.noll + Math.sign(Math.round(v)) * langd(v, k);

  // ── Meningen om läget första och sista året ──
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

  // ── Höjder ──
  const HUVUD = 54;                                           // rubrik + riktningsord
  const SUMMA = 58;                                           // strecket, etiketten och stapeln
  const nRader = staplad ? null : Math.max(T.steg.length, E.steg.length);
  const panelH = (p) => HUVUD + (nRader ?? p.steg.length) * RAD + SUMMA;
  const yT = 2, yE = staplad ? yT + panelH(T) + 26 : yT;
  const yNetto = (staplad ? yE + panelH(E) : yT + panelH(T)) + 16;          // strecket över nettoraden
  // Under strecket finns inget annat på raden, så uttrycket får löpa ända ut till kanten
  const enRad = PAD0 + b(uttryck.join(" "), STIL.notFet) <= (nettoVanster ? lageT.noll - kant : W - kant - lageT.noll);
  // Raderna som [text, färg]: sidans ord och tal i sidans färg, "minus" i grått
  const uttryckRader = enRad ? [[[uttryck[0], T.text], [" minus ", null], [uttryck[1].replace(/^minus /, ""), E.text]]]
    : [[[uttryck[0], T.text]], [["minus ", null], [uttryck[1].replace(/^minus /, ""), E.text]]];
  const yHantel = yNetto + 25 + uttryckRader.length * 16 + 22;
  const meningRader = mening ? brytText(mening, W - 2 * kant, STIL.mening) : [];
  const yMening = yHantel + 40;
  const H = Math.ceil((meningRader.length ? yMening + (meningRader.length - 1) * 17 + 6 : yHantel + 18) + 6);
  const svg = ram.svg(W, H);

  const text = (g, x, y, t, st, { anchor = "start", fill = FARG.ink } = {}) => g.append("text").attr("x", x).attr("y", y)
    .attr("text-anchor", anchor).attr("font-family", TYP.ui).attr("font-size", st.size).attr("font-weight", st.weight)
    .attr("fill", fill).style("font-variant-numeric", "tabular-nums").text(t);
  // Stapel från nollinjen med rundat slut
  const stapel = (x0, x1, cy) => {
    const d = x1 >= x0 ? 1 : -1, r = Math.min(3, Math.abs(x1 - x0)), y0 = cy - STAPEL / 2, y1 = cy + STAPEL / 2;
    return `M${x0},${y0} H${x1 - d * r} Q${x1},${y0} ${x1},${y0 + r} V${y1 - r} Q${x1},${y1} ${x1 - d * r},${y1} H${x0} Z`;
  };
  const traff = (g, x, y, w, h, html) => g.append("rect").attr("x", x).attr("y", y).attr("width", w).attr("height", h).attr("fill", "transparent")
    .on("pointerenter", () => avlasning.visa(html)).on("pointerleave", () => avlasning.rensa());

  // Avdelare mellan kolumnerna
  if (!staplad) {
    const xm = lageT.x0 + lageT.w + MELLAN / 2;
    svg.append("line").attr("x1", xm).attr("x2", xm).attr("y1", yT + 4).attr("y2", yT + panelH(T) - 4).attr("stroke", "#d6d6d6").attr("stroke-width", 1);
  }

  // ── En sida: rubrik, riktningsord, klubbor, streck och summa ──
  // nollTill: nollinjen dras vidare ned till nettoraden (första sidan i det breda läget)
  const ritaPanel = (p, lg, y, nollTill = null) => {
    const g = svg.append("g").attr("class", "nf-sida");
    const n = nRader ?? p.steg.length;
    const yRader = y + HUVUD, yStreck = yRader + n * RAD + 4, cySumma = yStreck + 38;
    text(g, lg.x0, y + 18, p.namn, STIL.rubrik, { fill: p.text });
    if (p.steg.some((s) => Math.round(s.v) < 0)) text(g, lg.noll - PAD0, y + 43, directions[0], STIL.riktning, { anchor: "end", fill: FARG.text });
    if (p.steg.some((s) => Math.round(s.v) >= 0)) text(g, lg.noll + PAD0, y + 43, directions[1], STIL.riktning, { fill: FARG.text });
    // nollinjen
    g.append("line").attr("x1", lg.noll).attr("x2", lg.noll).attr("y1", y + 32).attr("y2", nollTill ?? cySumma + STAPEL / 2 + 7).attr("stroke", LINJE).attr("stroke-width", 1.4);

    p.steg.forEach((s, i) => {
      const gr = g.append("g").attr("class", "nf-rad");
      const topp = yRader + i * RAD, cy = topp + 29, neg = Math.round(s.v) < 0, x = xv(lg, s.v);
      text(gr, lg.noll + (neg ? -PAD0 : PAD0), topp + 13, s.namn, STIL.etikett, { anchor: neg ? "end" : "start" });
      if (x !== lg.noll) gr.append("line").attr("x1", lg.noll).attr("x2", x).attr("y1", cy).attr("y2", cy).attr("stroke", p.farg).attr("stroke-width", 2.5);
      gr.append("circle").attr("cx", x).attr("cy", cy).attr("r", R_PKT).attr("fill", p.farg).attr("stroke", "#fff").attr("stroke-width", 1.5);
      text(gr, x + (neg ? -1 : 1) * (R_PKT + LUFT), cy + 4.4, formatDiff(s.v), STIL.varde, { anchor: neg ? "end" : "start" });
      traff(gr, lg.x0, topp, lg.w, RAD, tooltipHtml(`${p.namn}: ${s.namn}`, [{ namn: s.not || "Förändring", varde: formatDiff(s.v), farg: p.farg }]));
    });

    // strecket och summan
    const gs = g.append("g").attr("class", "nf-summa");
    gs.append("line").attr("x1", lg.noll - lg.L).attr("x2", lg.noll + lg.R).attr("y1", yStreck).attr("y2", yStreck).attr("stroke", LINJE).attr("stroke-width", 1);
    const neg = Math.round(p.summa) < 0, x = xv(lg, p.summa);
    text(gs, lg.noll + (neg ? -PAD0 : PAD0), yStreck + 21, sumLabel, STIL.summa, { anchor: neg ? "end" : "start" });
    if (x !== lg.noll) gs.append("path").attr("d", stapel(lg.noll, x, cySumma)).attr("fill", p.farg);
    text(gs, x + (neg ? -LUFT : LUFT), cySumma + 5.2, formatDiff(p.summa), STIL.summaTal, { anchor: neg ? "end" : "start" });
    const delar = p.steg.reduce((a, s) => a + s.v, 0);
    traff(gs, lg.x0, yStreck + 2, lg.w, SUMMA - 6, tooltipHtml(`${p.namn} ${years[0]} till ${years[1]}`,
      [...p.steg.map((s) => ({ namn: s.namn, varde: formatDiff(s.v), farg: p.farg })), { namn: sumLabel, varde: formatDiff(p.summa), farg: "transparent", fokus: true }],
      { extra: Math.abs(delar - p.summa) >= 0.5 ? "Faktorerna är avrundade och summerar inte exakt." : null }));
    return cySumma;
  };
  ritaPanel(T, lageT, yT, staplad ? null : yHantel + 13);
  ritaPanel(E, lageE, yE);

  // ── Nettot: en rad till på första sidans nollinje, under ett streck över hela bredden.
  // Hanteln: punkten är den egna summan (rakt under stapelns slut), ringen den andra sidans.
  const gn = svg.append("g").attr("class", "nf-netto");
  gn.append("line").attr("x1", kant).attr("x2", W - kant).attr("y1", yNetto).attr("y2", yNetto).attr("stroke", LINJE).attr("stroke-width", 1);
  if (staplad) gn.append("line").attr("x1", lageT.noll).attr("x2", lageT.noll).attr("y1", yNetto + 8).attr("y2", yHantel + 13).attr("stroke", LINJE).attr("stroke-width", 1.4);
  const sida = nettoVanster ? -1 : 1, ankare = nettoVanster ? "end" : "start";
  text(gn, lageT.noll + sida * PAD0, yNetto + 25, netLabel, STIL.summa, { anchor: ankare });
  uttryckRader.forEach((delar, i) => {
    const el = text(gn, lageT.noll + sida * PAD0, yNetto + 42 + i * 16, "", STIL.not, { anchor: ankare, fill: FARG.text });
    delar.forEach(([t, farg]) => { const ts = el.append("tspan").text(t); if (farg) ts.attr("fill", farg).attr("font-weight", 600); });
  });
  const xt = xv(lageT, T.summa), xe = xv(lageT, E.summa);
  if (Math.abs(xt - xe) > 0.5) gn.append("line").attr("x1", xt).attr("x2", xe).attr("y1", yHantel).attr("y2", yHantel)
    .attr("stroke", "#000000").attr("stroke-opacity", 0.45).attr("stroke-width", 6).attr("stroke-linecap", "round");
  // Ringen är något större än punkten, så att den syns runt punkten när summorna är nästan lika
  gn.append("circle").attr("cx", xe).attr("cy", yHantel).attr("r", 6.4).attr("fill", "#fff").attr("stroke", E.farg).attr("stroke-width", 2.2);
  gn.append("circle").attr("cx", xt).attr("cy", yHantel).attr("r", 4.6).attr("fill", T.farg).attr("stroke", "#fff").attr("stroke-width", 1.2);
  text(gn, nettoVanster ? Math.min(xt, xe) - R_PKT - 2 - LUFT : Math.max(xt, xe) + R_PKT + 2 + LUFT, yHantel + 5.2, formatDiff(netto), STIL.summaTal, { anchor: ankare });
  traff(gn, kant, yNetto + 4, W - 2 * kant, yHantel + 14 - yNetto, tooltipHtml(`${netLabel} ${years[0]} till ${years[1]}`, [
    { namn: `${T.namn}, ${sumLabel.toLowerCase()}`, varde: formatDiff(T.summa), farg: T.farg },
    { namn: `${E.namn}, ${sumLabel.toLowerCase()}`, varde: formatDiff(E.summa), farg: E.farg },
    { namn: netLabel, varde: formatDiff(netto), farg: "transparent", fokus: true }]));

  // ── Meningen om läget första och sista året, på hela bredden under nettoraden ──
  if (meningRader.length) {
    const gm = svg.append("g").attr("class", "nf-mening");
    meningRader.forEach((t, i) => text(gm, kant, yMening + i * 17, t, STIL.mening, { fill: "#000000" }));
  }

  const alt = altText || [title, ...paneler.map((p) => `${p.namn}: ${p.steg.map((s) => `${s.namn} ${formatDiff(s.v)}`).join(", ")}. ${sumLabel} ${formatDiff(p.summa)}.`),
    `${netLabel} ${formatDiff(netto)}.`, mening].filter(Boolean).join(" ");
  svg.attr("aria-label", alt).attr("role", "img");
  addExportButton(ram.container, svg.node(), { title, subtitle, caption, width: W, height: H, altText: alt, info, logo });
  return ram.container.node();
}
