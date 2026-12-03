// =============================================================================
// UTBILDNINGSVY — många utbildningsgrupper i en figur, grupperade under rubriker,
// med ett eller flera mått som paneler sida vid sida (kapitel 04 utbildning).
// Byggd på den gemensamma ramen (js/lib/grafRam.js); ingen egen CSS.
//
// Två användningar:
//   1) Hantel per rad: huvudserien (Halland) mot jämförelseserien (riket), en
//      panel per mått (t.ex. arbetslöshet och aktivitetsgrad). stem: "pair".
//   2) Lollipop från en referens per rad: en serie, punktens färg efter ett fält
//      (t.ex. SCB:s bedömning) och linje från referensvärdet (100 = balans).
//      stem: "ref", colorBy + colorMap.
//
// Data: ett objekt per rad och serie (långt format). Raderna ritas i datans
// ordning; grupprubriker i den ordning grupperna först förekommer.
//
//   utbildningsvy(data, {
//     label: "namn", group: "grupp", series: "region",
//     primary: "Halland", secondary: "Riket",
//     panels: [{ field: "arbetsloshet", label: "Arbetslöshet, %", ref: null }, ...],
//     estimated: "imputerad",            // huvudpunkten ritas ofylld där fältet är sant
//     title, subtitle, caption, logo
//   })
// =============================================================================

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import { addExportButton } from "../lib/exportSvg.js";
import {
  skapaRam, TYP, FARG, STORLEK, matText, tooltipHtml, autoFmt, axelFmt, ritbredd, arSmal,
  skapaTooltip, pekarPos
} from "../lib/grafRam.js";

// Radbryt en etikett till rader som ryms inom maxW
function bryt(text, maxW, opts) {
  const ord = String(text ?? "").split(/\s+/);
  const rader = [];
  let rad = "";
  for (const o of ord) {
    const prov = rad ? rad + " " + o : o;
    if (!rad || matText(prov, opts) <= maxW) rad = prov;
    else { rader.push(rad); rad = o; }
  }
  if (rad) rader.push(rad);
  return rader.length ? rader : [""];
}

