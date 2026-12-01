// =============================================================================
// MODELLSKISS — en begreppsmodell i samma ram som graferna.
//
// Visar ett möte mellan två parter och vad mötet leder till. Används i kapitel 01
// för matchningen på arbetsmarknaden: utbudet (arbetskraften) till vänster,
// efterfrågan (arbetsgivarna) till höger och mötet däremellan, med villkoren som
// ska vara uppfyllda för att mötet ska bli en anställning. Under de tre kolumnerna
// står utfallen, och under varje utfall de mått som fångar det.
//
// Figuren är text i rutor och ritas som HTML, inte SVG: texten radbryts av
// webbläsaren och kolumnerna staplas på smala skärmar. Ramen är grafernas vanliga
// (skapaRam), så figuren numreras "Figur N" av js/toc.js som alla andra.
//
//   modellskiss({
//     parter: [                       // exakt två: vänster och höger kolumn
//       { kicker: "Utbud", rubrik: "Arbetskraften", text: "...", punkter: ["...", "..."] },
//       { kicker: "Efterfrågan", rubrik: "Arbetsgivarna", text: "...", punkter: [...] }
//     ],
//     mote: {
//       kicker: "Mötet", rubrik: "Matchning", text: "...",
//       villkor: [                    // det som ska vara uppfyllt, i ordning
//         { text: "Det finns jobb att söka", brister: "Konjunktur" },
//         { text: "Parterna hittar varandra", brister: "Friktion" },
//         { text: "Kompetensen motsvarar kraven", brister: "Struktur" }
//       ],
//       bristRubrik: "Brister det här kallas hindret"
//     },
//     utfall: [                       // exakt tre: under vänster, mitten och höger
//       { rubrik: "Arbetslösa", text: "...", matt: ["Arbetslöshet"] },
//       { rubrik: "Sysselsatta", text: "...", matt: [...], huvud: true },
//       { rubrik: "Lediga jobb", text: "...", matt: [...] }
//     ],
//     mattRubrik: "Mäts med"
//   }, { title, subtitle, caption })
// =============================================================================

import { skapaRam } from "../lib/grafRam.js";

const PIL_HOGER = '<svg viewBox="0 0 40 16" width="40" height="16" aria-hidden="true"><path d="M1 8h34" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M30 3l6 5-6 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const PIL_NER = '<svg viewBox="0 0 16 30" width="16" height="30" aria-hidden="true"><path d="M8 1v24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M3 20l5 6 5-6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export function modellskiss(spec, { title = null, subtitle = null, caption = null } = {}) {
  const ram = skapaRam({ title, subtitle, caption });
  ram.container.classed("modellskiss", true);
  ram.svgWrap.remove();
  const yta = ram.body.append("div").attr("class", "ms-yta");

  const { parter = [], mote = {}, utfall = [], mattRubrik = "Mäts med" } = spec;

  const part = (rad, p, sida) => {
    const el = rad.append("div").attr("class", `ms-ruta ms-part ms-part--${sida}`);
    if (p.kicker) el.append("div").attr("class", "ms-kicker").text(p.kicker);
    el.append("div").attr("class", "ms-rubrik").text(p.rubrik || "");
    if (p.text) el.append("p").attr("class", "ms-text").text(p.text);
    if (p.punkter && p.punkter.length) {
      const ul = el.append("ul").attr("class", "ms-punkter");
      p.punkter.forEach((t) => ul.append("li").text(t));
    }
    return el;
  };

  // ── Övre raden: part, pil, möte, pil, part ──
  const ovre = yta.append("div").attr("class", "ms-rad ms-rad--parter");
  part(ovre, parter[0] || {}, "vanster");
  ovre.append("div").attr("class", "ms-pil ms-pil--hoger").html(PIL_HOGER);

  const mitt = ovre.append("div").attr("class", "ms-ruta ms-mote");
  if (mote.kicker) mitt.append("div").attr("class", "ms-kicker").text(mote.kicker);
  mitt.append("div").attr("class", "ms-rubrik").text(mote.rubrik || "");
  if (mote.text) mitt.append("p").attr("class", "ms-text").text(mote.text);
  if (mote.villkor && mote.villkor.length) {
    const harBrist = mote.villkor.some((v) => v.brister);
    if (harBrist && mote.bristRubrik) {
      const huvud = mitt.append("div").attr("class", "ms-villkor-huvud");
      huvud.append("span").text(mote.villkorRubrik || "");
      huvud.append("span").text(mote.bristRubrik);
    }
    const ol = mitt.append("ol").attr("class", "ms-villkor");
    mote.villkor.forEach((v, i) => {
      const li = ol.append("li");
      li.append("span").attr("class", "ms-villkor-nr").text(i + 1);
      li.append("span").attr("class", "ms-villkor-text").text(v.text);
      if (v.brister) li.append("span").attr("class", "ms-villkor-brist").text(v.brister);
    });
  }

  ovre.append("div").attr("class", "ms-pil ms-pil--vanster").html(PIL_HOGER);
  part(ovre, parter[1] || {}, "hoger");

  // ── Pilar ned till utfallen ──
  if (utfall.length) {
    const pilar = yta.append("div").attr("class", "ms-rad ms-rad--pilar");
    utfall.forEach(() => pilar.append("div").attr("class", "ms-pil ms-pil--ner").html(PIL_NER));

    const nedre = yta.append("div").attr("class", "ms-rad ms-rad--utfall");
    utfall.forEach((u) => {
      const el = nedre.append("div").attr("class", `ms-ruta ms-utfall${u.huvud ? " ms-utfall--huvud" : ""}`);
      if (u.kicker) el.append("div").attr("class", "ms-kicker").text(u.kicker);
      el.append("div").attr("class", "ms-rubrik").text(u.rubrik || "");
      if (u.text) el.append("p").attr("class", "ms-text").text(u.text);
      if (u.matt && u.matt.length) {
        const m = el.append("div").attr("class", "ms-matt");
        m.append("div").attr("class", "ms-matt-rubrik").text(mattRubrik);
        const ul = m.append("ul");
        u.matt.forEach((t) => ul.append("li").text(t));
      }
    });
  }

  return ram.container.node();
}
