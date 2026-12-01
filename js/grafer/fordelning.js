// =============================================================================
// FORDELNING — en post bland alla andra i ETT mått. Ny 2026-11-24 för fördjupningen
// utbildningar/: "var ligger utbildningen bland de 110?".
//
// Alla poster ritas som punkter längs en axel och staplas där de är många, så att
// fördelningen syns. Den valda posten ligger på mittlinjen i accentfärgen och har
// namn och värde utskrivna. Posterna i samma grupp (utbildningsområdet) har en
// ljusare ton av samma färg, övriga är grå.
//
//   ref     genomsnittet eller ett annat fast värde: streckad linje med förklaring
//   jamfor  samma post någon annanstans (utbildningen i riket): ofylld ring på
//           mittlinjen, förbunden med den valda posten som en hantel
//   band    ett intervall som har en innebörd (90–110 procent räknas som balans)
//
//   fordelning(data, {
//     value: "pct", label: "utbildning", group: "omrade", highlight: "Byggutbildning gymnasial",
//     ref: { value: 1.8, label: "Alla utbildningar +1,8 %" },
//     jamfor: { value: 6.1, label: "Utbildningen i riket +6,1 %" },
//     band: { from: 90, to: 110, label: "Balans" },
//     note: "plats 46 av 110",        // står i tooltipen när pekaren är på den valda posten
//     bands: [{ from, to, fill, label }],  // flera intervall med var sin ton (SCB:s skala); label under
//     format, xLabel, xMin, xMax, color, onSelect, title, subtitle, caption, logo
//   })
//
// Städat 2026-12-01 (Robin: etiketterna har "på tok för mycket information", utgångspunkten är
// namnet, mer information hellre i tooltips): den valda postens etikett är namnet, med värdet
// diskret i grått efter; platsen (note) står i tooltipen. Referensernas etiketter är korta namn,
// och värdet visas när pekaren är på linjen eller ringen. Svärmen har fått mer höjd.
// =============================================================================

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import { addExportButton } from "../lib/exportSvg.js";
import {
  skapaRam, TYP, FARG, STORLEK, stilXAxel, tooltipHtml, axelFmt, ritbredd, arSmal, matText, xTitel, brytEtikett, flikrad
} from "../lib/grafRam.js";

// Fördelningen med flikar mellan flera mått (2026-12-01, Robin: förändringen "i faktiska tal som en
// switch"). Varje mått är en uppsättning inställningar till fordelning (value, format, ref, jamfor,
// note, xLabel, subtitle …) som läggs över de gemensamma; label är flikens text. Fliken ritar om hela
// figuren. Det valda måttet minns per rubrik, så att det står kvar när läsaren byter utbildning.
const fliksminne = new Map();
export function fordelningMatt(data, { measures = [], ...bas } = {}) {
  const hallare = document.createElement("div");
  const nyckel = bas.title || "";
  let aktiv = Math.min(fliksminne.get(nyckel) || 0, measures.length - 1);
  const rita = () => {
    const { label: _flik, ...matt } = measures[aktiv];     // flikens namn, inte fältet för postens namn
    const el = fordelning(data, { ...bas, ...matt, onRam: (ram) => flikrad(ram, [{
      options: measures.map((m) => m.label), activeIndex: aktiv,
      onSelect: (i) => { aktiv = i; fliksminne.set(nyckel, i); rita(); }
    }]) });
    hallare.replaceChildren(el);
  };
  rita();
  return hallare;
}

const sv = (v) => (+v).toLocaleString("sv-SE");
const versal = (t) => t ? String(t).charAt(0).toLocaleUpperCase("sv-SE") + String(t).slice(1) : t;

