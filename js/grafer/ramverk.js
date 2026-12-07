// =============================================================================
// RAMVERK — kapitel 01:s modell (2026-12-02, omgjord 2026-12-03)
//
// Begreppsmodeller i grafernas ram (skapaRam), så att de numreras "Figur N" av
// js/toc.js som alla andra figurer. Text i rutor, ritad som HTML så att texten
// radbryts och kolumnerna staplas på smala skärmar. All text kommer från
// kapitelfilen (spec); modulen ritar bara.
//
//   kompetensmodell({ ram, plats, efterfragan, utbud, matchning, framtid }, { title, subtitle, caption })
//     Kompetensförsörjningens delar och rapportens kapitel i en och samma modell
//     (Robins genomgång 2026-12-03: ersätter dimensionsmodellen, rapportmodellen,
//     tabellen med studiefrågorna och vägvisaren). Geografin är en streckad ram runt
//     hela: ram: { rubrik, text }. Inuti, uppifrån och ned: platsen, efterfrågan ⇄
//     utbudet sida vid sida, matchningen och framtidsutsikterna. Varje del är ett
//     likadant kort med hela meningar: { kapitel, rubrik, text, href }. Med href blir
//     hela kortet en länk till kapitlet. Valfritt per kort (sammanfattningens modell,
//     2026-12-07): fraga (kapitlets huvudfråga, litet under namnet) och not (en rad
//     under texten, avskild med en linje).
//
//   omvandlingsmodell({ drivkrafter, dynamik, individ, struktur }, { title, subtitle, caption })
//     Kapitel 02:s modell (Robins genomgång 2026-12-03), efter SOU 2008:21:
//     drivkrafterna överst (drivkrafter: { rubrik, text, delar: [{ rubrik, text }] }),
//     som verkar på sysselsättningsdynamiken i en streckad ram med två kort
//     (dynamik: { rubrik, text, delar: [{ rubrik, text }, { rubrik, text }] }),
//     individens omställning till vänster med en dubbelpil in i ramen och
//     strukturomvandlingen till höger (individ, struktur: { rubrik, text }).
//     Samma kort som kompetensmodell. På smala skärmar staplas allt uppifrån och ned.
//
//   geografimodell({ bor, arbetar, bada, ut, in, ar, region,
//                    vanster: { rubrik, text }, hoger: { rubrik, text },
//                    mitt: { rubrik }, utText, inText }, { title, subtitle, caption })
//     Två cirklar: de som bor i regionen (nattbefolkningen) och de som arbetar där
//     (dagbefolkningen). Överlappet är de som både bor och arbetar i regionen,
//     vänsterdelen utpendlarna och högerdelen inpendlarna. Cirklarna är inte
//     ytproportionella; talen står i figuren. Används inte sedan 2026-12-03 (Robin
//     tog bort den ur kapitel 01) men finns kvar för kapitlen om utbud och pendling.
// =============================================================================

import { skapaRam } from "../lib/grafRam.js";

const NEDPIL = '<svg viewBox="0 0 16 30" width="16" height="26" aria-hidden="true"><path d="M8 2v25" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M3 22l5 6 5-6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const DUBBELPIL = '<svg viewBox="0 0 40 16" width="34" height="16" aria-hidden="true"><path d="M3 8h34" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M8 3l-6 5 6 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M32 3l6 5-6 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const LANKPIL = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M5 12h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const tal = (v) => (v == null ? "" : Math.round(v).toLocaleString("sv-SE"));
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function ramFor(klass, { title, subtitle, caption }) {
  const ram = skapaRam({ title, subtitle, caption });
  ram.container.classed("modellskiss", true).classed(klass, true);
  ram.svgWrap.remove();
  return ram;
}

