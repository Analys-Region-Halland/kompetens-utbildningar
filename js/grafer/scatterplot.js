// =============================================================================
// SCATTERPLOT — samband, med tidsanimation (trace) och zoom (brush)
// =============================================================================
// Byggd på grafRam:
//   • året väljs i en rullgardin i nedre raden
//   • markeringsväljaren är en knapp nere till vänster
//   • y-titeln ligger horisontellt ovanför axeln, x-titeln under
//   • avläsningsrad under rubriken, enhetlig tooltip-stil i grafen

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import { addExportButton } from "../lib/exportSvg.js";
import { createFilterState, createSelectorPanel } from "../lib/filterUtils.js";
import {
  skapaRam, TYP, FARG, STORLEK,
  stilYAxel, stilXAxel, ritaGrid, xTitel, yTitel, yTitelPos, valPill, tooltipHtml, axelFmt, ritbredd, placeraEtiketter, ritaLedlinje,
  legendChips } from "../lib/grafRam.js";

// Snyggt intervall och max för axlar
function niceScale(dataMin, dataMax, targetTicks = 5) {
  if (dataMax <= dataMin) return { min: 0, max: 10, interval: 2, ticks: [0, 2, 4, 6, 8, 10] };
  const range = dataMax - dataMin;
  const roughInterval = range / targetTicks;
  const magnitude = Math.pow(10, Math.floor(Math.log10(roughInterval)));
  const normalized = roughInterval / magnitude;
  const niceInterval = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 5 ? 5 : 10;
  const interval = niceInterval * magnitude;
  const min = Math.floor(dataMin / interval) * interval;
  const max = Math.ceil(dataMax / interval) * interval;
  const ticks = [];
  for (let v = min; v <= max + interval * 0.001; v += interval) ticks.push(Math.round(v * 1e6) / 1e6);
  return { min, max, interval, ticks };
}

