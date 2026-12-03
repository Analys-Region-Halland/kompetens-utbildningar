// =============================================================================
// DOTPLOT — Punkter rakt på en horisontell linje, en rad per kategori
// =============================================================================
// Varje rad är en kategori (facet) med sin egen linje. Varje punkt är en
// observation (t.ex. ett län eller en kommun) placerad direkt på linjen
// utifrån sitt värde. Highlights lyfts fram med full opacitet och etikett.
//
// Skillnad mot beeswarm: ingen force-simulation — punkterna ligger rakt på
// linjen även om de överlappar. Icke-highlightade punkter görs halvtransparenta.
// Byggd på grafRam (ram, typsnitt, tooltip).
//
// Tillägg 2026-12-03 (kapitel 02, kommunerna i SKR:s kommungrupper), bakåtkompatibla:
//   labelPosition: "above"   radens namn står på en egen rad ovanför linjen, så att långa
//                            namn får plats på alla skärmar (standard "side": till vänster)
//   facetNote: { namn: "42 kommuner" }   kort tillägg efter radens namn, i normal vikt
//   refs: { namn: 8,9 }      ett svart lodrätt streck per rad, till exempel gruppen som helhet;
//   refName: "Gruppen"       namnet på strecket i avläsningen
//   De markerade punkternas etiketter står under punkten när labelPosition är "above", och
//   två etiketter som skulle krocka läggs på var sin sida om linjen.

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import { addExportButton } from "../lib/exportSvg.js";
import { skapaRam, TYP, FARG, STORLEK, xTitel, skapaTooltip, tooltipHtml, autoFmt, ritbredd, arSmal, VANSTER } from "../lib/grafRam.js";

