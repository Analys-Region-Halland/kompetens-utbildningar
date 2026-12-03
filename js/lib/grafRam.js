// =============================================================================
// GRAFRAM — gemensam ram, typografi och reglage för alla grafmoduler.
//
// Alla moduler bygger sin figur i samma skal så att rapporten får ETT
// grafspråk (Our World in Data / kommundata-stil):
//
//   .graf-container
//     .graf-header      titel (Source Serif 4), undertitel, verktyg uppe till höger
//     (avlasning()      valfri tooltip vid pekaren för hover-värden)
//     .graf-body        svg + tooltip + rullgardinsmenyer
//     .graf-footer      .graf-controls (väljare: region, år …) + källrad
//
// Reglage som alla moduler delar:
//   yTitel()     horisontell y-titel ovanför y-axeln; blir en rullgardin när
//                grafen har flera mått (enhet väljs genom att klicka på titeln)
//   valPill()    liten knapp med rullgardin i nedre raden (t.ex. region)
//   skapaTooltip() enhetlig tooltip
//
// All CSS ligger i style.scss (sektionen GRAFSYSTEM). Ingen modul injicerar
// egna <style>-block längre.
// =============================================================================

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";

// ── Typografi och färger (speglar style.scss) ──
// Region Hallands kontorstypsnitt (grafisk manual, 2026-12-01): bara Arial i figurerna, också i
// rubriken (Robin samma dag). Lexend Deca och Palatino Linotype används inte i figurerna.
export const TYP = {
  ui:    "Arial, 'Helvetica Neue', Helvetica, 'Liberation Sans', sans-serif",
  titel: "Arial, 'Helvetica Neue', Helvetica, 'Liberation Sans', sans-serif"
};

export const FARG = {
  ink:    "#000000",   // starkaste text i grafen (titel, x-axel)
  text:   "#000000",   // axeletiketter, y-titel
  mjuk:   "#000000",   // undertext, källa, nedtonade etiketter (svart, inga gråtoner)
  dampad: "#C1E8C4",   // nedtonade serier: Grön 3, ton i ton med Halland
  grid:   "#d6d6d6",   // streckade gridlinjer
  noll:   "#000000",   // nollinje / referens
  axel:   "#d6d6d6",   // x-axelns baslinje
  gron:   "#00664D",
  bla:    "#004990"
};

// Storlekar i SVG-pixlar (viewBox-enheter)
export const STORLEK = {
  tick: 12,        // y-axelns etiketter
  tickX: 12.5,     // x-axelns etiketter
  etikett: 12,     // direktetiketter vid linjeslut
  yTitel: 12,      // horisontell y-titel
  axelTitel: 12    // x-axeltitel
};

