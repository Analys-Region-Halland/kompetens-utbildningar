// =============================================================================
// HANTEL — två värden per rad: förändring mellan två tidpunkter eller jämförelse mellan två
// enheter. Ny 2026-11-16, motsvarar figur 4.4 i den publicerade rapporten Kompetens i Halland
// (sysselsättningsgrad 2020 och 2023 per utbildningsnivå och födelseregion).
//
// Datan är lång (en rad per tidpunkt eller enhet); modulen parar ihop start och slut:
//
//   hantel(data, {
//     label: "fodelseregion",          // radens etikett
//     group: "utbildningsniva",        // sektioner (valfritt)
//     groupOrder: [...], rowOrder: [...],
//     value: "värde", time: "år",
//     from: 2020, to: 2025,            // de två tidpunkterna eller enheterna
//     colors: ["#00664D"], colorNeg: "#A51300",
//     formatValue, diffUnit: "procentenheter",
//     xLabel, title, subtitle, caption, logo
//   })
//
// FORMEN (2026-12-02). Robin: "Jag gillar inte när vi kör clevelandplot när det gäller
// förändring ... Jag vill hellre ha en pil som går från startår till slutår", och punkter som
// sitter ihop för riket och Halland är otydliga. Hanteln (ring, band, punkt) säger inte vilken
// ände som är vilken utan en förklaring, och när ändarna är två enheter ser den ut som en
// förändring från den ena till den andra. Därför tre former:
//
//   form: "auto"       // standard: "pil" när from och to är tidpunkter (tal eller text som börjar
//                      // med ett årtal), annars "referens"
//   form: "pil"        // FÖRÄNDRING. En pil från startvärdet till slutvärdet: riktningen syns i
//                      // pilen själv. Årtalen står över den första pilen som rymmer dem (som
//                      // Datawrappers "Label first arrow"), startvärdet vid svansen och slutvärdet
//                      // vid spetsen. Minskningar i colorNeg. Axeln omsluter värdena.
//   form: "referens"   // TVÅ ENHETER (Halland och riket, en bransch och hela länet). Radens värde
//                      // (to) är en stapel från noll i seriefärgen, jämförelsevärdet (from) ett
//                      // lodrätt streck i startColor. Inget binder ihop dem, så figuren ser inte ut
//                      // som en förändring. Värdena står i två kolumner till höger, med markörerna
//                      // i kolumnrubriken, och axeln börjar vid noll.
//   form: "hantel"     // den tidigare formen (ofylld ring, band, fylld punkt)
//   columnLabels: { from: "Riket", to: "Halland" }   // kolumnrubriker i referensformen
//                      // (standard: namnen i from och to)
//
// Tillägg 2026-11-17 (slutgenomgången av kapitel 01):
//     labelAlign: "left"     // radetiketterna vänsterställs under sektionsrubriken i stället
//                            // för att högerställas mot plotytan.
//     labelPosition: "auto"  // "side" = etikettkolumn till vänster, "above" = etiketten på egen
//                            // rad ovanför raden. "auto" väljer "above" på smala skärmar när
//                            // etiketterna inte ryms i kolumnen.
//     negLabel               // förklaringens text för slutvärden som är lägre än startvärdet
//                            // (hantelformen; standard "<to>, lägre än <from>")
//     valueMax               // tak för värdeaxeln när den rundas uppåt, t.ex. 100 för procentandelar
//   Långa etiketter radbryts alltid (brytEtikett) och sticker aldrig ut ur grafytan.
//
// Tillägg 2026-11-18:
//     bold: ["Halland"]      // rader som lyfts fram: fet etikett och ett svagt band bakom raden
//
// Tillägg 2026-11-19: namnen på start- och slutvärdet färgas i undertiteln när de står där
// (grafRam.js). subtitleKeys: { Riket: "rikets" } lägger till ord att leta efter;
// legendInSubtitle: false stänger av färgningen.
// =============================================================================

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import { addExportButton } from "../lib/exportSvg.js";
import {
  skapaRam, TYP, FARG, STORLEK, SERIEFARGER, matText, tooltipHtml, axelFmt, autoFmt, ritbredd, arSmal, brytEtikett,
  legendChips, medNycklar, panelRam, textFarg, VANSTER } from "../lib/grafRam.js";