// ── Geografin: de som bor och de som arbetar i regionen ─────────────────────────
export function geografimodell(spec, opts = {}) {
  const ram = ramFor("rv-geografi", opts);
  const yta = ram.body.append("div").attr("class", "ms-yta");
  const { bor, arbetar, bada, ut, in: inp, ar, vanster = {}, hoger = {}, mitt = {}, utText = "", inText = "" } = spec;

  // Två lika stora cirklar i en SVG med fast vy; texten i SVG:n skalas med figuren.
  const W = 760, H = 330, r = 138, cy = 182, cxV = 300, cxH = 460;
  const svg = yta.append("svg").attr("class", "rv-venn").attr("viewBox", `0 0 ${W} ${H}`)
    .attr("role", "img").attr("aria-label", opts.title || "Geografin");
  const id = "rv-klipp-" + Math.random().toString(36).slice(2, 9);
  svg.append("defs").append("clipPath").attr("id", id)
    .append("circle").attr("cx", cxV).attr("cy", cy).attr("r", r);
  svg.append("circle").attr("cx", cxH).attr("cy", cy).attr("r", r)
    .attr("fill", "#E3F4E2").attr("clip-path", `url(#${id})`);
  svg.append("circle").attr("class", "rv-cirkel rv-cirkel--bor").attr("cx", cxV).attr("cy", cy).attr("r", r);
  svg.append("circle").attr("class", "rv-cirkel rv-cirkel--arbetar").attr("cx", cxH).attr("cy", cy).attr("r", r);

  const text = (x, y, s, klass, anchor = "middle") => svg.append("text")
    .attr("x", x).attr("y", y).attr("text-anchor", anchor).attr("class", klass).text(s);
  // Rubrikerna ovanför cirklarna
  text(cxV - 40, 26, vanster.rubrik || "Bor i regionen", "rv-v-rubrik rv-v-rubrik--bor");
  if (vanster.text) text(cxV - 40, 44, vanster.text, "rv-v-not");
  text(cxH + 40, 26, hoger.rubrik || "Arbetar i regionen", "rv-v-rubrik rv-v-rubrik--arbetar");
  if (hoger.text) text(cxH + 40, 44, hoger.text, "rv-v-not");
  // Tre delar: utpendlare, både och, inpendlare
  const del = (x, namn, v, not) => {
    text(x, cy - 14, namn, "rv-v-del");
    text(x, cy + 14, tal(v), "rv-v-tal");
    (not || "").split("\n").forEach((rad, i) => text(x, cy + 36 + i * 15, rad, "rv-v-not"));
  };
  del(cxV - 88, "Utpendlare", ut, utText);
  del((cxV + cxH) / 2, mitt.rubrik || "Bor och arbetar", bada, mitt.text || "");
  del(cxH + 88, "Inpendlare", inp, inText);

  // Summorna under figuren, som en rad nycklar
  const fot = yta.append("div").attr("class", "rv-venn-fot");
  const post = (klass, namn, v) => fot.append("span").attr("class", `rv-venn-post ${klass}`)
    .html(`<span class="rv-venn-markor"></span>${esc(namn)}: <strong>${tal(v)}</strong>`);
  post("rv-venn-post--bor", vanster.summa || "Bor i regionen och arbetar", bor);
  post("rv-venn-post--arbetar", hoger.summa || "Arbetar i regionen", arbetar);
  // Året står i undertiteln (ar används bara som uppgift i spec)

  return ram.container.node();
}

