// =============================================================================
// LOLLIPOP I RADER — liggande lollipop för rangordnade värden. Ny 2026-11-16,
// byggd för graftyperna i den publicerade rapporten Kompetens i Halland:
//
//   • flera mått som FLIKAR ovanför grafen (Antal | Specialisering | Förändring),
//     med mjuk övergång när raderna byter värde och ordning
//   • negativa värden (förändring): stammen går från nollinjen, egen färg
//   • skuggat referensintervall (band), t.ex. könsbalans 40–60 procent
//   • sektioner (group), t.ex. yrkesgrupper efter utbildningskrav
//   • långa etiketter bryts på två rader i stället för att kapas
//
// Anropas via lollipop(data, { horizontal: true, … }) i lollipop.js.
//
//   lollipop(data, {
//     horizontal: true,
//     x: "kategori", y: "värde",
//     measures: [{ key, label, data?, y?, formatY?, subtitle?, vline?, band?, valueMax?, sort?, xLabel? }],
//     measureLabel: "Mått",          // liten etikett över flikarna (valfri)
//     group: "krav", groupOrder: [], // sektioner med rubrik
//     sort: "desc" | "asc" | false | [ordning],
//     highlight: ["Handel"],         // övriga rader tonas ned
//     vline: { value: 1, label: "Riket = 1" },
//     band: { from: 40, to: 60, label: "Könsbalans (40–60 %)" },
//     colors: ["#0C8C7E"], colorNeg: "#A51300",
//     formatY, valueMax, xLabel, title, subtitle, caption, logo
//   })
//
// Tillägg 2026-11-17 (översynen av matchningskapitlet), bakåtkompatibla:
//     zoom: true            // värdeaxeln börjar inte vid noll utan omsluter värdena.
//                           // Raderna ritas då som punkter utan stam (punktdiagram),
//                           // eftersom en stam från en avkortad axel skulle visa fel längd.
//                           // Kan också sättas per mått: measures: [{ …, zoom: true }]
//     mutedValueColor       // färg på värdena i de rader som inte är markerade (highlight);
//                           // standard ljusgrå, sätt mörkare när alla värden ska gå att läsa
//
// Tillägg 2026-11-18 (hantel i stället för ensamma punkter), bakåtkompatibla:
//     stem: "ref"           // varje rad ritas som en hantel mot referensvärdet (vline.value):
//                           // en ofylld ring vid referensen, ett band och radens fyllda punkt.
//                           // Samma form som hantel.js (ring = jämförelsevärdet, punkt = radens
//                           // värde). Kräver vline. Fungerar med och utan zoom; med zoom ersätter
//                           // hanteln de ensamma punkterna. Standard "zero" (stam från noll).
//                           // Kan också sättas per mått: measures: [{ …, stem: "ref" }]
//     vline.name            // referensens namn i förklaringen och avläsningen, t.ex. "Riket"
//     legendLabels          // { rows: "Kommunerna", muted: "Övriga län" }: förklaringens text för
//                           // radernas punkter (rows när inget är markerat, muted för de nedtonade)
//     diffUnit              // enhet för skillnaden mot referensen i avläsningen ("procentenheter")
//     refColor              // ringens färg (standard grå, samma som startpunkten i hantel.js)
//
// Tillägg 2026-11-19: referensens namn färgas i undertiteln (ring) när det står där, och
// legenden tas då bort (grafRam.js, legendChips). subtitleKeys: { Halland: "länet" } lägger
// till ord att leta efter; legendInSubtitle: false behåller legenden.
// =============================================================================

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import { addExportButton } from "../lib/exportSvg.js";
import {
  skapaRam, TYP, FARG, STORLEK, SERIEFARGER, matText, tooltipHtml, axelFmt, autoFmt, ritbredd, arSmal, flikrad, legendChips
} from "../lib/grafRam.js";