// ── Etiketter vid punkter (spridningsdiagram), version 2 (2026-12-01) ──
// Robin: "Vill alltid ha en connector till punkten i scatter, blir otydligt annars. Connectorerna
// ska ha riktigt snygg utformning och kunna anta olika vinklar för bästa placering."
// Varje etikett har alltid en ledlinje, i redaktionell stil (FT, NYT): ett rakt streck i valfri
// vinkel från punktens kant till en knäpunkt, sedan en kort vågrät ansats in mot texten, som står
// vertikalt centrerad på knäpunkten. Kandidaterna är 22 vinklar (var 15:e grad, aldrig lodrätt)
// gånger upp till nio avstånd; alla prövas och den med lägst straff vinner (inte första lediga).
// Spärrar: utanför ritytan, krock med en placerad etikett, ledlinje genom en etikett. Straff: täckta
// punkter (vikt), ledlinje genom en punkt eller över en annan ledlinje, text närmare en annan punkt
// än den egna, längd, branta vinklar och riktning in mot trängseln (bort från grannarna, annars
// snett uppåt höger). De viktigaste placeras först (prio), sedan prövas alla om två varv. maste
// (Halland, det valda) visas alltid: spärrarna blir höga straff för dem; övriga som inte får plats
// visas inte (de syns vid hovring). Långa namn bryts på högst tre rader, inget ord kapas.
//   placeraEtiketter(poster, { granser: { x0, x1, y0, y1 }, hinder: [{ x, y, r }], upptaget: [box] })
//   poster: [{ px, py, r, text, stil: { size, weight }, maxB, prio, maste }]
//   ger samma poster med .lage = { x, y, anchor, rader, radH, box, size, streck } eller .lage = null;
//   streck = { d (SVG-väg), x1, y1, ex, ey, x2, y2 }; rita med ritaLedlinje.
export const LEDLINJE = { ansats: 5, glapp: 3, bredd: 0.9, kontur: 3 };
export function placeraEtiketter(poster, { granser, hinder = [], upptaget = [], avstand = [14, 20, 28, 38, 50, 64, 80, 100, 125] } = {}) {
  const krock = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
  const korsar = (a, b) => {                           // två sträckor skär varandra
    const k = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    const A = [a[0], a[1]], B = [a[2], a[3]], C = [b[0], b[1]], D = [b[2], b[3]];
    return k(A, B, C) * k(A, B, D) < 0 && k(C, D, A) * k(C, D, B) < 0;
  };
  const iRuta = (x, y, b) => x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1;
  const skarRuta = (s, b) => iRuta(s[0], s[1], b) || iRuta(s[2], s[3], b) ||
    korsar(s, [b.x0, b.y0, b.x1, b.y0]) || korsar(s, [b.x1, b.y0, b.x1, b.y1]) ||
    korsar(s, [b.x1, b.y1, b.x0, b.y1]) || korsar(s, [b.x0, b.y1, b.x0, b.y0]);
  const avstTillStracka = (px, py, s) => {
    const dx = s[2] - s[0], dy = s[3] - s[1], L2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((px - s[0]) * dx + (py - s[1]) * dy) / L2));
    return Math.hypot(px - s[0] - t * dx, py - s[1] - t * dy);
  };
  // Förberedelse per etikett: rader, mått, grannar och riktningen bort från trängseln
  const ordning = [...poster].sort((a, b) => (b.prio || 0) - (a.prio || 0)).map((e) => {
    const stil = e.stil || { size: 11.5, weight: 400 };
    // Bredden rymmer alltid det längsta ordet, så att inget ord kapas med "…"
    const langstaOrd = Math.max(...String(e.text).split(/\s+/).map((o) => matText(o, stil)));
    const rader = brytEtikett(String(e.text), Math.max(e.maxB || 140, langstaOrd + 1), stil, 3);
    const radH = Math.round(stil.size * 1.2);
    const w = Math.max(...rader.map((t) => matText(t, stil))), h = rader.length * radH;
    const andra = hinder.filter((p) => !(Math.abs(p.x - e.px) < 0.5 && Math.abs(p.y - e.py) < 0.5));
    let ax = 0, ay = 0;
    andra.forEach((p) => {
      const dx = e.px - p.x, dy = e.py - p.y, d = Math.hypot(dx, dy);
      if (d > 0 && d < 90) { const v = (90 - d) / 90; ax += dx / d * v; ay += dy / d * v; }
    });
    return { e, stil, rader, radH, w, h, andra, r0: e.r || 4, tryck: Math.min(1, Math.hypot(ax, ay) / 1.5), bort: Math.atan2(ay, ax), bast: null };
  });
  // Lagda etiketter: rutor och ledlinjer per ägare (upptaget har ingen ägare)
  const lagda = upptaget.map((b) => ({ agare: null, box: { ...b }, linjer: [] }));
  const sok = (P) => {
    const { e, w, h, andra, r0, tryck, bort } = P;
    const ovriga = lagda.filter((l) => l.agare !== P);
    const placerade = ovriga.map((l) => l.box), linjer = ovriga.flatMap((l) => l.linjer);
    const maxSteg = e.maste ? avstand.length : 5;
    let bast = null;
    for (let si = 0; si < maxSteg; si++) {
      const R = r0 + avstand[si];
      for (let gr = 0; gr < 360; gr += 15) {
        const t = gr * Math.PI / 180, c = Math.cos(t), s = Math.sin(t);
        if (Math.abs(s) > 0.97) continue;                        // aldrig rakt upp eller ned
        const sidor = c > 0.26 ? [1] : c < -0.26 ? [-1] : [1, -1];
        for (const sida of sidor) {
          const ex = e.px + R * c, ey = e.py + R * s;            // knäpunkten
          const fx = ex + sida * LEDLINJE.ansats;                // ansatsens slut
          const tx = fx + sida * LEDLINJE.glapp;                 // textens början
          const bx = sida > 0 ? tx : tx - w, by = ey - h / 2;
          const box = { x0: bx - 2, x1: bx + w + 2, y0: by - 1, y1: by + h + 1 };
          if (granser && (box.x0 < granser.x0 || box.x1 > granser.x1 || box.y0 < granser.y0 || box.y1 > granser.y1)) continue;
          const overlapp = placerade.filter((b) => krock(box, b)).length;   // sista utvägen för maste
          if (overlapp > 0 && !e.maste) continue;
          const sx = e.px + (r0 + 1.5) * c, sy = e.py + (r0 + 1.5) * s;
          const s1 = [sx, sy, ex, ey], s2 = [ex, ey, fx, ey];
          // Ledlinje genom en annan etikett, eller en annan ledlinje genom den här texten: spärr för
          // vanliga etiketter, högt straff för de som måste synas (annars kan de falla bort i smal bredd)
          const genomText = placerade.filter((b) => skarRuta(s1, b) || skarRuta(s2, b)).length + linjer.filter((l) => skarRuta(l, box)).length;
          if (!e.maste && genomText > 0) continue;
          // egen punkt under texten (kan hända vid lodräta vinklar)
          if (e.px + r0 > box.x0 && e.px - r0 < box.x1 && e.py + r0 > box.y0 && e.py - r0 < box.y1) continue;
          const tack = d3sum(andra.filter((p) => p.x + p.r > box.x0 && p.x - p.r < box.x1 && p.y + p.r > box.y0 && p.y - p.r < box.y1), (p) => p.vikt ?? 1);
          if (!e.maste && tack > 0) continue;
          const genom = andra.filter((p) => avstTillStracka(p.x, p.y, s1) < p.r + 2.5 || avstTillStracka(p.x, p.y, s2) < p.r + 1.5).length;
          if (!e.maste && genom > 0) continue;
          const kryss = linjer.filter((l) => korsar(l, s1) || korsar(l, s2)).length;
          if (!e.maste && kryss > 0) continue;
          // Tvetydighet: texten ska ligga närmare sin egen punkt än någon annan punkt
          const tillRuta = (x, y) => Math.hypot(Math.max(box.x0 - x, 0, x - box.x1), Math.max(box.y0 - y, 0, y - box.y1));
          const egen = tillRuta(e.px, e.py);
          const tvetydig = d3sum(andra.filter((p) => tillRuta(p.x, p.y) + 2 < egen), (p) => p.vikt ?? 1);
          // Riktning: bort från grannarna när det är trångt, annars helst snett uppåt höger (-40°)
          const mal = tryck > 0.15 ? bort : -40 * Math.PI / 180;
          const vinkel = (1 - Math.cos(t - mal)) / 2;                       // 0 rätt håll, 1 motsatt
          const lodrat = Math.max(0, Math.abs(s) - 0.8) * 40;               // brant ser stelt ut (75°: 6,6)
          const straff = overlapp * 400 + genomText * 120 + tack * 40 + genom * 30 + kryss * 60 + Math.min(tvetydig, 3) * 18 + avstand[si] * 0.45 + Math.max(0, (avstand[si] - 30) / 10) ** 2 * 3 + vinkel * (4 + 8 * tryck) + lodrat;
          if (!bast || straff < bast.straff) bast = { straff, box, bx, by, sida, sx, sy, ex, ey, fx, tx, s1, s2 };
        }
      }
      // Ett rent läge på kort avstånd: gå inte längre ut (avståndet straffas ändå, men det sparar tid)
      if (bast && bast.straff < avstand[si] * 0.45 + 6) break;
    }
    return bast;
  };
  const lagg = (P, b) => {
    const i = lagda.findIndex((l) => l.agare === P);
    if (i >= 0) lagda.splice(i, 1);
    P.bast = b;
    if (b) lagda.push({ agare: P, box: b.box, linjer: [b.s1, b.s2] });
  };
  // Först i prioritetsordning, sedan två omtag: varje etikett prövas om när alla andra ligger på
  // plats och flyttar om den hittar ett bättre läge (de först placerade tog annars de bästa
  // platserna även när en granne behövde dem mer). En etikett som inte fick plats prövas igen.
  ordning.forEach((P) => lagg(P, sok(P)));
  for (let varv = 0; varv < 2; varv++) {
    let andrat = false;
    ordning.forEach((P) => {
      const ny = sok(P);               // bästa läget givet alla andra (det nuvarande ingår bland kandidaterna)
      if (!ny) return;
      if (!P.bast || Math.abs(ny.ex - P.bast.ex) > 0.5 || Math.abs(ny.ey - P.bast.ey) > 0.5 || ny.sida !== P.bast.sida) andrat = true;
      lagg(P, ny);
    });
    if (!andrat) break;
  }
  const f = (v) => Math.round(v * 10) / 10;
  ordning.forEach((P) => {
    const b = P.bast;
    if (!b) { P.e.lage = null; return; }
    const streck = {
      d: `M${f(b.sx)},${f(b.sy)}L${f(b.ex)},${f(b.ey)}L${f(b.fx)},${f(b.ey)}`,
      x1: b.sx, y1: b.sy, ex: b.ex, ey: b.ey, x2: b.fx, y2: b.ey
    };
    P.e.lage = { x: b.tx, y: b.by, anchor: b.sida > 0 ? "start" : "end", rader: P.rader, radH: P.radH, box: b.box, streck, size: P.stil.size };
  });
  return poster;
}
const d3sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
// Ledlinjen: vit kontur under (håller isär den från punkter och rutnät), sedan ett tunt streck i
// etikettens färg med runda ändar och knä. g är en d3-markering; ger linjens element.
export function ritaLedlinje(g, streck, { farg = "#000000", bredd = LEDLINJE.bredd, klass = "label-connector", namn = null } = {}) {
  g.append("path").attr("class", klass + "-kontur").attr("d", streck.d).attr("fill", "none")
    .attr("stroke", "#ffffff").attr("stroke-width", bredd + LEDLINJE.kontur).attr("stroke-linecap", "round").attr("stroke-linejoin", "round")
    .attr("data-label", namn);
  return g.append("path").attr("class", klass).attr("d", streck.d).attr("fill", "none")
    .attr("stroke", farg).attr("stroke-width", bredd).attr("stroke-linecap", "round").attr("stroke-linejoin", "round")
    .attr("data-label", namn).attr("data-bredd", bredd);
}

// ── Vänsterlinjen (2026-12-01) ──
// Robin: rubriken, etiketterna och grupperna ska vara "vänsterställda i perfekt linje". Text som
// börjar till vänster i figuren (radetiketter, gruppernas rubriker, y-titeln, y-axelns tal) står på
// x = VANSTER, som style.scss lägger exakt under rubrikens indrag (.graf-svg-container). Ramar och
// markeringar av rader börjar på x = 0 och hänger alltså ut i marginalen.
export const VANSTER = 10;

// ── Grupper i en figur (hantel, lollipopRader, bro; 2026-12-01) ──
// Robin: "inte så stark bakgrund utan snarare tydligare inramning och MYCKET snyggare" rubrik, inga
// versaler. Gruppen är en vit yta med en kant i Grön 3; rubriken står överst till vänster i Arial
// fet 14 px, svart och i vanlig skrift, med samma korta markering i Grön 1 som kortradernas rubriker.
// Rubriken står på vänsterlinjen (ingen markering före, så att linjen blir obruten); ramen börjar på 0.
export const PANEL_STIL = { kant: "#C1E8C4", kantB: 1.5, rx: 8, rubrik: { size: 14, weight: 700 } };
export function panelRubrik(g, { namn, halo = false } = {}) {
  const t = g.append("text").attr("x", VANSTER).attr("y", 23)
    .attr("font-family", TYP.ui).attr("font-size", PANEL_STIL.rubrik.size).attr("font-weight", PANEL_STIL.rubrik.weight)
    .attr("fill", "#000000").text(namn);
  if (halo) t.attr("stroke", "#ffffff").attr("stroke-width", 5).attr("stroke-linejoin", "round").style("paint-order", "stroke");
  return g;
}
export function panelRam(svg, { x, y, w, h, namn = null }) {
  const b = PANEL_STIL.kantB;
  svg.append("rect").attr("x", x + b / 2).attr("y", y + b / 2).attr("width", w - b).attr("height", h - b).attr("rx", PANEL_STIL.rx)
    .attr("fill", "#ffffff").attr("stroke", PANEL_STIL.kant).attr("stroke-width", b);
  if (namn != null) panelRubrik(svg.append("g").attr("transform", `translate(0,${y})`), { namn });
}

