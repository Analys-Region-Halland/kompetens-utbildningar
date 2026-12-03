// =============================================================================
// LINJEDIAGRAM — tidsserier med highlight och måttväxling.
//
// Byggd på den gemensamma ramen (js/lib/grafRam.js):
//   • y-titeln ligger horisontellt ovanför axeln och är en rullgardin när
//     grafen har flera mått (measures)
//   • regionväljaren är en knapp i samma nedre rad
//   • tooltip, gridlinjer, axlar och etiketter följer grafsystemet
// =============================================================================

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import { addExportButton } from "../lib/exportSvg.js";
import { createFilterState, createSelectorPanel } from "../lib/filterUtils.js";
import {
  skapaRam, TYP, FARG, STORLEK, SERIEFARGER,
  stilYAxel, stilXAxel, ritaGrid, xTitel, yTitel, yTitelPos,
  skapaTooltip, tooltipHtml, matText, axelFmt, ritbredd, arSmal,
  nivaKonfig, nivaValjare, flikrad, vaxlare, medNycklar } from "../lib/grafRam.js";

// Direktetiketter: längre namn än ETIKETT_MAX bryts på två rader
let ETIKETT_MAX = 170;
const etikettBredd = (t) => matText(String(t), { size: STORLEK.etikett, weight: 500 });
function etikettRader(t) {
  const txt = String(t);
  if (etikettBredd(txt) <= ETIKETT_MAX) return [txt];
  const ord = txt.split(" ");
  let bast = [txt], bastW = Infinity;
  for (let i = 1; i < ord.length; i++) {
    const a = ord.slice(0, i).join(" "), b = ord.slice(i).join(" ");
    const w = Math.max(etikettBredd(a), etikettBredd(b));
    if (w < bastW) { bastW = w; bast = [a, b]; }
  }
  return bast;
}

// ── Skalhjälpare: jämna ticks (d3.ticks) som täcker datan ──
// Returnerar { min, max, ticks }. Ticks omsluter alltid datan: en gridlinje
// ovanför högsta och (vid fri nedre gräns) under lägsta värdet.
function niceScaleRange(dataMin, dataMax, targetTicks = 5) {
  if (!(dataMax > dataMin)) return { min: 0, max: 10, ticks: [0, 2, 4, 6, 8, 10] };
  let ticks = d3.ticks(dataMin, dataMax, targetTicks);
  if (ticks.length < 2) ticks = d3.ticks(dataMin, dataMax, targetTicks + 2);
  const step = ticks[1] - ticks[0];
  while (ticks[0] > dataMin) ticks.unshift(Math.round((ticks[0] - step) * 1e9) / 1e9);
  while (ticks[ticks.length - 1] < dataMax) ticks.push(Math.round((ticks[ticks.length - 1] + step) * 1e9) / 1e9);
  return { min: ticks[0], max: ticks[ticks.length - 1], interval: step, ticks };
}

function niceScaleFromZero(dataMax, targetTicks = 5) {
  if (!(dataMax > 0)) return { min: 0, max: 10, ticks: [0, 2, 4, 6, 8, 10] };
  let ticks = d3.ticks(0, dataMax, targetTicks);
  if (ticks.length < 2) ticks = d3.ticks(0, dataMax, targetTicks + 2);
  const step = ticks[1] - ticks[0];
  while (ticks[ticks.length - 1] < dataMax) ticks.push(Math.round((ticks[ticks.length - 1] + step) * 1e9) / 1e9);
  return { min: 0, max: ticks[ticks.length - 1], interval: step, ticks };
}

// Icke-överlappande etikettstapling
// Linjer och punkter (2026-12-01, efter Our World in Data:s Grapher: linje 1,5 px och punkt r 1,8;
// här något kraftigare eftersom figurerna är bredare): huvudlinje 1,75 px, punkt vid varje värde
// r 2,2, slutpunkten r 3,6 med vit kant
const LINJE = { bredd: 1.75, punkt: 2.6, slut: 4 };

function placeLabels(endpoints, minSpacing, top, bottom) {
  const arr = endpoints
    .map(ep => ({ ...ep, idealY: ep.yPos, labelY: ep.yPos }))
    .sort((a, b) => a.idealY - b.idealY);
  // avstånd mellan två etiketters mittpunkter (tvåradiga etiketter tar mer plats)
  const avst = (a, b) => minSpacing * ((a.rader || 1) + (b.rader || 1)) / 2;
  for (let i = 0; i < arr.length; i++) {
    let y = arr[i].idealY;
    if (i > 0) y = Math.max(y, arr[i - 1].labelY + avst(arr[i - 1], arr[i]));
    arr[i].labelY = y;
  }
  if (arr.length && arr[arr.length - 1].labelY > bottom) {
    arr[arr.length - 1].labelY = bottom;
    for (let i = arr.length - 2; i >= 0; i--) {
      if (arr[i].labelY > arr[i + 1].labelY - avst(arr[i], arr[i + 1])) arr[i].labelY = arr[i + 1].labelY - avst(arr[i], arr[i + 1]);
    }
  }
  for (let i = 0; i < arr.length; i++) arr[i].labelY = Math.max(top, arr[i].labelY);
  return arr;
}