const ETIKETT = { size: 13, weight: 500 };
const kapa = (t, maxW, stil) => {
  if (matText(t, stil) <= maxW) return t;
  let s = t;
  while (s.length > 3 && matText(s + "…", stil) > maxW) s = s.slice(0, -1);
  return s.replace(/[\s,]+$/, "") + "…";
};
// Etiketten på en rad om den ryms, annars två rader med jämnast möjliga bredd
function etikettRader(text, maxW) {
  const t = String(text);
  if (matText(t, ETIKETT) <= maxW) return [t];
  const liten = { size: 12.5, weight: 500 };
  const ord = t.split(" ");
  let bast = null;
  for (let i = 1; i < ord.length; i++) {
    const a = ord.slice(0, i).join(" "), b = ord.slice(i).join(" ");
    const wa = matText(a, liten), wb = matText(b, liten);
    if (wa <= maxW && (!bast || Math.max(wa, wb) < bast.w)) bast = { a, b, w: Math.max(wa, wb) };
  }
  if (!bast) return [kapa(t, maxW, liten)];
  return [bast.a, kapa(bast.b, maxW, liten)];
}

export function lollipopRader(data, {
  x = "kategori",
  y = "värde",
  measures = null,
  measureLabel = null,
  group = null,
  groupOrder = null,
  sort = "desc",
  highlight = null,
  colors = SERIEFARGER,
  colorNeg = "#A51300",
  formatY = null,
  vline = null,
  band = null,
  valueMax = null,
  xLabel = null,
  title = null,
  subtitle = null,
  caption = null,
  width = null,
  rowHeight = null,
  logo = null,
  altText = null,
  info = null,
  zoom = false,
  mutedValueColor = "#b3b8b6",
  stem = "zero",
  legendLabels = null,
  diffUnit = null,
  refColor = "#8a8f8d",
  subtitleKeys = null,
  legendInSubtitle = true
} = {}) {
  const matt = (measures && measures.length) ? measures : [{ label: xLabel, data }];
  const W = width || ritbredd(780);
  const smal = arSmal(W);
  const farg = Array.isArray(colors) ? colors[0] : colors;
  const hl = highlight ? new Set([].concat(highlight)) : null;

  const undertitel = (m) => {
    const t = m.subtitle !== undefined ? m.subtitle : subtitle;
    return typeof t === "function" ? t({ matt: m.label }) : t;
  };
  const ram = skapaRam({ title, subtitle: undertitel(matt[0]), caption });
  const avlasning = ram.avlasning();
  if (matt.length > 1) {
    flikrad(ram, [{ label: measureLabel, options: matt.map((m) => m.label), activeIndex: 0, onSelect: (i) => rita(i, true) }]);
  }
  // Hantel mot referensvärdet (stem: "ref"): förklaring som i hantel.js, ring = referensen.
  // Står referensens namn i undertiteln färgas det där och legenden tas bort: raderna bär
  // sina egna etiketter, så punkterna behöver ingen förklaring (2026-11-19). De markerade
  // raderna färgas också om de nämns. subtitleKeys: { Halland: "länet", Kommunen: "kommuner" }.
  const vline0 = matt[0].vline !== undefined ? matt[0].vline : vline;
  if ((matt[0].stem !== undefined ? matt[0].stem : stem) === "ref" && vline0 && vline0.name) {
    const legend = legendChips(ram, { keys: subtitleKeys, aktiv: legendInSubtitle });
    const ll = legendLabels || {};
    const poster = [{ namn: vline0.name, farg: refColor, form: "ring" }];
    if (hl) {
      poster.push({ namn: [...hl].join(", "), termer: [...hl], farg, form: "punkt", valfri: true });
      if (ll.muted) poster.push({ namn: ll.muted, farg: FARG.dampad, form: "punkt", valfri: true });
    } else if (ll.rows) poster.push({ namn: ll.rows, termer: [], farg, form: "punkt", valfri: true });
    legend.satt(poster);
  }
  const svg = ram.svg(W, 200);
  const gPanel = svg.append("g").attr("class", "lr-paneler");
  const gGrid = svg.append("g").attr("class", "lr-grid");
  const gRef = svg.append("g").attr("class", "lr-referens");
  const gRader = svg.append("g").attr("class", "lr-rader");
  const gRubrik = svg.append("g").attr("class", "lr-rubriker");
  const exportOpt = { title, subtitle: undertitel(matt[0]), caption, width: W, height: 200, altText, info, logo };

  function rita(i, animera = false) {
    const m = matt[i];
    const fy = m.y || y;
    const rows0 = (m.data || data).filter((d) => d[fy] != null && !Number.isNaN(+d[fy]));
    const fmt = m.formatY || formatY || autoFmt(rows0.map((d) => d[fy]));
    const vl = m.vline !== undefined ? m.vline : vline;
    const bd = m.band !== undefined ? m.band : band;
    const vmax = m.valueMax !== undefined ? m.valueMax : valueMax;
    const srt = m.sort !== undefined ? m.sort : sort;
    const etik = m.xLabel !== undefined ? m.xLabel : (matt.length > 1 ? null : xLabel);

    // ── Ordning och sektioner ──
    const ordna = (rs) => Array.isArray(srt) ? [...rs].sort((a, b) => srt.indexOf(a[x]) - srt.indexOf(b[x]))
      : srt === "asc" ? [...rs].sort((a, b) => a[fy] - b[fy])
      : srt === "desc" ? [...rs].sort((a, b) => b[fy] - a[fy]) : [...rs];
    const grupper = group
      ? (groupOrder || [...new Set(rows0.map((d) => d[group]))])
          .map((g) => ({ namn: g, rader: ordna(rows0.filter((d) => d[group] === g)) }))
          .filter((g) => g.rader.length)
      : [{ namn: null, rader: ordna(rows0) }];
    const n = rows0.length;
    const rh = rowHeight || (n > 24 ? 28 : n > 16 ? 32 : 36);

    // ── Mått och skala ──
    const etikettMax = Math.min(W * (smal ? 0.44 : 0.4), Math.max(60, ...rows0.map((d) => matText(String(d[x]), ETIKETT))));
    const left = 18 + etikettMax + 14;
    const vardeW = Math.max(...rows0.map((d) => matText(fmt(d[fy]), { size: 12, weight: 600 }))) + 18;
    const zm = m.zoom !== undefined ? m.zoom : zoom;
    let dMin = zm ? d3.min(rows0, (d) => d[fy]) : Math.min(0, d3.min(rows0, (d) => d[fy]));
    let dMax = zm ? d3.max(rows0, (d) => d[fy]) : Math.max(0, d3.max(rows0, (d) => d[fy]));
    if (vl) { dMin = Math.min(dMin, vl.value); dMax = Math.max(dMax, vl.value); }
    if (bd) dMax = Math.max(dMax, bd.to);
    if (zm) { const luft = (dMax - dMin) * 0.14 || 1; dMin -= luft; dMax += luft; }
    const harNeg = !zm && dMin < 0;
    // Hantel mot referensvärdet: band från referensen till radens punkt
    const hantelLage = (m.stem !== undefined ? m.stem : stem) === "ref" && !!vl;
    const under = (d) => hantelLage ? d[fy] < vl.value : d[fy] < 0;   // värdet står till vänster om punkten
    let plotL = left + (harNeg ? vardeW : 0);
    const plotR = W - 14 - vardeW;
    const xs = d3.scaleLinear().domain([dMin, dMax]).nice(5).range([plotL, plotR]);
    if (vmax != null && !harNeg && !zm) xs.domain([0, Math.max(vmax, dMax)]);
    if (hantelLage && !harNeg) {
      // Värden under referensen står till vänster om sin punkt: ge dem plats innanför etikettkolumnen
      const brist = Math.max(0, ...rows0.filter(under).map((d) => left + 4 - (xs(d[fy]) - 13 - matText(fmt(d[fy]), { size: 12, weight: 600 }))));
      if (brist > 0) { plotL += Math.min(brist * 1.15, vardeW + 13); xs.range([plotL, plotR]); }
    }
    const ticks = xs.ticks(smal ? 4 : 5);

    // ── Radernas lägen ──
    const top = (vl && vl.label) || (bd && bd.label) || etik ? 36 : 14;
    const rubrikH = 30, gruppGap = 14;
    let yy = top;
    const layout = [], paneler = [];
    grupper.forEach((g, gi) => {
      const start = yy;
      if (g.namn != null) yy += rubrikH;
      g.rader.forEach((d, ri) => {
        const etikett = etikettRader(d[x], etikettMax);
        const h = etikett.length > 1 ? Math.max(rh, 40) : rh;   // tvåradiga etiketter får mer luft
        layout.push({ d, key: `${g.namn ?? ""}|${d[x]}`, y: yy + h / 2, h, etikett, forst: ri === 0, grupp: g.namn });
        yy += h;
      });
      if (g.namn != null) { yy += 6; paneler.push({ namn: g.namn, y0: start, y1: yy, n: g.rader.length }); yy += gi < grupper.length - 1 ? gruppGap : 0; }
    });
    const botten = yy;
    const H = botten + 34;
    svg.attr("viewBox", `0 0 ${W} ${H}`);
    exportOpt.height = H;
    exportOpt.subtitle = undertitel(m);
    ram.setSubtitle(undertitel(m));
    const t = animera ? svg.transition().duration(520).ease(d3.easeCubicInOut) : null;
    const med = (sel) => t ? sel.transition(t) : sel;

    // ── Sektionspaneler och rubriker ──
    gPanel.selectAll("rect").data(paneler, (p) => p.namn).join(
      (en) => en.append("rect").attr("x", 8).attr("width", W - 16).attr("rx", 9).attr("fill", "#f6f7f3")
        .attr("y", (p) => p.y0).attr("height", (p) => p.y1 - p.y0),
      (up) => med(up).attr("y", (p) => p.y0).attr("height", (p) => p.y1 - p.y0),
      (ex) => ex.remove());
    gRubrik.selectAll("text").data(paneler, (p) => p.namn).join(
      (en) => en.append("text").attr("x", 20).attr("y", (p) => p.y0 + 20)
        .attr("font-family", TYP.ui).attr("font-size", 11).attr("font-weight", 600)
        .attr("letter-spacing", "0.09em").attr("fill", farg)
        .text((p) => String(p.namn).toUpperCase()),
      (up) => med(up).attr("y", (p) => p.y0 + 20),
      (ex) => ex.remove());

    // ── Grid, axel och referenser (ritas om) ──
    gGrid.selectAll("*").remove();
    // Ryms inte axelns tal bredvid varandra (smal skärm med plats för värden på båda sidor)
    // skrivs bara vart annat eller vart tredje, räknat från noll; stödlinjerna står kvar (2026-11-24)
    const tickBredd = Math.max(0, ...ticks.map((tv) => matText(axelFmt(fmt)(tv), { size: STORLEK.tick })));
    const tickSteg = ticks.length > 1 ? Math.abs(xs(ticks[1]) - xs(ticks[0])) : Infinity;
    const varN = Math.max(1, Math.ceil((tickBredd + 6) / tickSteg));
    const nollIdx = Math.max(0, ticks.findIndex((tv) => Math.abs(tv) < 1e-9));
    ticks.forEach((tv, ti) => {
      const px = xs(tv), noll = Math.abs(tv) < 1e-9;
      gGrid.append("line").attr("x1", px).attr("x2", px).attr("y1", top - 4).attr("y2", botten)
        .attr("stroke", noll && harNeg ? FARG.noll : FARG.grid).attr("stroke-width", noll && harNeg ? 1 : 0.8)
        .attr("stroke-dasharray", noll && harNeg ? null : "4,4");
      if (Math.abs(ti - nollIdx) % varN !== 0) return;
      gGrid.append("text").attr("x", px).attr("y", botten + 18).attr("text-anchor", "middle")
        .attr("font-family", TYP.ui).attr("font-size", STORLEK.tick).attr("fill", FARG.text)
        .style("font-variant-numeric", "tabular-nums").text(axelFmt(fmt)(tv));
    });
    if (etik) {
      gGrid.append("text").attr("x", plotL).attr("y", top - 14)
        .attr("font-family", TYP.ui).attr("font-size", STORLEK.yTitel).attr("font-weight", 500).attr("fill", FARG.text).text(etik);
    }
    gRef.selectAll("*").remove();
    if (bd) {
      const x0 = xs(bd.from), x1 = xs(bd.to), bf = bd.color || farg;
      gRef.append("rect").attr("x", x0).attr("width", x1 - x0).attr("y", top - 6).attr("height", botten - top + 6)
        .attr("fill", bf).attr("fill-opacity", 0.09);
      [x0, x1].forEach((px) => gRef.append("line").attr("x1", px).attr("x2", px).attr("y1", top - 6).attr("y2", botten)
        .attr("stroke", bf).attr("stroke-opacity", 0.6).attr("stroke-width", 1).attr("stroke-dasharray", "4,3"));
      if (bd.label) gRef.append("text").attr("x", (x0 + x1) / 2).attr("y", top - 14).attr("text-anchor", "middle")
        .attr("font-family", TYP.ui).attr("font-size", 11).attr("font-weight", 600).attr("fill", bf).text(bd.label);
    }
    if (vl) {
      const vx = xs(vl.value);
      gRef.append("line").attr("x1", vx).attr("x2", vx).attr("y1", top - 6).attr("y2", botten)
        .attr("stroke", FARG.noll).attr("stroke-width", 1.1).attr("stroke-dasharray", "6,4");
      if (vl.label) {
        const lw = matText(vl.label, { size: 11, weight: 500 });
        gRef.append("text").attr("x", Math.max(plotL + lw / 2, Math.min(W - 10 - lw / 2, vx))).attr("y", top - 14).attr("text-anchor", "middle")
          .attr("font-family", TYP.ui).attr("font-size", 11).attr("font-weight", 500).attr("fill", FARG.text).text(vl.label);
      }
    }

    // ── Rader ──
    const radFarg = (d) => (hl && !hl.has(d[x])) ? FARG.dampad : (d[fy] < 0 ? colorNeg : farg);
    const nollX = hantelLage ? xs(vl.value) : zm ? plotL : xs(Math.max(xs.domain()[0], 0));
    const dampadRad = (r) => hl && !hl.has(r.d[x]);
    const sel = gRader.selectAll("g.lr-rad").data(layout, (r) => r.key);
    sel.exit().remove();
    const en = sel.enter().append("g").attr("class", "lr-rad").attr("transform", (r) => `translate(0,${r.y})`);
    en.append("line").attr("class", "lr-skilje").attr("stroke", "#eceeeb").attr("stroke-width", 1);
    en.append("text").attr("class", "lr-etikett").attr("text-anchor", "end").attr("font-family", TYP.ui);
    en.append("line").attr("class", "lr-stam").attr("stroke-linecap", "round").attr("stroke-width", 2.6)
      .attr("x1", nollX).attr("x2", nollX);
    // Ringen vid referensvärdet syns bara i hantelläget (stem: "ref")
    en.append("circle").attr("class", "lr-ring").attr("r", 4.6).attr("fill", "#fff").attr("stroke-width", 2)
      .attr("cx", nollX).attr("opacity", 0);
    en.append("circle").attr("class", "lr-punkt").attr("r", 6.5).attr("stroke", "#fff").attr("stroke-width", 2).attr("cx", nollX);
    en.append("text").attr("class", "lr-varde").attr("dy", "0.35em").attr("font-family", TYP.ui)
      .attr("font-size", 12).attr("font-weight", 600).style("font-variant-numeric", "tabular-nums").attr("x", nollX);
    en.append("rect").attr("class", "lr-traff").attr("fill", "transparent").attr("x", 0).attr("width", W);
    if (animera) en.style("opacity", 0).transition(t).style("opacity", 1);

    const alla = en.merge(sel);
    med(alla).attr("transform", (r) => `translate(0,${r.y})`);
    alla.select(".lr-skilje").attr("x1", left - 6).attr("x2", W - 14).attr("y1", (r) => -r.h / 2).attr("y2", (r) => -r.h / 2)
      .attr("opacity", (r) => r.forst ? 0 : 1);
    alla.select(".lr-etikett").each(function (r) {
      const el = d3.select(this), rader = r.etikett;
      const dampad = hl && !hl.has(r.d[x]);
      el.attr("x", left - 14).attr("fill", dampad ? FARG.mjuk : FARG.ink)
        .attr("font-size", rader.length > 1 ? 12.5 : 13).attr("font-weight", hl && !dampad ? 600 : 500);
      el.selectAll("tspan").remove();
      rader.forEach((txt, j) => el.append("tspan").attr("x", left - 14)
        .attr("dy", j === 0 ? (rader.length > 1 ? "-0.28em" : "0.35em") : "1.12em").text(txt));
    });
    // Hantelläget: bandet går från referensvärdet till radens punkt, som i hantel.js.
    // Zoomad axel utan hantel: ingen stam (punktdiagram), se huvudkommentaren.
    const utanStam = zm && !hantelLage;
    med(alla.select(".lr-stam")).attr("x1", nollX).attr("x2", (r) => utanStam ? nollX : xs(r.d[fy]))
      .attr("stroke", (r) => radFarg(r.d)).attr("opacity", utanStam ? 0 : 1)
      .attr("stroke-width", hantelLage ? 5 : 2.6)
      .attr("stroke-opacity", (r) => hantelLage && !dampadRad(r) ? 0.5 : 1);
    med(alla.select(".lr-ring")).attr("cx", nollX).attr("stroke", refColor).attr("opacity", hantelLage ? 1 : 0);
    med(alla.select(".lr-punkt")).attr("cx", (r) => xs(r.d[fy])).attr("fill", (r) => radFarg(r.d))
      .attr("r", hantelLage ? 5.8 : 6.5).attr("stroke-width", hantelLage ? 1.4 : 2);
    const vardeEl = alla.select(".lr-varde")
      .attr("text-anchor", (r) => under(r.d) ? "end" : "start")
      .attr("fill", (r) => dampadRad(r) ? mutedValueColor : (r.d[fy] < 0 ? colorNeg : FARG.ink))
      .text((r) => fmt(r.d[fy]));
    med(vardeEl).attr("x", (r) => xs(r.d[fy]) + (under(r.d) ? -13 : 13));
    const tecken = (v) => (v > 0 ? "+" : v < 0 ? "−" : "±");
    alla.select(".lr-traff").attr("y", (r) => -r.h / 2).attr("height", (r) => r.h)
      .on("mouseenter", function (event, r) {
        d3.select(this.parentNode).select(".lr-punkt").attr("r", hantelLage ? 7.6 : 8.5);
        const rader = [{ namn: m.label || etik || "", varde: fmt(r.d[fy]), farg: radFarg(r.d) }];
        let extra = typeof m.tooltip === "function" ? m.tooltip(r.d) : null;
        if (hantelLage) {
          const diff = r.d[fy] - vl.value;
          rader.push({ namn: vl.name || "Referens", varde: fmt(vl.value), farg: refColor });
          const skillnad = `Skillnad: ${tecken(diff)}${fmt(Math.abs(diff))}${diffUnit ? " " + diffUnit : ""}`;
          extra = extra ? `${skillnad}<br>${extra}` : skillnad;
        }
        avlasning.visa(tooltipHtml(String(r.d[x]), rader, { extra }));
      })
      .on("mouseleave", function () { d3.select(this.parentNode).select(".lr-punkt").attr("r", hantelLage ? 5.8 : 6.5); avlasning.rensa(); });
  }

  rita(0, false);
  addExportButton(ram.container, svg.node(), exportOpt);
  return ram.container.node();
}
