// =============================================================================
// LANDSKAP — en post bland alla andra i två mått (spridningsdiagram). Ny 2026-11-24
// för fördjupningen utbildningar/, där varje utbildning ska kunna placeras bland de
// 110 andra.
//
// Skillnaden mot scatterplot är att figuren har EN huvudperson:
//   • den valda posten ritas stor i accentfärgen och får en etikett med namn och
//     värden. Etiketten läggs där den skymmer minst, och förbindelsen går från
//     punktens kant till etikettens närmaste kant;
//   • posterna i samma grupp (utbildningsområdet) ritas i en ljusare ton av samma
//     färg, de övriga i grått;
//   • genomsnitten markeras med streckade linjer som har sin förklaring vid linjen
//     (xRef, yRef), i den ände av linjen där det är minst trångt;
//   • pekaren visar namn och värden för vilken punkt som helst, och ett klick väljer
//     den (onSelect), så att läsaren kan gå vidare till en granne i figuren.
//
//   landskap(data, {
//     x, y, label: "utbildning", group: "omrade",
//     highlight: "Byggutbildning gymnasial",
//     xRef: { value: 49.3, label: "Alla utbildningar 49,3 %" }, yRef: { ... },
//     xRef: { median: true, label: "Medianen" },   // medianen bland posterna räknas här
//     xLog: false,                  // logaritmisk x-axel (storlek med stor spridning)
//     xTicks: [...],                // egna tickvärden (behövs för log)
//     xMin, xMax, yMin, yMax,       // fasta axelgränser; annars efter datan
//     trim: false,                  // true = axlarna följer huvuddelen av punkterna (5:e till 95:e
//                                   // percentilen med marginal, alltid med den valda posten och
//                                   // genomsnitten). Punkter utanför ritas ofyllda vid kanten.
//     formatX, formatY, xLabel, yLabel,
//     valueText: (d) => "3,43 % av befolkningen, kvot 1,27",   // raden under namnet i etiketten
//     color: "#2E4D96",
//     onSelect: (namn) => …,
//     title, subtitle, caption, logo
//   })
//
// Undertiteln: står den valda postens namn där färgas det i accentfärgen, och orden
// "samma område" och "övriga utbildningar" i sina toner (grafRam.namnIText).
// =============================================================================

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import { addExportButton } from "../lib/exportSvg.js";
import {
  skapaRam, TYP, FARG, STORLEK, stilYAxel, stilXAxel, ritaGrid, xTitel, yTitel, yTitelPos,
  tooltipHtml, axelFmt, ritbredd, arSmal, matText, brytEtikett
} from "../lib/grafRam.js";

const sv = (v) => (+v).toLocaleString("sv-SE");

