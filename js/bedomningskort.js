// =============================================================================
// BEDÖMNINGSKORT — den sammanfattande bedömningen som ett kort att spara ned
// (2026-11-30, Robin: "användaren ska kunna spara ner det som ett kort, svg, png")
//
//   sparaKort(kort, "png" | "svg")
//
// kort = {
//   rubrik,            "Sammanfattande bedömning"
//   namn,              utbildningens namn
//   vag: { niva, omrade },  raden under namnet: "Gymnasial utbildning | Bygg och fastighet"
//   skala: { rubrik, har, steg: [{ namn, farg, aktiv, riket }] },
//   stycken,           bedömningens stycken (två i omgång 1, tre i omgång 2; antalet är fritt)
//   kalla,             källraden, och efter den kortets anmärkning (not)
//   logo,              sökväg till logotypen (SVG)
//   accent,            kapitlets färg
//   filnamn
// }
//
// Kortet ritas för sig, i fast bredd (1200 px), och är inte en avbild av sidans
// kort: det har samma innehåll och formspråk men också rubrik, källa och logotyp,
// så att det står på egna ben i en presentation eller ett dokument.
//
// Så går det till:
//   1. layout()   räknar ut var allt ska stå. Radbrytningen mäts med sidans egna
//                 typsnitt (canvas measureText), som redan är inlästa.
//                 Resultatet är en lista med banor, texter och logotypen.
//   2. tillCanvas ritar listan på en canvas i dubbel upplösning  → PNG
//      tillSvg    skriver samma lista som SVG                    → SVG
// En och samma lista ger alltså båda formaten, och de blir lika.
//
// SVG-filen har riktig text (sökbar, redigerbar). Typsnitten bäddas in i filen
// när de går att hämta (Google Fonts, bara de tecken som används), så att den
// ser likadan ut i en webbläsare utan att typsnitten är installerade. Program
// som inte läser inbäddade typsnitt (Office, Inkscape) byter till ett annat
// typsnitt; där är PNG-filen den trogna avbilden.
// =============================================================================

const B = 1200;                                   // kortets bredd
const M = 60;                                     // marginal
const INK = "#000000", MJUK = "#000000", DAMPAD = "#000000", LINJE = "#d6d6d6", KANT = "#d6d6d6";

// Region Hallands typsnitt (grafisk manual, 2026-12-01), som kortet på sidan: namnet och radrubrikerna
// i identitetstypsnittet Lexend Deca, texten i Palatino Linotype och etiketter och tal i Arial
const SERIF = { fam: "Palatino Linotype", reserv: "Palatino, 'Book Antiqua', Georgia, serif" };
const NEWS = { fam: "Lexend Deca", reserv: "Arial, sans-serif" };
const SANS = { fam: "Arial", reserv: "'Helvetica Neue', Helvetica, sans-serif" };
const F = {
  etikett: { ...SANS, px: 15, vikt: 700 },
  vag: { ...SANS, px: 18, vikt: 500 },
  namn: { ...NEWS, px: 58, vikt: 600 },
  skalrubrik: { ...SANS, px: 15.5, vikt: 700 },
  steg: { ...SANS, px: 14, vikt: 500 },
  stegAktiv: { ...SANS, px: 14, vikt: 700 },
  marke: { ...SANS, px: 12, vikt: 600 },
  not: { ...SANS, px: 15, vikt: 400 },
  brod: { ...SERIF, px: 19, vikt: 400 },
  brodStark: { ...SERIF, px: 19, vikt: 500 },   // den sammanfattande bedömningen
  sammEtikett: { ...SANS, px: 14, vikt: 600 },
  fot: { ...SANS, px: 13.5, vikt: 400 },
  // Tal i korthet (2026-12-01)
  talRubrik: { ...SANS, px: 17, vikt: 600 },
  radRubrik: { ...NEWS, px: 22, vikt: 600 },
  kNamn: { ...SANS, px: 13.5, vikt: 600 },
  kTal: { ...SANS, px: 28, vikt: 700 },
  kRef: { ...SANS, px: 13, vikt: 500 },
  kMini: { ...SANS, px: 11, vikt: 400 },
  lNamn: { ...SANS, px: 14.5, vikt: 500 },
  lNr: { ...SANS, px: 12.5, vikt: 600 },
  lTal: { ...SANS, px: 15.5, vikt: 700 },
  lFot: { ...SANS, px: 13, vikt: 400 },
  pStatus: { ...SANS, px: 17, vikt: 700 },
  pSmå: { ...SANS, px: 12.5, vikt: 600 }
};
const canvasfont = (f) => `${f.vikt} ${f.px}px "${f.fam}", ${f.reserv}`;