export function scatterplot(data, {
  x = "x",
  y = "y",
  label = null,           // Fält för punkt-etiketter (t.ex. "kommun")
  time = null,            // Fält för tid (t.ex. "år") - aktiverar trace/årsval
  color = null,           // Fält för färggruppering (t.ex. "län")
  size = null,
  width = null,
  height = 500,
  title = null,
  subtitle = null,
  caption = null,
  xLabel = null,
  yLabel = null,
  colors = ["#00664D", "#004990", "#FF7E00", "#433C9D", "#2DB8F6", "#A51300", "#895B42", "#433C9D"],
  formatX = d => d.toLocaleString("sv-SE"),
  formatY = d => d.toLocaleString("sv-SE"),
  yMin = 0,               // y-axelns nedre gräns; "auto" anpassar efter data (annars 0-baslinje)
  pointRadius = 7,
  pointOpacity = 0.85,
  showGrid = true,
  altText = null,
  info = null,
  logo = null,
  interactive = false,
  filter = null,          // Begränsa valbara items (gruppnamn eller individuella)
  highlight = null,       // Förvalda highlightade labels
  xMin = "auto",          // x-axelns nedre gräns; "auto" (data*0.95), tal, eller 0 för origo
  refDiagonal = null,     // 1:1-referenslinje (y=x): true eller {label, color}
  xMax = null,            // fast övre gräns för x-axeln (annars data*1,05)
  yMax = null,            // fast övre gräns för y-axeln (annars data*1,1), t.ex. 100 för andelar
  labelAll = false,       // true = alla punkter får etikett, de nedtonade i grått (för få punkter, t.ex. 21 län)
  highlightColors = null, // { etikett: färg } för enskilda markerade punkter (t.ex. riket i grått)
  fitLine = null,         // { slope, intercept, label?, color? }: rät linje y = intercept + slope·x genom
                          // plotytan (2026-11-18). Lutning och intercept räknas i R (regressionslinje);
                          // modulen ritar bara linjen
  // Tillägg 2026-12-02 (kapitel 02, utgångsläget):
  colorOrder = null,      // ordningen på färggrupperna (color), så att färgerna följer t.ex. en skala
  colorLegend = false,    // true = färggrupperna som legend ovanför plotytan (de står inte i undertiteln)
  refLines = null,        // { x: { value, label? }, y: { value, label? }, color?, name? }: streckade
                          // referenslinjer genom ett jämförelsevärde, t.ex. rikets förändring
  ring = null,            // [etiketter]: punkterna ringas in och får alltid etikett i fet stil
  // Tillägg 2026-12-03 (Robins genomgång av kapitel 02): ytor bakom punkterna som visar grupperna
  zones = null,           // [{ namn, fill, textColor, rects: [{ x0, x1, y0, y1, label }] }]: en grupp kan
                          // bestå av flera rektanglar (en L-formad yta). Gränser som saknas går till
                          // axelns kant. label: "no" | "nv" | "so" | "sv" sätter namnet i den rektangelns
                          // hörn (nordost osv.); utelämnas det står inget namn i rektangeln. fill null =
                          // ingen färg (vit yta). Ytorna klipps mot plotytan och följer med vid zoom.
  zeroLines = false       // true: heldragna svarta linjer genom x = 0 och y = 0
} = {}) {

  // ── Layout ──
  const autoWidth = width || ritbredd(780);
  const marginTop = 36;                       // plats för y-titel / zoomhint
  const marginRight = (interactive || highlight || color) ? 140 : 50;
  const marginBottom = xLabel ? 50 : 36;
  const marginLeft = 18;

  // ── Tid ──
  const allTimes = time ? [...new Set(data.map(d => d[time]))].sort((a, b) => a - b) : [];
  let currentTime = allTimes.length > 0 ? allTimes[allTimes.length - 1] : null;
  const hasTimeAnimation = time && allTimes.length > 1;
  const getDataForTime = (t) => (!time ? data : data.filter(d => d[time] === t));

  // ── Ram ──
  const ram = skapaRam({ title, subtitle, caption });
  const container = ram.container;
  const avlasning = ram.avlasning("Peka för värden");
  const svg = ram.svg(autoWidth, height);

  // ── Filter/highlight ──
  const filterState = label
    ? createFilterState(data, { itemField: label, groupField: color, filter, highlight })
    : null;
  const allLabels = label ? [...new Set(data.map(d => d[label]))] : [];
  const mutedColor = FARG.dampad;
  const isHighlighted = (lbl) => !filterState || filterState.isHighlighted(lbl);
  const colorGroups = color
    ? (colorOrder ? colorOrder.filter(g => data.some(d => d[color] === g)) : [...new Set(data.map(d => d[color]))])
    : ["_all"];
  const colorScale = d3.scaleOrdinal().domain(colorOrder || colorGroups).range(colors);
  const ringSet = new Set([].concat(ring || []));
  const getPointColor = (d) => {
    const lbl = label ? d[label] : null;
    if (lbl && !isHighlighted(lbl)) return mutedColor;
    if (lbl && highlightColors && highlightColors[lbl]) return highlightColors[lbl];
    return color ? colorScale(d[color]) : colors[0];
  };

  // De markerade punkternas namn (och "övriga län") färgas i undertiteln när de står där (2026-11-19)
  if (label && highlight && highlight.length && !color) {
    const poster = [].concat(highlight).map(h => data.find(d => d[label] === h)).filter(Boolean)
      .map(d => ({ namn: String(d[label]), farg: getPointColor(d), form: "punkt", valfri: true }));
    if (poster.length && poster.length < allLabels.length) {
      poster.push({ namn: "Övriga län", termer: ["övriga län", "övriga kommuner", "övriga regioner"], farg: mutedColor, form: "punkt", valfri: true });
    }
    ram.setNycklar(poster);
  }
  // Färggrupperna (och referenslinjen) som legend ovanför plotytan (2026-12-02)
  if (color && colorLegend) {
    const lg = legendChips(ram, { aktiv: false });
    const extra = colorGroups.map(g => ({ namn: g, farg: colorScale(g), form: "punkt" }));
    if (refLines) extra.push({ namn: refLines.name || "Riket", farg: refLines.color || FARG.bla, form: "linje" });
    lg.satt([], extra);
  }

  let updateChart = null;
  let selectorPanel = null;
  if (interactive && label && filterState) {
    selectorPanel = createSelectorPanel(ram.controlsLeft, {
      filterState, allItems: allLabels, colorScale,
      triggerText: "Markera",
      onUpdate: () => updateChart(),
      onItemHover: null, onItemLeave: null
    });
  }

  // ── Skalor (globala över alla tider) ──
  const xExtent = d3.extent(data, d => d[x]);
  const yExtent = d3.extent(data, d => d[y]);
  const xLo = (xMin === "auto") ? xExtent[0] * 0.95 : (typeof xMin === "number" ? xMin : xExtent[0] * 0.95);
  const xNice = niceScale(xLo, typeof xMax === "number" ? xMax : xExtent[1] * 1.05, 5);
  const yLo = (yMin === "auto") ? yExtent[0] * 0.95 : yMin;
  const yNice = niceScale(yLo, typeof yMax === "number" ? yMax : yExtent[1] * 1.1, 5);

  const maxTickWidth = Math.max(...yNice.ticks.map(t => String(formatY(t)).length)) * 6.6 + 8;
  const axisLeft = marginLeft + maxTickWidth;
  const plotRight = autoWidth - marginRight;

  const xScale = d3.scaleLinear().domain([xNice.min, xNice.max]).range([axisLeft, plotRight]);
  const yScale = d3.scaleLinear().domain([yNice.min, yNice.max]).range([height - marginBottom, marginTop]);

  const clipId = "clip-" + Math.random().toString(36).substr(2, 9);
  svg.append("defs").append("clipPath").attr("id", clipId).append("rect")
    .attr("x", axisLeft).attr("y", marginTop)
    .attr("width", plotRight - axisLeft).attr("height", height - marginTop - marginBottom);

  // Ytorna bakom allt annat (zones), ritas om i renderRefDiagonal
  const zoneGroup = svg.append("g").attr("class", "scatter-zoner").attr("clip-path", `url(#${clipId})`);
  function renderZones() {
    zoneGroup.selectAll("*").remove();
    if (!zones || !zones.length) return;
    const [xa, xb] = xScale.domain(), [ya, yb] = yScale.domain();
    const kl = (v, lo, hi, fallback) => Math.max(lo, Math.min(hi, v == null ? fallback : v));
    const PAD = 6;
    // Först alla fält, sedan alla namn, så att inget fält täcker ett namn
    const namn = [];
    zones.forEach(z => (z.rects || []).forEach(r => {
      const x0 = kl(r.x0, xa, xb, xa), x1 = kl(r.x1, xa, xb, xb);
      const y0 = kl(r.y0, ya, yb, ya), y1 = kl(r.y1, ya, yb, yb);
      const L = xScale(x0), R = xScale(x1), T = yScale(y1), B = yScale(y0);
      if (R - L <= 0.5 || B - T <= 0.5) return;
      if (z.fill) zoneGroup.append("rect").attr("x", L).attr("y", T).attr("width", R - L).attr("height", B - T).attr("fill", z.fill);
      if (r.label) namn.push({ text: z.namn, farg: z.textColor || FARG.ink, horn: r.label, L, R, T, B });
    }));
    // Namnet på en rad om det ryms, annars ett ord per rad; ryms inte ens det längsta ordet står inget namn.
    // På smala skärmar står inga namn i ytorna (de krockar med referenslinjernas etiketter); förklaringen
    // ovanför plotytan bär dem.
    const TECKEN = 6.4, RAD = 13;
    if (plotRight - axisLeft < 420) return;
    namn.forEach(n => {
      const w = n.R - n.L - 2 * PAD, h = n.B - n.T - 2 * PAD;
      let rader = [n.text];
      if (n.text.length * TECKEN > w) rader = n.text.split(" ");
      if (Math.max(...rader.map(r => r.length)) * TECKEN > w || rader.length * RAD + 2 > h) return;
      const ost = n.horn.endsWith("o"), nord = n.horn.startsWith("n");
      const forsta = nord ? n.T + PAD + 10 : n.B - PAD - (rader.length - 1) * RAD;
      const t = zoneGroup.append("text")
        .attr("x", ost ? n.R - PAD : n.L + PAD).attr("y", forsta)
        .attr("text-anchor", ost ? "end" : "start")
        .attr("font-family", TYP.ui).attr("font-size", 11).attr("font-weight", 700).attr("fill", n.farg)
        .attr("stroke", "#fff").attr("stroke-width", 3).attr("stroke-linejoin", "round").style("paint-order", "stroke");
      rader.forEach((r, i) => t.append("tspan").attr("x", ost ? n.R - PAD : n.L + PAD).attr("dy", i ? RAD : 0).text(r));
    });
  }

  // Grid
  const thin = (ticks) => ticks.length > 6 ? ticks.filter((_, i) => i % 2 === 0) : ticks;
  const xGridGroup = svg.append("g").attr("class", "grid-lines-x").attr("clip-path", `url(#${clipId})`);
  const yGridGroup = svg.append("g").attr("class", "grid-lines-y").attr("clip-path", `url(#${clipId})`);
  function renderGrid(xTicks, yTicks) {
    if (!showGrid) return;
    ritaGrid(xGridGroup, { ticks: xTicks, scale: xScale, x1: marginTop, x2: height - marginBottom, noll: null, horisontell: false });
    ritaGrid(yGridGroup, { ticks: yTicks, scale: yScale, x1: axisLeft, x2: plotRight, noll: null });
  }

  // Axlar
  const xAxisGroup = svg.append("g").attr("class", "x-axis").attr("transform", `translate(0,${height - marginBottom})`);
  const yAxisGroup = svg.append("g").attr("class", "y-axis").attr("transform", `translate(${axisLeft},0)`);
  function renderAxes(xTicks, yTicks) {
    xAxisGroup.call(d3.axisBottom(xScale).tickFormat(axelFmt(formatX)).tickValues(xTicks).tickSize(5));
    stilXAxel(xAxisGroup);
    yAxisGroup.call(d3.axisLeft(yScale).tickFormat(axelFmt(formatY)).tickValues(yTicks));
    stilYAxel(yAxisGroup);
  }
  renderGrid(thin(xNice.ticks), thin(yNice.ticks));
  renderAxes(xNice.ticks, yNice.ticks);

  if (xLabel) xTitel(svg, { x: axisLeft + (plotRight - axisLeft) / 2, y: height - 8, text: xLabel });
  if (yLabel) {
    const pos = yTitelPos(marginLeft, marginTop);
    yTitel(svg, { x: pos.x, y: pos.y, text: yLabel });
  }

  // ── Referensdiagonal ──
  const refGroup = svg.append("g").attr("class", "ref-group").attr("clip-path", `url(#${clipId})`);
  function renderRefDiagonal() {
    refGroup.selectAll("*").remove();
    renderZones();
    // Nollinjerna (zeroLines): heldragna och svarta, under referenslinjerna
    if (zeroLines) {
      const [xa, xb] = xScale.domain(), [ya, yb] = yScale.domain();
      if (0 > xa && 0 < xb) refGroup.append("line").attr("class", "scatter-noll")
        .attr("x1", xScale(0)).attr("x2", xScale(0)).attr("y1", yScale(yb)).attr("y2", yScale(ya))
        .attr("stroke", FARG.noll).attr("stroke-width", 1.3);
      if (0 > ya && 0 < yb) refGroup.append("line").attr("class", "scatter-noll")
        .attr("x1", xScale(xa)).attr("x2", xScale(xb)).attr("y1", yScale(0)).attr("y2", yScale(0))
        .attr("stroke", FARG.noll).attr("stroke-width", 1.3);
    }
    // Rät linje med given lutning och intercept (t.ex. en regressionslinje räknad i R)
    if (fitLine && Number.isFinite(fitLine.slope) && Number.isFinite(fitLine.intercept)) {
      const [xa, xb] = xScale.domain();
      const fy = (v) => fitLine.intercept + fitLine.slope * v;
      const col = fitLine.color || FARG.noll;
      refGroup.append("line")
        .attr("x1", xScale(xa)).attr("y1", yScale(fy(xa))).attr("x2", xScale(xb)).attr("y2", yScale(fy(xb)))
        .attr("stroke", col).attr("stroke-width", 1.4).attr("stroke-dasharray", "6,4");
      if (fitLine.label) {
        refGroup.append("text")
          .attr("x", xScale(xb) - 6).attr("y", yScale(fy(xb)) - 7).attr("text-anchor", "end")
          .attr("font-family", TYP.ui).attr("font-size", 10.5).attr("font-weight", 500)
          .attr("fill", FARG.text).text(fitLine.label);
      }
    }
    // Referenslinjer genom jämförelsevärdet (2026-12-02), t.ex. rikets förändring på båda axlarna
    if (refLines) {
      const col = refLines.color || FARG.bla;
      const [xa, xb] = xScale.domain(), [ya, yb] = yScale.domain();
      const etikett = (text, ex, ey, anchor) => refGroup.append("text")
        .attr("x", ex).attr("y", ey).attr("text-anchor", anchor)
        .attr("font-family", TYP.ui).attr("font-size", 11).attr("font-weight", 700).attr("fill", col)
        .attr("stroke", "#fff").attr("stroke-width", 3).attr("stroke-linejoin", "round").style("paint-order", "stroke")
        .text(text);
      if (refLines.x && refLines.x.value >= xa && refLines.x.value <= xb) {
        const vx = xScale(refLines.x.value);
        refGroup.append("line").attr("x1", vx).attr("x2", vx).attr("y1", yScale(yb)).attr("y2", yScale(ya))
          .attr("stroke", col).attr("stroke-width", 1.2).attr("stroke-dasharray", "5,4");
        if (refLines.x.label) etikett(refLines.x.label, vx + 5, yScale(yb) + 12, "start");
      }
      if (refLines.y && refLines.y.value >= ya && refLines.y.value <= yb) {
        const vy = yScale(refLines.y.value);
        refGroup.append("line").attr("x1", xScale(xa)).attr("x2", xScale(xb)).attr("y1", vy).attr("y2", vy)
          .attr("stroke", col).attr("stroke-width", 1.2).attr("stroke-dasharray", "5,4");
        if (refLines.y.label) etikett(refLines.y.label, xScale(xb) - 4, vy - 6, "end");
      }
    }
    if (!refDiagonal) return;
    const cfg = (typeof refDiagonal === "object") ? refDiagonal : {};
    const col = cfg.color || FARG.noll;
    const xd = xScale.domain(), yd = yScale.domain();
    const lo = Math.max(xd[0], yd[0]);
    const hi = Math.min(xd[1], yd[1]);
    if (hi <= lo) return;
    refGroup.append("line")
      .attr("x1", xScale(lo)).attr("y1", yScale(lo)).attr("x2", xScale(hi)).attr("y2", yScale(hi))
      .attr("stroke", col).attr("stroke-width", 1.2).attr("stroke-dasharray", "6,4").attr("stroke-opacity", 0.9);
    if (cfg.label) {
      refGroup.append("text")
        .attr("x", xScale(hi) - 6).attr("y", yScale(hi) - 7).attr("text-anchor", "end")
        .attr("font-family", TYP.ui).attr("font-size", 10.5).attr("font-weight", 500)
        .attr("fill", col).text(cfg.label);
    }
  }

  const pinnedTraceGroup = svg.append("g").attr("class", "pinned-trace-group").attr("clip-path", `url(#${clipId})`);
  const traceGroup = svg.append("g").attr("class", "trace-group").attr("clip-path", `url(#${clipId})`);
  const pointsGroup = svg.append("g").attr("class", "points-group").attr("clip-path", `url(#${clipId})`);
  const labelsGroup = svg.append("g").attr("class", "labels-group").attr("clip-path", `url(#${clipId})`);
  const pinnedLabelsGroup = svg.append("g").attr("class", "pinned-labels-group").attr("clip-path", `url(#${clipId})`);
  const hoverGroup = svg.append("g").attr("class", "hover-group").attr("clip-path", `url(#${clipId})`);

  // ── Trace ──
  const pinnedTraces = new Set();
  const traceLine = d3.line().x(d => xScale(d[x])).y(d => yScale(d[y])).curve(d3.curveMonotoneX);

  function drawTrace(group, lbl, pointColor, opts = {}) {
    if (!time || !lbl) return;
    const opacity = opts.opacity || 0.5;
    const w = opts.width || 1.5;
    const entityData = data.filter(d => d[label] === lbl).sort((a, b) => a[time] - b[time]);
    if (entityData.length < 2) return;
    const traceData = entityData.filter(d => d[time] <= currentTime);
    if (traceData.length < 2) return;
    group.append("path")
      .datum(traceData)
      .attr("class", "trace-line").attr("data-trace", lbl)
      .attr("d", traceLine).attr("fill", "none")
      .attr("stroke", pointColor).attr("stroke-width", w).attr("stroke-opacity", opacity);
    const s = traceData[0];
    group.append("circle")
      .attr("class", "trace-start").attr("data-trace", lbl)
      .attr("cx", xScale(s[x])).attr("cy", yScale(s[y])).attr("r", 2)
      .attr("fill", pointColor).attr("fill-opacity", opacity);
  }
  function showHoverTrace(lbl, pointColor) {
    traceGroup.selectAll("*").remove();
    if (pinnedTraces.has(lbl)) return;
    drawTrace(traceGroup, lbl, pointColor, { opacity: 0.4, width: 1.5 });
  }
  function hideHoverTrace() { traceGroup.selectAll("*").remove(); }

  function togglePinnedTrace(lbl) {
    if (pinnedTraces.has(lbl)) pinnedTraces.delete(lbl); else pinnedTraces.add(lbl);
    redrawPinnedTraces();
    updatePinnedPointStyles();
  }

  function redrawPinnedTraces() {
    pinnedTraceGroup.selectAll("*").remove();
    pinnedLabelsGroup.selectAll("*").remove();
    for (const lbl of pinnedTraces) {
      const d = getDataForTime(currentTime).find(d => d[label] === lbl);
      if (!d) continue;
      const isHl = isHighlighted(lbl);
      const ptColor = isHl ? getPointColor(d) : "#666";
      drawTrace(pinnedTraceGroup, lbl, ptColor, { opacity: 0.6, width: 1.8 });
      if (!harEtikett(lbl)) {
        pinnedLabelsGroup.append("text")
          .attr("class", "pinned-label").attr("data-label", lbl)
          .attr("x", xScale(d[x])).attr("y", yScale(d[y]) - pointRadius - 8)
          .attr("text-anchor", "middle")
          .attr("font-family", TYP.ui).attr("font-size", 11).attr("font-weight", 700)
          .attr("fill", ptColor).text(lbl);
      } else markeraEtikett(lbl, true);
    }
  }

  function updatePinnedPointStyles() {
    pointsGroup.selectAll("circle:not(.point-ring)").each(function () {
      const el = d3.select(this);
      const elLabel = el.attr("data-label");
      const isPinned = pinnedTraces.has(elLabel);
      const elIsHl = isHighlighted(elLabel);
      if (isPinned) el.attr("stroke", FARG.ink).attr("stroke-width", 2.5).attr("r", elIsHl ? pointRadius + 2 : pointRadius);
      else el.attr("stroke", "#fff").attr("stroke-width", elIsHl ? 2 : 1).attr("r", elIsHl ? pointRadius : pointRadius - 2);
    });
  }

  // ── Uppdatera diagrammet ──
  updateChart = function () {
    renderRefDiagonal();
    pointsGroup.selectAll("*").remove();
    labelsGroup.selectAll("*").remove();
    hoverGroup.selectAll("*").remove();
    hideHoverTrace();

    const currentData = getDataForTime(currentTime);
    const highlightedData = currentData.filter(d => label ? isHighlighted(d[label]) : true);
    const mutedData = currentData.filter(d => label ? !isHighlighted(d[label]) : false);

    mutedData.forEach(d => {
      pointsGroup.append("circle")
        .attr("class", "point-muted").attr("data-label", d[label])
        .attr("cx", xScale(d[x])).attr("cy", yScale(d[y])).attr("r", pointRadius - 2)
        .attr("fill", mutedColor)   // Grön 3 i full färg (manualen: ingen ändrad opacitet)
        .attr("stroke", "#fff").attr("stroke-width", 1)
        .style("cursor", "pointer");
    });
    highlightedData.forEach(d => {
      pointsGroup.append("circle")
        .attr("class", "point-highlight").attr("data-label", d[label])
        .attr("cx", xScale(d[x])).attr("cy", yScale(d[y])).attr("r", pointRadius)
        .attr("fill", getPointColor(d)).attr("fill-opacity", pointOpacity)
        .attr("stroke", "#fff").attr("stroke-width", 2)
        .style("cursor", "pointer");
    });
    // Inringade punkter (ring): en svart ring runt punkten, ritad ovanpå de andra (2026-12-02)
    const ringData = label ? currentData.filter(d => ringSet.has(d[label])) : [];
    ringData.forEach(d => {
      pointsGroup.append("circle")
        .attr("class", "point-ring").attr("data-label", d[label])
        .attr("cx", xScale(d[x])).attr("cy", yScale(d[y])).attr("r", pointRadius + 5)
        .attr("fill", "none").attr("stroke", FARG.ink).attr("stroke-width", 1.8)
        .style("pointer-events", "none");
    });

    if (label && labelAll && currentData.length <= 60) drawLabels(currentData);
    else if (label && highlightedData.length > 0 && highlightedData.length <= 15) drawLabels(highlightedData);
    else if (ringData.length) drawLabels(ringData);
    redrawPinnedTraces();          // efter etiketterna, så att spårets namn inte ritas dubbelt
    if (pinnedTraces.size > 0) updatePinnedPointStyles();
    if (selectorPanel) selectorPanel.update();
  };

  // ── Etiketter (2026-12-01, efter Our World in Data; placeraEtiketter i grafRam.js) ──
  // Version 2 (Robin: "alltid en connector till punkten"): varje etikett har en ledlinje i den vinkel
  // som ger bäst plats, med kort vågrät ansats in mot texten. De markerade (Halland, valda län)
  // placeras först och får gå längre ut; övriga visas bara om de ryms utan att täcka något, annars
  // vid hovring. Långa namn bryts på tre rader. Vit kontur under text och ledlinje.
  function drawLabels(pointData) {
    const currentData = getDataForTime(currentTime);
    // vikt: att täcka en nedtonad punkt kostar mindre än att täcka en markerad
    const hinder = currentData.map(d => ({ x: xScale(d[x]), y: yScale(d[y]), r: isHighlighted(d[label]) ? pointRadius : pointRadius - 2, vikt: isHighlighted(d[label]) ? 1 : 0.6 }));
    const cx = d3.mean(hinder, h => h.x), cy = d3.mean(hinder, h => h.y);
    const poster = pointData.map(d => {
      const hl = isHighlighted(d[label]);
      const ringad = ringSet.has(d[label]);
      const px = xScale(d[x]), py = yScale(d[y]);
      // Med färggrupper och inringning (kapitel 02) står bara de inringade namnen i fet stil
      const fet = ringSet.size ? ringad : hl;
      return {
        d, name: d[label], px, py, r: ringad ? pointRadius + 5 : hl ? pointRadius : pointRadius - 2, text: d[label], hl: fet, maste: hl || ringad,
        // smal figur: smalare etiketter på fler rader (annars ryms de inte bredvid punkten)
        stil: { size: fet ? 12 : 11, weight: fet ? 700 : 400 }, maxB: Math.max(115, Math.min(140, (plotRight - axisLeft) * 0.4)),
        // markerade först, sedan de som ligger längst från mitten (de mest avvikande)
        prio: (ringad ? 2e6 : 0) + (hl ? 1e6 : 0) + Math.hypot(px - cx, py - cy),
        // med färggrupper skrivs namnen i svart (text i textfärg, markören bär gruppen)
        color: ringSet.size ? FARG.ink : (hl ? getPointColor(d) : FARG.ink)
      };
    });
    placeraEtiketter(poster, { granser: { x0: axisLeft + 2, x1: plotRight - 2, y0: marginTop, y1: height - marginBottom - 2 }, hinder });
    // Ledlinjerna först, texterna ovanpå (textens vita kontur ska ligga över andra linjer)
    const synliga = poster.filter(lp => lp.lage);
    synliga.forEach(lp => ritaLedlinje(labelsGroup, lp.lage.streck, { farg: lp.color, bredd: lp.hl ? 1 : 0.8, namn: lp.name }));
    synliga.forEach(lp => {
      const L = lp.lage;
      const txt = labelsGroup.append("text")
        .attr("class", "label-text").attr("data-label", lp.name)
        .attr("text-anchor", L.anchor)
        .attr("font-size", L.size).attr("font-family", TYP.ui).attr("font-weight", lp.stil.weight)
        .attr("data-weight", lp.stil.weight)
        .attr("fill", lp.color)
        .attr("stroke", "#fff").attr("stroke-width", 3).attr("stroke-linejoin", "round").style("paint-order", "stroke");
      L.rader.forEach((r, i) => txt.append("tspan").attr("x", L.x).attr("y", L.y + i * L.radH + L.size * 0.9).text(r));
    });
  }
  // Etikettens och ledlinjens markering vid hovring och låsta spår (storleken ändras inte, så att
  // texten inte växer in i grannarna)
  function markeraEtikett(namn, pa) {
    labelsGroup.selectAll(".label-text").filter(function () { return this.getAttribute("data-label") === namn; })
      .attr("font-weight", function () { return pa ? 700 : this.getAttribute("data-weight"); });
    labelsGroup.selectAll(".label-connector").filter(function () { return this.getAttribute("data-label") === namn; })
      .attr("stroke-width", function () { return pa ? 1.6 : this.getAttribute("data-bredd"); });
  }
  function harEtikett(namn) { return !labelsGroup.selectAll(".label-text").filter(function () { return this.getAttribute("data-label") === namn; }).empty(); }

  // ── Hover ──
  function handlePointHover(d, show) {
    const lbl = d[label];
    const isHl = isHighlighted(lbl);
    const ptColor = isHl ? getPointColor(d) : "#666";
    const isPinned = pinnedTraces.has(lbl);
    hoverGroup.selectAll("*").remove();

    if (show) {
      if (time && lbl) showHoverTrace(lbl, ptColor);
      if (!isPinned) {
        pointsGroup.selectAll("circle:not(.point-ring)").each(function () {
          const el = d3.select(this);
          if (el.attr("data-label") === lbl) el.attr("r", pointRadius + 3).attr("stroke", FARG.ink).attr("stroke-width", 2.5);
        });
      }
      if (!harEtikett(lbl)) {
        hoverGroup.append("text")
          .attr("x", xScale(d[x])).attr("y", yScale(d[y]) - pointRadius - 8).attr("text-anchor", "middle")
          .attr("font-family", TYP.ui).attr("font-size", 11).attr("font-weight", 700)
          .attr("fill", isHl ? ptColor : FARG.ink)
          .attr("stroke", "#fff").attr("stroke-width", 3).attr("stroke-linejoin", "round").style("paint-order", "stroke")
          .text(lbl);
      } else markeraEtikett(lbl, true);

      const rubrik = `${lbl || ""}${color && d[color] ? ` <span style="font-weight:400;color:${FARG.mjuk}">${d[color]}</span>` : ""}${time ? ` <span style="font-weight:400;color:${FARG.mjuk}">· ${d[time]}</span>` : ""}`;
      avlasning.visa(tooltipHtml(rubrik, [
        { namn: yLabel || "Y", varde: formatY(d[y]), farg: ptColor },
        { namn: xLabel || "X", varde: formatX(d[x]), farg: "transparent" }
      ], { extra: time ? (isPinned ? "Klicka för att ta bort spåret" : "Klicka för att låsa spåret") : null }));
    } else {
      hideHoverTrace();
      pointsGroup.selectAll("circle:not(.point-ring)").each(function () {
        const el = d3.select(this);
        const elLabel = el.attr("data-label");
        const elIsHl = isHighlighted(elLabel);
        if (pinnedTraces.has(elLabel)) el.attr("r", elIsHl ? pointRadius + 2 : pointRadius).attr("stroke", FARG.ink).attr("stroke-width", 2.5);
        else el.attr("r", elIsHl ? pointRadius : pointRadius - 2).attr("stroke", "#fff").attr("stroke-width", elIsHl ? 2 : 1);
      });
      labelsGroup.selectAll(".label-text").each(function () {
        const n = this.getAttribute("data-label");
        markeraEtikett(n, pinnedTraces.has(n));
      });
      avlasning.rensa();
    }
  }

  // ── Zoom (brush) ──
  const originalXDomain = [xNice.min, xNice.max];
  const originalYDomain = [yNice.min, yNice.max];
  let isZoomed = false;

  const chartCenterX = axisLeft + (plotRight - axisLeft) / 2;
  const zoomControlsGroup = svg.append("g")
    .attr("class", "zoom-controls")
    .attr("transform", `translate(${chartCenterX}, ${marginTop - 12})`);

  // Diskret hint: "Dra för att zooma" (försvinner efter några sekunder)
  const brushHintText = zoomControlsGroup.append("text")
    .attr("x", 0).attr("y", 0).attr("text-anchor", "middle")
    .attr("font-family", TYP.ui).attr("font-size", 10.5).attr("fill", FARG.mjuk)
    .attr("opacity", 1).text("Dra i grafen för att zooma");
  setTimeout(() => { if (!isZoomed) hideBrushHint(); }, 4000);
  function showBrushHint() { brushHintText.transition().duration(200).attr("opacity", 1); }
  function hideBrushHint() { brushHintText.transition().duration(300).attr("opacity", 0); }

  // Återställ-knapp (pill, synlig vid zoom)
  const resetWidth = 84;
  const resetBtnGroup = zoomControlsGroup.append("g")
    .attr("class", "reset-btn")
    .style("cursor", "pointer").style("opacity", 0).style("pointer-events", "none")
    .on("click", resetZoom)
    .on("mouseenter", function () { d3.select(this).select("rect").attr("fill", "#e3f4e2"); })
    .on("mouseleave", function () { d3.select(this).select("rect").attr("fill", "#fff"); });
  resetBtnGroup.append("rect")
    .attr("x", -resetWidth / 2).attr("y", -13).attr("width", resetWidth).attr("height", 20).attr("rx", 10)
    .attr("fill", "#fff").attr("stroke", "#d6d6d6");
  resetBtnGroup.append("text")
    .attr("x", 0).attr("y", 0.5).attr("text-anchor", "middle")
    .attr("font-family", TYP.ui).attr("font-size", 10.5).attr("font-weight", 500)
    .attr("fill", FARG.ink).text("↺ Återställ zoom");
  function showResetBtn() { resetBtnGroup.transition().duration(200).style("opacity", 1).style("pointer-events", "auto"); }
  function hideResetBtn() { resetBtnGroup.transition().duration(200).style("opacity", 0).style("pointer-events", "none"); }

  const brush = d3.brush()
    .extent([[axisLeft, marginTop], [plotRight, height - marginBottom]])
    .on("start", (event) => { if (event.selection) hideBrushHint(); })
    .on("end", brushEnded);
  const brushGroup = svg.append("g").attr("class", "graf-brush").call(brush);

  function brushEnded(event) {
    if (!event.selection) {
      // klick: lås/lossa spår
      if (time && event.sourceEvent && hoveredPoint) {
        const lbl = hoveredPoint[label];
        if (lbl) { togglePinnedTrace(lbl); handlePointHover(hoveredPoint, true); }
      }
      return;
    }
    const [[x0, y0], [x1, y1]] = event.selection;
    const newX = [xScale.invert(x0), xScale.invert(x1)];
    const newY = [yScale.invert(y1), yScale.invert(y0)];
    brushGroup.call(brush.move, null);
    xScale.domain(newX).nice(10);
    yScale.domain(newY).nice(10);
    const xT = xScale.ticks(5), yT = yScale.ticks(5);
    renderAxes(xT, yT);
    renderGrid(xT, yT);
    isZoomed = true;
    hideBrushHint();
    showResetBtn();
    updateChart();
  }

  function resetZoom() {
    xScale.domain(originalXDomain);
    yScale.domain(originalYDomain);
    renderAxes(xNice.ticks, yNice.ticks);
    renderGrid(thin(xNice.ticks), thin(yNice.ticks));
    isZoomed = false;
    hideResetBtn();
    showBrushHint();
    setTimeout(() => { if (!isZoomed) hideBrushHint(); }, 3000);
    updateChart();
  }

  // ── Hover via brush-overlay ──
  let hoveredPoint = null;
  brushGroup
    .on("mousemove.hover", function (event) {
      const [mx, my] = d3.pointer(event);
      let closest = null, minDist = Infinity;
      getDataForTime(currentTime).forEach(d => {
        const dist = Math.hypot(mx - xScale(d[x]), my - yScale(d[y]));
        if (dist < minDist && dist < 40) { minDist = dist; closest = d; }
      });
      if (closest !== hoveredPoint) {
        if (hoveredPoint) handlePointHover(hoveredPoint, false);
        hoveredPoint = closest;
        if (hoveredPoint) handlePointHover(hoveredPoint, true);
      }
    })
    .on("mouseleave.hover", function () {
      if (hoveredPoint) { handlePointHover(hoveredPoint, false); hoveredPoint = null; }
    });

  // ── År (nedre raden, rullgardin) ──
  if (hasTimeAnimation) {
    valPill(ram.controlsLeft, {
      label: "År", options: allTimes.map(String), activeIndex: allTimes.indexOf(currentTime), body: ram.body,
      onSelect: (i) => { currentTime = allTimes[i]; updateChart(); }
    });
  }

  updateChart();

  addExportButton(container, svg.node(), { title, subtitle, caption, width: autoWidth, height, altText, info, logo });

  return container.node();
}