export function fordelning(data, {
  value = "värde", label = "utbildning", group = "omrade",
  highlight = null, ref = null, jamfor = null, band = null, bands = null, note = null,
  format = sv, xLabel = null, xMin = null, xMax = null,
  color = "#2E4D96",
  groupTerms = ["samma område", "utbildningar i samma område"],
  otherTerms = ["övriga utbildningar", "alla andra utbildningar"],
  onSelect = null,
  title = null, subtitle = null, caption = null,
  width = null, logo = null, altText = null, info = null,
  onRam = null              // (ram) => … anropas när ramen är skapad (fordelningMatt lägger flikarna där)
} = {}) {
  const W = width || ritbredd(780);
  const smal = arSmal(W);
  const rader = data.filter((d) => d[value] != null && !Number.isNaN(+d[value]));
  const vald = highlight != null ? rader.find((d) => d[label] === highlight) : null;
  const grupp = vald && group ? vald[group] : null;
  const ton = d3.interpolateRgb(color, "#ffffff")(0.42);
  const GRA = "#c3c8c5", REF = "#4d5552";

  const ram = skapaRam({ title, subtitle, caption });
  if (onRam) onRam(ram);
  const avlasning = ram.avlasning();
  // Bakgrundsgruppernas namn skiljer sig med flit från orden i undertiteln, se landskap.js
  if (vald) ram.setNycklar([
    { namn: String(vald[label]), farg: color, form: "punkt" },
    { namn: "Gruppen", termer: groupTerms, farg: d3.interpolateRgb(color, "#ffffff")(0.25), form: "punkt", valfri: true },
    { namn: "Övriga", termer: otherTerms, farg: "#8a8f8d", form: "punkt", valfri: true }
  ]);

  // ── Skala ──
  const kant = smal ? 24 : 26;
  const L = kant, R = W - kant;
  const varden = rader.map((d) => +d[value]);
  [ref, jamfor].forEach((r) => { if (r && r.value != null) varden.push(+r.value); });
  if (band) varden.push(+band.from, +band.to);
  const [lo, hi] = d3.extent(varden);
  const luft = (hi - lo) * 0.04 || 1;
  const xs = d3.scaleLinear().domain([xMin != null ? xMin : lo - luft, xMax != null ? xMax : hi + luft]).range([L, R]);
  const ticks = xs.ticks(smal ? 5 : 8);

  // ── Punkternas lägen: den valda på mittlinjen, övriga staplas runt den ──
  const r0 = smal ? 3.6 : 4.3, steg = 2 * r0 + 1.6;
  const typ = (d) => d === vald ? 2 : (grupp != null && d[group] === grupp ? 1 : 0);
  const pkt = rader.map((d) => ({ d, px: xs(+d[value]), t: typ(d), r: d === vald ? r0 + 3 : r0 + (typ(d) === 1 ? 0.5 : 0), dy: 0 }));
  const lagda = [];
  const krockar = (p, dy) => lagda.some((q) => (q.px - p.px) ** 2 + (q.dy - dy) ** 2 < (p.r + q.r + 1.2) ** 2);
  // Reservera plats på mittlinjen för den valda posten och för jämförelseringen
  const pv = pkt.find((p) => p.t === 2);
  if (pv) lagda.push(pv);
  const ring = jamfor && jamfor.value != null ? { px: xs(+jamfor.value), dy: 0, r: r0 + 2.4 } : null;
  if (ring) lagda.push(ring);
  let maxDy = 0;
  pkt.filter((p) => p !== pv).sort((a, b) => a.px - b.px).forEach((p) => {
    for (let k = 0; k < 60; k++) {
      const dy = (k % 2 ? -1 : 1) * Math.ceil(k / 2) * steg * 0.62;
      if (!krockar(p, dy)) { p.dy = dy; break; }
    }
    lagda.push(p); maxDy = Math.max(maxDy, Math.abs(p.dy));
  });

  // ── Den valda postens etikett: bara namnet, centrerat över förbindelsen (2026-12-01, Robin:
  //    inga värdetiketter, etiketterna centrerade vid linjen). Värdet och platsen står i tooltipen.
  const NAMN = { size: 13, weight: 600 }, REFST = { size: 11.5, weight: 500 };
  const inom = (v, a, b) => Math.max(a, Math.min(b, v));
  const etikett = pv ? brytEtikett(String(pv.d[label]), Math.min(R - L, 360), NAMN, 3) : [];
  const etikettW = etikett.length ? d3.max(etikett, (t) => matText(t, NAMN)) : 0;
  const etikettX = pv ? inom(pv.px, L + etikettW / 2, R - etikettW / 2) : 0;
  const etikettH = Math.max(1, etikett.length) * 16;

  // ── Referensens förklaring: centrerad vid sin linje, ovanför svärmen om den inte korsar den valda
  //    postens förbindelse, annars under svärmen om raden där är fri (jämförelsens och fältens
  //    etiketter), och sist vid sidan av linjen ──
  let refLage = null;                                  // { x, anchor, nere }
  if (ref && ref.value != null && ref.label) {
    const px = xs(+ref.value), w = matText(ref.label, REFST);
    const tx = inom(px, L + w / 2, R - w / 2);
    const box = [tx - w / 2 - 5, tx + w / 2 + 5];
    const fri = (rutor) => !rutor.some(([a, b]) => box[1] > a && box[0] < b);
    const uppe = pv ? [[pv.px - 3, pv.px + 3]] : [];
    const nere = [];
    if (ring && jamfor.label) {
      const wj = matText(jamfor.label, REFST), jx = inom(ring.px, L + wj / 2, R - wj / 2);
      nere.push([jx - wj / 2 - 5, jx + wj / 2 + 5]);
    }
    const [d0, d1] = xs.domain();
    (bands || []).filter((b) => b.label).forEach((b) => {        // klamrarna tar hela raden under fältet
      nere.push([xs(Math.max(b.from ?? d0, d0)), xs(Math.min(b.to ?? d1, d1))]);
    });
    if (band && band.label) {
      const mitt = (xs(Math.max(band.from, d0)) + xs(Math.min(band.to, d1))) / 2, wb = matText(band.label, REFST);
      nere.push([mitt - wb / 2 - 5, mitt + wb / 2 + 5]);
    }
    if (fri(uppe)) refLage = { x: tx, anchor: "middle", nere: false };
    else if (fri(nere)) refLage = { x: tx, anchor: "middle", nere: true };
    else {
      const hoger = px + 6 + w <= R;
      const vanster = pv && pv.px > px ? px - 6 - w >= L : !hoger;
      refLage = vanster ? { x: px - 6, anchor: "end", nere: false } : { x: px + 6, anchor: "start", nere: false };
    }
  }

  // ── Höjder ──
  const refY = 16 + etikettH;                         // raden för genomsnittets förklaring, under postens etikett
  const toppH = refY + 16;
  const svarmH = Math.max(56, maxDy + r0 + 14);       // luft runt svärmen (2026-12-01: "lite ihoptryckt")
  const cy = toppH + svarmH;
  // under svärmen: jämförelsens förklaring eller intervallets namn
  const bottenH = bands && bands.some((b) => b.label) ? 34
    : (ring && jamfor.label) || (band && band.label) || (refLage && refLage.nere) ? 24 : 6;
  const axelY = cy + svarmH + bottenH;
  const xRader = xLabel ? brytEtikett(xLabel, R - L, { size: STORLEK.axelTitel, weight: 500 }, 3) : [];
  const H = axelY + 30 + xRader.length * 16 + (xRader.length ? 4 : 0);
  const svg = ram.svg(W, H);
  pkt.forEach((p) => { p.py = cy + p.dy; });

  const halo = (t) => t.attr("stroke", "#fff").attr("stroke-width", 4).attr("stroke-linejoin", "round").style("paint-order", "stroke");
  const text = (g, x, y, t, { size = 12, weight = 500, fill = FARG.ink, anchor = "start" } = {}) =>
    halo(g.append("text").attr("x", x).attr("y", y).attr("text-anchor", anchor).attr("font-family", TYP.ui)
      .attr("font-size", size).attr("font-weight", weight).attr("fill", fill).style("font-variant-numeric", "tabular-nums").text(t));

  // ── Intervall med innebörd: flera med var sin ton (SCB:s skala), etiketten under ──
  if (bands) {
    const [d0, d1] = xs.domain();
    bands.forEach((b) => {
      const a = xs(Math.max(b.from ?? d0, d0)), e = xs(Math.min(b.to ?? d1, d1));
      if (e <= a) return;
      if (b.fill) svg.append("rect").attr("x", a).attr("width", e - a).attr("y", cy - svarmH).attr("height", 2 * svarmH).attr("fill", b.fill);
      // Fält med namn får en klammer under svärmen över hela sitt omfång, namnet under klammerns mitt
      // (2026-12-01, Robin: "klamrar över områdena … så man förstår vilka som ingår")
      if (b.label) {
        const f = b.labelFill || FARG.text, ky = cy + svarmH + 7, x0 = a + 3, x1 = e - 3, m = (a + e) / 2;
        svg.append("path").attr("fill", "none").attr("stroke", f).attr("stroke-opacity", 0.75).attr("stroke-width", 1.1)
          .attr("stroke-linejoin", "round")
          .attr("d", `M${x0},${ky - 5}V${ky}H${m - 4}l4,4l4,-4H${x1}V${ky - 5}`);
        svg.append("text").attr("x", m).attr("y", ky + 18).attr("text-anchor", "middle")
          .attr("font-family", TYP.ui).attr("font-size", 11.5).attr("font-weight", 500).attr("fill", f).text(b.label);
      }
    });
  }
  if (band) {
    const a = xs(Math.max(band.from, xs.domain()[0])), b = xs(Math.min(band.to, xs.domain()[1]));
    svg.append("rect").attr("x", a).attr("width", Math.max(0, b - a)).attr("y", cy - svarmH).attr("height", 2 * svarmH)
      .attr("fill", "#eef0ed").attr("rx", 3);
    if (band.label) svg.append("text").attr("x", (a + b) / 2).attr("y", cy + svarmH + 16).attr("text-anchor", "middle")
      .attr("font-family", TYP.ui).attr("font-size", 11.5).attr("font-weight", 500).attr("fill", FARG.text).text(band.label);
  }

  // ── Axel ──
  svg.append("line").attr("x1", L).attr("x2", R).attr("y1", cy).attr("y2", cy).attr("stroke", "#e3e6e4").attr("stroke-width", 1);
  const gx = svg.append("g").attr("transform", `translate(0,${axelY})`)
    .call(d3.axisBottom(xs).tickValues(ticks).tickFormat(axelFmt(format)).tickSize(5));
  stilXAxel(gx);
  xRader.forEach((t, i) => xTitel(svg, { x: (L + R) / 2, y: axelY + 42 + i * 16, text: t }));

  // ── Genomsnittet ──
  if (ref && ref.value != null) {
    const px = xs(+ref.value);
    const nere = refLage && refLage.nere;
    svg.append("line").attr("x1", px).attr("x2", px)
      .attr("y1", nere ? toppH : refY + 5).attr("y2", nere ? cy + svarmH + 6 : cy + svarmH)
      .attr("stroke", REF).attr("stroke-width", 1.1).attr("stroke-dasharray", "5,4");
  }

  // ── Punkterna ──
  const gP = svg.append("g");
  pkt.filter((p) => p.t < 2).sort((a, b) => a.t - b.t).forEach((p) => {
    gP.append("circle").attr("cx", p.px).attr("cy", p.py).attr("r", p.r)
      .attr("fill", p.t === 1 ? ton : GRA).attr("fill-opacity", p.t === 1 ? 0.95 : 0.8).attr("stroke", "#fff").attr("stroke-width", 0.8);
  });

  // ── Den valda posten, hanteln mot jämförelsen och etiketterna ──
  if (pv) {
    const g = svg.append("g");
    if (ring) {
      g.append("line").attr("x1", ring.px).attr("x2", pv.px).attr("y1", cy).attr("y2", cy)
        .attr("stroke", color).attr("stroke-opacity", 0.38).attr("stroke-width", 5).attr("stroke-linecap", "round");
      g.append("circle").attr("cx", ring.px).attr("cy", cy).attr("r", ring.r).attr("fill", "#fff").attr("stroke", REF).attr("stroke-width", 1.8);
      if (jamfor.label) {
        const w = matText(jamfor.label, REFST);
        const tx = inom(ring.px, L + w / 2, R - w / 2);
        g.append("line").attr("x1", ring.px).attr("x2", ring.px).attr("y1", cy + ring.r + 2).attr("y2", cy + svarmH + 6)
          .attr("stroke", REF).attr("stroke-width", 1);
        text(g, tx, cy + svarmH + 19, jamfor.label, { size: 11.5, fill: REF, anchor: "middle" });
      }
    }
    g.append("line").attr("x1", pv.px).attr("x2", pv.px).attr("y1", etikettH + 5).attr("y2", cy - pv.r - 2).attr("stroke", color).attr("stroke-width", 1.3);
    g.append("circle").attr("cx", pv.px).attr("cy", cy).attr("r", pv.r + 4.5).attr("fill", color).attr("fill-opacity", 0.16);
    g.append("circle").attr("cx", pv.px).attr("cy", cy).attr("r", pv.r).attr("fill", color).attr("stroke", "#fff").attr("stroke-width", 2);
    // Namnet centrerat över förbindelsen (vid kanten hålls det inom figuren)
    const fargNamn = d3.color(color).darker(0.35).formatHex();
    etikett.forEach((t, i) => text(g, etikettX, 15 + i * 16, t, { ...NAMN, fill: fargNamn, anchor: "middle" }));
  }
  // Referensens förklaring ritas sist
  if (refLage) text(svg, refLage.x, refLage.nere ? cy + svarmH + 19 : refY, ref.label, { ...REFST, fill: REF, anchor: refLage.anchor });

  // ── Pekaren ──
  const gH = svg.append("g").style("pointer-events", "none");
  let nu = null;
  const narmast = (mx, my) => {
    let b = null, bd = 22 * 22;
    pkt.forEach((p) => { const d = (p.px - mx) ** 2 + (p.py - my) ** 2; if (d < bd) { bd = d; b = p; } });
    return b;
  };
  const visa = (p) => {
    if (p === nu) return;
    nu = p;
    gH.selectAll("*").remove();
    if (!p) { avlasning.rensa(); yta.style("cursor", null); return; }
    gH.append("circle").attr("cx", p.px).attr("cy", p.py).attr("r", p.r + 3.2).attr("fill", "none").attr("stroke", FARG.ink).attr("stroke-width", 1.6);
    const valbar = onSelect && p !== pv;
    yta.style("cursor", valbar ? "pointer" : null);
    avlasning.visa(tooltipHtml(
      `${p.d[label]}${group && p.d[group] ? `<br><span style="font-weight:400;color:${FARG.mjuk}">${p.d[group]}</span>` : ""}`,
      [{ namn: xLabel || "Värde", varde: format(+p.d[value]), farg: p.t === 2 ? color : p.t === 1 ? ton : GRA }],
      { extra: valbar ? "Klicka för att visa utbildningen" : p === pv && note ? versal(note) : null }));
  };
  // Referensen och jämförelsen: värdet visas när pekaren är på linjen eller ringen
  const visaRef = (vad) => {
    if (vad === nu) return;
    nu = vad; gH.selectAll("*").remove(); yta.style("cursor", null);
    const r = vad === "ref" ? ref : jamfor;
    avlasning.visa(tooltipHtml(r.label || "Jämförelse", [{ namn: xLabel || "Värde", varde: format(+r.value), farg: REF }]));
  };
  const flytta = (e) => {
    const [mx, my] = d3.pointer(e);
    const p = narmast(mx, my);
    if (p) return visa(p);
    if (ring && Math.abs(mx - ring.px) < 9 && Math.abs(my - cy) < 12) return visaRef("jamfor");
    if (ref && ref.value != null && Math.abs(mx - xs(+ref.value)) < 6) return visaRef("ref");
    visa(null);
  };
  const yta = svg.append("rect").attr("x", L - 8).attr("y", refY - 12).attr("width", R - L + 16).attr("height", cy + svarmH + 8 - (refY - 12)).attr("fill", "transparent")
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
