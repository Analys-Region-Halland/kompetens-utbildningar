// =============================================================================
// HANTEL — förändring mellan två tidpunkter per rad (dumbbell). Ny 2026-11-16,
// motsvarar figur 4.4 i den publicerade rapporten Kompetens i Halland
// (sysselsättningsgrad 2020 och 2023 per utbildningsnivå och födelseregion).
//
// Varje rad har en ofylld punkt för startvärdet och en fylld för slutvärdet,
// sammanbundna med ett band. Raderna kan delas in i sektioner (group) så att
// alla jämförelser syns utan klick. Minskning får egen färg.
//
// Datan är lång (en rad per tidpunkt); modulen parar ihop start och slut:
//
//   hantel(data, {
//     label: "fodelseregion",          // radens etikett
//     group: "utbildningsniva",        // sektioner (valfritt)
//     groupOrder: [...], rowOrder: [...],
//     value: "värde", time: "år",
//     from: 2020, to: 2025,            // de två tidpunkterna
//     colors: ["#1A7BB0"], colorNeg: "#A51300",
//     formatValue, diffUnit: "procentenheter",
//     xLabel, title, subtitle, caption, logo
//   })
//
// Tillägg 2026-11-17 (slutgenomgången av kapitel 01):
//     labelAlign: "left"     // radetiketterna vänsterställs under sektionsrubriken i stället
//                            // för att högerställas mot plotytan. Standard "right" (som tidigare).
//     labelPosition: "auto"  // "side" = etikettkolumn till vänster, "above" = etiketten på egen
//                            // rad ovanför hanteln. "auto" väljer "above" på smala skärmar när
//                            // etiketterna inte ryms i kolumnen.
//     negLabel               // förklaringens text för slutvärden som är lägre än startvärdet
//                            // (standard "<to>, lägre än <from>")
//     valueMax               // tak för värdeaxeln när den rundas uppåt, t.ex. 100 för procentandelar
//   Långa etiketter radbryts alltid (brytEtikett) och sticker aldrig ut ur grafytan.
//
// Tillägg 2026-11-18:
//     bold: ["Halland"]      // rader som lyfts fram: fet etikett och ett svagt band bakom raden
//                            // (samma som bold och bandBold i stapladeStaplar)
//
// Tillägg 2026-11-19: namnen på start- och slutvärdet färgas i undertiteln när de står där,
// och legenden tas då bort (grafRam.js, legendChips). subtitleKeys: { Riket: "rikets" }
// lägger till ord att leta efter; legendInSubtitle: false behåller legenden.
// =============================================================================

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import { addExportButton } from "../lib/exportSvg.js";
import {
  skapaRam, TYP, FARG, STORLEK, SERIEFARGER, matText, tooltipHtml, axelFmt, autoFmt, ritbredd, arSmal, brytEtikett, legendChips
} from "../lib/grafRam.js";

