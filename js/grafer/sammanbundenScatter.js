// =============================================================================
// SAMMANBUNDEN SCATTER — punkter som binds ihop i tidsordning per serie
// (connected scatterplot), t.ex. Beveridgekurvan. Ny modul 2026-11-13 (kapitel 01).
//
// Skillnad mot scatterplot.js: hela banan för varje serie syns direkt, utan klick
// (grafregel 6.4: jämförelser syns utan klick). En serie kan delas i segment
// (t.ex. före och efter ett metodbrott) som ritas som separata banor med egen
// linjestil och som aldrig binds ihop med varandra.
//
//   sammanbundenScatter(data, {
//     x: "x", y: "y",                 // fält för axlarna
//     series: "region",               // en bana per serie
//     time: "tid",                    // ordningsfält (numeriskt) inom serien
//     label: "period",                // text vid punkterna (t.ex. år)
//     segment: "version",             // valfritt: delar serien i banor som inte binds ihop
//     segments: { fore_2024: { label: "…" }, fran_2024: { label: "…", dash: "5,4" } },
//     order: ["Riket", "Halland"],    // ritordning (sista hamnar överst)
//     colors: { Halland: "#00664D", Riket: "#999999" } | [...],
//     showLabel: (d, i, n) => bool,   // vilka punkter som får text (i = index i banan,
//                                     // n = banans längd); default första, sista och vartannat
//     xLabel, yLabel, formatX, formatY,
//     xMin: 0 | "auto", yMin: 0 | "auto",   // 0 = origo med (default)
//     title, subtitle, caption, logo, info, altText, width, height
//   })
//
// Tillägg 2026-11-17 (översynen av matchningskapitlet), alla valfria:
//     views: [{ label, series: ["Halland"], showLabel?, subtitle? }],
//                                     // flikar ovanför grafen som väljer vilka serier som
//                                     // visas. Axlarna är desamma i alla vyer, så att
//                                     // banorna ligger still när läsaren byter flik.
//     viewLabel: "Visa",              // liten etikett över flikarna
//     fade: true,                     // äldre delar av banan tonas ned: tidens riktning
//                                     // syns utan att läsaren måste följa årtalen
//     arrows: true,                   // liten pil mitt på längre delsträckor
//     guides: { topLeft, bottomRight, outward }
//                                     // läshjälp i plotytans hörn ("\n" ger radbrytning);
//                                     // outward ritas med en pil ut från nedre vänstra hörnet
//
// Byggd på grafRam (samma rubrik, källrad, avläsning och axelstil som övriga).
// =============================================================================

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import { addExportButton } from "../lib/exportSvg.js";
import {
  skapaRam, TYP, FARG, SERIEFARGER,
  stilYAxel, stilXAxel, ritaGrid, xTitel, yTitel, yTitelPos, tooltipHtml, axelFmt, ritbredd, matText, flikrad, legendChips
} from "../lib/grafRam.js";