// Standardpalett för serier: Region Hallands grön och blå först
export const SERIEFARGER = ["#00664D", "#004990", "#FF7E00", "#433C9D", "#2DB8F6", "#A51300", "#895B42"];

// Kapitlets accentfärg (från --accent på .kr-rapport). Faller tillbaka på grön.
export function accentFarg(el) {
  try {
    const node = el && el.node ? el.node() : el;
    const v = getComputedStyle(node || document.body).getPropertyValue("--accent").trim();
    return v || FARG.gron;
  } catch (e) { return FARG.gron; }
}

// ── Textmätning (elementen är inte monterade när modulen ritar) ──
const _ctx = typeof document !== "undefined" ? document.createElement("canvas").getContext("2d") : null;
export function matText(text, { size = 12, weight = 400, family = TYP.ui } = {}) {
  if (!_ctx) return String(text).length * size * 0.55;
  _ctx.font = `${weight} ${size}px ${family}`;
  return _ctx.measureText(String(text)).width;
}

// ── Radbrytning av radetiketter (hantel, bro): etiketten på en rad om den ryms,
// annars på högst maxRader rader. Två rader delas så jämnt som möjligt. En rad som
// ändå är för bred kapas med "…", så att ingen etikett sticker ut ur grafytan.
export function brytEtikett(text, maxW, stil = { size: 13, weight: 500 }, maxRader = 2) {
  const t = String(text ?? "");
  if (matText(t, stil) <= maxW) return [t];
  const kapa = (r) => {
    if (matText(r, stil) <= maxW) return r;
    let s = r;
    while (s.length > 3 && matText(s + "…", stil) > maxW) s = s.slice(0, -1);
    return s.replace(/[\s,]+$/, "") + "…";
  };
  const ord = t.split(" ");
  // Två rader: den delning där den bredaste raden är smalast
  let bast = null;
  for (let i = 1; i < ord.length; i++) {
    const a = ord.slice(0, i).join(" "), b = ord.slice(i).join(" ");
    const w = Math.max(matText(a, stil), matText(b, stil));
    if (w <= maxW && (!bast || w < bast.w)) bast = { rader: [a, b], w };
  }
  if (bast) return bast.rader;
  // Fler rader: fyll rad för rad, och lägg det som blir över på sista raden
  const rader = [];
  let rad = "";
  ord.forEach((o) => {
    const prov = rad ? `${rad} ${o}` : o;
    if (!rad || matText(prov, stil) <= maxW) rad = prov; else { rader.push(rad); rad = o; }
  });
  if (rad) rader.push(rad);
  if (rader.length > maxRader) rader.splice(maxRader - 1, rader.length, rader.slice(maxRader - 1).join(" "));
  return rader.map(kapa);
}

// ── Ritbredd: graferna ritas i en viewBox som skalas till rutans bredd. På
// smala skärmar ritas de i stället nära den verkliga bredden, så att text och
// axlar behåller läsbar storlek (annars krymper 12 px till ~5 px på mobil).
// Beräknas när grafen skapas (fönstrets bredd), standardbredden på desktop.
export function ritbredd(standard = 780) {
  if (typeof document === "undefined") return standard;
  const vw = document.documentElement.clientWidth || window.innerWidth || standard;
  const tillg = vw - 58;                       // sidomarginaler + rutans padding
  if (tillg >= standard * 0.92) return standard;
  return Math.round(Math.min(standard, Math.max(standard * 0.5, tillg / 0.86)));
}
// Smal grafyta: färre ticks, legend/paneler byter läge
export const arSmal = (W, standard = 780) => W < standard * 0.75;

// Axeletiketter för stora tal på svenska: 2 500, 10 000, 250 000, 1 milj.
export const fmtAxelTal = (v) => {
  const a = Math.abs(+v);
  if (a >= 1e6) return (v / 1e6).toLocaleString("sv-SE", { maximumFractionDigits: 1 }) + " milj.";
  return (+v).toLocaleString("sv-SE", { maximumFractionDigits: 2 });
};

// Axeltick: heltal skrivs utan nolldecimaler ("25 %", inte "25,0 %"), även
// när grafens formatterare annars visar decimaler (värden, tooltips).
export const axelFmt = (fmt) => (t) => {
  const s = String(fmt(t));
  return Number.isInteger(+t) ? s.replace(/,0+(?![0-9])/, "") : s;
};

// Standardformatterare när grafen inte fått någon: samma antal decimaler på
// alla värden (0, 1 eller 2 efter vad datan kräver), så att "80" och "80,7"
// inte blandas i samma figur.
export function autoFmt(varden) {
  const v = varden.filter(x => x != null && !Number.isNaN(+x)).map(Number);
  let dec = 0;
  if (v.some(x => Math.abs(x * 1) % 1 > 1e-9)) dec = 1;
  if (dec && v.every(x => Math.abs(x) < 10) && v.some(x => Math.abs(x * 10) % 1 > 1e-6)) dec = 2;
  return (x) => x == null || Number.isNaN(+x) ? "" : (+x).toLocaleString("sv-SE", { minimumFractionDigits: dec, maximumFractionDigits: dec });
}

// Undertitel med enhet för grafer med Andel/Antal-växel: enheten skrivs in
// efter första satsen ("Hushållen efter antal personer, andel i procent, 2025")
// och byts när läsaren växlar. Instruktioner och gamla enhetsfraser rensas bort.
export function medEnhet(text, andel, { antal = "antal", procent = "andel i procent" } = {}) {
  if (!text) return text;
  let s = String(text)
    .replace(/\s*\((?:växla|byt|välj)[^)]*\)/gi, "")
    .replace(/\.?\s*Andel (?:eller|och) [^.]+\./, ".")
    .replace(/,?\s*andel (?:eller|och) [^,.]+/i, "")
    .replace(/,?\s*andel i procent/i, "")
    .replace(/^Andel av (\S)/, (m, c) => c.toUpperCase());
  const enhet = andel ? procent : antal;
  const i = s.search(/[,.]/);
  return i < 0 ? `${s}, ${enhet}` : `${s.slice(0, i)}, ${enhet}${s.slice(i)}`;
}

export const fmtTal = (v, dec = 0) =>
  v == null || Number.isNaN(+v) ? "" :
  (+v).toLocaleString("sv-SE", { minimumFractionDigits: dec, maximumFractionDigits: dec });

// ── Ikoner (Feather-lika, 1.8 px linje) ──
export const IKON = {
  play:  '<svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M6 4l14 8-14 8z"/></svg>',
  paus:  '<svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><rect x="5" y="4" width="5" height="16" rx="1"/><rect x="14" y="4" width="5" height="16" rx="1"/></svg>',
  ner:   '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
  info:  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><line x1="12" y1="11" x2="12" y2="16.5"/><circle cx="12" cy="7.8" r="0.6" fill="currentColor"/></svg>',
  plus:  '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
  pil:   '<svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>',
  kryss: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg>',
  aterstall: '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.5 15a9 9 0 1 0 2.1-9.4L1 10"/></svg>'
};