export function landskap(data, {
  x = "x", y = "y", label = "utbildning", group = "omrade",
  highlight = null,
  xRef = null, yRef = null,
  xLog = false, xTicks = null,
  xMin = null, xMax = null, yMin = null, yMax = null,
  trim = false,
  formatX = sv, formatY = sv,
  xLabel = null, yLabel = null,
  valueText = null,
  color = "#2E4D96",
  groupTerms = ["samma område", "utbildningar i samma område"],
  otherTerms = ["övriga utbildningar", "alla andra utbildningar"],
  onSelect = null,
  title = null, subtitle = null, caption = null,
  width = null, height = 470, logo = null, altText = null, info = null
} = {}) {
  const W = width || ritbredd(780);
  const smal = arSmal(W);
  const H = smal ? Math.round(height * 0.9) : height;
  const rader = data.filter((d) => d[x] != null && d[y] != null && !Number.isNaN(+d[x]) && !Number.isNaN(+d[y]));
  const vald = highlight != null ? rader.find((d) => d[label] === highlight) : null;
  const grupp = vald && group ? vald[group] : null;
  const ton = d3.interpolateRgb(color, "#ffffff")(0.42);
  const GRA = "#c3c8c5", REF = "#4d5552";

  const ram = skapaRam({ title, subtitle, caption });
  const avlasning = ram.avlasning();
  const svg = ram.svg(W, H);
  // Namnen på de två bakgrundsgrupperna skiljer sig med flit från orden i undertiteln: då skrivs
  // de färgade orden som de står i meningen, utan stor bokstav mitt i den (grafRam.namnIText).
  if (vald) ram.setNycklar([
    { namn: String(vald[label]), farg: color, form: "punkt" },
    { namn: "Gruppen", termer: groupTerms, farg: d3.interpolateRgb(color, "#ffffff")(0.25), form: "punkt", valfri: true },
    { namn: "Övriga", termer: otherTerms, farg: "#8a8f8d", form: "punkt", valfri: true }
  ]);

  // Genomsnitt som räknas här: { median: true, label: "Medianen" } ger medianen bland posterna
  const medRef = (r, falt, fmt) => {
    if (!r) return null;
    // Bara namnet i etiketten; värdet står i tooltipen (2026-12-01)
    if (r.median) { const v = d3.median(rader, (d) => +d[falt]); return { value: v, label: r.label || null }; }
    return r;
  };
  xRef = medRef(xRef, x, formatX); yRef = medRef(yRef, y, formatY);

  // ── Axlarnas omfång: hela datan, eller huvuddelen av punkterna (trim) ──
  const omfang = (falt, ref) => {
    const v = rader.map((d) => +d[falt]).sort(d3.ascending);
    let lo = v[0], hi = v[v.length - 1];
    if (trim && v.length > 20) {
      const a = d3.quantile(v, 0.05), b = d3.quantile(v, 0.95), marginal = (b - a) * 0.3;
      lo = Math.max(lo, a - marginal); hi = Math.min(hi, b + marginal);
      if (vald) { lo = Math.min(lo, +vald[falt]); hi = Math.max(hi, +vald[falt]); }
    }
    if (ref) { lo = Math.min(lo, ref.value); hi = Math.max(hi, ref.value); }
    return [lo, hi];
  };
  const ex = omfang(x, xRef), ey = omfang(y, yRef);

  // ── Skalor: först omfången, sedan marginalerna (upplysningen om punkter utanför skalan tar plats) ──
  const luft = (a, b, f = 0.06) => (b - a) * f || 1;
  const ys = d3.scaleLinear()
    .domain([yMin != null ? yMin : ey[0] - luft(ey[0], ey[1]), yMax != null ? yMax : ey[1] + luft(ey[0], ey[1], 0.08)]);
  if (yMin == null && yMax == null) ys.nice(6);
  const xs = (xLog ? d3.scaleLog() : d3.scaleLinear())
    .domain(xLog
      ? [xMin != null ? xMin : ex[0] * 0.8, xMax != null ? xMax : ex[1] * 1.25]
      : [xMin != null ? xMin : ex[0] - luft(ex[0], ex[1]), xMax != null ? xMax : ex[1] + luft(ex[0], ex[1])]);
  if (!xLog && xMin == null && xMax == null) xs.nice(6);
  const utanfor = (d) => +d[x] < xs.domain()[0] || +d[x] > xs.domain()[1] || +d[y] < ys.domain()[0] || +d[y] > ys.domain()[1];
  const UTANFOR = "Ofyllda punkter vid kanten ligger utanför skalan";
  const harUtanfor = rader.some(utanfor);
  // Upplysningen står uppe till höger om den ryms bredvid y-axelns rubrik, annars under x-axelns
  const upplysningNere = harUtanfor && matText(yLabel || "", { size: STORLEK.yTitel, weight: 500 }) + matText(UTANFOR, { size: 11 }) + 44 > W;
  const m = { t: 34, r: smal ? 24 : 28, b: (xLabel ? 52 : 36) + (upplysningNere ? 18 : 0), l: 18 };
  const yTicks = ys.ticks(6);
  const tickW = Math.max(...yTicks.map((t) => matText(axelFmt(formatY)(t), { size: STORLEK.tick }))) + 10;
  const L = m.l + tickW, R = W - m.r, T = m.t, B = H - m.b;
  ys.range([B, T]);
  xs.range([L, R]);
  const xT = (xTicks || xs.ticks(smal ? 4 : 6)).filter((t) => t >= xs.domain()[0] && t <= xs.domain()[1]);

  // ── Grid och axlar ──
  ritaGrid(svg.append("g"), { ticks: xT, scale: xs, x1: T, x2: B, noll: null, horisontell: false });
  ritaGrid(svg.append("g"), { ticks: yTicks, scale: ys, x1: L, x2: R, noll: null });
  const gx = svg.append("g").attr("transform", `translate(0,${B})`)
    .call(d3.axisBottom(xs).tickValues(xT).tickFormat(axelFmt(formatX)).tickSize(5));
  stilXAxel(gx);
  const gy = svg.append("g").attr("transform", `translate(${L},0)`)
    .call(d3.axisLeft(ys).tickValues(yTicks).tickFormat(axelFmt(formatY)));
  stilYAxel(gy);
  if (xLabel) xTitel(svg, { x: (L + R) / 2, y: B + 42, text: xLabel });
  if (yLabel) { const p = yTitelPos(m.l, T); yTitel(svg, { x: p.x, y: p.y, text: yLabel }); }

  // ── Punkternas lägen. Punkter utanför axlarna (trim) ritas vid kanten ──
  const typ = (d) => d === vald ? 2 : (grupp != null && d[group] === grupp ? 1 : 0);
  const radie = (d) => [smal ? 3.2 : 3.7, smal ? 4 : 4.6, smal ? 6.5 : 7.5][typ(d)];
  const inom = (v, a, b) => Math.max(Math.min(a, b), Math.min(Math.max(a, b), v));
  const pkt = rader.map((d) => {
    const rx = xs(+d[x]), ry = ys(+d[y]);
    const px = inom(rx, L, R), py = inom(ry, T, B);
    return { d, px, py, t: typ(d), r: radie(d), utanfor: Math.abs(px - rx) > 0.5 || Math.abs(py - ry) > 0.5 };
  }).sort((a, b) => a.t - b.t);
  const pv = pkt.find((p) => p.t === 2);
  const andra = pkt.filter((p) => p !== pv);
  const iRuta = (b) => andra.filter((p) => p.px + p.r > b.x0 && p.px - p.r < b.x1 && p.py + p.r > b.y0 && p.py - p.r < b.y1).length
    + (pv && pv.px + pv.r + 6 > b.x0 && pv.px - pv.r - 6 < b.x1 && pv.py + pv.r + 6 > b.y0 && pv.py - pv.r - 6 < b.y1 ? 6 : 0);

  // ── Genomsnitten: streckad linje, förklaringen i den ände där det är minst trångt ──
  const halo = (t) => t.attr("stroke", "#fff").attr("stroke-width", 4).attr("stroke-linejoin", "round").style("paint-order", "stroke");
  const upptaget = [];                         // rutor som den valda postens etikett ska undvika
  const gRef = svg.append("g");
  const refEtiketter = [];
  const REFST = { size: 11.5, weight: 500 };
  const valjLage = (text, kandidater) => {
    const w = matText(text, REFST);
    let bast = null;
    kandidater.forEach((k, i) => {
      const x0 = k.anchor === "end" ? k.x - w : k.x;
      const box = { x0: x0 - 3, x1: x0 + w + 3, y0: k.y - 12, y1: k.y + 4 };
      if (box.x0 < L - 2 || box.x1 > R + 2 || box.y0 < T - 2 || box.y1 > B + 2) return;
      const straff = iRuta(box) * 10 + i + upptaget.filter((u) => box.x1 > u.x0 && box.x0 < u.x1 && box.y1 > u.y0 && box.y0 < u.y1).length * 100;
      if (!bast || straff < bast.straff) bast = { ...k, box, straff };
    });
    if (!bast) return;
    upptaget.push(bast.box);
    refEtiketter.push({ ...bast, text });
  };
  if (xRef && xRef.value >= xs.domain()[0] && xRef.value <= xs.domain()[1]) {
    const px = xs(xRef.value);
    gRef.append("line").attr("x1", px).attr("x2", px).attr("y1", T).attr("y2", B).attr("stroke", REF).attr("stroke-width", 1.1).attr("stroke-dasharray", "5,4");
    if (xRef.label) valjLage(xRef.label, [
      { x: px + 7, y: T + 13, anchor: "start" }, { x: px - 7, y: T + 13, anchor: "end" },
      { x: px + 7, y: B - 8, anchor: "start" }, { x: px - 7, y: B - 8, anchor: "end" }]);
  }
  if (yRef && yRef.value >= ys.domain()[0] && yRef.value <= ys.domain()[1]) {
    const py = ys(yRef.value);
    gRef.append("line").attr("x1", L).attr("x2", R).attr("y1", py).attr("y2", py).attr("stroke", REF).attr("stroke-width", 1.1).attr("stroke-dasharray", "5,4");
    if (yRef.label) valjLage(yRef.label, [
      { x: R - 4, y: py - 6, anchor: "end" }, { x: L + 5, y: py - 6, anchor: "start" },
      { x: R - 4, y: py + 15, anchor: "end" }, { x: L + 5, y: py + 15, anchor: "start" }]);
  }

  // ── Punkterna: övriga, samma grupp ──
  const gP = svg.append("g");
  andra.forEach((p) => {
    const farg = p.t === 1 ? ton : GRA;
    p.el = gP.append("circle").attr("cx", p.px).attr("cy", p.py).attr("r", p.r);
    if (p.utanfor) p.el.attr("fill", "#fff").attr("stroke", p.t === 1 ? d3.interpolateRgb(color, "#ffffff")(0.25) : "#a9afab").attr("stroke-width", 1.3);
    else p.el.attr("fill", farg).attr("fill-opacity", p.t === 1 ? 0.95 : 0.78).attr("stroke", "#fff").attr("stroke-width", p.t === 1 ? 1.1 : 0.8);
  });
  refEtiketter.forEach((e) => halo(svg.append("text").attr("x", e.x).attr("y", e.y).attr("text-anchor", e.anchor)
    .attr("font-family", TYP.ui).attr("font-size", REFST.size).attr("font-weight", REFST.weight).attr("fill", REF).text(e.text)));
  if (harUtanfor) svg.append("text").attr("x", upplysningNere ? (L + R) / 2 : R).attr("y", upplysningNere ? H - 8 : T - 12)
    .attr("text-anchor", upplysningNere ? "middle" : "end")
    .attr("font-family", TYP.ui).attr("font-size", 11).attr("fill", FARG.text).text(UTANFOR);

  // ── Den valda posten: gloria, punkt och etikett med förbindelse ──
  if (pv) {
    const g = svg.append("g");
    // Etiketten är namnet (2026-12-01: "Utgångspunkten är själva namnet"); värdena står i tooltipen
    // och i texten. valueText används bara i tooltipen.
    const NAMN = { size: 13, weight: 600 }, VARDE = { size: 11.5, weight: 400 };
    const namnrader = brytEtikett(String(pv.d[label]), smal ? 190 : 250, NAMN, 3);
    const varderader = [];
    const rad = 15.5;
    const bw = Math.max(...namnrader.map((t) => matText(t, NAMN)), ...varderader.map((t) => matText(t, VARDE)));
    const bh = (namnrader.length + varderader.length) * rad;

    // Etikettens läge: alla lägen i ett rutnät över plotytan prövas. Ett läge kostar efter hur långt
    // det ligger från punkten och hur många andra punkter det täcker. Texten har vit kontur, så grå
    // punkter under den går att leva med, men en annan text (genomsnittens förklaringar) gör det inte.
    // Förbindelsen går från punktens kant till den närmaste punkten på etikettens kant.
    const inom1 = (v, a, b) => Math.max(a, Math.min(b, v));
    let bast = null;
    const xMaxLage = R - 4 - bw, yMaxLage = B - 4 - bh;
    for (let x0 = L + 4; x0 <= Math.max(L + 4, xMaxLage); x0 += 8) {
      for (let y0 = T + 4; y0 <= Math.max(T + 4, yMaxLage); y0 += 7) {
        const box = { x0: x0 - 3, x1: x0 + bw + 3, y0: y0 - 2, y1: y0 + bh + 2 };
        const nx = inom1(pv.px, box.x0, box.x1), ny = inom1(pv.py, box.y0, box.y1);
        const avstand = Math.hypot(nx - pv.px, ny - pv.py);
        if (avstand < pv.r + 9) continue;                               // för nära eller ovanpå punkten
        let straff = avstand * 0.55 + (ny > pv.py ? 5 : 0) + (box.x1 < pv.px ? 2 : 0);
        andra.forEach((p) => {
          if (p.px + p.r > box.x0 && p.px - p.r < box.x1 && p.py + p.r > box.y0 && p.py - p.r < box.y1) straff += p.t === 1 ? 6 : 3;
        });
        upptaget.forEach((u) => { if (box.x1 > u.x0 && box.x0 < u.x1 && box.y1 > u.y0 && box.y0 < u.y1) straff += 800; });
        if (!bast || straff < bast.straff) bast = { straff, ax: nx, ay: ny, x0, y0 };
      }
    }
    if (!bast) bast = { straff: 0, ax: pv.px, ay: pv.py - pv.r - 12, x0: inom1(pv.px - bw / 2, L, R - bw), y0: pv.py - pv.r - 14 - bh };

    const lange = Math.hypot(bast.ax - pv.px, bast.ay - pv.py) || 1;
    const ux = (bast.ax - pv.px) / lange, uy = (bast.ay - pv.py) / lange;
    g.append("line")
      .attr("x1", pv.px + ux * (pv.r + 3)).attr("y1", pv.py + uy * (pv.r + 3)).attr("x2", bast.ax).attr("y2", bast.ay)
      .attr("stroke", color).attr("stroke-width", 1.3).attr("stroke-linecap", "round");
    g.append("circle").attr("cx", pv.px).attr("cy", pv.py).attr("r", pv.r + 5).attr("fill", color).attr("fill-opacity", 0.16);
    pv.el = g.append("circle").attr("cx", pv.px).attr("cy", pv.py).attr("r", pv.r)
      .attr("fill", color).attr("stroke", "#fff").attr("stroke-width", 2);
    namnrader.forEach((t, i) => halo(g.append("text").attr("x", bast.x0).attr("y", bast.y0 + 11.5 + i * rad)
      .attr("font-family", TYP.ui).attr("font-size", NAMN.size).attr("font-weight", NAMN.weight).attr("fill", d3.color(color).darker(0.35).formatHex()).text(t)));
    varderader.forEach((t, i) => halo(g.append("text").attr("x", bast.x0).attr("y", bast.y0 + 11.5 + (namnrader.length + i) * rad)
      .attr("font-family", TYP.ui).attr("font-size", VARDE.size).attr("font-weight", VARDE.weight).attr("fill", FARG.ink)
      .style("font-variant-numeric", "tabular-nums").text(t)));
  }

  // ── Pekaren: närmaste punkt får ring, namn och värden; ett klick väljer den ──
  const gH = svg.append("g").style("pointer-events", "none");
  let nu = null;
  const narmast = (mx, my) => {
    let b = null, bd = 26 * 26;
    pkt.forEach((p) => { const d = (p.px - mx) ** 2 + (p.py - my) ** 2; if (d < bd) { bd = d; b = p; } });
    return b;
  };
  const visa = (p) => {
    if (p === nu) return;
    nu = p;
    gH.selectAll("*").remove();
    if (!p) { avlasning.rensa(); yta.style("cursor", null); return; }
    gH.append("circle").attr("cx", p.px).attr("cy", p.py).attr("r", p.r + 3.5)
      .attr("fill", "none").attr("stroke", FARG.ink).attr("stroke-width", 1.6);
    const valbar = onSelect && p !== pv;
    yta.style("cursor", valbar ? "pointer" : null);
    avlasning.visa(tooltipHtml(
      `${p.d[label]}${group && p.d[group] ? `<br><span style="font-weight:400;color:${FARG.mjuk}">${p.d[group]}</span>` : ""}`,
      [{ namn: xLabel || "X", varde: formatX(+p.d[x]), farg: p.t === 2 ? color : p.t === 1 ? ton : GRA },
       { namn: yLabel || "Y", varde: formatY(+p.d[y]), farg: "transparent" }],
      { extra: valbar ? "Klicka för att visa utbildningen" : p === pv && valueText ? [].concat(valueText(p.d)).join(", ") : null }));
  };
  // Genomsnitten: värdet visas när pekaren är på linjen
  const visaRef = (vad) => {
    if (vad === nu) return;
    nu = vad; gH.selectAll("*").remove(); yta.style("cursor", null);
    const r = vad === "x" ? xRef : yRef, fmt = vad === "x" ? formatX : formatY, namn = vad === "x" ? xLabel : yLabel;
    avlasning.visa(tooltipHtml(r.label || "Genomsnitt", [{ namn: namn || "Värde", varde: fmt(+r.value), farg: REF }]));
  };
  const flytta = (e) => {
    const [mx, my] = d3.pointer(e);
    const p = narmast(mx, my);
    if (p) return visa(p);
    if (xRef && xRef.value != null && Math.abs(mx - xs(xRef.value)) < 5) return visaRef("x");
    if (yRef && yRef.value != null && Math.abs(my - ys(yRef.value)) < 5) return visaRef("y");
    visa(null);
  };
  const yta = svg.append("rect").attr("x", L - 8).attr("y", T - 8).attr("width", R - L + 16).attr("height", B - T + 16).attr("fill", "transparent")
    .on("pointermove", flytta)
    .on("pointerleave", () => visa(null))
    .on("click", (e) => {
      if (!onSelect || e.pointerType === "touch") return;
      const [mx, my] = d3.pointer(e); const p = narmast(mx, my);
      if (p && p !== pv) onSelect(p.d[label]);
    });

  if (altText) svg.attr("aria-label", altText).attr("role", "img");
  addExportButton(ram.container, svg.node(), { title, subtitle, caption, width: W, height: H, altText, info, logo });
  return ram.container.node();
}