export function sammanbundenScatter(data, {
  x = "x",
  y = "y",
  series = "region",
  time = "tid",
  label = null,
  segment = null,
  segments = null,
  order = null,
  colors = SERIEFARGER,
  showLabel = null,
  xLabel = null,
  yLabel = null,
  formatX = d => d.toLocaleString("sv-SE", { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
  formatY = d => d.toLocaleString("sv-SE", { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
  xMin = 0,
  yMin = 0,
  pointRadius = 4,
  width = null,
  height = 520,
  title = null,
  subtitle = null,
  caption = null,
  logo = null,
  info = null,
  altText = null,
  views = null,
  viewLabel = null,
  fade = false,
  arrows = false,
  guides = null,
  subtitleKeys = null,       // { Riket: "rikets" }: fler ord att färga i undertiteln (2026-11-19)
  legendInSubtitle = true    // false = legenden står kvar även när namnen står i undertiteln
} = {}) {

  const W = width || ritbredd(780);
  const marginTop = 36, marginRight = 24, marginBottom = xLabel ? 52 : 34, marginLeft = 18;

  // ── Serier och färger ──
  const allaSerier = [...new Set(data.map(d => d[series]))];
  const serier = order ? [...order.filter(s => allaSerier.includes(s)), ...allaSerier.filter(s => !order.includes(s))] : allaSerier;
  const farg = Array.isArray(colors)
    ? d3.scaleOrdinal().domain(serier).range(colors)
    : (s) => colors[s] ?? FARG.dampad;
  const segNycklar = segment ? [...new Set(data.map(d => d[segment]))] : ["_"];
  const segInfo = (k) => (segments && segments[k]) || {};
  const vyer = views && views.length ? views : null;
  const undertitel = (vi) => (vyer && vyer[vi].subtitle !== undefined) ? vyer[vi].subtitle : subtitle;

  // ── Ram, flikar och legend ──
  const ram = skapaRam({ title, subtitle: undertitel(0), caption });
  const container = ram.container;
  const avlasning = ram.avlasning();
  if (vyer && vyer.length > 1) {
    flikrad(ram, [{ label: viewLabel, options: vyer.map(v => v.label), activeIndex: 0, onSelect: (i) => rita(i) }]);
  }
  // Serienamnen färgas i undertiteln när alla står där, och försvinner då ur legenden (2026-11-19)
  const legend = legendChips(ram, { keys: subtitleKeys, aktiv: legendInSubtitle });
  const svg = ram.svg(W, height);
  const exportOpt = { title, subtitle: undertitel(0), caption, width: W, height, altText, info, logo };

  // ── Skalor: räknas på hela datan och är desamma i alla vyer ──
  const xs0 = d3.extent(data, d => d[x]), ys0 = d3.extent(data, d => d[y]);
  const xLo = xMin === "auto" ? xs0[0] - (xs0[1] - xs0[0]) * 0.08 : xMin;
  const yLo = yMin === "auto" ? ys0[0] - (ys0[1] - ys0[0]) * 0.08 : yMin;
  const yScaleTmp = d3.scaleLinear().domain([yLo, ys0[1] * 1.06]).nice(6);
  const yTicks = yScaleTmp.ticks(6);
  const maxTick = Math.max(...yTicks.map(t => matText(axelFmt(formatY)(t), { size: 12 }))) + 10;
  const axisLeft = marginLeft + maxTick;
  const plotRight = W - marginRight;
  const plotBottom = height - marginBottom;

  const xScale = d3.scaleLinear().domain([xLo, xs0[1] * 1.06]).nice(6).range([axisLeft, plotRight]);
  const yScale = yScaleTmp.range([plotBottom, marginTop]);
  const xTicks = xScale.ticks(W < 600 ? 4 : 7);

  // Toning över tid: gemensam tidsskala för alla serier (0 = äldst, 1 = nyast)
  const tExt = d3.extent(data, d => +d[time]);
  const tNorm = (d) => tExt[1] > tExt[0] ? (+d[time] - tExt[0]) / (tExt[1] - tExt[0]) : 1;
  const linjeOp = (d) => fade ? 0.34 + 0.62 * tNorm(d) : 0.85;
  const punktOp = (d) => fade ? 0.5 + 0.5 * tNorm(d) : 1;

  function rita(vi) {
    svg.selectAll("*").remove();
    const vy = vyer ? vyer[vi] : null;
    const visade = vy && vy.series ? serier.filter(s => vy.series.includes(s)) : serier;
    const visa = (vy && vy.showLabel) || showLabel || ((d, i, n) => i === 0 || i === n - 1 || i % 2 === 0);
    ram.setSubtitle(undertitel(vi));
    exportOpt.subtitle = undertitel(vi);

    // Banor: en per serie och segment, sorterade i tid
    const banor = [];
    visade.forEach(s => segNycklar.forEach(k => {
      const pts = data.filter(d => d[series] === s && (!segment || d[segment] === k) && d[x] != null && d[y] != null)
        .sort((a, b) => a[time] - b[time]);
      if (pts.length) banor.push({ serie: s, seg: k, pts });
    }));

    // Legend (chips): serier, och segmentens linjestil om segment finns (står alltid i legenden)
    const segmentPoster = segment && segments
      ? segNycklar.map(k => segInfo(k)).filter(si => si.label).map(si => ({
          namn: si.label, farg: FARG.text,
          html: `<svg width="26" height="10" aria-hidden="true" style="display:block"><line x1="1" y1="5" x2="25" y2="5" stroke="${FARG.text}" stroke-width="2" ${si.dash ? `stroke-dasharray="${si.dash}"` : ""}/></svg>` }))
      : [];
    legend.satt(visade.map(s => ({ namn: s, farg: farg(s), form: "punkt" })), segmentPoster);

    // ── Grid och axlar ──
    ritaGrid(svg.append("g"), { ticks: yTicks, scale: yScale, x1: axisLeft, x2: plotRight, noll: yLo === 0 ? 0 : null });
    ritaGrid(svg.append("g"), { ticks: xTicks, scale: xScale, x1: marginTop, x2: plotBottom, noll: xLo === 0 ? 0 : null, horisontell: false });

    svg.append("g").attr("transform", `translate(0,${plotBottom})`)
      .call(d3.axisBottom(xScale).tickValues(xTicks).tickFormat(axelFmt(formatX)).tickSize(5))
      .call(g => stilXAxel(g));
    svg.append("g").attr("transform", `translate(${axisLeft},0)`)
      .call(d3.axisLeft(yScale).tickValues(yTicks).tickFormat(axelFmt(formatY)))
      .call(g => stilYAxel(g));

    if (xLabel) xTitel(svg, { x: axisLeft + (plotRight - axisLeft) / 2, y: height - 10, text: xLabel });
    if (yLabel) { const p = yTitelPos(marginLeft, marginTop); yTitel(svg, { x: p.x, y: p.y, text: yLabel }); }

    // ── Läshjälp i hörnen (ritas under banorna; etiketterna håller sig undan) ──
    const placerade = [];
    const gGuide = svg.append("g").attr("pointer-events", "none");
    const guideText = (txt, gx, gy, anchor, nedat) => {
      const rader = String(txt).split("\n"), lh = 14;
      const y0 = nedat ? gy : gy - (rader.length - 1) * lh;
      const bredd = Math.max(...rader.map((r, j) => matText(r, { size: 11, weight: j === 0 ? 600 : 400 })));
      rader.forEach((r, j) => gGuide.append("text")
        .attr("x", gx).attr("y", y0 + j * lh).attr("text-anchor", anchor)
        .attr("font-family", TYP.ui).attr("font-size", 11).attr("font-weight", j === 0 ? 600 : 400)
        .attr("fill", j === 0 ? FARG.text : FARG.mjuk).text(r));
      const x1 = anchor === "end" ? gx - bredd : gx;
      placerade.push({ x1: x1 - 4, x2: x1 + bredd + 4, y1: y0 - 12, y2: y0 + (rader.length - 1) * lh + 4 });
    };
    if (guides) {
      if (guides.topLeft) guideText(guides.topLeft, axisLeft + 12, marginTop + 18, "start", true);
      if (guides.bottomRight) guideText(guides.bottomRight, plotRight - 12, plotBottom - 12, "end", false);
      if (guides.outward) {
        const ax = axisLeft + 14, ay = plotBottom - 12, bx = ax + 34, by = ay - 34;
        gGuide.append("line").attr("x1", ax).attr("y1", ay).attr("x2", bx).attr("y2", by)
          .attr("stroke", FARG.mjuk).attr("stroke-width", 1.4).attr("stroke-linecap", "round");
        gGuide.append("path").attr("d", `M${bx - 8},${by + 1} L${bx},${by} L${bx - 1},${by + 8}`)
          .attr("fill", "none").attr("stroke", FARG.mjuk).attr("stroke-width", 1.4)
          .attr("stroke-linecap", "round").attr("stroke-linejoin", "round");
        placerade.push({ x1: ax - 4, x2: bx + 6, y1: by - 6, y2: ay + 4 });
        guideText(guides.outward, bx + 10, ay - 4, "start", false);
      }
    }

    // ── Banor och punkter ──
    // Raka streck mellan mätpunkterna: en mjuk kurva hittar på öglor när banan vänder.
    const gBanor = svg.append("g");
    const gEtiketter = svg.append("g");
    const gPunkter = svg.append("g");

    banor.forEach(b => {
      const si = segInfo(b.seg);
      const delar = d3.pairs(b.pts);
      b.path = gBanor.append("g");
      b.path.selectAll("line").data(delar).join("line")
        .attr("x1", p => xScale(p[0][x])).attr("y1", p => yScale(p[0][y]))
        .attr("x2", p => xScale(p[1][x])).attr("y2", p => yScale(p[1][y]))
        .attr("stroke", farg(b.serie)).attr("stroke-width", si.width || 2.2)
        .attr("stroke-opacity", p => linjeOp(p[1]))
        .attr("stroke-dasharray", si.dash || null).attr("stroke-linecap", "round");
      if (arrows) {
        delar.forEach(p => {
          const x1 = xScale(p[0][x]), y1 = yScale(p[0][y]), x2 = xScale(p[1][x]), y2 = yScale(p[1][y]);
          if (Math.hypot(x2 - x1, y2 - y1) < 38) return;
          const v = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
          b.path.append("path").attr("d", "M-4.5,-4 L2.5,0 L-4.5,4")
            .attr("transform", `translate(${(x1 + x2) / 2},${(y1 + y2) / 2}) rotate(${v})`)
            .attr("fill", "none").attr("stroke", farg(b.serie)).attr("stroke-width", 1.7)
            .attr("stroke-opacity", Math.min(1, linjeOp(p[1]) + 0.1))
            .attr("stroke-linecap", "round").attr("stroke-linejoin", "round");
        });
      }
      const sist = b.pts[b.pts.length - 1];
      gBanor.append("circle").attr("cx", xScale(sist[x])).attr("cy", yScale(sist[y]))
        .attr("r", pointRadius + 8).attr("fill", farg(b.serie)).attr("fill-opacity", 0.16).attr("pointer-events", "none");
      b.punkter = gPunkter.selectAll(null).data(b.pts).join("circle")
        .attr("cx", d => xScale(d[x])).attr("cy", d => yScale(d[y]))
        .attr("r", (d, i) => i === b.pts.length - 1 ? pointRadius + 2 : (fade ? pointRadius - 0.6 : pointRadius))
        .attr("fill", () => si.hollow ? "#fff" : farg(b.serie))
        .attr("fill-opacity", d => si.hollow ? 1 : punktOp(d))
        .attr("stroke", () => si.hollow ? farg(b.serie) : "#fff")
        .attr("stroke-width", si.hollow ? 1.8 : 1.4);
    });

    // ── Etiketter vid punkterna (enkel kollisionskontroll mot redan placerade) ──
    const krockar = (r) => placerade.some(p => !(r.x2 < p.x1 || r.x1 > p.x2 || r.y2 < p.y1 || r.y1 > p.y2))
      || r.x1 < axisLeft || r.x2 > plotRight || r.y1 < marginTop - 6 || r.y2 > plotBottom;
    const allaPunkter = banor.flatMap(b => b.pts.map(d => ({ px: xScale(d[x]), py: yScale(d[y]) })));
    const tackerPunkt = (r) => allaPunkter.some(p => p.px > r.x1 - 3 && p.px < r.x2 + 3 && p.py > r.y1 - 3 && p.py < r.y2 + 3);
    if (label) {
      // Sista punkterna först så att de alltid får plats
      const kandidater = banor.flatMap(b => b.pts.map((d, i) => ({ d, i, n: b.pts.length, b })))
        .filter(k => visa(k.d, k.i, k.n))
        .sort((a, b) => (b.i === b.n - 1) - (a.i === a.n - 1));
      kandidater.forEach(({ d, b, i, n }) => {
        const txt = String(d[label]);
        const w = matText(txt, { size: 11, weight: 700 }), h = 12;
        const px = xScale(d[x]), py = yScale(d[y]);
        const lagen = [[9, -7, "start"], [-9, -7, "end"], [9, 13, "start"], [-9, 13, "end"], [0, -11, "middle"], [0, 20, "middle"], [11, 4, "start"], [-11, 4, "end"]];
        for (const [dx, dy, anchor] of lagen) {
          const x1 = anchor === "start" ? px + dx : anchor === "end" ? px + dx - w : px - w / 2;
          const r = { x1, x2: x1 + w, y1: py + dy - h + 2, y2: py + dy + 2 };
          if (krockar(r) || tackerPunkt(r)) continue;
          placerade.push(r);
          gEtiketter.append("text")
            .attr("x", px + dx).attr("y", py + dy).attr("text-anchor", anchor)
            .attr("font-family", TYP.ui).attr("font-size", 11).attr("font-weight", i === n - 1 ? 700 : 600)
            .attr("fill", farg(b.serie)).attr("data-serie", b.serie)
            .attr("fill-opacity", i === n - 1 ? 1 : Math.max(0.62, punktOp(d)))
            .attr("stroke", "#fff").attr("stroke-width", 3).attr("paint-order", "stroke").attr("stroke-linejoin", "round")
            .style("font-variant-numeric", "tabular-nums")
            .text(txt);
          break;
        }
      });
    }

    // ── Avläsning: närmaste punkt ──
    const alla = banor.flatMap(b => b.pts.map(d => ({ d, b })));
    const fokus = (serie) => {
      banor.forEach(b => {
        const op = serie == null || b.serie === serie ? 1 : 0.25;
        b.path.attr("opacity", op); b.punkter.attr("opacity", op);
      });
      gEtiketter.selectAll("text").attr("opacity", function () { return serie == null || this.getAttribute("data-serie") === serie ? 1 : 0.25; });
    };
    const ring = svg.append("circle").attr("r", pointRadius + 5).attr("fill", "none")
      .attr("stroke", FARG.ink).attr("stroke-width", 1.6).style("display", "none").attr("pointer-events", "none");
    svg.append("rect")
      .attr("x", axisLeft).attr("y", marginTop).attr("width", plotRight - axisLeft).attr("height", plotBottom - marginTop)
      .attr("fill", "transparent")
      .on("pointermove", (event) => {
        const [mx, my] = d3.pointer(event);
        let bast = null, min = 40;
        alla.forEach(p => { const dd = Math.hypot(mx - xScale(p.d[x]), my - yScale(p.d[y])); if (dd < min) { min = dd; bast = p; } });
        if (!bast) { ring.style("display", "none"); fokus(null); avlasning.rensa(); return; }
        ring.style("display", null).attr("cx", xScale(bast.d[x])).attr("cy", yScale(bast.d[y]));
        fokus(visade.length > 1 ? bast.b.serie : null);
        const seg = segment ? segInfo(bast.d[segment]).label : null;
        const rubrik = `${bast.b.serie}${label ? ` <span style="font-weight:400;color:${FARG.mjuk}">· ${bast.d[label]}</span>` : ""}`;
        avlasning.visa(tooltipHtml(rubrik, [
          { namn: yLabel || y, varde: formatY(bast.d[y]), farg: farg(bast.b.serie) },
          { namn: xLabel || x, varde: formatX(bast.d[x]), farg: "transparent" }
        ], { extra: seg }));
      })
      .on("pointerleave", () => { ring.style("display", "none"); fokus(null); avlasning.rensa(); });
  }

  rita(0);
  if (info) container.attr("data-info", info);
  if (altText) svg.attr("aria-label", altText);
  addExportButton(container, svg.node(), exportOpt);
  return container.node();
}