// Blandar en färg med vitt, för fotradens ton (samma ton som sidans kort)
function ton(hex, andel, mot = [251, 251, 248]) {
  const n = parseInt(hex.replace("#", ""), 16), rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return "#" + rgb.map((v, i) => Math.round(andel * v + (1 - andel) * mot[i]).toString(16).padStart(2, "0")).join("");
}

// En rektangel med rundade hörn som bana: r = [uppe vänster, uppe höger, nere höger, nere vänster]
function rundad(x, y, b, h, r) {
  const [a, c, d, e] = typeof r === "number" ? [r, r, r, r] : r;
  return `M${x + a},${y}H${x + b - c}A${c},${c} 0 0 1 ${x + b},${y + c}V${y + h - d}A${d},${d} 0 0 1 ${x + b - d},${y + h}`
    + `H${x + e}A${e},${e} 0 0 1 ${x},${y + h - e}V${y + a}A${a},${a} 0 0 1 ${x + a},${y}Z`;
}

// =============================================================================
// 1. LAYOUT
// =============================================================================
function layout(kort, bredd) {
  const accent = kort.accent || "#00664D";
  const inre = B - 2 * M;
  const L = [];
  const text = (x, y, s, f, fill, ank = "start") => L.push({ t: "text", x, y, s, f, fill, ank });
  // Bryter en text i rader som ryms på maxbredden. Fasta mellanslag håller ihop ord.
  const bryt = (s, f, max) => {
    const rader = []; let rad = "";
    for (const ord of String(s).split(" ").filter(Boolean)) {
      const prov = rad ? `${rad} ${ord}` : ord;
      if (rad && bredd(prov, f) > max) { rader.push(rad); rad = ord; } else rad = prov;
    }
    if (rad) rader.push(rad);
    return rader;
  };
  // Ett textblock: första baslinjen ligger 0,8 teckenhöjder under blockets överkant
  const block = (rader, f, x, topp, radhojd, fill, ank = "start") => {
    rader.forEach((r, i) => text(x, topp + f.px * 0.8 + i * radhojd, r, f, fill, ank));
    return topp + rader.length * radhojd;
  };

  // ── Tal i korthet (2026-12-01): korten i tre rader med tal, jämförelse och svärm, de vanligaste
  //    yrkena och branscherna, och SCB:s bedömning med täckningsgraden. Data: talIKorthetData i
  //    omradesoversikt.js. Delen ligger på en svag ton av kapitlets färg, med vita kort. ──
  const OMR = "#00664D", HEL = "#000000", HELT = "#000000";
  const cirkel = (cx, cy, r) => `M${cx - r},${cy}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0Z`;
  const kortyta = (x, yy, b, hh) => {
    L.push({ t: "bana", d: rundad(x, yy, b, hh, 8), fill: "#ffffff" });
    L.push({ t: "bana", d: rundad(x, yy, b, hh, 8), stroke: KANT, sb: 1 });
  };
  const radrubrik = (s, yy) => {
    L.push({ t: "bana", d: rundad(M, yy + 3, 4, 19, 2), fill: accent });
    text(M + 15, yy + 18, s, F.radRubrik, INK);
    return yy + 36;
  };
  function talIKorthet(T, y0) {
    const bg = { t: "bana", d: "", fill: ton(accent, 0.05) };
    L.push(bg);
    L.push({ t: "bana", d: `M0.75,${y0}H${B - 0.75}`, stroke: LINJE, sb: 1 });
    let y = y0 + 30;
    text(B / 2, y + F.talRubrik.px * 0.8, "Tal i korthet om utbildningen", F.talRubrik, accent, "middle");
    y += 46;
    const lucka = 14, pad = 16;

    // Raderna med fyra kort
    T.rader.forEach((rad) => {
      y = radrubrik(rad.rubrik, y);
      const kb = (inre - 3 * lucka) / 4, tb = kb - 2 * pad;
      const plan = rad.kort.map((k) => {
        const namn = bryt(k.namn, F.kNamn, tb - 4).slice(0, 2);
        const ref = k.ref ? bryt(`${k.ref.tal} ${k.ref.text}`, F.kRef, tb).slice(0, 2) : [];
        const s = k.svarm, steg = s ? Math.min(4.2, 20 / Math.max(1, s.maxHalv)) : 0;
        return { k, namn, ref, steg, sH: s ? Math.max(18, (2 * s.maxHalv + 1) * steg + 8) : 0 };
      });
      const refH = Math.max(1, ...plan.map((p) => p.ref.length)) * 17;
      const sH = Math.max(18, ...plan.map((p) => p.sH));
      const kh = pad + 36 + 8 + 30 + 6 + refH + 16 + sH + 16 + pad - 4;
      plan.forEach((p, i) => {
        const x = M + i * (kb + lucka), x0 = x + pad;
        kortyta(x, y, kb, kh);
        let yy = y + pad;
        p.namn.forEach((r, j) => text(x0, yy + F.kNamn.px * 0.8 + j * 18, r, F.kNamn, INK));
        yy += 36 + 8;
        text(x0, yy + F.kTal.px * 0.8, p.k.tal, p.k.saknas ? { ...F.kTal, px: 17, vikt: 500 } : F.kTal, p.k.saknas ? DAMPAD : OMR);
        yy += 30 + 6;
        p.ref.forEach((r, j) => text(x0, yy + F.kRef.px * 0.8 + j * 17, r, F.kRef, HELT));
        yy += refH + 16;
        const s = p.k.svarm;
        if (!s) return;
        const cy = yy + sH / 2, X = (v) => x0 + v / 100 * tb;
        L.push({ t: "bana", d: `M${x0},${cy}H${x0 + tb}`, stroke: "#D6D6D6", sb: 1 });
        s.pkt.forEach((q) => {
          const px = X(q.x), py = cy + q.k * p.steg;
          if (q.vald) { L.push({ t: "bana", d: cirkel(px, py, 7), fill: "#ffffff" }); L.push({ t: "bana", d: cirkel(px, py, 5), fill: OMR }); }
          else L.push({ t: "bana", d: cirkel(px, py, 2.1), fill: "#C1E8C4" });
        });
        const halv = p.sH / 2 + 3;
        L.push({ t: "bana", d: `M${X(s.medX)},${cy - halv}V${cy + halv}`, stroke: "#000000", sb: 1.5 });
        text(X(s.medX), cy + halv + 11, "median", F.kMini, "#000000", "middle");
        if (s.refX != null) L.push({ t: "bana", d: `M${X(s.refX)},${cy - halv}V${cy + halv}`, stroke: HEL, sb: 2 });
      });
      y += kh + 26;
    });

    // De vanligaste yrkena och branscherna: två kort sida vid sida
    if (T.listor && T.listor.length) {
      y = radrubrik("Vad arbetar de med?", y);
      const kb = (inre - lucka) / 2, tb = kb - 2 * pad;
      const plan = T.listor.map((l) => ({ l, poster: l.poster.map((p) => ({ ...p, rader: bryt(p.namn, F.lNamn, tb - 26 - 70).slice(0, 2) })) }));
      const postH = (p) => p.rader.length * 19 + 12;
      const kh = pad + 20 + 10 + Math.max(...plan.map((pl) => pl.poster.reduce((s, p) => s + postH(p) + 8, 0))) + 34 + pad;
      plan.forEach((pl, i) => {
        const x = M + i * (kb + lucka), x0 = x + pad;
        kortyta(x, y, kb, kh);
        let yy = y + pad;
        text(x0, yy + F.kNamn.px * 0.8, pl.l.namn, F.kNamn, INK);
        yy += 30;
        pl.poster.forEach((p, j) => {
          text(x0, yy + F.lNamn.px * 0.8, String(j + 1), F.lNr, OMR);
          p.rader.forEach((r, k) => text(x0 + 26, yy + F.lNamn.px * 0.8 + k * 19, r, F.lNamn, INK));
          text(x0 + tb, yy + F.lNamn.px * 0.8, p.tal, F.lTal, OMR, "end");
          const by = yy + p.rader.length * 19 + 4;
          L.push({ t: "bana", d: rundad(x0 + 26, by, tb - 26, 4, 2), fill: "#C1E8C4" });
          if (p.andel != null) L.push({ t: "bana", d: rundad(x0 + 26, by, Math.max(3, (tb - 26) * Math.min(100, p.andel) / 100), 4, 2), fill: HEL });
          yy += postH(p) + 8;
        });
        if (pl.l.fot) {
          const fy = y + kh - pad - 20;
          L.push({ t: "bana", d: `M${x0},${fy - 8}H${x0 + tb}`, stroke: "#D6D6D6", sb: 1 });
          text(x0, fy + F.lFot.px * 0.8, pl.l.fot, F.lFot, MJUK);
        }
      });
      y += kh + 26;
    }

    // SCB:s bedömning för 2040 och täckningsgraden på SCB:s skala
    const P = T.prognos;
    if (P) {
      y = radrubrik("Hur ser det ut 2040?", y);
      const noter = P.noter.length ? bryt(P.noter.join(" "), F.kRef, inre - 2 * pad) : [];
      const kh = pad + 20 + 8 + 34 + 8 + 18 + (noter.length ? 10 + noter.length * 18 : 0) + pad;
      kortyta(M, y, inre, kh);
      const x0 = M + pad;
      let yy = y + pad;
      text(x0, yy + F.kNamn.px * 0.8, "SCB:s bedömning för 2040", F.kNamn, INK);
      const pillB = bredd(P.bedomning, F.pStatus) + 46, py = yy + 30;
      L.push({ t: "bana", d: rundad(x0, py, pillB, 34, 17), fill: ton(P.farg, 0.16, [255, 255, 255]), stroke: ton(P.farg, 0.45, [255, 255, 255]), sb: 1 });
      L.push({ t: "bana", d: cirkel(x0 + 18, py + 17, 5), fill: P.farg });
      text(x0 + 31, py + 17 + F.pStatus.px * 0.35, P.bedomning, F.pStatus, INK);
      const x1 = M + 330;
      text(x1, yy + F.kNamn.px * 0.8, "Täckningsgrad 2040", F.kNamn, INK);
      text(x1, yy + 30 + F.kTal.px * 0.8, P.tack, F.kTal, OMR);
      text(x1, yy + 30 + 34 + 8 + F.kRef.px * 0.8, "Tillgången i procent av efterfrågan", F.kRef, MJUK);
      // Skalan: sju fält, utbildningens i full färg, markören vid täckningsgraden
      const sx0 = M + 640, sx1 = M + inre - pad, sy = yy + 30;
      const gr = P.granser, lo = gr[0], hi = gr[gr.length - 1];
      const X = (v) => sx0 + (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * (sx1 - sx0);
      P.skala.forEach((s, i) => L.push({ t: "bana", d: rundad(X(gr[i]) + (i ? 1 : 0), sy, X(gr[i + 1]) - X(gr[i]) - (i ? 1 : 0), 12,
        i === 0 ? [6, 0, 0, 6] : i === P.skala.length - 1 ? [0, 6, 6, 0] : 0), fill: s.farg }));   // full färg (manualen)
      L.push({ t: "bana", d: rundad(X(P.tackV) - 3, sy - 6, 6, 24, 3), fill: OMR, stroke: "#ffffff", sb: 2 });
      [90, 100, 110].forEach((v) => text(X(v), sy + 34, String(v), F.kMini, MJUK, "middle"));
      text(sx0, sy + 34, "Brist", F.pSmå, "#A51300");
      text(sx1, sy + 34, "Överskott", F.pSmå, "#004990", "end");
      if (noter.length) noter.forEach((r, j) => text(x0, y + kh - pad - (noter.length - 1 - j) * 18 - 4, r, F.kRef, MJUK));
      y += kh + 26;
    }

    y += 8;
    bg.d = `M0.75,${y0}H${B - 0.75}V${y}H0.75Z`;
    return y;
  }

  let y = M;
  // Rubriken med logotypen till höger, sedan namnet och under det, med luft, vägen i svart
  const logoH = 34, logoB = logoH * 1609.55 / 346.56;
  L.push({ t: "logo", x: B - M - logoB, y: y - 7, b: logoB, h: logoH });
  y = block([kort.rubrik], F.etikett, M, y, 20, accent) + 22;
  y = block(bryt(kort.namn, F.namn, inre), F.namn, M, y, 62, accent) + 16;
  // Raden under namnet: nivå | område, med ett tunt lodstreck emellan
  const nivaB = bredd(kort.vag.niva, F.vag), strecket = M + nivaB + 15;
  text(M, y + F.vag.px * 0.8, kort.vag.niva, F.vag, INK);
  if (strecket + 15 + bredd(kort.vag.omrade, F.vag) <= B - M) {
    L.push({ t: "bana", d: `M${strecket},${y + 0.5}V${y + 17.5}`, stroke: "#000000", sb: 1.2 });
    text(strecket + 15, y + F.vag.px * 0.8, kort.vag.omrade, F.vag, INK);
  } else {                                        // ryms inte bredvid varandra: området på raden under
    y += 27;
    text(M, y + F.vag.px * 0.8, kort.vag.omrade, F.vag, INK);
  }
  y += 27 + 36;

  // SCB:s skala: sju steg i ett band. Utbildningens steg är högre och i full färg.
  const sk = kort.skala;
  L.push({ t: "bana", d: `M${M},${y}H${B - M}`, stroke: LINJE, sb: 1 });
  y += 30;
  y = block([sk.rubrik], F.skalrubrik, M, y, 20, INK) + 16;
  const lucka = 6, stegB = (inre - lucka * (sk.steg.length - 1)) / sk.steg.length;
  sk.steg.forEach((s, i) => {
    const x = M + i * (stegB + lucka);
    L.push(s.aktiv
      ? { t: "bana", d: rundad(x, y, stegB, 20, 4), fill: s.farg }
      // Övriga steg som kontur i stegets färg, inte tonade (manualen: ingen ändrad opacitet)
      : { t: "bana", d: rundad(x + 0.75, y + 5.25, stegB - 1.5, 9.5, 3), fill: "#ffffff", stroke: sk.har ? s.farg : "#D6D6D6", sb: 1.5 });
    text(x + stegB / 2, y + 20 + 12 + F.steg.px * 0.8, s.namn, s.aktiv ? F.stegAktiv : F.steg, INK, "middle");
  });
  y += 20 + 12 + 20;
  // Märkena under stegen: Halland på utbildningens steg, Riket på rikets
  if (sk.steg.some((s) => s.aktiv || s.riket)) {
    y += 7;
    sk.steg.forEach((s, i) => {
      const marken = [s.aktiv ? "Halland" : null, s.riket ? "Riket" : null].filter(Boolean);
      if (!marken.length) return;
      const matt = marken.map((m) => bredd(m, F.marke) + 20), totalt = matt.reduce((a, c) => a + c, 0) + 6 * (marken.length - 1);
      let x = M + i * (stegB + lucka) + stegB / 2 - totalt / 2;
      marken.forEach((m, j) => {
        const fylld = m === "Halland";
        L.push({ t: "bana", d: rundad(x, y, matt[j], 22, 11), fill: fylld ? INK : "#ffffff", stroke: fylld ? null : "#000000", sb: fylld ? 0 : 1 });
        text(x + matt[j] / 2, y + 15.4, m, F.marke, fylld ? "#ffffff" : MJUK, "middle");
        x += matt[j] + 6;
      });
    });
    y += 22;
  }
  y += 34;

  // Tal i korthet, när raden är utfälld på sidan: mellan skalan och texten, som där
  if (kort.tal) y = talIKorthet(kort.tal, y);

  // Texten flödar i två jämnhöga spalter, som på sidan
  L.push({ t: "bana", d: `M${M},${y}H${B - M}`, stroke: LINJE, sb: 1 });
  y += 34;
  const st = kort.stycken || [];
  if (st.length) {
    const spaltlucka = 56, spaltB = (inre - spaltlucka) / 2, RH = 31, STYCKELUCKA = 14;
    // Första stycket är den sammanfattande bedömningen: som på sidan överst i vänsterspalten, i en
    // tunn ram med etiketten "Sammanfattande bedömning" och något kraftigare vikt (2026-12-01, Robin:
    // den syntes inte i det sparade kortet). Ramen bryts aldrig mellan spalterna.
    const PX = 18, PT = 14, ETH = 24, PB = 16, EFTER = 20;
    const ramExtra = PT + ETH + PB + EFTER - STYCKELUCKA;
    const rader = st.flatMap((s, i) => {
      const r = bryt(s, i === 0 ? F.brodStark : F.brod, i === 0 ? spaltB - 2 * PX : spaltB);
      return r.map((text, j) => ({ text, stycke: i, j, n: r.length }));
    });
    const n0 = rader.filter((r) => r.stycke === 0).length;
    const hojd = (del) => del.length * RH + (new Set(del.map((r) => r.stycke)).size - 1) * STYCKELUCKA
      + (del.some((r) => r.stycke === 0) ? ramExtra : 0);
    // Brytpunkten: spalterna så lika höga som möjligt, den vänstra minst lika hög som den högra,
    // och aldrig en ensam rad av ett stycke sist i vänsterspalten eller först i högerspalten
    let bast = null;
    for (let k = Math.max(1, n0); k < rader.length; k++) {
      const sista = rader[k - 1], forsta = rader[k];
      if (sista.stycke === forsta.stycke && (sista.j < 1 || forsta.n - forsta.j < 2)) continue;
      const skillnad = hojd(rader.slice(0, k)) - hojd(rader.slice(k));
      if (skillnad >= 0 && (!bast || skillnad < bast.skillnad)) bast = { k, skillnad };
    }
    const k = bast ? bast.k : Math.max(n0, Math.ceil(rader.length / 2));
    const bottnar = [rader.slice(0, k), rader.slice(k)].map((del, i) => {
      let yy = y, ramTopp = null;
      const x = M + i * (spaltB + spaltlucka);
      const stang = () => {
        yy += PB;
        L.push({ t: "bana", d: rundad(x, ramTopp, spaltB, yy - ramTopp, 9), stroke: ton(accent, 0.24, [225, 228, 221]), sb: 1.2 });
        ramTopp = null;
      };
      del.forEach((r, j) => {
        if (r.stycke === 0 && j === 0) {
          ramTopp = yy; yy += PT;
          text(x + PX, yy + F.sammEtikett.px * 0.8, "Sammanfattande bedömning", F.sammEtikett, accent);
          yy += ETH;
        } else if (j && r.stycke !== del[j - 1].stycke) {
          if (ramTopp != null) { stang(); yy += EFTER; } else yy += STYCKELUCKA;
        }
        const ram = r.stycke === 0;
        text(ram ? x + PX : x, yy + F.brod.px * 0.8, r.text, ram ? F.brodStark : F.brod, INK);
        yy += RH;
      });
      if (ramTopp != null) stang();
      return yy;
    });
    y = Math.max(...bottnar);
  } else {
    y = block(["Bedömning saknas för den här utbildningen."], { ...F.brod, kursiv: true }, M, y, 31, MJUK);
  }
  y += 44;

  // Fotraden: källan och anmärkningen
  const fotrader = [kort.kalla, kort.not].filter(Boolean).flatMap((s) => bryt(s, F.fot, inre));
  const fotH = fotrader.length * 20 + 48;
  const H = y + fotH;
  L.push({ t: "bana", d: rundad(0.75, y, B - 1.5, fotH - 0.75, [0, 0, 23, 23]), fill: ton(accent, 0.07) });
  L.push({ t: "bana", d: `M0.75,${y}H${B - 0.75}`, stroke: LINJE, sb: 1 });
  block(fotrader, F.fot, M, y + (fotH - fotrader.length * 20) / 2, 20, DAMPAD);

  // Kortets yta och kant ligger underst respektive överst
  L.unshift({ t: "bana", d: rundad(0.75, 0.75, B - 1.5, H - 1.5, 23), fill: "#ffffff" });
  L.push({ t: "bana", d: rundad(0.75, 0.75, B - 1.5, H - 1.5, 23), stroke: KANT, sb: 1.5 });
  return { H, L };
}

// =============================================================================
// 2. LOGOTYPEN OCH TYPSNITTEN
// =============================================================================
// Logotypen läses som text och görs fristående: klasserna i filens stilmall blir fyllnadsfärger,
// så att den går att bädda in i kortets SVG och att rita på en canvas.
async function lasLogo(url) {
  if (!url) return null;
  try {
    const text = await (await fetch(url)).text();
    const farger = {};
    text.replace(/\.([\w-]+)\s*\{\s*fill:\s*([^;}]+);?\s*\}/g, (_, klass, farg) => { farger[klass] = farg.trim(); return ""; });
    const vy = (text.match(/viewBox="([^"]+)"/) || [])[1] || "0 0 1609.55 346.56";
    const inre = text.replace(/<defs>[\s\S]*?<\/defs>/, "")
      .replace(/class="([\w-]+)"/g, (_, klass) => farger[klass] ? `fill="${farger[klass]}"` : "")
      .replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
    return { vy, inre };
  } catch { return null; }
}
const logoSomBild = (logo) => new Promise((klar) => {
  const [, , b, h] = logo.vy.split(/\s+/).map(Number);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${b}" height="${h}" viewBox="${logo.vy}">${logo.inre}</svg>`;
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  const bild = new Image();
  bild.onload = () => { URL.revokeObjectURL(url); klar(bild); };
  bild.onerror = () => { URL.revokeObjectURL(url); klar(null); };
  bild.src = url;
});