export function hantel(data, {
  label = "namn",
  group = null,
  groupOrder = null,
  rowOrder = null,
  value = "värde",
  time = "år",
  from = null,
  to = null,
  colors = SERIEFARGER,
  colorNeg = "#A51300",
  startColor = "#8a8f8d",
  formatValue = null,
  diffUnit = null,
  xLabel = null,
  domain = "auto",
  title = null,
  subtitle = null,
  caption = null,
  width = null,
  rowHeight = 40,
  labelAlign = "right",
  labelPosition = "auto",
  negLabel = null,
  valueMax = null,
  bold = null,
  subtitleKeys = null,
  legendInSubtitle = true,
  logo = null,
  altText = null,
  info = null
} = {}) {
  const tider = [...new Set(data.map((d) => d[time]))].sort((a, b) => a - b);
  const t0 = from ?? tider[0], t1 = to ?? tider[tider.length - 1];
  const fmt = formatValue || autoFmt(data.map((d) => d[value]));
  const farg = Array.isArray(colors) ? colors[0] : colors;
  const W = width || ritbredd(780);
  const smal = arSmal(W);

  // ── Para ihop start och slut per rad ──
  const nyckel = (d) => `${group ? d[group] : ""}|${d[label]}`;
  const par = new Map();
  data.forEach((d) => {
    if (d[time] !== t0 && d[time] !== t1) return;
    if (d[value] == null || Number.isNaN(+d[value])) return;
    const k = nyckel(d);
    if (!par.has(k)) par.set(k, { namn: d[label], grupp: group ? d[group] : null });
    par.get(k)[d[time] === t0 ? "start" : "slut"] = +d[value];
  });
  const rader = [...par.values()].filter((r) => r.start != null && r.slut != null);
  const ordnaRader = (rs) => rowOrder ? [...rs].sort((a, b) => rowOrder.indexOf(a.namn) - rowOrder.indexOf(b.namn)) : rs;
  const grupper = group
    ? (groupOrder || [...new Set(rader.map((r) => r.grupp))]).map((g) => ({ namn: g, rader: ordnaRader(rader.filter((r) => r.grupp === g)) })).filter((g) => g.rader.length)
    : [{ namn: null, rader: ordnaRader(rader) }];

  // ── Ram och legend ──
  // Ring = startvärdet, punkt = slutvärdet. Står båda namnen i undertiteln färgas de
  // där och legenden behåller bara förklaringen av slutvärden som är lägre (grafRam.js).
  const ram = skapaRam({ title, subtitle, caption });
  const avlasning = ram.avlasning();
  const legend = legendChips(ram, { keys: subtitleKeys, aktiv: legendInSubtitle });
  // Har ökningar och minskningar samma färg (colorNeg lika med seriefärgen) räcker en förklaring
  const sammaFarg = colorNeg === farg;
  const harUpp = sammaFarg || rader.some((r) => r.slut >= r.start);
  legend.satt(
    [{ namn: String(t0), farg: startColor, form: "ring" },
     { namn: String(t1), farg: harUpp ? farg : colorNeg, form: "punkt", valfri: !harUpp,
       etikett: harUpp ? null : (negLabel || `${t1}, lägre än ${t0}`) }],
    !sammaFarg && harUpp && rader.some((r) => r.slut < r.start)
      ? [{ namn: negLabel || `${t1}, lägre än ${t0}`, farg: colorNeg, form: "punkt" }] : []
  );

  // ── Layout ──
  // Etiketterna står i en kolumn till vänster (höger- eller vänsterställda) och radbryts
  // när de inte ryms. På smala skärmar står de i stället på en egen rad ovanför hanteln.
  const ETIK = { size: 13, weight: 500 }, ETIK_H = 15;
  const vansterstalld = labelAlign === "left";
  const langst = Math.max(60, ...rader.map((r) => matText(String(r.namn), ETIK)));
  const tak = W * (smal || vansterstalld ? 0.4 : 0.3);
  const ovan = labelPosition === "above" || (labelPosition === "auto" && smal && langst > tak);
  const etikettW = ovan ? 0 : Math.min(tak, langst);
  const left = ovan ? 6 : 18 + etikettW + 16;
  const vardeW = Math.max(...rader.flatMap((r) => [matText(fmt(r.start), { size: 11.5 }), matText(fmt(r.slut), { size: 12, weight: 700 })])) + 14;
  const plotL = left + vardeW, plotR = W - 18 - vardeW;
  const alla = rader.flatMap((r) => [r.start, r.slut]);
  const xs = d3.scaleLinear().range([plotL, plotR]);
  if (Array.isArray(domain)) xs.domain(domain);
  else { const [a, b] = d3.extent(alla); const pad = Math.max((b - a) * 0.06, 0.5); xs.domain([a - pad, b + pad]).nice(6); }
  // valueMax: axeln går aldrig över ett tak som måttet inte kan passera (100 procent)
  if (valueMax != null && xs.domain()[1] > valueMax) xs.domain([xs.domain()[0], valueMax]);
  const ticks = xs.ticks(smal ? 4 : 6);

  const top = xLabel ? 34 : 12, rubrikH = 30, gruppGap = 14;
  let yy = top;
  const layout = [], paneler = [];
  grupper.forEach((g, gi) => {
    const start = yy;
    if (g.namn != null) yy += rubrikH;
    g.rader.forEach((r, ri) => {
      const etikett = brytEtikett(r.namn, ovan ? W - 40 : etikettW, ETIK, 2);
      // Radhöjd: etikettraden ovanför läggs till, och tvåradiga etiketter i kolumnen får mer luft
      const h = ovan ? rowHeight - 6 + etikett.length * ETIK_H : (etikett.length > 1 ? Math.max(rowHeight, 46) : rowHeight);
      // dy: hantelns mittlinje i förhållande till radens mitt (nedflyttad när etiketten står ovanför)
      layout.push({ ...r, y: yy + h / 2, h, etikett, dy: ovan ? (etikett.length * ETIK_H) / 2 - 1 : 0, forst: ri === 0 });
      yy += h;
    });
    if (g.namn != null) { yy += 6; paneler.push({ namn: g.namn, y0: start, y1: yy }); yy += gi < grupper.length - 1 ? gruppGap : 0; }
  });
  const botten = yy, H = botten + 34;
  const svg = ram.svg(W, H);

  // ── Sektioner, grid och axel ──
  paneler.forEach((p) => {
    svg.append("rect").attr("x", 8).attr("width", W - 16).attr("y", p.y0).attr("height", p.y1 - p.y0).attr("rx", 9).attr("fill", "#f6f7f3");
    svg.append("text").attr("x", 20).attr("y", p.y0 + 20).attr("font-family", TYP.ui).attr("font-size", 11).attr("font-weight", 600)
      .attr("letter-spacing", "0.09em").attr("fill", farg).text(String(p.namn).toUpperCase());
  });
  ticks.forEach((tv) => {
    const px = xs(tv);
    svg.append("line").attr("x1", px).attr("x2", px).attr("y1", top - 4).attr("y2", botten)
      .attr("stroke", FARG.grid).attr("stroke-width", 0.8).attr("stroke-dasharray", "4,4");
    svg.append("text").attr("x", px).attr("y", botten + 18).attr("text-anchor", "middle")
      .attr("font-family", TYP.ui).attr("font-size", STORLEK.tick).attr("fill", FARG.text)
      .style("font-variant-numeric", "tabular-nums").text(axelFmt(fmt)(tv));
  });
  // Axeltiteln börjar vid plotytan, men flyttas åt vänster om den annars skulle kapas i högerkanten
  if (xLabel) svg.append("text").attr("x", Math.max(12, Math.min(plotL, W - 12 - matText(xLabel, { size: STORLEK.yTitel, weight: 500 }))))
    .attr("y", top - 14).attr("font-family", TYP.ui)
    .attr("font-size", STORLEK.yTitel).attr("font-weight", 500).attr("fill", FARG.text).text(xLabel);

  // ── Rader ──
  const fetaRader = new Set([].concat(bold || []).map(String));
  const tecken = (v) => (v > 0 ? "+" : v < 0 ? "−" : "±");
  layout.forEach((r) => {
    const g = svg.append("g").attr("transform", `translate(0,${r.y})`);
    const upp = r.slut >= r.start, c = upp ? farg : colorNeg;
    const x0 = xs(r.start), x1 = xs(r.slut);
    const linjeV = ovan || vansterstalld ? 18 : left - 6;
    const fet = fetaRader.has(String(r.namn));
    if (fet) g.append("rect").attr("x", 8).attr("width", W - 16).attr("y", -r.h / 2 + 1).attr("height", r.h - 2).attr("rx", 6).attr("fill", "#eef1ec");
    if (!r.forst) g.append("line").attr("x1", linjeV).attr("x2", W - 14).attr("y1", -r.h / 2).attr("y2", -r.h / 2).attr("stroke", "#eceeeb");
    // Etiketten: en eller två rader, i kolumnen (centrerad i höjdled) eller på egen rad överst
    const etikettX = ovan || vansterstalld ? 20 : left - 16;
    const forstaY = ovan ? -r.h / 2 + 15 : -((r.etikett.length - 1) * ETIK_H) / 2 + 4.5;
    r.etikett.forEach((t, j) => g.append("text").attr("x", etikettX).attr("y", forstaY + j * ETIK_H)
      .attr("text-anchor", ovan || vansterstalld ? "start" : "end")
      .attr("font-family", TYP.ui).attr("font-size", 13).attr("font-weight", fet ? 700 : 500).attr("fill", FARG.ink).text(t));
    const m = g.append("g").attr("transform", `translate(0,${r.dy})`);   // hanteln och dess värden
    // Bandet ska synas som hantelns skaft även när punkterna ligger nära varandra: tydligare
    // band och något mindre punkter (samma mått som i förklaringen) sedan 2026-11-18
    m.append("line").attr("x1", x0).attr("x2", x1).attr("stroke", c).attr("stroke-opacity", 0.5).attr("stroke-width", 5).attr("stroke-linecap", "round");
    m.append("circle").attr("cx", x0).attr("r", 4.6).attr("fill", "#fff").attr("stroke", startColor).attr("stroke-width", 2);
    const slutPunkt = m.append("circle").attr("cx", x1).attr("r", 5.8).attr("fill", c).attr("stroke", "#fff").attr("stroke-width", 1.4);
    // Värdena står utanför hanteln: start på startsidan, slut på slutsidan
    m.append("text").attr("x", x0 + (upp ? -11 : 11)).attr("dy", "0.35em").attr("text-anchor", upp ? "end" : "start")
      .attr("font-family", TYP.ui).attr("font-size", 11.5).attr("fill", FARG.mjuk).style("font-variant-numeric", "tabular-nums").text(fmt(r.start));
    m.append("text").attr("x", x1 + (upp ? 12 : -12)).attr("dy", "0.35em").attr("text-anchor", upp ? "start" : "end")
      .attr("font-family", TYP.ui).attr("font-size", 12).attr("font-weight", 700).attr("fill", c).style("font-variant-numeric", "tabular-nums").text(fmt(r.slut));
    g.append("rect").attr("x", 0).attr("width", W).attr("y", -r.h / 2).attr("height", r.h).attr("fill", "transparent")
      .on("mouseenter", () => {
        slutPunkt.attr("r", 7.6);
        const diff = r.slut - r.start;
        avlasning.visa(tooltipHtml(`${r.grupp ? r.grupp + ", " : ""}${String(r.namn).toLowerCase()}`, [
          { namn: String(t0), varde: fmt(r.start), farg: startColor },
          { namn: String(t1), varde: fmt(r.slut), farg: c }
        ], { extra: `Förändring: ${tecken(diff)}${fmt(Math.abs(diff))}${diffUnit ? " " + diffUnit : ""}` }));
      })
      .on("mouseleave", () => { slutPunkt.attr("r", 5.8); avlasning.rensa(); });
  });

  if (altText) svg.attr("aria-label", altText);
  addExportButton(ram.container, svg.node(), { title, subtitle, caption, width: W, height: H, altText, info, logo });
  return ram.container.node();
}
