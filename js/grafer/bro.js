// =============================================================================
// BRO — brodiagram (liggande vattenfall): visar vad en skillnad mellan två nivåer
// består av. Ny 2026-11-17 (slutgenomgången av kapitel 01).
//
// Överst står det som ska förklaras: startnivån, slutnivån och hela skillnaden som
// en stapel mellan dem. Under den följer komponenterna som steg. Varje steg börjar
// där det föregående slutar, så att stegen leder från startnivån till slutnivån och
// läsaren ser att de summerar till hela skillnaden. Två lodräta hjälplinjer markerar
// start- och slutnivån genom hela figuren. Till höger står stegens värde och andel av
// hela skillnaden i två kolumner, som i en tabell.
//
// Med group delas figuren i sektioner. Varje sektion är en egen uppdelning av samma
// skillnad (till exempel efter tid utan arbete och efter födelseland) och går från
// startlinjen till slutlinjen.
//
//   bro(data, {
//     label: "komponent",            // stegets etikett (vänsterställd, radbryts)
//     value: "värde",                // stegets bidrag, med tecken
//     share: "andel_procent",        // stegets andel av hela skillnaden (valfritt)
//     group: "indelning", groupOrder: [...],
//     from: { label: "Halland 2008", value: 3.95 },   // startnivå
//     to:   { label: "Halland 2025", value: 5.44 },   // slutnivå
//     totalLabel: "Hela ökningen 2008–2025",
//     measures: [{ label, data, from, to, totalLabel, subtitle }],   // flikar
//     measureLabel: "Jämförelse",
//     colors: ["#004990"], colorNeg: "#2DB8F6",       // steg uppåt och nedåt
//     totalColor: "#00664D",                          // stapeln för hela skillnaden, sektionsrubriker
//     posLabel: "Höjer arbetslösheten", negLabel: "Sänker arbetslösheten",   // förklaring
//     formatValue,                   // steg och skillnad, t.ex. "+0,7"
//     formatLevel,                   // nivåer, t.ex. "5,4 %"
//     formatShare,                   // andelar, standard "46 %"
//     valueHeader: "Procentenheter", shareHeader: "Andel",
//     xLabel, title, subtitle, caption, logo
//   })
//
// Datan har en rad per steg i den ordning stegen ska stå. Stegen i varje sektion ska
// summera till to.value − from.value; det kontrolleras i bearbetningen, inte här.
// På smala skärmar står etiketten på en egen rad ovanför sitt steg.
// =============================================================================

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import { addExportButton } from "../lib/exportSvg.js";
import {
  skapaRam, TYP, FARG, STORLEK, matText, tooltipHtml, axelFmt, ritbredd, arSmal, flikrad, brytEtikett, legendChips
} from "../lib/grafRam.js";

const sv = (v, d = 1) => (+v).toLocaleString("sv-SE", { minimumFractionDigits: d, maximumFractionDigits: d });
const medTecken = (v) => (v > 0 ? "+" : v < 0 ? "−" : "±") + sv(Math.abs(v));
const ETIK = { size: 13, weight: 500 };
const TOT = { size: 13, weight: 700 };

