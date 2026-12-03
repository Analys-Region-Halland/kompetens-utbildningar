// =============================================================================
// NIVÅPANELER — en figur med en utfällbar panel per nivå. Ny 2026-11-16,
// motsvarar figur 5.1 och 5.2 i den publicerade rapporten Kompetens i Halland
// (arbetsmarknadsläget och prognosen per utbildningsnivå).
//
// Varje panel har ett huvud med nivåns namn, nyckeltal och (valfritt) etiketter
// för antal bedömningar. Ett klick fäller ut panelens innehåll, som är en vanlig
// grafmodul ritad utan egen ram (t.ex. utbildningsvy med embedded: true).
// Innehållet ritas först när panelen öppnas.
//
//   nivapaneler({
//     title, subtitle, caption, logo,
//     paneler: [{
//       namn: "Gymnasial utbildning",
//       oppen: true,                               // utfälld från början
//       antal: "23 utbildningsgrupper",            // text vid växlaren
//       chips: [{ text: "7 brist", typ: "brist" | "balans" | "overskott" }],
//       nyckeltal: [{ etikett: "Arbetslöshet", varde: "4,2 %", not: "Riket 5,3 %", ton: null | "brist" | "overskott" }],
//       innehall: (ctx) => DOM-nod
//     }]
//   })
//
// Tillägg 2026-11-19: legend: [{ namn, farg, form }] färgar seriernas namn i undertiteln
// (grafRam.js, namnIText). Innehållet får då ctx.iUndertitel, namnen som står i
// undertiteln, och kan lämna dem utanför sin egen legend (utbildningsvy: legendHide).
//
// Tillägg 2026-12-01: matt växlar mellan mått, ett i taget (Robin: arbetslöshet och
// aktivitetsgrad ska inte stå på samma skala; prognosen ska kunna visas som kvot och antal).
//   matt: { label: "Mått", options: ["Arbetslöshet", "Aktivitetsgrad"], noter: ["…", "…"], activeIndex: 0 }
// Flikarna står ovanför panelerna med en förklaring av det valda måttet (noter[i]).
// subtitle och varje panels nyckeltal får då vara funktioner av måttets index, och
// innehall får ctx.matt. Vid ett byte ritas huvudena om och de öppna panelerna på nytt.
//
// All CSS ligger i style.scss (GRAFSYSTEM, .graf-panel…).
// =============================================================================

import { skapaRam, medNycklar, flikrad } from "../lib/grafRam.js";

const PIL = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';

export function nivapaneler({
  title = null,
  subtitle = null,
  caption = null,
  logo = null,
  paneler = [],
  legend = null,
  subtitleKeys = null,
  matt = null
} = {}) {
  let mattIndex = matt ? (matt.activeIndex || 0) : 0;
  const vid = (v) => (typeof v === "function" ? v(mattIndex) : v);
  const ram = skapaRam({ title, subtitle: vid(subtitle), caption });
  let iUndertitel = new Set();
  if (legend && legend.length) {
    ram.onUndertitel((res) => { iUndertitel = res ? res.traffade : new Set(); });
    ram.setNycklar(medNycklar(legend, subtitleKeys));
  }
  if (logo) ram.tools.append("img").attr("src", logo).attr("alt", "").attr("class", "graf-logo");
  ram.tools.append("div").attr("class", "graf-tools-knappar");   // här lägger js/lib/synpunkt.js sin knapp
  ram.svgWrap.remove();
  const lista = ram.body.append("div").attr("class", "graf-paneler");
  const omritning = [];

  paneler.filter(Boolean).forEach((p, i) => {
    const kroppId = `graf-panel-${Math.random().toString(36).slice(2, 8)}-${i}`;
    const sek = lista.append("section").attr("class", "graf-panel");
    const huvud = sek.append("div").attr("class", "graf-panel-huvud")
      .attr("role", "button").attr("tabindex", "0")
      .attr("aria-expanded", "false").attr("aria-controls", kroppId);

    const rubrikrad = huvud.append("div").attr("class", "graf-panel-rubrikrad");
    rubrikrad.append("span").attr("class", "graf-panel-namn").text(p.namn);
    if (p.chips && p.chips.length) {
      const c = rubrikrad.append("span").attr("class", "graf-panel-chips");
      p.chips.forEach((ch) => c.append("span").attr("class", `graf-panel-chip graf-panel-chip--${ch.typ || "balans"}`).text(ch.text));
    }

    const rad = huvud.append("div").attr("class", "graf-panel-rad");
    const tal = rad.append("div").attr("class", "graf-panel-nyckeltal");
    const ritaNyckeltal = () => {
      tal.selectAll("*").remove();
      (vid(p.nyckeltal) || []).forEach((n) => {
        const t = tal.append("div").attr("class", "graf-panel-tal" + (n.ton ? ` graf-panel-tal--${n.ton}` : ""));
        t.append("span").attr("class", "graf-panel-tal-etikett").text(n.etikett);
        t.append("span").attr("class", "graf-panel-tal-varde").text(n.varde);
        if (n.not) t.append("span").attr("class", "graf-panel-tal-not").text(n.not);
      });
    };
    ritaNyckeltal();
    const vaxla = rad.append("div").attr("class", "graf-panel-vaxla");
    const vaxlaText = vaxla.append("span").attr("class", "graf-panel-vaxla-text");
    vaxla.append("span").attr("class", "graf-panel-vaxla-ikon").html(PIL);

    const kropp = sek.append("div").attr("class", "graf-panel-kropp").attr("id", kroppId);
    const inre = kropp.append("div").attr("class", "graf-panel-inre");

    let ritad = false;
    const satt = (oppen) => {
      if (oppen && !ritad && typeof p.innehall === "function") {
        const nod = p.innehall({ iUndertitel, matt: mattIndex });
        if (nod) inre.node().appendChild(nod);
        ritad = true;
      }
      sek.classed("ar-oppen", oppen);
      huvud.attr("aria-expanded", oppen ? "true" : "false");
      vaxlaText.text(`${oppen ? "Dölj" : "Visa"} ${p.antal || "detaljer"}`);
    };
    const vaxlaLage = () => satt(!sek.classed("ar-oppen"));
    huvud.on("click", vaxlaLage);
    huvud.on("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); vaxlaLage(); }
    });
    satt(!!p.oppen);
    // Vid byte av mått: nya nyckeltal i huvudet, innehållet ritas om (de öppna panelerna nu,
    // de stängda när de öppnas)
    omritning.push(() => {
      ritaNyckeltal();
      inre.selectAll("*").remove();
      ritad = false;
      if (sek.classed("ar-oppen")) satt(true);
    });
  });

  if (matt && matt.options && matt.options.length > 1) {
    const fl = flikrad(ram, [{
      label: matt.label || "Mått",
      options: matt.options,
      activeIndex: mattIndex,
      onSelect: (i) => {
        mattIndex = i;
        not.text(matt.noter ? matt.noter[i] || "" : "");
        if (typeof subtitle === "function") ram.setSubtitle(vid(subtitle));
        omritning.forEach((f) => f());
      }
    }]);
    const not = fl.el.append("p").attr("class", "graf-flik-not")
      .text(matt.noter ? matt.noter[mattIndex] || "" : "");
  }

  return ram.container.node();
}