// =============================================================================
// SERIENAMN I UNDERTITELN I STÄLLET FÖR LEGEND (2026-11-19, Robins önskemål:
// "arbeta in färgerna i själva undertiteln ... blir väldigt plottrigt med legenderna")
//
// En modul lämnar sina legendposter till ramen. Står ALLA seriernas namn i
// undertiteln färgas de där (fet text i seriens färg, med en liten markör i samma
// form som i grafen: ring, punkt, ruta eller linje) och legenden tas bort. Saknas
// något namn står legenden kvar som förut och undertiteln är oförändrad.
//
//   poster: [{ namn, farg, form: "punkt"|"ring"|"ruta"|"linje"|"romb",
//              termer?: [..],   // ord att leta efter i undertiteln (standard: namnet)
//              valfri?: true,   // behöver inte stå i undertiteln; färgas om den gör det
//              html? }]         // egen markör i legenden
//
// Termerna matchas som hela ord utan hänsyn till versaler ("Riket" hittar "riket").
// Finns ett namn på flera ställen väljs förekomsten närmast de andra namnen
// ("Halland och riket" före "förändringen i Halland").
// Moduloptioner: subtitleKeys: { Halland: "länet" } lägger till termer per namn,
// legendInSubtitle: false behåller legenden som förut.
// =============================================================================
const _esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const _reEsc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const _ORDTECKEN = "A-Za-z0-9ÅÄÖåäöÉéÜü";

// Intervall utan tankstreck i undertitlarna (Robin 2026-11-19): "2020–2025" blir "2020 till
// 2025", "20–64 år" blir "20 till 64 år" och "okt 2025–sep 2026" blir "okt 2025 till sep 2026".
// Ett fristående tankstreck (" – ") blir komma. Minustecknet (−) berörs inte.
export function utanTankstreck(text) {
  if (text == null) return text;
  return String(text)
    .replace(/(\d)\s*[–—]\s*(?=\d|[a-zåäö]{3,}\.? \d)/gi, "$1 till ")
    .replace(/\s+[–—]\s+/g, ", ");
}

// Textfärg med läsbar kontrast mot vitt (4,5:1); markören behåller seriens färg
function _lum(c) {
  const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
}
export function textFarg(farg) {
  let c = d3.rgb(farg);
  if (!c || Number.isNaN(c.r)) return FARG.ink;
  // Manualens ljusa toner (Grön 3, Blå 3 …) blir svart text; att mörka dem gav en grågrön ton
  // (2026-12-01). Färgen syns i markören bredvid.
  if (1.05 / (_lum(c) + 0.05) < 1.8) return FARG.ink;
  for (let i = 0; i < 12 && 1.05 / (_lum(c) + 0.05) < 4.5; i++) c = c.darker(0.15);
  return c.formatHex();
}

// Markör i samma form som i grafen. storlek i px (legend) eller "em" (undertitel).
export function markorSvg(form, farg, { em = false } = {}) {
  const dim = em ? 'width="0.82em" height="0.82em"' : 'width="14" height="14"';
  const stil = em ? ' class="graf-nyckel-markor"' : ' style="display:block"';
  const svg = (inre, vb = "-7 -7 14 14") => `<svg ${dim} viewBox="${vb}" aria-hidden="true"${stil}>${inre}</svg>`;
  switch (form) {
    case "ring":  return svg(`<circle r="4.4" fill="#fff" stroke="${farg}" stroke-width="2.2"/>`);
    case "ruta":  return svg(`<rect x="-5.5" y="-5.5" width="11" height="11" rx="2" fill="${farg}"/>`);
    case "linje": return svg(`<line x1="-6.5" x2="6.5" y1="0" y2="0" stroke="${farg}" stroke-width="3" stroke-linecap="round"/>`);
    case "romb":  return svg(`<path d="M0,-5.6 L5.6,0 L0,5.6 L-5.6,0 Z" fill="#fff" stroke="${farg}" stroke-width="1.8"/>`);
    // Stapel, lodrätt streck och pil (2026-12-02): radens värde, jämförelsevärdet och förändringen i hantel.js
    case "stapel": return svg(`<rect x="-6.5" y="-4" width="13" height="8" fill="${farg}"/>`);
    case "streck": return svg(`<line x1="0" x2="0" y1="-6.5" y2="6.5" stroke="${farg}" stroke-width="3"/>`);
    case "pil":   return svg(`<line x1="-6.5" x2="1" y1="0" y2="0" stroke="${farg}" stroke-width="2.6"/><path d="M6.8,0 L0,-4.6 L0,4.6 Z" fill="${farg}"/>`);
    default:      return svg(`<circle r="5.4" fill="${farg}"/>`);
  }
}

// Termer per post: namnet (eller angivna termer) plus modulens subtitleKeys
export function medNycklar(poster, keys = null) {
  if (!keys) return poster;
  return poster.map((p) => {
    const extra = keys[p.namn];
    if (extra == null) return p;
    return { ...p, termer: [...(p.termer || [p.namn]), ...[].concat(extra)] };
  });
}

// Letar upp posternas namn i texten. ok = alla obligatoriska poster hittades.
export function namnIText(text, poster) {
  const t = String(text ?? "");
  const kand = poster.map((p) => {
    const termer = (p.termer || [p.namn]).filter((s) => s != null && String(s).trim()).map(utanTankstreck);
    const traffar = [];
    termer.forEach((term) => {
      const re = new RegExp(`(^|[^${_ORDTECKEN}])(${_reEsc(term)})(?![${_ORDTECKEN}])`, "giu");
      let m;
      while ((m = re.exec(t))) { traffar.push({ i: m.index + m[1].length, j: m.index + m[1].length + m[2].length }); re.lastIndex = m.index + 1; }
    });
    return { p, traffar };
  });
  // Alla obligatoriska poster måste finnas. Är alla valfria (linjediagrammen, där
  // etiketterna vid linjeslutet redan förklarar linjerna) räcker det att en finns.
  const obligatoriska = kand.filter((k) => !k.p.valfri);
  const ok = obligatoriska.length > 0 ? obligatoriska.every((k) => k.traffar.length) : kand.some((k) => k.traffar.length);
  if (!ok) return { ok: false, html: null, traffade: new Set() };

  // Välj en förekomst per post: närmast de andra postnamnen, utan överlapp
  const valda = [];
  const overlappar = (a) => valda.some((b) => a.i < b.j && b.i < a.j);
  const avstand = (a, egen) => {
    let min = Infinity;
    kand.forEach((k) => { if (k === egen) return; k.traffar.forEach((b) => { min = Math.min(min, Math.abs(a.i - b.i)); }); });
    return min;
  };
  [...kand].filter((k) => k.traffar.length)
    .sort((a, b) => Math.max(...b.traffar.map((x) => x.j - x.i)) - Math.max(...a.traffar.map((x) => x.j - x.i)))
    .forEach((k) => {
      const fria = k.traffar.filter((a) => !overlappar(a));
      if (!fria.length) return;
      fria.sort((a, b) => avstand(a, k) - avstand(b, k) || a.i - b.i);
      valda.push({ ...fria[0], p: k.p });
    });
  valda.sort((a, b) => a.i - b.i);

  // Skiftläge, samma för alla färgade ord i undertiteln (Robin 2026-11-19: "det kan inte stå r
  // med liten bokstav och halland med stor. Du måste vara konsekvent"). Är alla färgade ord
  // seriernas egna namn ("Halland", "riket", "övriga län") skrivs de som namn, med stor
  // begynnelsebokstav. Är något av dem en fras ur texten (subtitleKeys, t.ex. "förändringen
  // sedan dess") skrivs alla som de står, så att frasen inte får en stor bokstav mitt i meningen.
  const somNamn = valda.every((v) => utanTankstreck(String(v.p.namn)).toLocaleLowerCase("sv-SE") === t.slice(v.i, v.j).toLocaleLowerCase("sv-SE"));

  let html = "", pos = 0;
  valda.forEach((v) => {
    const ord0 = t.slice(v.i, v.j);
    const ord = somNamn ? ord0.charAt(0).toLocaleUpperCase("sv-SE") + ord0.slice(1) : ord0;
    const mellanrum = ord.search(/\s/);
    const forst = mellanrum < 0 ? ord : ord.slice(0, mellanrum), rest = mellanrum < 0 ? "" : ord.slice(mellanrum);
    html += _esc(t.slice(pos, v.i))
      + `<span class="graf-nyckel" data-farg="${textFarg(v.p.farg)}" style="--nyckel:${textFarg(v.p.farg)}">`
      + `<span class="graf-nyckel-start">${markorSvg(v.p.form, v.p.farg, { em: true })}${_esc(forst)}</span>${_esc(rest)}</span>`;
    pos = v.j;
  });
  html += _esc(t.slice(pos));
  return { ok: true, html, traffade: new Set(valda.map((v) => v.p.namn)) };
}