// Pilens mått: spetsens längd och halva bredd, skaftets tjocklek
const PIL = { spets: 10, halv: 5.5, skaft: 2.6 };
// Referensformen: stapelns höjd och streckets överhäng ovanför och under stapeln
const REF = { stapel: 14, overhang: 6, streck: 3 };

export function hantel(data, {
  label = "namn",
  group = null,
  groupOrder = null,
  rowOrder = null,
  value = "värde",
  time = "år",
  from = null,
  to = null,
  form = "auto",
  columnLabels = null,
  colors = SERIEFARGER,
  colorNeg = "#A51300",
  startColor = null,        // standard: Blå 1 när startvärdet är riket, annars Svart (genomsnitt, tidigare år)
  formatValue = null,
  diffUnit = null,
  xLabel = null,
  domain = "auto",
  title = null,
  subtitle = null,
  caption = null,
  width = null,
  rowHeight = 40,
  labelAlign = "left",      // sedan 2026-12-01: vänsterställt på vänsterlinjen ("right" = mot raden)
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
  const arTid = (v) => typeof v === "number" || /^\s*\d{4}/.test(String(v));
  const FORM = form !== "auto" ? form : (arTid(t0) && arTid(t1) ? "pil" : "referens");
  const arPil = FORM === "pil", arRef = FORM === "referens", arHantel = !arPil && !arRef;
  // Riket har samma färg i hela rapporten (Blå 1, 2026-12-01)
  if (startColor == null) startColor = /^riket/i.test(String(t0)) ? "#004990" : "#000000";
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

  // ── Ram och förklaring ──
  const ram = skapaRam({ title, subtitle, caption });
  const avlasning = ram.avlasning();
  const sammaFarg = colorNeg === farg;
  if (arHantel) {
    // Ring = startvärdet, punkt = slutvärdet. Står båda namnen i undertiteln färgas de
    // där och legenden behåller bara förklaringen av slutvärden som är lägre (grafRam.js).
    const legend = legendChips(ram, { keys: subtitleKeys, aktiv: legendInSubtitle });
    const harUpp = sammaFarg || rader.some((r) => r.slut >= r.start);
    legend.satt(
      [{ namn: String(t0), farg: startColor, form: "ring" },
       { namn: String(t1), farg: harUpp ? farg : colorNeg, form: "punkt", valfri: !harUpp,
         etikett: harUpp ? null : (negLabel || `${t1}, lägre än ${t0}`) }],
      !sammaFarg && harUpp && rader.some((r) => r.slut < r.start)
        ? [{ namn: negLabel || `${t1}, lägre än ${t0}`, farg: colorNeg, form: "punkt" }] : []
    );
  } else if (arRef && legendInSubtitle) {
    // Kolumnrubrikerna i figuren förklarar stapeln och strecket. Namnen färgas också i
    // undertiteln när de står där, men ingen legend läggs till.
    ram.setNycklar(medNycklar([
      { namn: String(t1), farg, form: "stapel", valfri: true },
      { namn: String(t0), farg: startColor, form: "streck", valfri: true }], subtitleKeys));
  }
  // Pilformen behöver ingen förklaring: årtalen står över den första pilen.

  // ── Layout ──
  // Etiketterna står i en kolumn till vänster (höger- eller vänsterställda) och radbryts
  // när de inte ryms. På smala skärmar står de i stället på en egen rad ovanför raden.
  const ETIK = { size: 13, weight: 500 }, ETIK_H = 15;
  const VARDE = { size: 12, weight: 700 }, VARDE_START = { size: 11.5, weight: 400 };
  const vansterstalld = labelAlign === "left";
  const langst = Math.max(60, ...rader.map((r) => matText(String(r.namn), ETIK)));
  const tak = W * (smal || vansterstalld ? 0.4 : 0.3);

  // Referensformen: två värdekolumner till höger, radens värde först och jämförelsevärdet sedan
  const KOL = { size: 12, weight: 700 }, MARK = 14;
  const kolNamn = { to: String(columnLabels?.to ?? t1), from: String(columnLabels?.from ?? t0) };
  const kolW = arRef ? {
    to: Math.max(matText(kolNamn.to, KOL) + MARK + 5, ...rader.map((r) => matText(fmt(r.slut), VARDE))),
    from: Math.max(matText(kolNamn.from, KOL) + MARK + 5, ...rader.map((r) => matText(fmt(r.start), VARDE_START)))
  } : null;
  const KOLGAP = 18;
  const kolX = arRef ? { from: W - 14, to: W - 14 - kolW.from - KOLGAP } : null;   // högerkanter

  // Etiketten ovanför raden på smal skärm när den inte ryms i kolumnen, och i referensformen
  // också när kolumnen och värdekolumnerna tillsammans lämnar mindre än 45 procent åt staplarna
  const sidoPlot = arRef ? (kolX.to - kolW.to - 22) - (VANSTER + Math.min(tak, langst) + 18) : Infinity;
  const ovan = labelPosition === "above" || (labelPosition === "auto" && smal && (langst > tak || sidoPlot < W * 0.45));
  const etikettW = ovan ? 0 : Math.min(tak, langst);
  const left = ovan ? VANSTER : VANSTER + etikettW + 16;

  const vardeW = arRef ? 0 : Math.max(...rader.flatMap((r) => [matText(fmt(r.start), VARDE_START), matText(fmt(r.slut), VARDE)])) + 14;
  const plotL = arRef ? left + 2 : left + vardeW;
  const plotR = arRef ? kolX.to - kolW.to - 22 : W - 18 - vardeW;
  const alla = rader.flatMap((r) => [r.start, r.slut]);
  const xs = d3.scaleLinear().range([plotL, plotR]);
  if (Array.isArray(domain)) xs.domain(domain);
  else if (arRef) xs.domain([Math.min(0, d3.min(alla)), Math.max(0, d3.max(alla))]).nice(6);   // staplar börjar vid noll
  else { const [a, b] = d3.extent(alla); const pad = Math.max((b - a) * 0.06, 0.5); xs.domain([a - pad, b + pad]).nice(6); }
  // valueMax: axeln går aldrig över ett tak som måttet inte kan passera (100 procent)
  if (valueMax != null && xs.domain()[1] > valueMax) xs.domain([xs.domain()[0], valueMax]);
  const ticks = xs.ticks(smal ? 4 : 6);

  const top = arRef || xLabel ? 34 : 12, rubrikH = 36, gruppGap = 16;
  // Pilformen: årtalen står över den första pilen, i ett eget band som gör första raden högre
  const AR_BAND = arPil ? 14 : 0;
  let yy = top;
  const layout = [], paneler = [];
  grupper.forEach((g, gi) => {
    const start = yy;
    if (g.namn != null) yy += rubrikH;
    g.rader.forEach((r, ri) => {
      const etikett = brytEtikett(r.namn, ovan ? W - 40 : etikettW, ETIK, 2);
      const band = gi === 0 && ri === 0 ? AR_BAND : 0;
      // Radhöjd: etikettraden ovanför läggs till, och tvåradiga etiketter i kolumnen får mer luft
      const h = band + (ovan ? rowHeight - 6 + etikett.length * ETIK_H : (etikett.length > 1 ? Math.max(rowHeight, 46) : rowHeight));
      // dy: radens mittlinje i förhållande till radens mitt (nedflyttad när etiketten står ovanför
      // och när årtalsbandet ligger ovanför pilen)
      layout.push({ ...r, y: yy + h / 2, h, etikett, dy: (ovan ? (etikett.length * ETIK_H) / 2 - 1 : 0) + band / 2, forst: ri === 0 });
      yy += h;
    });
    if (g.namn != null) { yy += 6; paneler.push({ namn: g.namn, y0: start, y1: yy }); yy += gi < grupper.length - 1 ? gruppGap : 0; }
  });
  const botten = yy, H = botten + 34;
  const svg = ram.svg(W, H);

  // ── Sektioner, grid och axel ──
  // Grupperna (2026-12-01): inramade i stället för tonade, rubriken i vanlig skrift (panelRam i grafRam.js)
  paneler.forEach((p) => panelRam(svg, { x: 0, y: p.y0, w: W - 8, h: p.y1 - p.y0, namn: p.namn }));
  ticks.forEach((tv) => {
    const px = xs(tv), noll = arRef && Math.abs(tv) < 1e-9;
    if (!noll) svg.append("line").attr("x1", px).attr("x2", px).attr("y1", top - 4).attr("y2", botten)
      .attr("stroke", FARG.grid).attr("stroke-width", 0.8).attr("stroke-dasharray", "4,4");
    svg.append("text").attr("x", px).attr("y", botten + 18).attr("text-anchor", "middle")
      .attr("font-family", TYP.ui).attr("font-size", STORLEK.tick).attr("fill", FARG.text)
      .style("font-variant-numeric", "tabular-nums").text(axelFmt(fmt)(tv));
  });
  // Staplarnas nollinje, bara genom raderna så att den inte skär gruppernas rubriker
  // Står etiketten ovanför raden ritas nollinjen bara i stapelns höjd, så att den inte skär texten
  if (arRef) {
    const hojd = REF.stapel / 2 + REF.overhang;
    const spann = ovan ? layout.map((r) => [r.y + r.dy - hojd, r.y + r.dy + hojd])
      : group
      ? grupper.map((g) => { const rs = layout.filter((r) => r.grupp === g.namn); const s = rs[rs.length - 1]; return [rs[0].y - rs[0].h / 2, s.y + s.h / 2]; })
      : [[top - 4, botten]];
    spann.forEach(([a, b]) => svg.append("line").attr("x1", xs(0)).attr("x2", xs(0)).attr("y1", a).attr("y2", b)
      .attr("stroke", FARG.noll).attr("stroke-width", 1));
  }
  // Axeltiteln på vänsterlinjen, som y-titlarna i övriga figurer (2026-12-01)
  if (xLabel) svg.append("text").attr("x", VANSTER)
    .attr("y", top - 14).attr("font-family", TYP.ui)
    .attr("font-size", STORLEK.yTitel).attr("font-weight", 500).attr("fill", FARG.text).text(xLabel);

  // Referensformen: kolumnrubriker med samma markör som i figuren (stapel och streck)
  if (arRef) {
    const rubrik = (hoger, namn, f, ritaMarkor) => {
      const tw = matText(namn, KOL);
      const g = svg.append("g").attr("transform", `translate(${hoger - tw - MARK - 5},${top - 14})`);
      ritaMarkor(g);
      g.append("text").attr("x", MARK + 5).attr("font-family", TYP.ui).attr("font-size", KOL.size)
        .attr("font-weight", KOL.weight).attr("fill", textFarg(f)).text(namn);
    };
    rubrik(kolX.to, kolNamn.to, farg, (g) => g.append("rect").attr("x", 0).attr("y", -8).attr("width", MARK).attr("height", 8).attr("fill", farg));
    rubrik(kolX.from, kolNamn.from, startColor, (g) => g.append("line").attr("x1", MARK / 2).attr("x2", MARK / 2)
      .attr("y1", -11).attr("y2", 2).attr("stroke", startColor).attr("stroke-width", REF.streck));
  }

  // Pilformen: årtalen över den första pilen (Datawrappers "Label first arrow"), i bandet ovanför
  // den. Ryms de inte centrerade över svansen och spetsen ställs de utåt från pilens mitt.
  const AR = { size: 11.5, weight: 700 };
  const arRad = arPil ? layout[0] : null;

  // ── Rader ──
  const fetaRader = new Set([].concat(bold || []).map(String));
  const tecken = (v) => (v > 0 ? "+" : v < 0 ? "−" : "±");
  layout.forEach((r) => {
    const g = svg.append("g").attr("transform", `translate(0,${r.y})`);
    const upp = r.slut >= r.start, c = arRef || upp ? farg : colorNeg;
    const x0 = xs(r.start), x1 = xs(r.slut);
    const linjeV = ovan || vansterstalld ? VANSTER : left - 6;
    const fet = fetaRader.has(String(r.namn));
    if (fet) g.append("rect").attr("x", 0).attr("width", W - 8).attr("y", -r.h / 2 + 1).attr("height", r.h - 2).attr("rx", 6).attr("fill", "#e3f4e2");
    if (!r.forst) g.append("line").attr("x1", linjeV).attr("x2", W - 14).attr("y1", -r.h / 2).attr("y2", -r.h / 2).attr("stroke", "#d6d6d6");
    // Etiketten: en eller två rader, i kolumnen (centrerad i höjdled) eller på egen rad överst
    const etikettX = ovan || vansterstalld ? VANSTER : left - 16;
    // I kolumnen står etiketten i höjd med raden (r.dy: under årtalsbandet i pilformens första rad)
    const forstaY = ovan ? -r.h / 2 + 15 : r.dy - ((r.etikett.length - 1) * ETIK_H) / 2 + 4.5;
    r.etikett.forEach((t, j) => g.append("text").attr("x", etikettX).attr("y", forstaY + j * ETIK_H)
      .attr("text-anchor", ovan || vansterstalld ? "start" : "end")
      .attr("font-family", TYP.ui).attr("font-size", 13).attr("font-weight", fet ? 700 : 500).attr("fill", FARG.ink).text(t));
    const m = g.append("g").attr("transform", `translate(0,${r.dy})`);   // markeringen och dess värden
    let markera = () => {}, avmarkera = () => {};

    if (arRef) {
      // Stapel från noll för radens värde, lodrätt streck för jämförelsevärdet. Strecket har en
      // vit kant så att det syns också där det skär stapeln.
      const nx = xs(0);
      const stapel = m.append("rect").attr("x", Math.min(nx, x1)).attr("width", Math.max(1, Math.abs(x1 - nx)))
        .attr("y", -REF.stapel / 2).attr("height", REF.stapel).attr("fill", c);
      const sh = REF.stapel / 2 + REF.overhang;
      m.append("line").attr("x1", x0).attr("x2", x0).attr("y1", -sh - 1).attr("y2", sh + 1)
        .attr("stroke", "#fff").attr("stroke-width", REF.streck + 2.5);
      const streck = m.append("line").attr("x1", x0).attr("x2", x0).attr("y1", -sh).attr("y2", sh)
        .attr("stroke", startColor).attr("stroke-width", REF.streck);
      m.append("text").attr("x", kolX.to).attr("dy", "0.35em").attr("text-anchor", "end")
        .attr("font-family", TYP.ui).attr("font-size", VARDE.size).attr("font-weight", VARDE.weight).attr("fill", FARG.ink)
        .style("font-variant-numeric", "tabular-nums").text(fmt(r.slut));
      m.append("text").attr("x", kolX.from).attr("dy", "0.35em").attr("text-anchor", "end")
        .attr("font-family", TYP.ui).attr("font-size", VARDE_START.size + 0.5).attr("fill", FARG.ink)
        .style("font-variant-numeric", "tabular-nums").text(fmt(r.start));
      markera = () => { stapel.attr("stroke", FARG.ink).attr("stroke-width", 1.2); streck.attr("stroke-width", REF.streck + 1); };
      avmarkera = () => { stapel.attr("stroke", null); streck.attr("stroke-width", REF.streck); };
    } else if (arPil) {
      // Skaftet slutar där spetsen börjar. Är pilen kortare än spetsen krymper spetsen, och
      // står värdet still ritas en kort lodrät stapel i stället för en pil.
      const dx = x1 - x0, len = Math.abs(dx), dir = dx >= 0 ? 1 : -1;
      const spets = Math.min(PIL.spets, len);
      let skaft = null, spetsEl;
      if (len < 0.75) {
        spetsEl = m.append("rect").attr("x", x1 - 1.5).attr("width", 3).attr("y", -PIL.halv).attr("height", PIL.halv * 2).attr("fill", c);
      } else {
        if (len > spets + 0.5) skaft = m.append("line").attr("x1", x0).attr("x2", x1 - dir * spets)
          .attr("stroke", c).attr("stroke-width", PIL.skaft);
        spetsEl = m.append("path").attr("d", `M${x1},0 L${x1 - dir * spets},${-PIL.halv} L${x1 - dir * spets},${PIL.halv} Z`).attr("fill", c);
      }
      // Startvärdet bakom svansen, slutvärdet framför spetsen
      m.append("text").attr("x", x0 - dir * 7).attr("dy", "0.35em").attr("text-anchor", dir > 0 ? "end" : "start")
        .attr("font-family", TYP.ui).attr("font-size", VARDE_START.size).attr("fill", FARG.mjuk).style("font-variant-numeric", "tabular-nums").text(fmt(r.start));
      m.append("text").attr("x", x1 + dir * 7).attr("dy", "0.35em").attr("text-anchor", dir > 0 ? "start" : "end")
        .attr("font-family", TYP.ui).attr("font-size", VARDE.size).attr("font-weight", VARDE.weight).attr("fill", c).style("font-variant-numeric", "tabular-nums").text(fmt(r.slut));
      if (r === arRad) {
        const w0 = matText(String(t0), AR), w1 = matText(String(t1), AR);
        const centrerad = len >= (w0 + w1) / 2 + 8;
        const mitt = (x0 + x1) / 2;
        // Centrerade över svansen och spetsen, annars utåt från mitten (svansens årtal på svanssidan)
        const pos = centrerad
          ? [[x0, "middle", t0], [x1, "middle", t1]]
          : [[mitt - 4 * dir, dir > 0 ? "end" : "start", t0], [mitt + 4 * dir, dir > 0 ? "start" : "end", t1]];
        pos.forEach(([px, anchor, t]) => m.append("text").attr("x", px).attr("y", -PIL.halv - 7)
          .attr("text-anchor", anchor).attr("font-family", TYP.ui).attr("font-size", AR.size)
          .attr("font-weight", AR.weight).attr("fill", FARG.ink).text(String(t)));
      }
      markera = () => { if (skaft) skaft.attr("stroke-width", PIL.skaft + 1.2); spetsEl.attr("transform", `translate(${x1},0) scale(1.25) translate(${-x1},0)`); };
      avmarkera = () => { if (skaft) skaft.attr("stroke-width", PIL.skaft); spetsEl.attr("transform", null); };
    } else {
      // Hantelformen (före 2026-12-02): band, ofylld ring för startvärdet och fylld punkt för slutvärdet
      m.append("line").attr("x1", x0).attr("x2", x1).attr("stroke", c).attr("stroke-opacity", 0.5).attr("stroke-width", 5).attr("stroke-linecap", "round");
      m.append("circle").attr("cx", x0).attr("r", 4.6).attr("fill", "#fff").attr("stroke", startColor).attr("stroke-width", 2);
      const slutPunkt = m.append("circle").attr("cx", x1).attr("r", 5.8).attr("fill", c).attr("stroke", "#fff").attr("stroke-width", 1.4);
      m.append("text").attr("x", x0 + (upp ? -11 : 11)).attr("dy", "0.35em").attr("text-anchor", upp ? "end" : "start")
        .attr("font-family", TYP.ui).attr("font-size", 11.5).attr("fill", FARG.mjuk).style("font-variant-numeric", "tabular-nums").text(fmt(r.start));
      m.append("text").attr("x", x1 + (upp ? 12 : -12)).attr("dy", "0.35em").attr("text-anchor", upp ? "start" : "end")
        .attr("font-family", TYP.ui).attr("font-size", 12).attr("font-weight", 700).attr("fill", c).style("font-variant-numeric", "tabular-nums").text(fmt(r.slut));
      markera = () => slutPunkt.attr("r", 7.6);
      avmarkera = () => slutPunkt.attr("r", 5.8);
    }

    g.append("rect").attr("x", 0).attr("width", W).attr("y", -r.h / 2).attr("height", r.h).attr("fill", "transparent")
      .on("mouseenter", () => {
        markera();
        const diff = r.slut - r.start;
        const rubrikText = `${r.grupp ? r.grupp + ", " : ""}${String(r.namn).toLowerCase()}`;
        const rad0 = { namn: arRef ? kolNamn.from : String(t0), varde: fmt(r.start), farg: startColor };
        const rad1 = { namn: arRef ? kolNamn.to : String(t1), varde: fmt(r.slut), farg: c };
        const skillnad = `${arRef ? "Skillnad" : "Förändring"}: ${tecken(diff)}${fmt(Math.abs(diff))}${diffUnit ? " " + diffUnit : ""}`;
        avlasning.visa(tooltipHtml(rubrikText, arRef ? [rad1, rad0] : [rad0, rad1], { extra: skillnad }));
      })
      .on("mouseleave", () => { avmarkera(); avlasning.rensa(); });
  });

  if (altText) svg.attr("aria-label", altText);
  addExportButton(ram.container, svg.node(), { title, subtitle, caption, width: W, height: H, altText, info, logo });
  return ram.container.node();
}