// Typsnitten som en stilmall med filerna inbäddade (data-adresser). Google Fonts ger en liten fil
// per typsnitt med bara de tecken som kortet använder. Går det inte att hämta blir svaret tomt,
// och SVG-filen pekar då bara ut typsnitten med namn.
async function inbaddadeTypsnitt(tecken) {
  try {
    const avbryt = new AbortController(), klocka = setTimeout(() => avbryt.abort(), 6000);
    // Bara Lexend Deca finns hos Google Fonts; Arial och Palatino Linotype pekas ut med namn
    const url = "https://fonts.googleapis.com/css2?family=Lexend+Deca:wght@400;500;600"
      + "&text=" + encodeURIComponent(tecken);
    let css = await (await fetch(url, { signal: avbryt.signal })).text();
    const adresser = [...new Set([...css.matchAll(/url\((https:[^)]+)\)/g)].map((m) => m[1]))];
    const data = await Promise.all(adresser.map(async (a) => {
      const blob = await (await fetch(a, { signal: avbryt.signal })).blob();
      const dataadress = await new Promise((klar, fel) => { const l = new FileReader(); l.onload = () => klar(l.result); l.onerror = fel; l.readAsDataURL(blob); });
      return [a, dataadress];
    }));
    clearTimeout(klocka);
    data.forEach(([a, d]) => { css = css.split(a).join(d); });
    return /@font-face/.test(css) && !/url\(https:/.test(css) ? css : "";
  } catch { return ""; }
}