// Chips-legend ovanför plotytan som flyttar in i undertiteln när den kan.
//   const lg = legendChips(ram, { keys: subtitleKeys, aktiv: legendInSubtitle });
//   lg.satt(poster, extra)   // extra: poster som alltid står i legenden (summa, "lägre än")
export function legendChips(ram, { keys = null, aktiv = true, fore = ".graf-body" } = {}) {
  const el = ram.container.insert("div", fore).attr("class", "graf-legend-chips");
  let poster = [], extra = [];
  const rita = (res) => {
    el.selectAll("*").remove();
    const visa = [...(res ? [] : poster), ...extra];
    visa.forEach((p) => {
      const c = el.append("span").attr("class", "graf-legend-chip");
      c.append("span").html(p.html || markorSvg(p.form, p.farg));
      c.append("span").text(utanTankstreck(p.etikett || p.namn));
    });
    el.style("display", visa.length ? null : "none");
  };
  ram.onUndertitel(rita);
  return {
    el,
    satt(p = [], e = []) {
      poster = p; extra = e;
      ram.setNycklar(aktiv ? medNycklar(p, keys) : null);
    }
  };
}

// =============================================================================
// RAMEN
// =============================================================================
export function skapaRam({ title = null, subtitle = null, caption = null } = {}) {
  const container = d3.create("div").attr("class", "graf-container");
  const header = container.append("div").attr("class", "graf-header");
  const titleEl = header.append("div").attr("class", "graf-title").text(title || "")
    .style("display", title ? null : "none");
  const subtitleEl = header.append("div").attr("class", "graf-subtitle").text(utanTankstreck(subtitle) || "")
    .style("display", subtitle ? null : "none");
  // Undertiteln ritas om när texten eller legendposterna byts (namnIText ovan)
  let undertext = utanTankstreck(subtitle), nycklar = null, nyckelRes = null;
  const lyssnare = [];
  const ritaUndertitel = () => {
    const res = undertext && nycklar && nycklar.length ? namnIText(undertext, nycklar) : null;
    nyckelRes = res && res.ok ? res : null;
    if (nyckelRes) subtitleEl.html(nyckelRes.html); else subtitleEl.text(undertext || "");
    subtitleEl.style("display", undertext ? null : "none");
    lyssnare.forEach((f) => f(nyckelRes));
  };
  const tools = header.append("div").attr("class", "graf-tools");

  const body = container.append("div").attr("class", "graf-body");
  const svgWrap = body.append("div").attr("class", "graf-svg-container");

  const footer = container.append("div").attr("class", "graf-footer");
  const controls = footer.append("div").attr("class", "graf-controls");
  const controlsLeft = controls.append("div").attr("class", "graf-controls-left");
  const controlsRight = controls.append("div").attr("class", "graf-controls-right");
  const captionEl = footer.append("div").attr("class", "graf-caption").text(caption || "")
    .style("display", caption ? null : "none");

  let avlasningObj = null;

  return {
    container, header, tools, body, svgWrap, footer, controls, controlsLeft, controlsRight,
    titleEl, subtitleEl, captionEl,
    node: () => container.node(),
    setTitle(t) { titleEl.text(t || "").style("display", t ? null : "none"); },
    setSubtitle(t) { undertext = utanTankstreck(t) || null; ritaUndertitel(); },
    // Legendposter som får färgas in i undertiteln (null = ingen färgning)
    setNycklar(p) { nycklar = p && p.length ? p : null; ritaUndertitel(); },
    // Anropas efter varje omritning med resultatet (null när legenden ska stå kvar)
    onUndertitel(f) { lyssnare.push(f); f(nyckelRes); },
    setCaption(t) { captionEl.text(t || "").style("display", t ? null : "none"); },
    // Avläsning vid hover (staplar, lollipop, beeswarm, scatter …). Visas som
    // en tooltip vid pekaren; utan position följer den senaste pekarläget i
    // grafen. Tidigare en rad under rubriken, därav namnet.
    avlasning() {
      if (!avlasningObj) {
        const tt = skapaTooltip(body);
        tt.el.classed("graf-tooltip--avlasning", true);
        let senast = { x: 0, y: 0 };
        const spara = (event) => { senast = pekarPos(event, body); tt.flytta(senast); };
        body.on("pointermove.avlasning", spara).on("pointerdown.avlasning", spara);
        body.on("pointerleave.avlasning", (event) => { if (event.pointerType === "mouse") tt.dolj(); });
        avlasningObj = {
          el: tt.el,
          visa(html, pos = null) { tt.visa(html, pos || senast); },
          rensa() { tt.dolj(); }
        };
      }
      return avlasningObj;
    },
    // Lägg en SVG i kroppen med rätt klass och viewBox
    svg(width, height) {
      return svgWrap.append("svg")
        .attr("class", "graf-svg")
        .attr("viewBox", `0 0 ${width} ${height}`)
        .attr("preserveAspectRatio", "xMidYMid meet");
    }
  };
}

// =============================================================================
// AXLAR OCH GRID — samma utseende i alla moduler
// =============================================================================