export function dotplot(data, {
  value = "värde",
  label = "namn",
  facet = "kategori",
  width = null,
  rowHeight = 64,
  marginLeft = 130,     // plats för facet-etiketterna till vänster
  title = null,
  subtitle = null,
  caption = null,
  xLabel = null,
  highlight = null,
  highlightColor = "#00AB60",
  secondaryHighlight = null,
  secondaryColor = "#004990",
  mutedColor = "#C1E8C4",
  radius = 3.5,
  highlightRadius = 6,
  sort = null,
  formatValue = null,           // null = autoFmt (samma antal decimaler på alla värden)
  domain = null,
  ticks = 5,
  altText = null,
  info = null,
  logo = null,
  labelPosition = "side",
  facetNote = null,
  refs = null,
  refName = "Referens"
} = {}) {
  if (!formatValue) formatValue = autoFmt(data.map(d => d[value]));

  const ovanfor = labelPosition === "above";
  if (ovanfor) { marginLeft = VANSTER; if (rowHeight === 64) rowHeight = 74; }
  const autoWidth = width || ritbredd(780);
  const marginRight = ovanfor ? 24 : 40;
  const marginTop = 10;
  const xAxisHeight = 30;
  const bottomPadding = 14;

  // ── Facet-layout ──
  const facetGroups = d3.group(data, d => d[facet]);
  const facetNames = [...facetGroups.keys()];
  if (Array.isArray(sort)) {
    const order = new Map(sort.map((n, i) => [n, i]));
    facetNames.sort((a, b) => {
      const ia = order.has(a) ? order.get(a) : Infinity;
      const ib = order.has(b) ? order.get(b) : Infinity;
      if (ia !== ib) return ia - ib;
      return a.localeCompare(b, "sv");
    });
  } else if (sort === "alpha") {
    facetNames.sort((a, b) => a.localeCompare(b, "sv"));
  }

  let currentY = marginTop + xAxisHeight;
  const facetLayout = [];
  for (const name of facetNames) {
    // Med namnet ovanför ligger linjen lite under radens mitt, så att namnet får plats
    const centerY = ovanfor ? currentY + rowHeight * 0.5 + 4 : currentY + rowHeight / 2;
    facetLayout.push({ name, y: currentY, centerY, rows: facetGroups.get(name) });
    currentY += rowHeight;
  }
  const totalHeight = currentY + bottomPadding + (xLabel ? 18 : 0);

  // ── X-skala ──
  const refVarden = refs ? Object.values(refs).filter(v => v != null) : [];
  const rawExtent = domain || d3.extent([...data.map(d => d[value]), ...refVarden]);
  const spread = rawExtent[1] - rawExtent[0];
  const pad = Math.max(spread * 0.05, 0.5);
  const xScale = d3.scaleLinear()
    .domain([rawExtent[0] - pad, rawExtent[1] + pad])
    .range([marginLeft, autoWidth - marginRight]);
  // Smal skärm: glesare ticks, minst ~56 px mellan etiketterna
  let tickValues = xScale.ticks(arSmal(autoWidth) ? Math.min(ticks, 3) : ticks);
  while (tickValues.length > 2 && Math.abs(xScale(tickValues[1]) - xScale(tickValues[0])) < 56)
    tickValues = tickValues.filter((_, i) => i % 2 === 0);

  // ── Ram ──
  const ram = skapaRam({ title, subtitle, caption });
  const container = ram.container;
  const svg = ram.svg(autoWidth, totalHeight);
  const tooltip = skapaTooltip(ram.body);

  // ── X-axel (högst upp) + gridlinjer ──
  const xAxisY = marginTop + xAxisHeight - 4;
  const bottomRowY = facetLayout[facetLayout.length - 1].centerY;
  tickValues.forEach(tv => {
    const tx = xScale(tv);
    svg.append("line")
      .attr("x1", tx).attr("x2", tx).attr("y1", xAxisY).attr("y2", bottomRowY)
      .attr("stroke", FARG.grid).attr("stroke-width", 0.8).attr("stroke-dasharray", "4,4");
    svg.append("text")
      .attr("x", tx).attr("y", marginTop + 12).attr("text-anchor", "middle")
      .attr("font-family", TYP.ui).attr("font-size", STORLEK.tick).attr("fill", FARG.text)
      .style("font-variant-numeric", "tabular-nums")
      .text(formatValue(tv));
  });

  // ── Rader ──
  const hlSet = new Set(highlight || []);
  const secSet = new Set(secondaryHighlight || []);
  const visaTip = (event, rubrik, namn, varde, farg) => {
    const b = ram.body.node().getBoundingClientRect();
    tooltip.visa(tooltipHtml(rubrik, [{ namn, varde, farg }]), { x: event.clientX - b.left, y: event.clientY - b.top });
  };

  for (const fl of facetLayout) {
    const namnText = svg.append("text")
      .attr("x", VANSTER).attr("y", ovanfor ? fl.centerY - 22 : fl.centerY).attr("dy", "0.35em").attr("text-anchor", "start")   // vänsterlinjen
      .attr("font-family", TYP.ui).attr("font-size", 13).attr("font-weight", 600).attr("fill", FARG.ink)
      .text(fl.name);
    const not = facetNote ? facetNote[fl.name] : null;
    if (not) namnText.append("tspan").attr("font-weight", 400).text(`  ${not}`);

    svg.append("line")
      .attr("x1", marginLeft).attr("x2", autoWidth - marginRight).attr("y1", fl.centerY).attr("y2", fl.centerY)
      .attr("stroke", FARG.noll).attr("stroke-width", 1);

    tickValues.forEach(tv => {
      const tx = xScale(tv);
      svg.append("line")
        .attr("x1", tx).attr("x2", tx).attr("y1", fl.centerY - 3).attr("y2", fl.centerY + 3)
        .attr("stroke", FARG.noll).attr("stroke-width", 1);
    });

    // 1) ordinära punkter
    for (const d of fl.rows) {
      const lbl = d[label];
      if (hlSet.has(lbl) || secSet.has(lbl)) continue;
      const cx = xScale(d[value]);
      svg.append("circle")
        .datum(d)
        .attr("cx", cx).attr("cy", fl.centerY).attr("r", radius)
        .attr("fill", mutedColor).attr("fill-opacity", ovanfor ? 0.95 : 0.55)
        .attr("stroke", "#fff").attr("stroke-width", 0.8)
        .style("cursor", "pointer")
        .on("mouseenter", function (event) {
          d3.select(this).attr("r", radius + 2).attr("fill", FARG.ink).attr("fill-opacity", 1);
          visaTip(event, fl.name, lbl, formatValue(d[value]), FARG.ink);
        })
        .on("mousemove", function (event) { visaTip(event, fl.name, lbl, formatValue(d[value]), FARG.ink); })
        .on("mouseleave", function () {
          d3.select(this).attr("r", radius).attr("fill", mutedColor).attr("fill-opacity", ovanfor ? 0.95 : 0.55);
          tooltip.dolj();
        });
    }

    // 2) sekundära highlights (etikett under linjen)
    for (const d of fl.rows) {
      const lbl = d[label];
      if (!secSet.has(lbl)) continue;
      const cx = xScale(d[value]);
      svg.append("circle")
        .attr("cx", cx).attr("cy", fl.centerY).attr("r", highlightRadius)
        .attr("fill", secondaryColor).attr("stroke", "#fff").attr("stroke-width", 1.5);
      svg.append("text")
        .attr("x", cx).attr("y", fl.centerY + highlightRadius + 13).attr("text-anchor", "middle")
        .attr("font-family", TYP.ui).attr("font-size", 11).attr("font-weight", 600).attr("fill", secondaryColor)
        .text(`${lbl} ${formatValue(d[value])}`);
    }

    // 2b) radens referens (till exempel gruppen som helhet): ett svart lodrätt streck
    const ref = refs ? refs[fl.name] : null;
    if (ref != null) {
      const rx = xScale(ref);
      svg.append("line")
        .attr("x1", rx).attr("x2", rx).attr("y1", fl.centerY - 10).attr("y2", fl.centerY + 10)
        .attr("stroke", FARG.ink).attr("stroke-width", 2.4);
      svg.append("rect")   // större yta för avläsningen
        .attr("x", rx - 5).attr("y", fl.centerY - 12).attr("width", 10).attr("height", 24)
        .attr("fill", "transparent").style("cursor", "pointer")
        .on("mouseenter mousemove", (event) => visaTip(event, fl.name, refName, formatValue(ref), FARG.ink))
        .on("mouseleave", () => tooltip.dolj());
    }

    // 3) primär highlight. Etiketten står ovanför punkten, eller under den när radens namn
    //    står ovanför linjen; krockar den med förra etiketten läggs den på andra sidan.
    const markerade = fl.rows.filter(d => hlSet.has(d[label])).sort((a, b) => a[value] - b[value]);
    let forraHoger = -Infinity, forraSida = null;
    for (const d of markerade) {
      const lbl = d[label];
      const cx = xScale(d[value]);
      svg.append("circle")
        .attr("cx", cx).attr("cy", fl.centerY).attr("r", highlightRadius)
        .attr("fill", highlightColor).attr("stroke", "#fff").attr("stroke-width", 1.5)
        .style("cursor", "pointer")
        .on("mouseenter mousemove", (event) => visaTip(event, fl.name, lbl, formatValue(d[value]), highlightColor))
        .on("mouseleave", () => tooltip.dolj());
      const text = `${lbl} ${formatValue(d[value])}`;
      const bredd = text.length * 6.2;
      let sida = ovanfor ? "under" : "over";
      if (cx - bredd / 2 < forraHoger + 6 && forraSida === sida) sida = sida === "under" ? "over" : "under";
      const ty = sida === "under" ? fl.centerY + highlightRadius + 13 : fl.centerY - highlightRadius - 5;
      // Etiketten hålls inom ritytan
      const tx = Math.max(bredd / 2 + 2, Math.min(autoWidth - bredd / 2 - 2, cx));
      svg.append("text")
        .attr("x", tx).attr("y", ty).attr("text-anchor", "middle")
        .attr("font-family", TYP.ui).attr("font-size", 11.5).attr("font-weight", 700).attr("fill", highlightColor)
        .attr("stroke", "#fff").attr("stroke-width", 3).attr("stroke-linejoin", "round").style("paint-order", "stroke")
        .text(text);
      forraHoger = tx + bredd / 2; forraSida = sida;
    }
  }

  if (xLabel) xTitel(svg, { x: marginLeft + (autoWidth - marginLeft - marginRight) / 2, y: totalHeight - 4, text: xLabel });

  addExportButton(container, svg.node(), { title, subtitle, caption, width: autoWidth, height: totalHeight, altText, info, logo });

  return container.node();
}