export function bro(data, {
  label = "komponent",
  value = "värde",
  share = null,
  group = null,
  groupOrder = null,
  from = null,
  to = null,
  totalLabel = "Hela skillnaden",
  measures = null,
  measureLabel = null,
  colors = ["#004990"],
  colorNeg = "#2DB8F6",
  totalColor = FARG.gron,
  posLabel = null,
  negLabel = null,
  formatValue = medTecken,
  formatLevel = (v) => sv(v),
  formatShare = (v) => `${v < 0 ? "−" : ""}${sv(Math.abs(v), 0)} %`,
  valueHeader = null,
  shareHeader = "Andel",
  xLabel = null,
  title = null,
  subtitle = null,
  caption = null,
  width = null,
  logo = null,
  altText = null,
  info = null,
  subtitleKeys = null,       // fler ord att färga i undertiteln per riktning (2026-11-19)
  legendInSubtitle = true    // false = legenden står kvar även när riktningarna står i undertiteln
} = {}) {
  const matt = (measures && measures.length) ? measures : [{ label: null, data, from, to, totalLabel, subtitle }];
  const W = width || ritbredd(780);
  const smal = arSmal(W);
  const fargUpp = Array.isArray(colors) ? colors[0] : colors;
  const stegFarg = (v) => (v < 0 ? colorNeg : fargUpp);

  const ram = skapaRam({ title, subtitle: matt[0].subtitle !== undefined ? matt[0].subtitle : subtitle, caption });
  const avlasning = ram.avlasning();
  if (matt.length > 1) {
    flikrad(ram, [{ label: measureLabel, options: matt.map((m) => m.label), activeIndex: 0, onSelect: (i) => rita(i) }]);
  }
  // Riktningarna färgas i undertiteln när båda står där (2026-11-19, grafRam.js)
  const legend = legendChips(ram, { keys: subtitleKeys, aktiv: legendInSubtitle });
  const svg = ram.svg(W, 200);
  const exportOpt = { title, subtitle, caption, width: W, height: 200, altText, info, logo };

  function rita(i) {
    const m = matt[i];
    const rows = (m.data || data).filter((d) => d[value] != null && !Number.isNaN(+d[value]));
    const fr = m.from !== undefined ? m.from : from;
    const ti = m.to !== undefined ? m.to : to;
    const start = fr ? +fr.value : 0;
    const grupper = group
      ? (groupOrder || [...new Set(rows.map((d) => d[group]))]).map((g) => ({ namn: g, rader: rows.filter((d) => d[group] === g) })).filter((g) => g.rader.length)
      : [{ namn: null, rader: rows }];
    const slut = ti ? +ti.value : start + d3.sum(grupper[0].rader, (d) => +d[value]);
    const total = slut - start;
    const harAndel = !!share && rows.some((d) => d[share] != null);
    const undertitel = m.subtitle !== undefined ? m.subtitle : subtitle;
    ram.setSubtitle(undertitel);

    // ── Förklaring: bara de riktningar som finns bland stegen ──
    const riktningar = [];
    if (posLabel && rows.some((d) => +d[value] > 0)) riktningar.push({ namn: posLabel, farg: fargUpp, form: "ruta" });
    if (negLabel && rows.some((d) => +d[value] < 0)) riktningar.push({ namn: negLabel, farg: colorNeg, form: "ruta" });
    legend.satt(riktningar);

    // ── Kolumner: etikett | plotyta | värde | andel ──
    const totNamn = m.totalLabel !== undefined ? m.totalLabel : totalLabel;
    const langst = Math.max(matText(totNamn, TOT), ...rows.map((d) => matText(String(d[label]), ETIK)));
    const ovan = smal;                                        // smal skärm: etiketten på egen rad ovanför steget
    const etikettW = ovan ? 0 : Math.min(langst, W * 0.31);
    const VST = { size: 12.5, weight: 700 }, AST = { size: 12, weight: 500 }, HST = { size: 11, weight: 500 };
    const vardeW = Math.max(valueHeader ? matText(valueHeader, HST) : 0, matText(formatValue(total), VST), ...rows.map((d) => matText(formatValue(+d[value]), VST)));
    const andelW = harAndel ? Math.max(shareHeader ? matText(shareHeader, HST) : 0, matText(formatShare(100), AST), ...rows.map((d) => matText(formatShare(+d[share]), AST))) : 0;
    const kant = ovan ? 14 : 20;
    const andelX = W - kant;                                  // högerkant för andelskolumnen
    const vardeX = andelX - (harAndel ? andelW + 16 : 0);     // högerkant för värdekolumnen
    const plotL = kant + (ovan ? 0 : etikettW + 18);
    const plotR = vardeX - vardeW - 18;

    // ── Stegens lägen (kumulativt från startnivån) och skalan ──
    const lagen = [start, slut];
    grupper.forEach((g) => { let ack = start; g.rader.forEach((d) => { ack += +d[value]; lagen.push(ack); }); });
    const [lo, hi] = d3.extent(lagen);
    const luft = Math.max((hi - lo) * 0.09, 1e-6);
    const xs = d3.scaleLinear().domain([lo - luft, hi + luft]).range([plotL, plotR]);
    const ticks = xs.ticks(smal ? 3 : 5);
    const xStart = xs(start), xSlut = xs(slut);

    // ── Radernas lägen ──
    const NIVA_H = (fr && ti ? 40 : 14) + (ovan ? 6 : 0);   // nivåernas namn och värden ovanför hjälplinjerna
    const stapelH = 16, totStapelH = 20;
    const etikH = 16;                        // radhöjd för etikettext
    const radH = (n) => ovan ? n * etikH + stapelH + 16 : Math.max(36, n * etikH + 12);
    let yy = 10 + NIVA_H;
    const totEtikett = brytEtikett(totNamn, ovan ? W - 2 * kant : etikettW, TOT, 2);
    const totRad = { y0: yy, h: radH(totEtikett.length) + 4, etikett: totEtikett };
    yy += totRad.h + 12;
    const layout = [], paneler = [];
    grupper.forEach((g, gi) => {
      const p0 = yy;
      if (g.namn != null) yy += 30;
      let ack = start;
      g.rader.forEach((d, ri) => {
        const etikett = brytEtikett(d[label], ovan ? W - 2 * kant - 12 : etikettW, ETIK, 3);
        const h = radH(etikett.length);
        const v = +d[value];
        layout.push({ d, v, x0: ack, x1: ack + v, y0: yy, h, etikett, forst: ri === 0, sist: ri === g.rader.length - 1, grupp: g.namn });
        ack += v; yy += h;
      });
      if (g.namn != null) { yy += 6; paneler.push({ namn: g.namn, y0: p0, y1: yy }); yy += gi < grupper.length - 1 ? 14 : 0; }
    });
    const botten = yy;
    const H = botten + 24 + (xLabel ? 22 : 0);
    svg.attr("viewBox", `0 0 ${W} ${H}`);
    exportOpt.height = H; exportOpt.subtitle = undertitel;
    svg.selectAll("*").remove();

    // Stapelns mittlinje i en rad: under etiketten på smal skärm, annars mitt i raden
    const stapelY = (r) => ovan ? r.y0 + r.etikett.length * etikH + 8 + stapelH / 2 : r.y0 + r.h / 2;
    // halo: bakgrundsfärgad kontur, så att hjälplinjer och förbindelser inte skär genom texten
    const text = (g, x, y, t, st, { anchor = "start", fill = FARG.ink, halo = null } = {}) => {
      const el = g.append("text").attr("x", x).attr("y", y)
        .attr("text-anchor", anchor).attr("font-family", TYP.ui).attr("font-size", st.size).attr("font-weight", st.weight)
        .attr("fill", fill).style("font-variant-numeric", "tabular-nums").text(t);
      if (halo) el.attr("stroke", halo).attr("stroke-width", 5).attr("stroke-linejoin", "round").style("paint-order", "stroke");
      return el;
    };
    const etikettText = (g, r, st, x, halo) => r.etikett.forEach((t, j) => text(g, x,
      ovan ? r.y0 + 13 + j * etikH : r.y0 + r.h / 2 - (r.etikett.length - 1) * etikH / 2 + j * etikH + 4.5, t, st, { halo }));
    const PANEL = "#f6f7f3";

    // ── Sektioner (rubrikerna ritas sist, ovanpå hjälplinjerna) ──
    const gBak = svg.append("g");
    paneler.forEach((p) => {
      gBak.append("rect").attr("x", 8).attr("width", W - 16).attr("y", p.y0).attr("height", p.y1 - p.y0).attr("rx", 9).attr("fill", PANEL);
    });

    // ── Grid och axel ──
    const gGrid = svg.append("g");
    const gridTopp = totRad.y0 + totRad.h + 2;
    ticks.forEach((tv) => {
      const px = xs(tv);
      gGrid.append("line").attr("x1", px).attr("x2", px).attr("y1", gridTopp).attr("y2", botten)
        .attr("stroke", FARG.grid).attr("stroke-width", 0.8).attr("stroke-dasharray", "4,4");
      text(gGrid, px, botten + 18, axelFmt(sv)(tv), { size: STORLEK.tick, weight: 400 }, { anchor: "middle", fill: FARG.text });
    });
    // Axeltiteln centreras under plotytan men hålls inom figuren (smala skärmar)
    if (xLabel) {
      const halv = matText(xLabel, { size: STORLEK.axelTitel, weight: 500 }) / 2;
      const mitt = Math.max(12 + halv, Math.min((plotL + plotR) / 2, W - 12 - halv));
      text(gGrid, mitt, botten + 38, xLabel, { size: STORLEK.axelTitel, weight: 500 }, { anchor: "middle", fill: FARG.text });
    }

    // ── Hjälplinjer för start- och slutnivån, med namn och värde ovanför ──
    const gNiva = svg.append("g");
    const linje = (x, farg, bredd) => gNiva.append("line").attr("x1", x).attr("x2", x).attr("y1", 10 + NIVA_H - 4).attr("y2", botten)
      .attr("stroke", farg).attr("stroke-width", bredd).attr("stroke-dasharray", "5,4");
    linje(xStart, FARG.noll, 1.2);
    linje(xSlut, totalColor, 1.4);
    if (fr && ti) {
      const NAMN = { size: 11, weight: 500 }, VARDE = { size: 13.5, weight: 700 };
      const niva = [fr, ti].map((n, k) => {
        const namn = n.label || "", varde = formatLevel(+n.value);
        return { namn, varde, c: k === 0 ? xStart : xSlut, hw: Math.max(matText(namn, NAMN), matText(varde, VARDE)) / 2, slut: k === 1 };
      });
      // Etiketterna centreras över sina linjer, skjuts isär om de möts och hålls inom grafytan
      const [va, ho] = niva[0].c <= niva[1].c ? [niva[0], niva[1]] : [niva[1], niva[0]];
      const overlapp = (va.c + va.hw + 14) - (ho.c - ho.hw);
      if (overlapp > 0) { va.c -= overlapp / 2; ho.c += overlapp / 2; }
      niva.forEach((n) => { n.c = Math.max(8 + n.hw, Math.min(W - 8 - n.hw, n.c)); });
      niva.forEach((n) => {
        text(gNiva, n.c, 10 + 11, n.namn, NAMN, { anchor: "middle", fill: FARG.text });
        text(gNiva, n.c, 10 + 28, n.varde, VARDE, { anchor: "middle", fill: n.slut ? totalColor : FARG.ink });
      });
    }

    // ── Kolumnrubriker ──
    const rubrikY = totRad.y0 - 6;
    if (valueHeader) text(svg, vardeX, rubrikY, valueHeader, HST, { anchor: "end", fill: FARG.text });
    if (harAndel && shareHeader) text(svg, andelX, rubrikY, shareHeader, HST, { anchor: "end", fill: FARG.text });

    // ── Raden för hela skillnaden ──
    const gTot = svg.append("g");
    const ty = stapelY(totRad);
    paneler.forEach((p) => gTot.append("text").attr("x", ovan ? kant : 20).attr("y", p.y0 + 20).attr("font-family", TYP.ui).attr("font-size", 11).attr("font-weight", 600)
      .attr("letter-spacing", "0.09em").attr("fill", totalColor)
      .attr("stroke", PANEL).attr("stroke-width", 5).attr("stroke-linejoin", "round").style("paint-order", "stroke")
      .text(String(p.namn).toUpperCase()));
    etikettText(gTot, totRad, TOT, ovan ? kant : 20, "#fff");
    const tx0 = Math.min(xStart, xSlut), tw = Math.abs(xSlut - xStart);
    gTot.append("rect").attr("x", tx0).attr("width", tw).attr("y", ty - totStapelH / 2).attr("height", totStapelH).attr("rx", 2.5).attr("fill", totalColor);
    // Pilspets i stapelns riktning
    const rikt = total < 0 ? -1 : 1, spets = xSlut - rikt * 3;
    gTot.append("path").attr("d", `M${spets - rikt * 7},${ty - 4.5} L${spets},${ty} L${spets - rikt * 7},${ty + 4.5}`)
      .attr("fill", "none").attr("stroke", "#fff").attr("stroke-width", 1.8).attr("stroke-linecap", "round").attr("stroke-linejoin", "round");
    text(gTot, vardeX, ty + 4.5, formatValue(total), { size: 13, weight: 700 }, { anchor: "end", fill: totalColor });
    if (harAndel) text(gTot, andelX, ty + 4.5, formatShare(100), { size: 12, weight: 600 }, { anchor: "end", fill: FARG.text });

    // ── Stegen ──
    const gSteg = svg.append("g");
    layout.forEach((r, k) => {
      const g = gSteg.append("g");
      const cy = stapelY(r);
      const a = xs(Math.min(r.x0, r.x1)), b = xs(Math.max(r.x0, r.x1));
      if (!r.forst) {
        g.append("line").attr("x1", (ovan ? kant : 20) - 2).attr("x2", W - (ovan ? kant : 20) + 2).attr("y1", r.y0).attr("y2", r.y0).attr("stroke", "#e6e8e4").attr("stroke-width", 1);
        // Förbindelse från föregående stegs slut till det här stegets början
        const f = layout[k - 1];
        g.append("line").attr("x1", xs(r.x0)).attr("x2", xs(r.x0)).attr("y1", stapelY(f) + stapelH / 2).attr("y2", cy - stapelH / 2)
          .attr("stroke", "#6f7673").attr("stroke-width", 1);
      }
      etikettText(g, r, ETIK, ovan ? kant : 20, r.grupp != null ? PANEL : "#fff");
      const stapel = g.append("rect").attr("x", a).attr("width", Math.max(b - a, 2.5)).attr("y", cy - stapelH / 2).attr("height", stapelH).attr("rx", 2).attr("fill", stegFarg(r.v));
      text(g, vardeX, cy + 4.5, formatValue(r.v), VST, { anchor: "end" });
      if (harAndel && r.d[share] != null) text(g, andelX, cy + 4.5, formatShare(+r.d[share]), AST, { anchor: "end", fill: FARG.text });
      g.append("rect").attr("x", 8).attr("width", W - 16).attr("y", r.y0).attr("height", r.h).attr("fill", "transparent")
        .on("mouseenter", () => {
          stapel.attr("stroke", FARG.ink).attr("stroke-width", 1.2);
          const rader = [{ namn: valueHeader || "Bidrag", varde: formatValue(r.v), farg: stegFarg(r.v) }];
          if (harAndel && r.d[share] != null) rader.push({ namn: `Andel av ${String(totNamn).toLowerCase()}`, varde: formatShare(+r.d[share]), farg: totalColor });
          avlasning.visa(tooltipHtml(`${r.grupp ? r.grupp + ": " : ""}${String(r.d[label])}`, rader,
            { extra: `Från ${formatLevel(r.x0)} till ${formatLevel(r.x1)}` }));
        })
        .on("mouseleave", () => { stapel.attr("stroke", null); avlasning.rensa(); });
    });
  }

  rita(0);
  if (altText) svg.attr("aria-label", altText);
  addExportButton(ram.container, svg.node(), exportOpt);
  return ram.container.node();
}