export function linjediagram(initialData, {
  x = "år",
  y = "värde",
  color = null,
  width = null,
  height = 500,
  title = null,
  subtitle = null,
  caption = null,
  xLabel = null,
  yLabel = null,
  colors = SERIEFARGER,
  formatY = d => d.toLocaleString("sv-SE"),
  formatX = null,           // valfri formatering av x-axelns tickar (default heltal, t.ex. årtal)
  labels = "end",           // "end" = direktetiketter vid linjeslutet; "legend-br"/"legend-tl" = teckenförklaring
                            // inne i diagramytan (nere till höger / uppe till vänster), t.ex. för kurvor som
                            // slutar i samma värde (kumulativa andelar) där slutetiketter krockar
  curve = d3.curveMonotoneX,
  filter = null,
  highlight = null,
  backgroundOpacity = 1,          // full färg (manualen: ingen ändrad opacitet); Grön 3 är ljus nog
  backgroundStrokeWidth = 1,      // övriga linjer (OWID: 2/3 av huvudlinjen)
  yMin = 0,                 // 0, "auto" eller ett tal
  altText = null,
  info = null,
  hline = null,             // tal eller {value, label, color, dashed}
  vline = null,             // tal, {value, label, color, dashed, rad} eller en lista av dem; measures[i].vline byter
  logo = null,
  showGrid = true,
  interactive = false,      // regionväljare i nedre raden
  maxHighlights = 6,
  rescaleY = false,         // omskalera y efter synliga serier
  measures = null,          // [{key, label, filterLabel?, description?, subtitle?, data, yLabel?, yMin?, hline?, formatY?}]
  nivaer = null,            // nivåval länet/kommunerna (se nivaKonfig i grafRam.js); null = inget val
  // ── Tillägg 2026-11-16 (graftyperna i den publicerade rapporten Kompetens i Halland) ──
  tabs = false,             // true = måtten väljs med flikar ovanför grafen (grafRam.flikrad) i stället för
                            // i y-titeln. Har måtten fältet `view` blir det två flikgrupper (mått × vy).
  tabLabels = {},           // { matt: "Mått", vy: "Grupp" }: små etiketter över flikgrupperna
  points = "auto",          // punkter vid varje värde på de markerade linjerna: "auto" = när serien har
                            // högst 40 värden (2026-12-01, alltid utom månadsserier), true/false = alltid/aldrig
  xTicks = null,            // egna tickvärden på x-axeln, t.ex. [2011, 2014, 2017]
  xCategories = null,       // kategoriaxel: x-fältets värden i ordning (t.ex. åldersgrupper)
  area = null,              // { series: "Netto" | [...], opacity: 0.14 }: yta mellan serien och nollinjen
  endValues = false,        // används inte sedan 2026-12-01: bara namnet vid linjeslutet (Robin), värdet i tooltipen
  // ── Tillägg 2026-11-17 (platsdatat: månadsvisa serier på en axel i decimalår) ──
  formatTip = null,         // (x) => text: rubriken i tooltipen, när den ska skilja sig från axelns
                            // tickar (t.ex. "okt 2026" för x = 2026,83). null = som tidigare.
  // ── Tillägg 2026-11-19: de markerade seriernas namn färgas i undertiteln (grafRam.js, namnIText) ──
  subtitleKeys = null,      // { Halland: "länet" }: fler ord att färga per serie
  legendInSubtitle = true,  // false = ingen färgning i undertiteln
  // ── Tillägg 2026-12-01: växlare mellan två mått (grafRam.vaxlare), som knappen för uppräknad
  //    efterfrågan i den publicerade utbildningsrapporten. Kräver två mått: measures[0] visas när
  //    växlaren är på, measures[1] när den är av. Y-axeln räknas på båda, så att den står still och
  //    det syns vad som ändras.
  toggle = null,            // { label, note }
  // ── Tillägg 2026-12-01: en ruta med nyckeltal uppe till vänster i diagramytan (HTML). Ett mått
  //    kan ha egen ruta (measures[i].ruta), som byts när måttet byts. null = ingen ruta.
  ruta = null
} = {}) {

  // Kategoriaxel: kategorierna läggs på heltalslägen 0, 1, 2 … och skrivs ut med sina namn
  if (xCategories) {
    const lage = new Map(xCategories.map((c, i) => [String(c), i]));
    const om = (rows) => rows.map(d => ({ ...d, [x]: lage.get(String(d[x])) })).filter(d => d[x] != null);
    initialData = om(initialData);
    if (measures) measures = measures.map(m => ({ ...m, data: om(m.data) }));
    if (!formatX) formatX = (i) => xCategories[i] ?? "";
    if (!xTicks) xTicks = xCategories.map((_, i) => i);
  }

  // ── Måttläge (mutabelt) ──
  // rawData = måttets hela data; data = det som visas på vald nivå
  let rawData = measures ? measures[0].data : initialData;
  let currentMeasureIdx = 0;
  const mattNyckel = (i) => measures && measures[i] ? (measures[i].key ?? measures[i].label) : null;
  const nivaCfg = color && nivaer
    ? nivaKonfig(nivaer, { serier: (measures ? measures.flatMap(m => m.data) : initialData).map(d => d[color]) })
    : null;
  let niva = nivaCfg ? nivaCfg.standard(mattNyckel(0)) : "alla";
  const nivaFilter = (rows) => nivaCfg ? rows.filter(d => nivaCfg.visas(d[color], niva)) : rows;
  // Kommunvyn: länet som grå streckad referens när länet är ett snitt (inte en summa)
  const refRader = () => (nivaCfg && niva === "kommuner" && nivaCfg.arSnitt(mattNyckel(currentMeasureIdx)))
    ? rawData.filter(d => nivaCfg.snittSerier.includes(d[color])) : [];
  let data = nivaFilter(rawData);
  const applyMeasure = (m) => {
    if (!m) return;
    if (m.formatY) formatY = m.formatY;
    if (m.yMin !== undefined) yMin = m.yMin;
    if (m.hline !== undefined) hline = m.hline;
    if (m.vline !== undefined) vline = m.vline;     // måttets egna lodlinjer (t.ex. seriebrott), 2026-12-02
    if (m.yLabel || m.filterLabel || m.label) yLabel = m.yLabel || m.filterLabel || m.label;
  };
  if (measures) applyMeasure(measures[0]);
  const measureSubtitle0 = (m) => (m && m.subtitle) ? m.subtitle : subtitle;
  const measureSubtitle = (m) => {
    const t = measureSubtitle0(m);
    if (typeof t === "function") return t({ niva, matt: m ? m.label : null });
    return nivaCfg ? nivaCfg.text(t, niva) : t;
  };

  // ── Layout ──
  const autoWidth = width || ritbredd(780);
  if (arSmal(autoWidth)) ETIKETT_MAX = 110;   // smal skärm: kortare etikettkolumn, fler radbrytningar
  const harYTitel = !!(yLabel || (measures && measures.length > 1));
  const marginTop = harYTitel ? 36 : 18;
  // Högermarginalen rymmer den bredaste direktetiketten som kan visas
  // (alla serier om grafen är interaktiv, annars de markerade).
  let marginRight = 28;
  if (labels === "end" && color) {
    const allaNycklar = [...new Set((measures ? measures.flatMap(m => m.data) : initialData).map(d => d[color]))];
    const kandidater = interactive || !highlight ? allaNycklar
      : allaNycklar.filter(k => [].concat(highlight).includes(k)).concat([].concat(highlight).filter(k => !allaNycklar.includes(k)).length ? allaNycklar : []);
    const bredast = Math.max(40, ...kandidater.map(k => Math.max(...etikettRader(k).map(etikettBredd))));
    marginRight = Math.round(Math.min(ETIKETT_MAX, bredast) + 26);
  }
  const marginBottom = xLabel ? 46 : 30;
  const marginLeft = 18;

  // ── Ram ──
  const ram = skapaRam({ title, subtitle: measures ? measureSubtitle(measures[0]) : subtitle, caption });
  const container = ram.container;
  const svg = ram.svg(autoWidth, height);
  const tooltip = skapaTooltip(ram.body);
  // Rutan med nyckeltal (tillägg 2026-12-01)
  const rutaHtml = (i) => (measures && measures[i] && measures[i].ruta) || ruta;
  const rutaEl = rutaHtml(0) ? ram.body.append("div").attr("class", "graf-ruta").style("visibility", "hidden").html(rutaHtml(0)) : null;

  // Växlare mellan två mått ovanför grafen (i stället för flikar och y-titelns rullgardin)
  if (toggle && measures && measures.length === 2) {
    vaxlare(ram, { label: toggle.label, note: toggle.note || null, pa: true, onChange: (pa) => switchMeasure(pa ? 0 : 1) });
    tabs = true;               // ingen rullgardin i y-titeln
  } else toggle = null;

  // Flikar för mått (och vy) ovanför grafen
  if (tabs && !toggle && measures && measures.length > 1) {
    const vyer = [...new Set(measures.map(m => m.view).filter(v => v != null))];
    if (vyer.length > 1) {
      const mattNamn = [...new Set(measures.map(m => m.label))];
      let aktivVy = measures[0].view, aktivtMatt = measures[0].label;
      const valj = () => { const i = measures.findIndex(m => m.view === aktivVy && m.label === aktivtMatt); if (i >= 0) switchMeasure(i); };
      flikrad(ram, [
        { label: tabLabels.matt || null, options: mattNamn, activeIndex: 0, onSelect: (i) => { aktivtMatt = mattNamn[i]; valj(); } },
        { label: tabLabels.vy || null, options: vyer, activeIndex: 0, onSelect: (i) => { aktivVy = vyer[i]; valj(); } }
      ]);
    } else {
      flikrad(ram, [{ label: tabLabels.matt || null, options: measures.map(m => m.filterLabel || m.label), activeIndex: 0, onSelect: (i) => switchMeasure(i) }]);
    }
  }

  // ── Tidsintervall ──
  let allXValues = [...new Set(rawData.map(d => d[x]))].sort((a, b) => a - b);
  let currentStartYear = allXValues[0];
  let currentEndYear = allXValues[allXValues.length - 1];

  // ── Grupper och filter ──
  let groups = color ? d3.group(data, d => d[color]) : new Map([["_all", data]]);
  // Nycklar ur måttets hela data, så att färger och väljare inte skiftar med nivån
  let allKeys = color ? [...d3.group(rawData, d => d[color]).keys()] : [...groups.keys()];
  const filterState = color
    ? createFilterState(rawData, { itemField: color, groupField: null, filter, highlight })
    : null;
  const isHighlighted = (key) => !filterState || filterState.isHighlighted(key);

  const mutedColor = FARG.dampad;
  const otherColor = "#004990";   // en markerad serie utan egen färg, i praktiken riket
  const getColor = (key) => {
    const hl = filterState ? filterState.getHighlight() : null;
    if (!hl) return colors[allKeys.indexOf(key) % colors.length];
    const idx = hl.indexOf(key);
    if (idx < 0) return mutedColor;
    if (idx < colors.length) return colors[idx];
    return otherColor;
  };
  const colorScale = (key) => getColor(key);

  // ── Skalor ──
  const computeYNice = (rows0) => {
    const ref = refRader();
    let rows = ref.length ? rows0.concat(ref.filter(d => d[x] >= currentStartYear && d[x] <= currentEndYear)) : rows0;
    // Med växlare står axeln still: den räknas på båda måtten
    if (toggle) rows = rows.concat(measures.flatMap(m => m.data).filter(d => d[x] >= currentStartYear && d[x] <= currentEndYear));
    const dataMax = d3.max(rows, d => d[y]);
    const dataMinVal = d3.min(rows, d => d[y]);
    if (yMin === "auto") return niceScaleRange(dataMinVal, dataMax, 5);
    if (typeof yMin === "number") return niceScaleRange(Math.min(yMin, dataMinVal), dataMax, 5);
    return niceScaleFromZero(dataMax, 5);
  };
  let yNice = computeYNice(data);

  const tickWidth = () => Math.max(...yNice.ticks.map(t => String(formatY(t)).length)) * 6.6 + 8;
  let axisLeft = marginLeft + tickWidth();
  const plotRight = autoWidth - marginRight;

  const xScale = d3.scaleLinear().range([axisLeft, plotRight]);
  const yScale = d3.scaleLinear().domain([yNice.min, yNice.max]).range([height - marginBottom, marginTop]);
  const xDomain = () => [currentStartYear, currentEndYear];
  xScale.domain(xDomain());

  // ── Lager (ordning = ritordning) ──
  const gridGroup = svg.append("g").attr("class", "grid-lines");
  const hlineGroup = svg.append("g").attr("class", "hline-group");
  const vlineGroup = svg.append("g").attr("class", "vline-group");
  const xAxisGroup = svg.append("g").attr("class", "x-axis").attr("transform", `translate(0,${height - marginBottom})`);
  const yAxisGroup = svg.append("g").attr("class", "y-axis");
  const areaGroup = svg.append("g").attr("class", "area-group");
  const linesGroup = svg.append("g").attr("class", "lines-group");
  const labelsGroup = svg.append("g").attr("class", "line-labels");

  if (xLabel) xTitel(svg, { x: axisLeft + (plotRight - axisLeft) / 2, y: height - 8, text: xLabel });

  // Y-titel (horisontell, valbar vid flera mått)
  let yt = null;
  if (harYTitel) {
    const pos = yTitelPos(marginLeft, marginTop);
    yt = yTitel(svg, {
      x: pos.x, y: pos.y, text: yLabel || "",
      options: !tabs && measures && measures.length > 1
        ? measures.map(m => ({ label: m.filterLabel || m.label, description: m.description || null }))
        : null,
      activeIndex: 0,
      body: ram.body,
      onSelect: (i) => switchMeasure(i)
    });
  }

  // ── Axlar och grid ──
  function renderYAxis(animate = false) {
    const axis = d3.axisLeft(yScale).tickFormat(axelFmt(formatY)).tickValues(yNice.ticks);
    yAxisGroup.attr("transform", `translate(${axisLeft},0)`);
    if (animate) {
      yAxisGroup.transition().duration(400).call(axis).on("end", () => stilYAxel(yAxisGroup));
    } else {
      yAxisGroup.call(axis);
    }
    // stilen sätts direkt på nya element (och igen efter transition)
    stilYAxel(yAxisGroup);
    if (showGrid) ritaGrid(gridGroup, { ticks: yNice.ticks, scale: yScale, x1: axisLeft, x2: plotRight, noll: 0 });
    else gridGroup.selectAll("*").remove();
  }

  function renderXAxis(animate = false) {
    const [d0, d1] = xScale.domain();
    const span = Math.max(1, d1 - d0);
    const axis = d3.axisBottom(xScale).tickFormat(formatX || d3.format("d")).tickSize(5);
    if (xTicks) axis.tickValues(xTicks.filter(v => v >= d0 && v <= d1));
    else axis.ticks(Math.min(10, span, Math.max(3, Math.floor((plotRight - axisLeft) / 56))));
    const g = animate ? xAxisGroup.transition().duration(300) : xAxisGroup;
    g.call(axis);
    stilXAxel(xAxisGroup);
    if (animate) xAxisGroup.transition().duration(300).on("end", () => stilXAxel(xAxisGroup));
  }

  function renderHline() {
    hlineGroup.selectAll("*").remove();
    if (hline === null || hline === undefined) return;
    const c = typeof hline === "number" ? { value: hline } : hline;
    if (c.value < yNice.min || c.value > yNice.max) return;
    const hy = yScale(c.value);
    const col = c.color || FARG.noll;
    hlineGroup.append("line")
      .attr("x1", axisLeft).attr("x2", plotRight).attr("y1", hy).attr("y2", hy)
      .attr("stroke", col).attr("stroke-width", 1)
      .attr("stroke-dasharray", c.dashed === true ? "6,4" : "none");
    if (c.label) {
      hlineGroup.append("text")
        .attr("x", plotRight + 6).attr("y", hy).attr("dy", "0.35em")
        .attr("font-family", TYP.ui).attr("font-size", 10.5).attr("font-weight", 500)
        .attr("fill", col).text(c.label);
    }
  }

  function renderVline() {
    vlineGroup.selectAll("*").remove();
    if (vline === null || vline === undefined) return;
    // Ett tal, ett objekt eller (sedan 2026-12-02) en lista, t.ex. två seriebrott
    [].concat(vline).forEach((v, i) => {
      const c = typeof v === "number" ? { value: v } : v;
      const [d0, d1] = xScale.domain();
      if (c.value < d0 || c.value > d1) return;
      const vx = xScale(c.value);
      const col = c.color || FARG.text;
      vlineGroup.append("line")
        .attr("x1", vx).attr("x2", vx).attr("y1", marginTop).attr("y2", height - marginBottom)
        .attr("stroke", col).attr("stroke-width", 1)
        .attr("stroke-dasharray", c.dashed === false ? "none" : "4,3").attr("stroke-opacity", 0.7);
      if (c.label) {
        // text till vänster om linjen när den står nära högerkanten
        const vanster = vx > xScale(d1) - 120;
        vlineGroup.append("text")
          .attr("x", vanster ? vx - 6 : vx + 6).attr("y", marginTop + 12 + (c.rad ?? 0) * 14)
          .attr("text-anchor", vanster ? "end" : "start")
          .attr("font-family", TYP.ui).attr("font-size", 11).attr("font-weight", 500)
          .attr("fill", col).text(c.label);
      }
    });
  }

  const line = d3.line()
    .defined(d => d[y] != null && !Number.isNaN(+d[y]))
    .x(d => xScale(d[x]))
    .y(d => yScale(d[y]))
    .curve(curve);

  // Data för en serie inom aktuellt intervall
  // Sista punkten med ett faktiskt värde (serier kan sluta med saknade år)
  const sistaVarde = (rows) => { for (let i = rows.length - 1; i >= 0; i--) if (rows[i][y] != null && !Number.isNaN(+rows[i][y])) return rows[i]; return rows[rows.length - 1]; };
  const serieData = (values) => [...values]
    .filter(d => d[x] >= currentStartYear && d[x] <= currentEndYear)
    .sort((a, b) => a[x] - b[x]);

  // ── Omskalning av y efter synliga serier ──
  function rescaleYAxis(force = false) {
    if (!rescaleY && !force) return;
    const hiddenSet = new Set(filterState ? filterState.getHidden() : []);
    const hl = filterState ? filterState.getHighlight() : null;
    let visible;
    if (force || !hl || hl.length === 0) {
      visible = data.filter(d => !hiddenSet.has(d[color]) && d[x] >= currentStartYear && d[x] <= currentEndYear);
    } else {
      const hlSet = new Set(hl);
      visible = data.filter(d => hlSet.has(d[color]) && !hiddenSet.has(d[color]) && d[x] >= currentStartYear && d[x] <= currentEndYear);
    }
    if (visible.length === 0) return;
    yNice = computeYNice(visible);
    yScale.domain([yNice.min, yNice.max]);
    renderYAxis(true);
    renderHline();
  }

  // ── Linjer och direktetiketter ──
  function renderLines() {
    linesGroup.selectAll("*").remove();
    areaGroup.selectAll("*").remove();
    labelsGroup.selectAll("*").remove();
    const endpoints = [];
    const ytSerier = area ? [].concat(area.series || []) : [];

    // länssnittet som grå streckad referens (kommunvyn, mått där länet är ett snitt)
    const ref = refRader();
    if (ref.length) {
      for (const [key, values] of d3.group(ref, d => d[color])) {
        const rows = serieData(values);
        if (rows.length < 2) continue;
        linesGroup.append("path")
          .datum(rows)
          .attr("class", "line-ref").attr("data-key", key)
          .attr("fill", "none").attr("stroke", FARG.mjuk)
          .attr("stroke-width", 1.4).attr("stroke-dasharray", "5,4")
          .attr("d", line);
        const last = sistaVarde(rows);
        endpoints.push({ key, xPos: xScale(last[x]), yPos: yScale(last[y]), yVal: last[y], color: FARG.mjuk, rader: etikettRader(key).length });
      }
    }

    // bakgrundslinjer först
    for (const [key, values] of groups) {
      if (isHighlighted(key)) continue;
      if (filterState && filterState.isHidden(key)) continue;
      const rows = serieData(values);
      if (rows.length < 2) continue;
      linesGroup.append("path")
        .datum(rows)
        .attr("class", "line-bg").attr("data-key", key)
        .attr("fill", "none").attr("stroke", "#C1E8C4")   // övriga: Grön 3
        .attr("stroke-width", backgroundStrokeWidth)
        .attr("stroke-opacity", backgroundOpacity)
        .attr("d", line);
    }

    // markerade linjer ovanpå
    for (const [key, values] of groups) {
      if (!isHighlighted(key)) continue;
      if (filterState && filterState.isHidden(key)) continue;
      const rows = serieData(values);
      if (rows.length < 2) continue;
      const lineColor = colorScale(key);
      if (ytSerier.includes(key)) {
        // yta mellan serien och nollinjen (t.ex. flyttnetto)
        const y0 = yScale(Math.max(yNice.min, Math.min(yNice.max, 0)));
        areaGroup.append("path").datum(rows)
          .attr("fill", area.color || lineColor).attr("fill-opacity", area.opacity ?? 0.14).attr("stroke", "none")
          .attr("d", d3.area().defined(d => d[y] != null && !Number.isNaN(+d[y]))
            .x(d => xScale(d[x])).y0(y0).y1(d => yScale(d[y])).curve(curve));
      }
      // Vit kontur under linjen (OWID: 0,5 px på var sida), så att linjer som korsar varandra hålls isär
      linesGroup.append("path")
        .datum(rows)
        .attr("class", "line-kontur").attr("data-key", key)
        .attr("fill", "none").attr("stroke", "#ffffff")
        .attr("stroke-width", LINJE.bredd + 1.5).attr("stroke-linejoin", "round").attr("stroke-linecap", "round")
        .attr("d", line);
      linesGroup.append("path")
        .datum(rows)
        .attr("class", "line-highlight").attr("data-key", key)
        .attr("fill", "none").attr("stroke", lineColor)
        .attr("stroke-width", LINJE.bredd).attr("stroke-linejoin", "round").attr("stroke-linecap", "round")
        .attr("d", line);
      const last = sistaVarde(rows);
      const giltiga = rows.filter(d => d[y] != null && !Number.isNaN(+d[y]));
      if (points === true || (points === "auto" && giltiga.length <= 40)) {
        giltiga.filter(d => d !== last).forEach(d => linesGroup.append("circle")
          .attr("class", "line-point").attr("data-key", key)
          .attr("cx", xScale(d[x])).attr("cy", yScale(d[y])).attr("r", LINJE.punkt)
          .attr("fill", lineColor).attr("stroke", "#fff").attr("stroke-width", 0.75));
      }
      linesGroup.append("circle")
        .attr("class", "endpoint").attr("data-key", key)
        .attr("cx", xScale(last[x])).attr("cy", yScale(last[y]))
        .attr("r", LINJE.slut).attr("fill", lineColor).attr("stroke", "#fff").attr("stroke-width", 1.5);
      endpoints.push({ key, xPos: xScale(last[x]), yPos: yScale(last[y]), yVal: last[y], color: lineColor, rader: etikettRader(key).length });
    }

    // direktetiketter med kopplingslinjer (bara när serierna har namn).
    // Etikettkolumnen följer det högraste linjeslutet (under uppspelning
    // vandrar den med), så kopplingslinjerna aldrig blir långa streck.
    if (endpoints.length > 0 && color && labels !== "end") {
      // Teckenförklaring inne i ytan: en rad per markerad serie, i markeringsordning
      const hl = filterState ? (filterState.getHighlight() || []) : [];
      const ordning = [...endpoints].sort((a, b) => {
        const ia = hl.indexOf(a.key), ib = hl.indexOf(b.key);
        return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
      });
      const radH = 18, pad = 8, linjeW = 18;
      const textW = Math.max(...ordning.map(e => String(e.key).length)) * 6.6;
      const boxW = pad * 2 + linjeW + 8 + textW, boxH = pad * 2 + ordning.length * radH - 4;
      const bx = labels === "legend-tl" ? axisLeft + 10 : plotRight - boxW - 4;
      const by = labels === "legend-tl" ? marginTop + 8 : height - marginBottom - boxH - 8;
      const lg = labelsGroup.append("g").attr("class", "line-legend").attr("transform", `translate(${bx},${by})`);
      lg.append("rect").attr("width", boxW).attr("height", boxH).attr("rx", 6)
        .attr("fill", "#ffffff").attr("fill-opacity", 0.9).attr("stroke", "#d6d6d6");
      ordning.forEach((e, i) => {
        const yy = pad + i * radH + 6;
        lg.append("line").attr("x1", pad).attr("x2", pad + linjeW).attr("y1", yy).attr("y2", yy)
          .attr("stroke", e.color).attr("stroke-width", LINJE.bredd + 0.5).attr("stroke-linecap", "round");
        lg.append("text").attr("x", pad + linjeW + 8).attr("y", yy).attr("dy", "0.35em")
          .attr("font-family", TYP.ui).attr("font-size", STORLEK.etikett).attr("font-weight", 500)
          .attr("fill", FARG.text).text(e.key);
      });
    } else if (endpoints.length > 0 && color) {
      const minSpacing = 16;
      const placed = placeLabels(endpoints, minSpacing, marginTop + 6, height - marginBottom - 6);
      const endX = Math.min(plotRight, Math.max(...endpoints.map(e => e.xPos)));
      const connStart = endX + 6;
      const labelX = endX + 14;
      for (const lp of placed) {
        const fromX = lp.xPos + 6;
        const bend = Math.abs(lp.labelY - lp.yPos) > 2;
        labelsGroup.append("path")
          .attr("d", bend
            ? `M${fromX},${lp.yPos} H${connStart} L${connStart + 4},${lp.labelY} H${labelX - 3}`
            : `M${fromX},${lp.yPos} H${labelX - 3}`)
          .attr("fill", "none").attr("stroke", lp.color)
          .attr("stroke-width", 0.75);
        const rader = etikettRader(lp.key);
        const t = labelsGroup.append("text")
          .attr("x", labelX).attr("y", lp.labelY - (rader.length - 1) * 7).attr("dy", "0.35em")
          .attr("font-family", TYP.ui).attr("font-size", STORLEK.etikett)
          .attr("font-weight", 400).attr("fill", lp.color);
        rader.forEach((r, i) => t.append("tspan").attr("x", labelX).attr("dy", i ? "1.15em" : "0.35em").text(r));
        if (false && lp.yVal != null) t.append("tspan").attr("dx", 6).attr("font-weight", 400).attr("fill-opacity", 0.9)
          .style("font-variant-numeric", "tabular-nums").text(formatY(lp.yVal));
        t.attr("dy", null);
      }
    }

    if (selectorCtrl) selectorCtrl.update();
    satsNamnIUndertitel();
    placeraRuta();
  }

  // Rutan med nyckeltal placeras så långt till höger i diagramytan som möjligt, i det fria fältet
  // ovanför eller under linjerna och med största möjliga avstånd till dem; den täcker aldrig en
  // linje (2026-12-01). Läget räknas om när måttet byts och när figuren ändrar storlek.
  function placeraRuta() {
    if (!rutaEl) return;
    const el = rutaEl.node(), svgEl = svg.node();
    if (getComputedStyle(el).position === "static") { el.style.visibility = ""; return; }
    const bRect = ram.body.node().getBoundingClientRect(), sRect = svgEl.getBoundingClientRect();
    if (!sRect.width) return;
    const k = sRect.width / autoWidth;                          // skärmpixlar per svg-enhet
    const bw = el.offsetWidth / k, bh = el.offsetHeight / k;
    const top = marginTop + 6, bot = height - marginBottom - 6;
    // De synliga linjerna som punktföljder i svg-enheter
    const serier = [];
    for (const [key, values] of groups) {
      if (filterState && filterState.isHidden(key)) continue;
      const rows = serieData(values);
      if (rows.length > 1) serier.push(rows.map(d => [xScale(d[x]), yScale(d[y])]));
    }
    // Linjernas lägsta och högsta y inom ett x-intervall (rak interpolation mellan punkterna)
    const spann = (xa, xb) => {
      let lo = Infinity, hi = -Infinity;
      const ta = (y) => { lo = Math.min(lo, y); hi = Math.max(hi, y); };
      serier.forEach(p => p.forEach(([px, py], i) => {
        if (px >= xa && px <= xb) ta(py);
        const q = p[i + 1];
        if (!q) return;
        [xa, xb].forEach(xx => { if (xx >= px && xx <= q[0] && q[0] > px) ta(py + (q[1] - py) * (xx - px) / (q[0] - px)); });
      }));
      return [lo, hi];
    };
    const luft = 14;
    let bast = null;
    for (let x1 = plotRight - 10; x1 - bw >= axisLeft + 10; x1 -= 12) {
      const [lo, hi] = spann(x1 - bw - luft, x1 + luft);
      // fältet ovanför linjerna och fältet under dem; rutan mitt i det större fria fältet
      const falt = [[top, lo - luft], [hi + luft, bot]].filter(([a, b]) => b - a >= bh);
      if (falt.length) {
        const [a, b] = falt.sort((u, v) => (v[1] - v[0]) - (u[1] - u[0]))[0];
        bast = { x: x1 - bw, y: a + (b - a - bh) / 2 };
        break;
      }
    }
    if (!bast) { el.style.visibility = "hidden"; return; }      // inget fritt fält: hellre ingen ruta
    el.style.visibility = "";
    el.style.left = `${sRect.left - bRect.left + bast.x * k}px`;
    el.style.top = `${sRect.top - bRect.top + bast.y * k}px`;
  }
  if (rutaEl && "ResizeObserver" in window) new ResizeObserver(() => placeraRuta()).observe(ram.body.node());

  // De markerade seriernas namn färgas i undertiteln när de står där ("Halland och
  // riket"), i samma färg som linjen. Etiketterna vid linjeslutet står kvar (2026-11-19).
  let nyckelSignatur = null;
  function satsNamnIUndertitel() {
    if (!color || !legendInSubtitle) return;
    const synliga = allKeys.filter(k => isHighlighted(k));
    const poster = synliga.length && synliga.length <= maxHighlights
      ? synliga.map(k => ({ namn: String(k), farg: colorScale(k), form: "linje", valfri: true })) : [];
    // De nedtonade linjerna i bakgrunden: "övriga län" (eller kommuner) i samma grå
    if (poster.length && synliga.length < allKeys.length) {
      poster.push({ namn: "Övriga län", termer: ["övriga län", "övriga kommuner", "övriga regioner"], farg: mutedColor, form: "linje", valfri: true });
    }
    const sig = poster.map(p => p.namn + p.farg).join("|");
    if (sig === nyckelSignatur) return;
    nyckelSignatur = sig;
    ram.setNycklar(medNycklar(poster, subtitleKeys));
  }

  function updateChart() {
    rescaleYAxis();
    renderLines();
  }

  function updateRange() {
    xScale.domain(xDomain());
    renderXAxis(true);
    renderVline();
    renderLines();
  }

  // ── Byte av mått ──
  function switchMeasure(idx) {
    if (!measures || idx === currentMeasureIdx || idx < 0 || idx >= measures.length) return;
    currentMeasureIdx = idx;
    const m = measures[idx];
    rawData = m.data;
    // nivån följer måttets standard tills läsaren själv har valt nivå
    if (nivaCtrl) niva = nivaCtrl.folj(mattNyckel(idx));
    data = nivaFilter(rawData);
    applyMeasure(m);
    ram.setSubtitle(measureSubtitle(m));
    if (rutaEl) rutaEl.html(rutaHtml(idx) || "");     // läget räknas om i renderLines (placeraRuta)

    groups = color ? d3.group(data, d => d[color]) : new Map([["_all", data]]);
    allKeys = color ? [...d3.group(rawData, d => d[color]).keys()] : [...groups.keys()];

    allXValues = [...new Set(rawData.map(d => d[x]))].sort((a, b) => a - b);
    currentStartYear = Math.max(currentStartYear, allXValues[0]);
    currentEndYear = Math.min(currentEndYear, allXValues[allXValues.length - 1]);
    omskala();
  }

  // ── Byte av nivå (länet/kommunerna) ──
  function switchNiva(n) {
    niva = n;
    data = nivaFilter(rawData);
    groups = color ? d3.group(data, d => d[color]) : new Map([["_all", data]]);
    ram.setSubtitle(measureSubtitle(measures ? measures[currentMeasureIdx] : null));
    omskala();
  }

  // Ny skala och ny rendering efter byte av mått eller nivå
  function omskala() {
    yNice = computeYNice(data);
    yScale.domain([yNice.min, yNice.max]);
    axisLeft = marginLeft + tickWidth();
    xScale.range([axisLeft, plotRight]).domain(xDomain());
    if (yt) yt.set(yLabel || "", currentMeasureIdx);
    renderYAxis(false);
    renderXAxis(false);
    updateRange();
    // overlay följer den nya plotytan
    svg.select(".overlay").attr("x", axisLeft).attr("width", plotRight - axisLeft);
    crosshair.style("opacity", 0);
    renderHline();
    renderVline();
    updateChart();
  }

  // ── Nivåväljare (nedre raden, först): Kommunerna / Halland / Alla ──
  let nivaCtrl = null;
  if (nivaCfg) {
    nivaCtrl = nivaValjare(ram.controlsLeft, nivaCfg, { body: ram.body, start: niva, onSelect: (n) => switchNiva(n) });
  }

  // ── Regionväljare (nedre raden, vänster) ──
  let selectorCtrl = null;
  if (interactive && color && filterState) {
    selectorCtrl = createSelectorPanel(ram.controlsLeft, {
      filterState,
      allItems: allKeys,
      colorScale,
      triggerText: "Jämför regioner",
      onUpdate: () => { rescaleYAxis(true); updateChart(); },
      onItemHover: (item) => {
        const hoverColor = isHighlighted(item) ? colorScale(item) : "#555";
        linesGroup.selectAll("path:not(.line-ref):not(.line-kontur)").each(function () {
          const el = d3.select(this);
          if (el.attr("data-key") === item) el.attr("stroke-width", 2.5).attr("stroke-opacity", 1).attr("stroke", hoverColor);
          else el.attr("stroke-opacity", 0.12);
        });
        linesGroup.selectAll("circle").each(function () {
          const el = d3.select(this);
          el.attr("fill-opacity", el.attr("data-key") === item ? 1 : 0.12);
        });
        if (!isHighlighted(item)) {
          const rows = serieData(groups.get(item) || []);
          if (rows.length) {
            const last = sistaVarde(rows);
            labelsGroup.selectAll(".hover-label").remove();
            labelsGroup.append("circle").attr("class", "hover-label")
              .attr("cx", xScale(last[x])).attr("cy", yScale(last[y])).attr("r", 4).attr("fill", hoverColor);
            labelsGroup.append("text").attr("class", "hover-label")
              .attr("x", xScale(last[x]) + 8).attr("y", yScale(last[y])).attr("dy", "0.35em")
              .attr("font-family", TYP.ui).attr("font-size", 11).attr("font-weight", 600)
              .attr("fill", hoverColor).text(item);
          }
        }
      },
      onItemLeave: () => {
        linesGroup.selectAll("path:not(.line-ref):not(.line-kontur)").each(function () {
          const el = d3.select(this);
          const key = el.attr("data-key");
          if (el.classed("line-highlight")) el.attr("stroke-width", LINJE.bredd).attr("stroke-opacity", 1).attr("stroke", colorScale(key));
          else el.attr("stroke-width", backgroundStrokeWidth).attr("stroke-opacity", backgroundOpacity).attr("stroke", "#C1E8C4");
        });
        linesGroup.selectAll("circle").attr("fill-opacity", 1);
        labelsGroup.selectAll(".hover-label").remove();
      }
    });
  }

  // ── Första rendering ──
  renderYAxis(false);
  renderXAxis(false);
  renderHline();
  renderVline();
  renderLines();

  // ── Crosshair och tooltip ──
  const crosshair = svg.append("line")
    .attr("class", "crosshair")
    .attr("y1", marginTop).attr("y2", height - marginBottom)
    .attr("stroke", "#83888a").attr("stroke-width", 1).attr("stroke-dasharray", "3,3")
    .style("opacity", 0).style("pointer-events", "none");
  const highlights = svg.append("g").attr("class", "highlights");
  let lastFocusedKey = null;

  const resetLineStyle = () => {
    linesGroup.selectAll("path:not(.line-ref):not(.line-kontur)").each(function () {
      const el = d3.select(this);
      const key = el.attr("data-key");
      if (el.classed("line-highlight")) el.attr("stroke-width", LINJE.bredd).attr("stroke-opacity", 1).attr("stroke", colorScale(key));
      else el.attr("stroke-width", backgroundStrokeWidth).attr("stroke-opacity", backgroundOpacity).attr("stroke", "#C1E8C4");
    });
  };

  svg.append("rect")
    .attr("class", "overlay")
    .attr("x", axisLeft).attr("y", marginTop - 16)
    .attr("width", plotRight - axisLeft).attr("height", height - marginTop - marginBottom + 32)
    .attr("fill", "transparent")
    .on("mouseenter", () => { crosshair.style("opacity", 1); })
    .on("mouseleave", () => {
      crosshair.style("opacity", 0);
      highlights.selectAll("*").remove();
      tooltip.dolj();
      lastFocusedKey = null;
      resetLineStyle();
    })
    .on("click", () => {
      if (lastFocusedKey && filterState) { filterState.toggle(lastFocusedKey); updateChart(); }
    })
    .on("mousemove", function (event) {
      const [mx, my] = d3.pointer(event);
      const xValue = xScale.invert(mx);
      const xs = allXValues.filter(v => v >= currentStartYear && v <= currentEndYear);
      if (!xs.length) return;
      const closestX = xs.reduce((p, c) => Math.abs(c - xValue) < Math.abs(p - xValue) ? c : p);
      const xPos = xScale(closestX);
      crosshair.attr("x1", xPos).attr("x2", xPos);

      const allValues = [];
      for (const [key, rows] of groups) {
        if (filterState && filterState.isHidden(key)) continue;
        const p = rows.find(d => d[x] === closestX);
        if (p && p[y] != null) allValues.push({
          key: key === "_all" ? "" : key, value: p[y], yPos: yScale(p[y]),
          color: colorScale(key), highlighted: isHighlighted(key)
        });
      }

      let focusedKey = null, focusedIsGray = false, minDist = Infinity;
      for (const v of allValues) {
        const dist = Math.abs(v.yPos - my);
        if (dist < minDist && dist < 20) { minDist = dist; focusedKey = v.key; focusedIsGray = !v.highlighted; }
      }
      lastFocusedKey = focusedKey;
      d3.select(this).style("cursor", focusedKey && filterState ? "pointer" : "default");

      // linjestil vid fokus
      linesGroup.selectAll("path:not(.line-ref):not(.line-kontur)").each(function () {
        const el = d3.select(this);
        const key = el.attr("data-key");
        if (!focusedKey) {
          if (el.classed("line-highlight")) el.attr("stroke-width", LINJE.bredd).attr("stroke-opacity", 1).attr("stroke", colorScale(key));
          else el.attr("stroke-width", backgroundStrokeWidth).attr("stroke-opacity", backgroundOpacity).attr("stroke", "#C1E8C4");
        } else if (key === focusedKey) {
          el.attr("stroke-width", 2.5).attr("stroke-opacity", 1).attr("stroke", focusedIsGray ? "#555" : colorScale(key));
        } else if (isHighlighted(key)) {
          el.attr("stroke-width", 1.25).attr("stroke-opacity", 0.5);
        } else {
          el.attr("stroke-width", 1).attr("stroke-opacity", 0.12);
        }
      });

      const values = allValues.filter(v => v.highlighted).sort((a, b) => b.value - a.value);
      const rader = values.map(v => ({
        namn: v.key || (yLabel || ""), varde: formatY(v.value), farg: v.color,
        fokus: v.key === focusedKey && !focusedIsGray
      }));
      // Kommunvyn: länets värde finns kvar i tooltipen (summa eller snitt)
      if (nivaCfg && niva === "kommuner") {
        for (const [key, rows] of d3.group(rawData.filter(d => nivaCfg.arLan(d[color])), d => d[color])) {
          const p = rows.find(d => d[x] === closestX);
          if (p && p[y] != null && !Number.isNaN(+p[y])) rader.push({ namn: key, varde: formatY(p[y]), farg: /^Riket/.test(key) ? "#004990" : "#000000", dampad: true });
        }
      }
      let extra = null;
      if (focusedIsGray && focusedKey) {
        const g = allValues.find(v => v.key === focusedKey);
        if (g) rader.push({ namn: g.key, varde: formatY(g.value), farg: "#555", dampad: true });
        extra = "Klicka för att markera";
      }
      tooltip.visa(tooltipHtml(formatTip ? formatTip(closestX) : (xCategories ? formatX(closestX) : closestX), rader, { extra }), {
        x: (() => {
          const s = svg.node().getBoundingClientRect(), b = ram.body.node().getBoundingClientRect();
          return s.left - b.left + xPos * (s.width / autoWidth);
        })(),
        y: (() => {
          const s = svg.node().getBoundingClientRect(), b = ram.body.node().getBoundingClientRect();
          return s.top - b.top + my * (s.height / height);
        })()
      });

      // markörer vid crosshair
      highlights.selectAll("*").remove();
      if (focusedIsGray && focusedKey) {
        const g = allValues.find(v => v.key === focusedKey);
        if (g) {
          highlights.append("circle").attr("cx", xPos).attr("cy", g.yPos).attr("r", 4).attr("fill", "#555").style("pointer-events", "none");
          const rows = serieData(groups.get(focusedKey) || []);
          if (rows.length) {
            const last = sistaVarde(rows);
            highlights.append("circle").attr("cx", xScale(last[x])).attr("cy", yScale(last[y])).attr("r", 4).attr("fill", "#555").style("pointer-events", "none");
            highlights.append("text").attr("x", xScale(last[x]) + 8).attr("y", yScale(last[y])).attr("dy", "0.35em")
              .attr("font-family", TYP.ui).attr("font-size", 11).attr("font-weight", 600).attr("fill", "#555")
              .text(focusedKey).style("pointer-events", "none");
          }
        }
      }
      for (const v of values) {
        const isFocused = v.key === focusedKey && !focusedIsGray;
        highlights.append("circle")
          .attr("cx", xPos).attr("cy", v.yPos).attr("r", isFocused ? 5 : 3.5)
          .attr("fill", v.color).attr("stroke", "#fff").attr("stroke-width", 1.5)
          .style("pointer-events", "none");
      }
    });

  addExportButton(container, svg.node(), { title, subtitle, caption, width: autoWidth, height, altText, info, logo });

  return container.node();
}