// ── Kompetensförsörjningens delar och rapportens kapitel ────────────────────────
export function kompetensmodell(spec, opts = {}) {
  const ram = ramFor("rv-delar", opts);
  const yta = ram.body.append("div").attr("class", "ms-yta");
  const { ram: geo = {}, plats, efterfragan, utbud, matchning, framtid } = spec;

  // Alla delar ritas likadant: kapitel, namn och hela meningar om vad som studeras.
  const kort = (d, klass = "") => {
    if (!d) return;
    const el = nat.append(d.href ? "a" : "div").attr("class", `rv-kort ${klass}`);
    if (d.href) el.attr("href", d.href);
    const huvud = el.append("div").attr("class", "rv-kort-huvud");
    huvud.append("div").attr("class", "rv-kort-kapitel").text(d.kapitel || "");
    huvud.append("div").attr("class", "rv-kort-rubrik").text(d.rubrik || "");
    // Sammanfattningens modell (2026-12-07): kapitlets huvudfråga står litet under namnet,
    // och en not (till exempel var strategierna beskrivs) under texten. Båda är valfria.
    if (d.fraga) {
      const fraga = huvud.append("p").attr("class", "rv-kort-fraga");
      fraga.append("span").attr("class", "rv-kort-fraga-etikett").text((d.fragaEtikett || "Huvudfråga") + ": ");
      fraga.append("span").text(d.fraga);
    }
    if (d.text) el.append("p").attr("class", "rv-kort-text").text(d.text);
    if (d.not) el.append("p").attr("class", "rv-kort-not").text(d.not);
    if (d.href) el.append("span").attr("class", "rv-kort-lankpil").html(LANKPIL);
  };
  const ned = (lage) => nat.append("div").attr("class", `rv-pil-ned rv-pil-ned--${lage}`).html(NEDPIL);

  // Geografin: ramen runt hela, med namnet på kanten och en mening överst.
  const omslag = yta.append("div").attr("class", "rv-ram");
  omslag.append("div").attr("class", "rv-ram-etikett").text(geo.rubrik || "Geografin");
  if (geo.text) omslag.append("p").attr("class", "rv-ram-text").text(geo.text);

  const nat = omslag.append("div").attr("class", "rv-nat");
  kort(plats, "rv-hel");
  if (plats) { ned("vanster"); ned("hoger"); }
  kort(efterfragan, "rv-kort--vanster");
  if (efterfragan && utbud) nat.append("div").attr("class", "rv-pil-mellan").html(DUBBELPIL);
  kort(utbud, "rv-kort--hoger");
  if (matchning) { ned("vanster"); ned("hoger"); }
  kort(matchning, "rv-hel");
  if (framtid) ned("mitt");
  kort(framtid, "rv-hel");

  return ram.container.node();
}

// ── Strukturomvandlingen: drivkrafter, sysselsättningsdynamik och individen ──────
const HOGERPIL = '<svg viewBox="0 0 40 16" width="34" height="16" aria-hidden="true"><path d="M3 8h33" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M31 3l6 5-6 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export function omvandlingsmodell(spec, opts = {}) {
  const ram = ramFor("rv-omvandling", opts);
  const yta = ram.body.append("div").attr("class", "ms-yta");
  const { drivkrafter = {}, dynamik = {}, individ, struktur } = spec;

  const kort = (foralder, d, klass = "") => {
    if (!d) return null;
    const el = foralder.append("div").attr("class", `rv-kort ${klass}`);
    el.append("div").attr("class", "rv-kort-rubrik").text(d.rubrik || "");
    if (d.text) el.append("p").attr("class", "rv-kort-text").text(d.text);
    return el;
  };

  // Drivkrafterna: en grön ram med fyra likadana kort
  const driv = yta.append("div").attr("class", "rv-driv");
  driv.append("div").attr("class", "rv-driv-etikett").text(drivkrafter.rubrik || "Drivkrafter");
  if (drivkrafter.text) driv.append("p").attr("class", "rv-ram-text").text(drivkrafter.text);
  const drivRad = driv.append("div").attr("class", "rv-driv-rad");
  (drivkrafter.delar || []).forEach(d => kort(drivRad, d, "rv-kort--liten"));

  const nat = yta.append("div").attr("class", "rv-omv-nat");
  nat.append("div").attr("class", "rv-omv-pil-ned").html(NEDPIL);
  kort(nat, individ, "rv-omv-individ");
  nat.append("div").attr("class", "rv-omv-pil rv-omv-pil--individ").html(DUBBELPIL);

  // Sysselsättningsdynamiken: streckad ram med de två korten
  const dyn = nat.append("div").attr("class", "rv-omv-dynamik");
  dyn.append("div").attr("class", "rv-ram-etikett").text(dynamik.rubrik || "Sysselsättningsdynamik");
  if (dynamik.text) dyn.append("p").attr("class", "rv-ram-text").text(dynamik.text);
  const dynRad = dyn.append("div").attr("class", "rv-omv-dynamik-rad");
  (dynamik.delar || []).forEach(d => kort(dynRad, d, "rv-kort--liten"));

  nat.append("div").attr("class", "rv-omv-pil rv-omv-pil--struktur").html(HOGERPIL);
  kort(nat, struktur, "rv-omv-struktur");

  return ram.container.node();
}