// Y-axel: bara etiketter, ingen linje, inga tick-streck
// Talen står på vänsterlinjen (2026-12-01): axelgruppens förskjutning läses ur transform, och
// talen vänsterställs på x = VANSTER i figuren. Utan förskjutning (axel i en panel) som förut.
// Med uttryckligt dx (axlar i små multiplar, linjediagramFacet) högerställs talen mot axeln som förut.
export function stilYAxel(g, { dx = null } = {}) {
  g.select(".domain").remove();
  g.selectAll(".tick line").remove();
  const m = /translate\(\s*([-\d.]+)/.exec(g.attr("transform") || "");
  const tx = m ? +m[1] : 0;
  const vanster = dx == null && tx > VANSTER + 12;
  g.selectAll(".tick text")
    .attr("x", vanster ? VANSTER - tx : (dx ?? -8))
    .attr("text-anchor", vanster ? "start" : "end")
    .attr("fill", FARG.text)
    .attr("font-size", STORLEK.tick)
    .attr("font-family", TYP.ui)
    .style("font-variant-numeric", "tabular-nums");
  return g;
}

// X-axel: tunn baslinje, korta tick-streck, mörkare etiketter
export function stilXAxel(g, { anchor = "middle" } = {}) {
  g.select(".domain").attr("stroke", FARG.axel).attr("stroke-width", 1);
  g.selectAll(".tick line").attr("stroke", FARG.axel).attr("y2", 5);
  g.selectAll(".tick text")
    .attr("fill", FARG.ink)
    .attr("font-size", STORLEK.tickX)
    .attr("font-family", TYP.ui)
    .attr("text-anchor", anchor)
    .style("font-variant-numeric", "tabular-nums");
  glesaTicks(g);
  return g;
}

// Döljer x-etiketter som skulle överlappa föregående synliga etikett (smala
// grafer, täta skalor). Mäter med canvas eftersom grafen inte är monterad än.
export function glesaTicks(g, { luft = 8 } = {}) {
  let sistaHoger = -Infinity;
  g.selectAll(".tick").each(function () {
    const tick = d3.select(this);
    const t = tick.select("text");
    if (t.empty() || !t.text() || t.attr("transform")) return;   // vinklade etiketter hanteras inte
    const m = /translate\(([-\d.e]+)/.exec(tick.attr("transform") || "");
    if (!m) return;
    const x = +m[1];
    const w = matText(t.text(), { size: +t.attr("font-size") || STORLEK.tickX });
    const anchor = t.attr("text-anchor") || "middle";
    const v = anchor === "start" ? x : anchor === "end" ? x - w : x - w / 2;
    const synlig = v >= sistaHoger + luft;
    t.attr("opacity", synlig ? null : 0);
    if (synlig) sistaHoger = v + w;
  });
}

// Horisontella gridlinjer: streckade, nollinjen (eller ett referensvärde) heldragen
export function ritaGrid(g, { ticks, scale, x1, x2, noll = 0, horisontell = true } = {}) {
  g.selectAll("*").remove();
  ticks.forEach(t => {
    const p = scale(t);
    const arNoll = noll != null && Math.abs(t - noll) < 1e-9;
    const l = g.append("line")
      .attr("stroke", arNoll ? FARG.noll : FARG.grid)
      .attr("stroke-width", arNoll ? 1 : 0.8)
      .attr("stroke-dasharray", arNoll ? null : "4,4");
    if (horisontell) l.attr("x1", x1).attr("x2", x2).attr("y1", p).attr("y2", p);
    else l.attr("y1", x1).attr("y2", x2).attr("x1", p).attr("x2", p);
  });
  return g;
}

// Axeltitel för x (centrerad under axeln)
export function xTitel(svg, { x, y, text }) {
  return svg.append("text")
    .attr("class", "graf-xtitel")
    .attr("x", x).attr("y", y)
    .attr("text-anchor", "middle")
    .attr("font-family", TYP.ui)
    .attr("font-size", STORLEK.axelTitel)
    .attr("font-weight", 500)
    .attr("fill", FARG.text)
    .text(text || "");
}

// =============================================================================
// Y-TITEL — horisontell ovanför y-axeln. Med options blir den en rullgardin.
//
//   const yt = yTitel(svg, { x, y, text: "% per år",
//                            options: ["Årlig förändring (%)", "Antal", …],
//                            activeIndex: 0, body: ram.body,
//                            onSelect: (i) => switchMeasure(i) });
//   yt.set("Index", 3)      // uppdatera titel + aktivt val
// =============================================================================
// Sedan 2026-12-01 står titeln alltid på vänsterlinjen (VANSTER), oavsett x, så att den linjerar med
// figurens rubrik och radetiketterna; fastX: true behåller x (för en titel inne i en panel).
export function yTitel(svg, { x, y, text = "", options = null, activeIndex = 0, onSelect = null, body = null, fastX = false } = {}) {
  if (!fastX) x = VANSTER;
  const valbar = Array.isArray(options) && options.length > 1 && body;
  const g = svg.append("g")
    .attr("class", "graf-ytitel" + (valbar ? " graf-ytitel--valbar" : ""))
    .attr("transform", `translate(${x},${y})`);

  const label = g.append("text")
    .attr("x", 0).attr("y", 0)
    .attr("text-anchor", "start")
    .attr("font-family", TYP.ui)
    .attr("font-size", STORLEK.yTitel)
    .attr("font-weight", 500)
    .attr("fill", FARG.text)
    .text(text || "");

  let chevron = null, under = null, hit = null, meny = null, aktiv = activeIndex;

  function layout() {
    if (!valbar) return;
    const w = matText(label.text(), { size: STORLEK.yTitel, weight: 500 });
    chevron.attr("transform", `translate(${w + 5},${-4.5})`);
    under.attr("x1", 0).attr("x2", w);
    hit.attr("x", -4).attr("width", w + 22);
  }

  if (valbar) {
    under = g.append("line")
      .attr("class", "graf-ytitel-under")
      .attr("y1", 3.5).attr("y2", 3.5);
    chevron = g.append("path")
      .attr("class", "graf-ytitel-pil")
      .attr("d", "M0,0 L4,4 L8,0")
      .attr("fill", "none").attr("stroke-width", 1.6)
      .attr("stroke-linecap", "round").attr("stroke-linejoin", "round");
    hit = g.append("rect")
      .attr("y", -13).attr("height", 20)
      .attr("fill", "transparent")
      .style("cursor", "pointer")
      .attr("role", "button")
      .attr("aria-label", "Välj mått");
    layout();

    hit.on("click", (event) => {
      event.stopPropagation();
      if (meny) { meny.stang(); meny = null; return; }
      meny = oppnaMeny(body, hit.node(), {
        options, activeIndex: aktiv,
        onSelect: (i) => { aktiv = i; if (onSelect) onSelect(i); },
        onClose: () => { meny = null; }
      });
    });
  }

  return {
    g,
    set(t, i) {
      if (t != null) label.text(t);
      if (i != null) aktiv = i;
      layout();
    },
    flytta(nx, ny) { g.attr("transform", `translate(${nx},${ny})`); }
  };
}

// =============================================================================
// RULLGARDINSMENY — HTML-overlay i .graf-body, förankrad vid ett element
// (SVG- eller HTML-element). Stängs vid klick utanför, Escape eller val.
// =============================================================================
export function oppnaMeny(body, anchorNode, { options, activeIndex = 0, onSelect, onClose = null, rubrik = null, riktning = "ner" } = {}) {
  body.selectAll(".graf-meny").remove();
  const bodyRect = body.node().getBoundingClientRect();
  const r = anchorNode.getBoundingClientRect();

  const meny = body.append("div")
    .attr("class", "graf-meny")
    .attr("role", "listbox")
    .style("left", `${Math.max(0, r.left - bodyRect.left)}px`);
  if (riktning === "upp") meny.style("bottom", `${bodyRect.bottom - r.top + 4}px`);
  else meny.style("top", `${r.bottom - bodyRect.top + 4}px`);

  if (rubrik) meny.append("div").attr("class", "graf-meny-rubrik").text(rubrik);

  const stang = () => {
    meny.remove();
    document.removeEventListener("pointerdown", utanfor, true);
    document.removeEventListener("keydown", tangent, true);
    if (onClose) onClose();
  };
  const utanfor = (e) => { if (!meny.node().contains(e.target)) stang(); };
  const tangent = (e) => { if (e.key === "Escape") stang(); };

  options.forEach((opt, i) => {
    const txt = typeof opt === "string" ? opt : (opt.label ?? String(opt));
    const rad = meny.append("div")
      .attr("class", "graf-meny-val" + (i === activeIndex ? " aktiv" : ""))
      .attr("role", "option")
      .attr("aria-selected", i === activeIndex ? "true" : "false")
      .on("click", (event) => { event.stopPropagation(); stang(); if (onSelect) onSelect(i); });
    rad.append("span").attr("class", "graf-meny-bock").html(i === activeIndex ? "✓" : "");
    rad.append("span").attr("class", "graf-meny-text").text(txt);
    if (typeof opt === "object" && opt.description) {
      rad.append("span").attr("class", "graf-meny-beskrivning").text(opt.description);
    }
  });

  // Håll menyn inom kroppen horisontellt
  requestAnimationFrame(() => {
    const m = meny.node(); if (!m) return;
    const mw = m.offsetWidth, bw = body.node().clientWidth;
    const left = parseFloat(meny.style("left"));
    if (left + mw > bw - 4) meny.style("left", `${Math.max(0, bw - mw - 4)}px`);
  });

  setTimeout(() => {
    document.addEventListener("pointerdown", utanfor, true);
    document.addEventListener("keydown", tangent, true);
  }, 0);

  return { el: meny, stang };
}

// =============================================================================
// VALPILL — knapp i nedre raden med rullgardin. Ex: region i stackedArea.
//   valPill(ram.controlsLeft, { label: "Region", options: ["Halland", …],
//                              activeIndex: 0, body: ram.body, onSelect })
// =============================================================================
export function valPill(parent, { label = null, options, activeIndex = 0, onSelect, body, ikon = null } = {}) {
  let aktiv = activeIndex;
  const btn = parent.append("button")
    .attr("type", "button")
    .attr("class", "graf-knapp graf-knapp--val");
  if (ikon) btn.append("span").attr("class", "graf-knapp-ikon").html(ikon);
  if (label) btn.append("span").attr("class", "graf-knapp-etikett").text(label + ":");
  const varde = btn.append("span").attr("class", "graf-knapp-varde")
    .text(typeof options[aktiv] === "string" ? options[aktiv] : options[aktiv].label);
  btn.append("span").attr("class", "graf-knapp-pil").html(IKON.pil);

  let meny = null;
  btn.on("click", (event) => {
    event.stopPropagation();
    if (meny) { meny.stang(); meny = null; return; }
    btn.classed("oppen", true);
    meny = oppnaMeny(body, btn.node(), {
      options, activeIndex: aktiv, riktning: "upp",
      onSelect: (i) => {
        aktiv = i;
        varde.text(typeof options[i] === "string" ? options[i] : options[i].label);
        if (onSelect) onSelect(i);
      },
      onClose: () => { meny = null; btn.classed("oppen", false); }
    });
  });
  return { el: btn, set(i) { aktiv = i; varde.text(typeof options[i] === "string" ? options[i] : options[i].label); } };
}

// =============================================================================
// NIVÅVAL — länet och kommunerna i samma graf (grafregel 6.4)
//
// När länet (en summa av kommunerna) ritas bland kommunerna i faktiska tal
// trycker länets skala ihop kommunerna. Med optionen `nivaer` får grafen en
// väljare nere till vänster, "Visa: Kommunerna ▾", med tre lägen:
//   kommuner  bara kommunerna (och andra delområden, t.ex. typologiklasser)
//   lan       bara länet (och riket om det finns i grafen)
//   alla      allt, som tidigare
// Båda nivåerna finns kvar; skalan räknas om vid varje byte.
//
//   nivaer: true                        // länet känns igen på namnet
//   nivaer: ["Hallands län", "Riket"]   // vilka serier/rader som är länsnivå
//   nivaer: {
//     lan: [...] | (namn) => bool,      // länsnivåns serier (default Halland/Hallands län/Riket)
//     standard: "kommuner" | { antal: "kommuner", per1000: "alla" },  // per mått (key eller label)
//     alltid: ["Riket"],                // serier som syns på alla nivåer (jämförelse i relativa mått)
//     snitt: true | ["per1000"],        // mått där länet är ett snitt: visas som grå
//                                       // streckad referens i kommunvyn (aldrig för summor)
//     geo: { alla, kommuner, lan },     // geografin i undertiteln: frasen geo.alla byts
//                                       // mot vald nivås fras (default "Halland och kommunerna",
//                                       // med riket "kommunerna, Halland och riket"); saknas
//                                       // frasen läggs nivåns fras till sist. geo: false = av.
//                                       // En undertitel som är en funktion får { niva } och
//                                       // sköter geografin själv.
//     namn: { kommuner, lan, alla },    // etiketter i rullgardinen
//     val: ["kommuner", "lan", "alla"], // vilka lägen som erbjuds
//     label: "Visa"
//   }
// Standardvyn följer måttet (Antal → Kommunerna, Andel → Alla) tills läsaren
// själv har valt nivå; därefter ligger valet fast.
// =============================================================================
const NIVA_LAN_STD = /^(Halland|Hallands län|Riket)(\s*\(.*\))?$/;
const nivaNyckel = (n) => {
  const s = String(n ?? "").toLowerCase();
  if (s.startsWith("kommun")) return "kommuner";
  if (s === "lan" || s === "län" || s === "länet" || s.startsWith("halland")) return "lan";
  if (s === "alla") return "alla";
  return null;
};

export function nivaKonfig(nivaer, { serier = [] } = {}) {
  if (!nivaer) return null;
  const c = nivaer === true ? {} : (Array.isArray(nivaer) || typeof nivaer === "function") ? { lan: nivaer } : { ...nivaer };
  // alltid: serier som syns på alla nivåer (t.ex. riket som jämförelse i relativa mått)
  const alltid = [].concat(c.alltid || []);
  const arLan0 = typeof c.lan === "function" ? c.lan
    : Array.isArray(c.lan) ? (s) => c.lan.includes(s)
    : (s) => NIVA_LAN_STD.test(String(s));
  const arLan = (s) => !alltid.includes(s) && arLan0(s);
  const unika = [...new Set(serier)];
  const lanSerier = unika.filter(arLan);
  if (!lanSerier.length || lanSerier.length === unika.length) return null;   // inget att välja mellan
  const medRiket = lanSerier.some(s => /^Riket/.test(String(s)));
  const lanNamn = medRiket ? "Halland och riket" : "Halland";
  const namn = { kommuner: "Kommunerna", lan: lanNamn, alla: "Alla", ...(c.namn || {}) };
  const geo = { alla: medRiket ? "kommunerna, Halland och riket" : "Halland och kommunerna", kommuner: "Hallands kommuner", lan: lanNamn, ...(c.geo || {}) };
  const val = (c.val || ["kommuner", "lan", "alla"]).map(nivaNyckel).filter(Boolean);
  const snitt = c.snitt === true ? true : [].concat(c.snitt || []);
  const giltig = (n) => val.includes(n) ? n : val[0];
  return {
    val, namn, geo, arLan, lanSerier, etikett: c.label || "Visa",
    // Referensserien i kommunvyn: länet, inte riket
    snittSerier: lanSerier.filter(s => !/^Riket/.test(String(s))),
    visas(serie, niva) {
      if (niva === "alla" || alltid.includes(serie)) return true;
      return niva === "lan" ? arLan(serie) : !arLan(serie);
    },
    standard(matt, reserv = "kommuner") {
      const s = c.standard;
      if (s == null) return giltig(reserv);
      if (typeof s === "string") return giltig(nivaNyckel(s) || reserv);
      if (typeof s === "function") return giltig(nivaNyckel(s(matt)) || reserv);
      return giltig(nivaNyckel(s[matt]) || nivaNyckel(s.default) || reserv);
    },
    arSnitt(matt) { return snitt === true || snitt.includes(matt); },
    // Geografin i en undertitel (regel 6.4): står frasen geo.alla i texten byts
    // den mot vald nivås fras; annars läggs nivåns fras till som en egen mening
    // ("… 2000–2025. Hallands kommuner."). geo: false stänger av tillägget.
    text(t, niva) {
      if (!t || typeof t !== "string") return t;
      const fras = geo.alla, ers0 = geo[niva];
      if (ers0 == null) return t;
      const stor = (s) => s.charAt(0).toUpperCase() + s.slice(1);
      const i = t.toLowerCase().indexOf(String(fras).toLowerCase());
      if (i >= 0) {
        if (niva === "alla") return t;
        const meningStart = i === 0 || /[.:!?]\s*$/.test(t.slice(0, i));
        return t.slice(0, i) + (meningStart ? stor(ers0) : ers0) + t.slice(i + fras.length);
      }
      if (c.geo === false) return t;
      const bas = t.replace(/\s+$/, "");
      return `${bas}${/[.!?]$/.test(bas) ? "" : "."} ${stor(ers0)}.`;
    }
  };
}

// Väljaren "Visa: Kommunerna ▾" i nedre raden. Håller nivån och om läsaren
// själv har valt (då följer nivån inte längre måttets standard).
export function nivaValjare(parent, cfg, { body, start, onSelect } = {}) {
  let niva = cfg.val.includes(start) ? start : cfg.val[0];
  let valdAvLasare = false;
  const pill = valPill(parent, {
    label: cfg.etikett, options: cfg.val.map(v => cfg.namn[v]),
    activeIndex: cfg.val.indexOf(niva), body,
    onSelect: (i) => { niva = cfg.val[i]; valdAvLasare = true; pill.el.attr("data-niva", niva); if (onSelect) onSelect(niva); }
  });
  pill.el.classed("graf-knapp--niva", true).attr("data-niva", niva);
  return {
    el: pill.el,
    get niva() { return niva; },
    folj(matt, reserv) {
      if (!valdAvLasare) niva = cfg.standard(matt, reserv);
      pill.set(cfg.val.indexOf(niva));
      pill.el.attr("data-niva", niva);
      return niva;
    }
  };
}

// Enkel växlare (två till fyra lägen, segmenterad): Andel | Antal
export function segment(parent, { options, activeIndex = 0, onSelect } = {}) {
  const wrap = parent.append("div").attr("class", "graf-segment").attr("role", "tablist");
  const knappar = options.map((o, i) =>
    wrap.append("button").attr("type", "button")
      .attr("class", "graf-segment-val" + (i === activeIndex ? " aktiv" : ""))
      .attr("role", "tab")
      .text(typeof o === "string" ? o : o.label)
      .on("click", () => { satt(i); if (onSelect) onSelect(i); })
  );
  function satt(i) { knappar.forEach((k, j) => k.classed("aktiv", j === i)); }
  return { el: wrap, set: satt };
}

// =============================================================================
// TOOLTIP — en per graf, ligger i .graf-body
//   const tt = skapaTooltip(ram.body);
//   tt.visa(html, { x, y })   // x,y i CSS-pixlar relativt svg-container
//   tt.flytta({ x, y })       // följ pekaren utan att byta innehåll
//   tt.dolj()
//
// Placeringen hålls alltid inom BÅDE grafrutan (.graf-container) och
// fönstret: tooltipen byter sida vid kanten och skjuts in, aldrig ut.
// Vid tryck (touch) läggs den ovanför fingret så att den inte döljs.
// Esc stänger alla tooltips (WCAG 1.4.13), liksom tryck utanför grafen.
// =============================================================================
let _senastPekare = "mouse";
if (typeof document !== "undefined" && !document.__grafTooltipLyssnare) {
  document.__grafTooltipLyssnare = true;
  const doljAlla = () => document.querySelectorAll(".graf-tooltip").forEach(t => { t.style.display = "none"; });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") doljAlla(); });
  document.addEventListener("pointerdown", (e) => {
    _senastPekare = e.pointerType || "mouse";
    if (_senastPekare !== "mouse" && !(e.target.closest && e.target.closest(".graf-body"))) doljAlla();
  }, true);
  document.addEventListener("pointermove", (e) => { if (e.pointerType) _senastPekare = e.pointerType; }, { capture: true, passive: true });
}

export function placeraTooltip(el, body, { x, y, sida = "auto", offset = 14 } = {}) {
  const node = el.node ? el.node() : el;
  const bodyNode = body.node ? body.node() : body;
  const b = bodyNode.getBoundingClientRect();
  const ram = (bodyNode.closest(".graf-container") || bodyNode).getBoundingClientRect();
  const vw = document.documentElement.clientWidth, vh = window.innerHeight;
  const w = node.offsetWidth, h = node.offsetHeight;
  // Tillåtet område i body-koordinater: grafrutan ∩ fönstret
  const minX = Math.max(ram.left, 0) - b.left + 6;
  const maxX = Math.min(ram.right, vw) - b.left - 6;
  const minY = Math.max(ram.top, 0) - b.top + 6;
  const maxY = Math.min(ram.bottom, vh) - b.top - 6;
  let left, top;
  if (_senastPekare === "touch" || sida === "ovan") {
    // Ovanför fingret, centrerad; under om det inte får plats ovanför
    left = x - w / 2;
    top = y - h - 22;
    if (top < minY) top = y + 26;
  } else {
    left = x + offset;
    if (sida === "vanster" || (sida === "auto" && left + w > maxX)) left = x - w - offset;
    top = y - h / 2;
  }
  left = Math.max(minX, Math.min(maxX - w, left));
  top = Math.max(minY, Math.min(maxY - h, top));
  node.style.left = `${Math.round(left)}px`;
  node.style.top = `${Math.round(top)}px`;
}

export function skapaTooltip(body) {
  const el = body.append("div").attr("class", "graf-tooltip").attr("role", "tooltip").style("display", "none");
  return {
    el,
    visa(html, pos = {}) {
      el.html(html).style("display", "block");
      placeraTooltip(el, body, pos);
    },
    flytta(pos) {
      if (el.style("display") === "none") return;
      placeraTooltip(el, body, pos);
    },
    dolj() { el.style("display", "none"); }
  };
}

// Pekarens position i .graf-body-koordinater (för tooltip-placering)
export function pekarPos(event, body) {
  const b = (body.node ? body.node() : body).getBoundingClientRect();
  const e = event.touches && event.touches[0] ? event.touches[0] : event;
  return { x: e.clientX - b.left, y: e.clientY - b.top };
}

// Bygger standard-tooltiphtml: rubrik (t.ex. år) + rader [{namn, varde, farg, fokus}]
export function tooltipHtml(rubrik, rader, { extra = null } = {}) {
  const rows = rader.map(r => `
    <div class="graf-tooltip-rad${r.fokus ? " fokus" : ""}${r.dampad ? " dampad" : ""}">
      <span class="graf-tooltip-prick" style="background:${r.farg || "#888"}"></span>
      <span class="graf-tooltip-namn">${r.namn}</span>
      <span class="graf-tooltip-varde">${r.varde}</span>
    </div>`).join("");
  return `${rubrik ? `<div class="graf-tooltip-rubrik">${rubrik}</div>` : ""}
    <div class="graf-tooltip-lista">${rows}</div>${extra ? `<div class="graf-tooltip-extra">${extra}</div>` : ""}`;
}

// Y-titelns standardposition: på vänsterlinjen, ovanför axeln (2026-12-01)
export function yTitelPos(marginLeft, marginTop) {
  return { x: VANSTER, y: marginTop - 12 };
}

// =============================================================================
// FLIKRAD — synliga val ovanför grafytan (mått, grupp), som knapparna i den
// publicerade rapporten Kompetens i Halland. En eller flera grupper av flikar,
// var och en med en liten etikett. Läggs mellan rubrikraden och grafytan.
//
//   const fl = flikrad(ram, [
//     { label: "Mått",  options: ["Arbetskraften", "Sysselsatta"], activeIndex: 0, onSelect: (i) => … },
//     { label: "Grupp", options: ["Totalt", "Inrikes födda"],      activeIndex: 0, onSelect: (i) => … }
//   ]);
//   fl.set(0, 1)     // sätt aktiv flik i grupp 0 utan att anropa onSelect
// =============================================================================
export function flikrad(ram, grupper = []) {
  const rad = ram.container.insert("div", ".graf-body").attr("class", "graf-flikar");
  const ctrl = grupper.filter(Boolean).map((g) => {
    const grp = rad.append("div").attr("class", "graf-flikgrupp");
    if (g.label) grp.append("span").attr("class", "graf-flik-etikett").text(g.label);
    const lista = grp.append("div").attr("class", "graf-flik-lista")
      .attr("role", "tablist").attr("aria-label", g.label || "Välj");
    let aktiv = g.activeIndex || 0;
    const knappar = g.options.map((o, i) => lista.append("button")
      .attr("type", "button").attr("role", "tab")
      .attr("class", "graf-flik" + (i === aktiv ? " aktiv" : ""))
      .attr("aria-selected", i === aktiv ? "true" : "false")
      .text(typeof o === "string" ? o : o.label)
      .on("click", () => { if (i === aktiv) return; satt(i); if (g.onSelect) g.onSelect(i); }));
    function satt(i) {
      aktiv = i;
      knappar.forEach((k, j) => k.classed("aktiv", j === i).attr("aria-selected", j === i ? "true" : "false"));
    }
    return { set: satt, get aktiv() { return aktiv; } };
  });
  return { el: rad, set: (gi, i) => ctrl[gi] && ctrl[gi].set(i), aktiv: (gi) => ctrl[gi] ? ctrl[gi].aktiv : 0 };
}

// =============================================================================
// VÄXLARE — ett av/på-val ovanför grafytan (2026-12-01), som knappen "+15% uppräkn." i den
// publicerade utbildningsrapporten. Används när grafen har två lägen av samma sak, till exempel
// efterfrågan med och utan uppräkning för initial brist. Läggs där flikraden annars står.
//
//   const v = vaxlare(ram, { label: "Visa initial brist", note: "…", pa: true, onChange: (pa) => … });
//   v.set(false)     // sätt läget utan att anropa onChange
// =============================================================================
export function vaxlare(ram, { label, note = null, pa = true, onChange = null } = {}) {
  const rad = ram.container.insert("div", ".graf-body").attr("class", "graf-vaxlarrad");
  const knapp = rad.append("button").attr("type", "button").attr("role", "switch")
    .attr("class", "graf-vaxlare").attr("aria-checked", pa ? "true" : "false");
  knapp.append("span").attr("class", "graf-vaxlare-spar").attr("aria-hidden", "true")
    .append("span").attr("class", "graf-vaxlare-knopp");
  knapp.append("span").attr("class", "graf-vaxlare-text").text(label);
  if (note) rad.append("span").attr("class", "graf-vaxlare-not").text(note);
  let lage = !!pa;
  const satt = (p) => { lage = !!p; knapp.attr("aria-checked", lage ? "true" : "false"); };
  knapp.on("click", () => { satt(!lage); if (onChange) onChange(lage); });
  return { el: rad, set: satt, get pa() { return lage; } };
}