// =============================================================================
// 3. RITA
// =============================================================================
const xml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const tal = (v) => Math.round(v * 100) / 100;

function tillSvg(kort, { H, L }, logo, typsnitt) {
  const delar = L.map((p) => {
    if (p.t === "bana") {
      return `<path d="${p.d}" fill="${p.fill || "none"}"${p.alfa != null ? ` fill-opacity="${p.alfa}"` : ""}`
        + (p.stroke ? ` stroke="${p.stroke}" stroke-width="${p.sb}"` : "") + "/>";
    }
    if (p.t === "text") {
      const ank = p.ank === "middle" ? ' text-anchor="middle"' : p.ank === "end" ? ' text-anchor="end"' : "";
      return `<text x="${tal(p.x)}" y="${tal(p.y)}" font-family="${xml(`'${p.f.fam}', ${p.f.reserv}`)}" font-size="${p.f.px}" font-weight="${p.f.vikt}"`
        + `${p.f.kursiv ? ' font-style="italic"' : ""} fill="${p.fill}"${ank} xml:space="preserve">${xml(p.s)}</text>`;
    }
    if (p.t === "logo" && logo) {
      return `<svg x="${tal(p.x)}" y="${tal(p.y)}" width="${tal(p.b)}" height="${tal(p.h)}" viewBox="${logo.vy}" role="img" aria-label="Region Halland">${logo.inre}</svg>`;
    }
    return "";
  });
  const aktivt = kort.skala.steg.find((s) => s.aktiv);
  const beskrivning = [`${kort.vag.niva}, ${kort.vag.omrade}.`, aktivt ? `${kort.skala.rubrik}: ${aktivt.namn}.` : `${kort.skala.rubrik}.`, ...(kort.stycken || [])].join(" ");
  return '<?xml version="1.0" encoding="UTF-8"?>\n'
    + `<svg xmlns="http://www.w3.org/2000/svg" width="${B}" height="${tal(H)}" viewBox="0 0 ${B} ${tal(H)}" role="img">\n`
    + `<title>${xml(`${kort.rubrik}: ${kort.namn}`)}</title>\n<desc>${xml(beskrivning)}</desc>\n`
    + (typsnitt ? `<defs><style><![CDATA[${typsnitt}]]></style></defs>\n` : "")
    + delar.join("\n") + "\n</svg>\n";
}