export function utbildningsvy(data, {
  label = "namn",
  group = null,
  series = null,
  primary = null,
  secondary = null,
  panels = [{ field: "värde" }],
  colorBy = null,
  colorMap = null,
  primaryColor = null,
  secondaryColor = "#004990",
  estimated = null,
  estimatedLabel = "Uppskattat värde",
  stem = "pair",              // "pair" | "ref"
  valueLabels = false,
  rowHeight = 22,
  labelWidth = null,
  width = null,
  title = null,
  subtitle = null,
  caption = null,
  altText = null,
  info = null,
  logo = null,
  embedded = false,           // true = bara grafytan, utan ram, rubrik och verktyg (för nivapaneler.js)
  legendHide = null,          // namn som inte ska stå i legenden (de står i färg i undertiteln), 2026-11-19
  sortBy = null,              // fält att sortera raderna efter inom varje grupp (2026-12-01)
  sortDesc = true,
  tipFields = null            // fler tal i tooltipen, utöver panelernas: [{ field, label, format }] (2026-12-01)
} = {}) {
  const W = width || ritbredd(embedded ? 740 : 780);
  const smal = arSmal(W);

  // ── Rader: en per etikett (+ grupp), med huvud- och jämförelsepost ──
  const arPrimar = d => !series || primary == null || d[series] === primary;
  const arSekundar = d => series && secondary != null && d[series] === secondary;
  const radNyckel = d => (group ? d[group] + "||" : "") + d[label];
  const rader = [];
  const radIndex = new Map();
  for (const d of data) {
    const k = radNyckel(d);
    if (!radIndex.has(k)) {
      radIndex.set(k, rader.length);
      rader.push({ nyckel: k, label: d[label], grupp: group ? d[group] : null, p: null, s: null });
    }
    const r = rader[radIndex.get(k)];
    if (arPrimar(d)) r.p = d; else if (arSekundar(d)) r.s = d;
  }
  // Sortering efter ett fält i huvudserien, inom varje grupp (grupperna i datans ordning).
  // Används när måttet växlas (nivapaneler, matt) så att raderna följer det valda måttet.
  if (sortBy) {
    const gruppOrdning = new Map();
    rader.forEach((r) => { if (!gruppOrdning.has(r.grupp)) gruppOrdning.set(r.grupp, gruppOrdning.size); });
    const v = (r) => (r.p && r.p[sortBy] != null ? +r.p[sortBy] : null);
    rader.sort((a, b) => {
      const g = gruppOrdning.get(a.grupp) - gruppOrdning.get(b.grupp);
      if (g) return g;
      if (v(a) == null || v(b) == null) return (v(a) == null) - (v(b) == null);
      return sortDesc ? v(b) - v(a) : v(a) - v(b);
    });
  }

  const huvudFarg = primaryColor || "#00664D";
  const fargFor = (d) => {
    if (colorBy && colorMap && d && colorMap[d[colorBy]]) return colorMap[d[colorBy]];
    return huvudFarg;
  };
  const arUppskattad = (d) => estimated && d && d[estimated] === true;

  // ── Layout ──
  const labelOpts = { size: 12, weight: 400 };
  const LW = labelWidth || Math.round(smal ? W * 0.40 : Math.min(300, W * 0.38));
  const marginRight = valueLabels ? 44 : 16;
  const gapPanel = smal ? 14 : 26;
  const nP = panels.length;
  const panelW = (W - LW - marginRight - gapPanel * (nP - 1)) / nP;
  const panelX0 = (i) => LW + i * (panelW + gapPanel);

  // Format och skalor per panel
  const pinfo = panels.map((p, i) => {
    const varden = [];
    for (const r of rader) {
      if (r.p && r.p[p.field] != null) varden.push(+r.p[p.field]);
      if (r.s && r.s[p.field] != null) varden.push(+r.s[p.field]);
    }
    const fmt = p.format || autoFmt(varden);
    let [lo, hi] = p.domain || d3.extent(varden.concat(p.ref != null ? [p.ref] : []));
    // Negativa värden (balans i antal, 2026-12-01) klipps inte vid noll, och får extra luft
    // till vänster så att värdeetiketten inte går in i radetiketterna
    if (!p.domain) {
      const pad = Math.max((hi - lo) * 0.04, 0.5);
      lo = lo >= 0 ? Math.max(0, lo - pad) : lo - (valueLabels ? Math.max((hi - lo) * 0.12, 0.5) : pad);
      hi = hi + pad;
    }
    const x = d3.scaleLinear().domain([lo, hi]).range([panelX0(i) + 6, panelX0(i) + panelW - 6]).nice();
    let ticks = x.ticks(smal ? 3 : 5);
    while (ticks.length > 2 && Math.abs(x(ticks[1]) - x(ticks[0])) < 44) ticks = ticks.filter((_, j) => j % 2 === 0);
    return { ...p, fmt, x, ticks };
  });

  // ── Legend (chips ovanför plotytan, radbrutna) ──
  const legendPoster = [];
  if (colorBy && colorMap) {
    const finns = new Set(rader.map(r => r.p && r.p[colorBy]).filter(Boolean));
    for (const [namn, farg] of Object.entries(colorMap)) if (finns.has(namn)) legendPoster.push({ namn, farg, typ: "fylld" });
  } else if (primary != null) {
    legendPoster.push({ namn: primary, farg: huvudFarg, typ: "fylld" });
  }
  if (secondary != null) legendPoster.push({ namn: secondary, farg: secondaryColor, typ: "liten" });
  if (estimated && rader.some(r => arUppskattad(r.p))) legendPoster.push({ namn: estimatedLabel, farg: colorBy ? FARG.text : huvudFarg, typ: "ofylld" });
  for (const p of panels) if (p.ref != null && p.refLabel) legendPoster.push({ namn: p.refLabel, farg: FARG.noll, typ: "linje" });
  // Namn som redan står i färg i undertiteln (nivapaneler, legend) behövs inte i legenden
  if (legendHide) for (let i = legendPoster.length - 1; i >= 0; i--) if (new Set(legendHide).has(legendPoster[i].namn)) legendPoster.splice(i, 1);

  const legendRader = [];
  {
    let x = 0, rad = [];
    for (const l of legendPoster) {
      const w = 16 + matText(l.namn, { size: 12, weight: 500 }) + 18;
      if (x + w > W - 4 && rad.length) { legendRader.push(rad); rad = []; x = 0; }
      rad.push({ ...l, x }); x += w;
    }
    if (rad.length) legendRader.push(rad);
  }
  const legendH = legendRader.length ? legendRader.length * 20 + 8 : 0;

  // Panelrubriker och x-etiketter överst
  const harPanelRubrik = panels.some(p => p.label);
  const panelRubrikRader = panels.map(p => p.label ? bryt(p.label, panelW, { size: STORLEK.yTitel, weight: 500 }) : []);
  const panelRubrikH = harPanelRubrik ? Math.max(...panelRubrikRader.map(r => r.length)) * 15 + 4 : 0;
  const axelH = 18;
  const top = legendH + panelRubrikH + axelH + 6;

  // Radernas höjd (radbrutna etiketter) och grupprubriker
  const gruppH = 30;
  let y = top;
  let senasteGrupp = undefined;
  const block = [];
  for (const r of rader) {
    if (group && r.grupp !== senasteGrupp) {
      block.push({ typ: "grupp", text: r.grupp, y, h: gruppH });
      y += gruppH; senasteGrupp = r.grupp;
    }
    const lines = bryt(r.label, LW - 14, labelOpts);
    const h = Math.max(rowHeight, lines.length * 14 + 8);
    block.push({ typ: "rad", rad: r, lines, y, h });
    y += h;
  }
  const plotBottom = y;
  const H = plotBottom + axelH + 10;

  // ── Ram ──
  const ram = skapaRam({ title, subtitle, caption });
  const container = ram.container;
  const svg = ram.svg(W, H);
  const tooltip = skapaTooltip(ram.body);

  // Legend
  legendRader.forEach((rad, i) => {
    const ly = 12 + i * 20;
    for (const l of rad) {
      const g = svg.append("g").attr("transform", `translate(${l.x},${ly})`);
      if (l.typ === "linje") g.append("line").attr("x1", 6).attr("x2", 6).attr("y1", -7).attr("y2", 7).attr("stroke", l.farg).attr("stroke-width", 1.5);
      else if (l.typ === "ofylld") g.append("circle").attr("cx", 6).attr("cy", 0).attr("r", 4.5).attr("fill", "#fff").attr("stroke", l.farg).attr("stroke-width", 1.8);
      else g.append("circle").attr("cx", 6).attr("cy", 0).attr("r", l.typ === "liten" ? 4 : 5).attr("fill", l.farg);
      g.append("text").attr("x", 16).attr("y", 0).attr("dy", "0.35em")
        .attr("font-family", TYP.ui).attr("font-size", 12).attr("font-weight", 500).attr("fill", FARG.ink)
        .text(l.namn);
    }
  });

  // Panelrubriker
  pinfo.forEach((p, i) => {
    panelRubrikRader[i].forEach((t, j) => {
      svg.append("text").attr("class", "graf-ytitel")
        .attr("x", panelX0(i)).attr("y", legendH + 12 + j * 15)
        .attr("font-family", TYP.ui).attr("font-size", STORLEK.yTitel).attr("font-weight", 500).attr("fill", FARG.text)
        .text(t);
    });
  });

  // Grid, referenslinjer och axeletiketter (överst och nederst)
  const gGrid = svg.append("g");
  pinfo.forEach((p) => {
    for (const t of p.ticks) {
      const tx = p.x(t);
      gGrid.append("line").attr("x1", tx).attr("x2", tx).attr("y1", top - 4).attr("y2", plotBottom)
        .attr("stroke", FARG.grid).attr("stroke-width", 0.8).attr("stroke-dasharray", "4,4");
      for (const ty of [top - 10, plotBottom + 14]) {
        svg.append("text").attr("x", tx).attr("y", ty).attr("text-anchor", "middle")
          .attr("font-family", TYP.ui).attr("font-size", STORLEK.tick).attr("fill", FARG.text)
          .style("font-variant-numeric", "tabular-nums").text(axelFmt(p.fmt)(t));
      }
    }
    if (p.ref != null) {
      const rx = p.x(p.ref);
      gGrid.append("line").attr("x1", rx).attr("x2", rx).attr("y1", top - 4).attr("y2", plotBottom)
        .attr("stroke", FARG.noll).attr("stroke-width", 1.2);
    }
  });

  // Rader
  const gRader = svg.append("g");
  const visaTip = (event, r) => {
    const rubrik = r.label + (r.grupp ? `<br><span style="font-weight:400">${r.grupp}</span>` : "");
    const rows = [];
    const flera = nP > 1 || (tipFields && tipFields.length);
    const tipPoster = [...pinfo, ...(tipFields || []).map((t) => ({ ...t, fmt: t.format || autoFmt(rader.flatMap((rr) => [rr.p, rr.s]).filter(Boolean).map((d) => d[t.field])) }))];
    tipPoster.forEach((p, i) => {
      const pre = flera && p.label ? `${p.label}${series && primary != null ? ": " : ""}` : "";
      const fokus = i < nP;
      if (r.p) rows.push({ namn: series && primary != null ? pre + primary : (pre || p.label || ""), varde: r.p[p.field] == null ? "uppgift saknas" : p.fmt(r.p[p.field]), farg: fargFor(r.p), fokus });
      if (r.s) rows.push({ namn: pre + secondary, varde: r.s[p.field] == null ? "uppgift saknas" : p.fmt(r.s[p.field]), farg: secondaryColor });
    });
    let extra = null;
    if (colorBy && r.p) extra = String(r.p[colorBy]);
    if (arUppskattad(r.p)) extra = (extra ? extra + ". " : "") + estimatedLabel + ".";
    tooltip.visa(tooltipHtml(rubrik, rows, { extra }), pekarPos(event, ram.body));
  };

  for (const b of block) {
    if (b.typ === "grupp") {
      gRader.append("line").attr("x1", 0).attr("x2", W - marginRight).attr("y1", b.y + 4).attr("y2", b.y + 4)
        .attr("stroke", FARG.axel).attr("stroke-width", 1);
      gRader.append("text").attr("x", 0).attr("y", b.y + 20)
        .attr("font-family", TYP.ui).attr("font-size", 12.5).attr("font-weight", 600).attr("fill", FARG.ink)
        .text(b.text);
      continue;
    }
    const r = b.rad;
    const cy = b.y + b.h / 2;
    const g = gRader.append("g");
    const bg = g.append("rect").attr("x", 0).attr("y", b.y).attr("width", W - marginRight + 8).attr("height", b.h)
      .attr("fill", "#e3f4e2").attr("opacity", 0);

    const t = g.append("text").attr("x", 0).attr("y", cy - (b.lines.length - 1) * 7).attr("dy", "0.35em")
      .attr("font-family", TYP.ui).attr("font-size", labelOpts.size).attr("fill", FARG.ink);
    b.lines.forEach((ln, j) => t.append("tspan").attr("x", 0).attr("dy", j === 0 ? "0.35em" : 14).text(ln));

    pinfo.forEach((p) => {
      const vp = r.p ? r.p[p.field] : null;
      const vs = r.s ? r.s[p.field] : null;
      const farg = fargFor(r.p);
      // Stam
      if (stem === "pair" && vp != null && vs != null) {
        g.append("line").attr("x1", p.x(vs)).attr("x2", p.x(vp)).attr("y1", cy).attr("y2", cy)
          .attr("stroke", FARG.dampad).attr("stroke-width", 2.5).attr("stroke-linecap", "round");
      } else if (stem === "ref" && vp != null && p.ref != null) {
        g.append("line").attr("x1", p.x(p.ref)).attr("x2", p.x(vp)).attr("y1", cy).attr("y2", cy)
          .attr("stroke", farg).attr("stroke-width", 2.5).attr("stroke-linecap", "round").attr("opacity", 0.55);
      }
      // Jämförelsepunkt
      if (vs != null) {
        g.append("circle").attr("cx", p.x(vs)).attr("cy", cy).attr("r", 4)
          .attr("fill", secondaryColor).attr("stroke", "#fff").attr("stroke-width", 1);
      }
      // Huvudpunkt
      if (vp != null) {
        const upp = arUppskattad(r.p);
        g.append("circle").attr("cx", p.x(vp)).attr("cy", cy).attr("r", upp ? 4.2 : 5)
          .attr("fill", upp ? "#fff" : farg).attr("stroke", upp ? farg : "#fff").attr("stroke-width", upp ? 1.8 : 1.2);
        if (valueLabels) {
          const hoger = p.ref == null || vp >= p.ref;
          g.append("text").attr("x", p.x(vp) + (hoger ? 9 : -9)).attr("y", cy).attr("dy", "0.35em")
            .attr("text-anchor", hoger ? "start" : "end")
            .attr("font-family", TYP.ui).attr("font-size", 11).attr("fill", FARG.text)
            .style("font-variant-numeric", "tabular-nums").text(p.fmt(vp));
        }
      }
    });

    // Träffyta för hela raden
    g.append("rect").attr("x", 0).attr("y", b.y).attr("width", W).attr("height", b.h)
      .attr("fill", "transparent").style("cursor", "default")
      .on("pointerenter", (event) => { bg.attr("opacity", 1); visaTip(event, r); })
      .on("pointermove", (event) => visaTip(event, r))
      .on("pointerleave", () => { bg.attr("opacity", 0); tooltip.dolj(); });
  }

  if (embedded) {
    // Bara grafytan: kroppen (svg och tooltip) lyfts ur ramen
    const el = document.createElement("div");
    el.className = "graf-inbaddad";
    el.appendChild(ram.body.node());
    return el;
  }
  addExportButton(container, svg.node(), { title, subtitle, caption, width: W, height: H, altText, info, logo });
  return container.node();
}