async function tillCanvas({ H, L }, logo, skala = 2) {
  const duk = document.createElement("canvas");
  duk.width = Math.round(B * skala); duk.height = Math.round(H * skala);
  const c = duk.getContext("2d");
  c.scale(skala, skala);
  const logobild = logo ? await logoSomBild(logo) : null;
  for (const p of L) {
    c.globalAlpha = p.alfa != null ? p.alfa : 1;
    if (p.t === "bana") {
      const bana = new Path2D(p.d);
      if (p.fill) { c.fillStyle = p.fill; c.fill(bana); }
      if (p.stroke) { c.strokeStyle = p.stroke; c.lineWidth = p.sb; c.stroke(bana); }
    } else if (p.t === "text") {
      c.font = (p.f.kursiv ? "italic " : "") + canvasfont(p.f);
      c.fillStyle = p.fill;
      c.textAlign = p.ank === "middle" ? "center" : p.ank === "end" ? "right" : "left";
      c.textBaseline = "alphabetic";
      c.fillText(p.s, p.x, p.y);
    } else if (p.t === "logo" && logobild) {
      c.drawImage(logobild, p.x, p.y, p.b, p.h);
    }
  }
  c.globalAlpha = 1;
  return duk;
}

function laddaNer(blob, filnamn) {
  const url = URL.createObjectURL(blob);
  const lank = document.createElement("a");
  lank.href = url; lank.download = filnamn;
  document.body.appendChild(lank); lank.click(); document.body.removeChild(lank);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export const filnamn = (namn) => "bedomning-" + String(namn).toLowerCase()
  .replace(/[åä]/g, "a").replace(/ö/g, "o").replace(/é/g, "e").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// Bygger kortet. Ger { svg } eller { duk } utan att spara, så att det går att förhandsgranska och prova.
export async function byggKort(kort, format = "png") {
  // Typsnitten ska vara inlästa innan raderna mäts (de är det när sidan har visats, men inte säkert alla vikter)
  if (document.fonts && document.fonts.load) {
    await Promise.all(Object.values(F).map((f) => document.fonts.load(canvasfont(f)).catch(() => null)));
  }
  const matduk = document.createElement("canvas").getContext("2d");
  const bredd = (s, f) => { matduk.font = (f.kursiv ? "italic " : "") + canvasfont(f); return matduk.measureText(s).width; };
  const plan = layout(kort, bredd);
  const logo = await lasLogo(kort.logo);
  if (format === "svg") {
    const tecken = [...new Set(plan.L.filter((p) => p.t === "text").map((p) => p.s).join(""))].join("");
    return { svg: tillSvg(kort, plan, logo, await inbaddadeTypsnitt(tecken)), bredd: B, hojd: plan.H };
  }
  return { duk: await tillCanvas(plan, logo, 2), bredd: B, hojd: plan.H };
}

export async function sparaKort(kort, format = "png") {
  const namn = kort.filnamn || filnamn(kort.namn);
  const ut = await byggKort(kort, format);
  if (format === "svg") {
    laddaNer(new Blob([ut.svg], { type: "image/svg+xml;charset=utf-8" }), `${namn}.svg`);
  } else {
    const blob = await new Promise((klar) => ut.duk.toBlob(klar, "image/png"));
    if (!blob) throw new Error("Bilden kunde inte skapas");
    laddaNer(blob, `${namn}.png`);
  }
}
