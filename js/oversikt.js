// Försättssidan: titel, ingång till hela rapporten och innehållsförteckning, monterat från data.
// Returnerar en DOM-nod som OJS visar.
//
// Omgjord 2026-12-03 (Robin: en försättssida som visar att rapporten kan läsas i ett svep,
// inga grafrutor till höger, mer komprimerat, journalistiskt anslag). Förra versionen ligger i
// _claude_arbete/forsattssida/backup-2026-12-03/.
//
//   FÖRSÄTT   avsändare, titel, underrubrik, ingress, knappen "Läs hela rapporten" (första
//             kapitlet; varje kapitel slutar med en länk till nästa, js/toc.js), grafgalleriet
//             som textlänk, en rad om rapportens omfång och Hallandskartan med tätorterna.
//   INNEHÅLL  en rad per kapitel i läsordning: nummer och kategori, rubriken och kapitlets
//             ingress (kapitel.json: ingress). Fördjupningen står som textlänk i raden för det
//             kapitel den hör till (fordjupningar[].kapitel).
//   GALLERI   js/kartgalleri.js: grafgalleriet (#grafgalleri, #graf/<id>) i en modal.
//
// Data: data.rapport, data.kapitel[] = { id, nummer, kategori, titel, ingress },
//       data.fordjupningar[] = { id, kapitel, namn, antal }.
import { hallandskarta } from "./kartor/halland.js";
import { kartgalleri, grafgalleri } from "./kartgalleri.js";

const LOGO = "logo_vit.svg";

function h(tag, attrs = {}, ...barn) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "style") el.setAttribute("style", v);
    else if (k === "html") el.innerHTML = v;
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const b of barn.flat()) {
    if (b == null) continue;
    el.appendChild(typeof b === "string" ? document.createTextNode(b) : b);
  }
  return el;
}

const tva = (n) => String(n).padStart(2, "0");
const ORD = ["noll", "ett", "två", "tre", "fyra", "fem", "sex", "sju", "åtta", "nio", "tio", "elva", "tolv"];
const ordTal = (n) => (n >= 0 && n < ORD.length ? ORD[n] : String(n));
const STOR = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function oversikt({ data, geo, orter = [], kartor = [], grafer = [], extra = null }) {
  const r = data.rapport;
  const kapitel = data.kapitel || [];
  const fordj = data.fordjupningar || [];
  const stoppare = [];

  // Galleriernas modaler (kartgalleriet behålls för länkar till #karta/<id>)
  kartgalleri({ kartor, kapitel, bas: "" });
  const ggalleri = grafgalleri({ grafer, kapitel, bas: "" });
  const harGrafer = ggalleri.antal > 0;
  const oppnaGalleri = (e) => { e.preventDefault(); ggalleri.oppna(); };

  const forst = kapitel[0];

  // ── FÖRSÄTT ──
  const kartEl = h("div", { class: "kr-forsatt-karta" });

  // Rapportens omfång i en mening: "Sju kapitel och två fördjupningar med 65 grafer."
  const omfang = [
    `${STOR(ordTal(kapitel.length))} kapitel`,
    fordj.length ? `${ordTal(fordj.length)} fördjupningar` : null
  ].filter(Boolean).join(" och ") + (harGrafer ? ` med ${ggalleri.antal} grafer` : "") + ".";

  const forsatt = h("header", { class: "kr-forsatt" },
    h("nav", { class: "kr-forsatt-nav", "aria-label": "Rapporten" },
      h("a", { class: "kr-forsatt-logo", href: "./" }, h("img", { src: LOGO, alt: r.utgivare })),
      h("div", { class: "kr-forsatt-lankar" },
        h("a", { href: "#innehall" }, "Innehåll"),
        harGrafer ? h("a", { href: "#grafgalleri", onclick: oppnaGalleri }, "Grafgalleriet") : null)),
    h("div", { class: "kr-forsatt-inner" },
      h("div", { class: "kr-forsatt-text" },
        h("h1", { class: "kr-forsatt-titel" }, [r.titel, r.titel_accent].filter(Boolean).join(" ")),
        r.underrubrik ? h("p", { class: "kr-forsatt-underrubrik" }, r.underrubrik) : null,
        h("p", { class: "kr-forsatt-ingress" }, r.ingress),
        h("div", { class: "kr-forsatt-cta" },
          // Hela rapporten i ett flöde (rapport/, byggs av rapport/bygg-rapport.mjs)
          forst ? h("a", { class: "kr-forsatt-knapp", href: "rapport/" }, "Läs hela rapporten") : null,
          h("a", { class: "kr-forsatt-sek", href: "#innehall" }, "Välj kapitel")),
        h("p", { class: "kr-forsatt-avsandare" },
          `${r.avsandare} ${r.utgivare}, ${r.uppdaterad}. ${omfang}`)),
      h("figure", { class: "kr-forsatt-figur" },
        kartEl,
        h("figcaption", {}, `Hallands ${orter.length} tätorter, ytan efter folkmängd 2024. Källa: SCB.`))));

  stoppare.push(hallandskarta(kartEl, geo, { orter }));

  // ── INNEHÅLL ──
  const lista = h("ol", { class: "kr-toc", "aria-label": "Rapportens kapitel i läsordning" });
  kapitel.forEach((k) => {
    const fordjEl = fordj.filter((f) => f.kapitel === k.id).map((f) =>
      h("p", {},
        h("span", {}, "Fördjupning: "),
        h("a", { href: `${f.id}/` }, [f.namn || f.titel, f.antal].filter(Boolean).join(", "))));
    const visaKat = k.kategori && k.kategori !== k.titel;
    lista.appendChild(h("li", { class: "kr-toc-rad", id: `kapitel-${k.id}` },
      h("div", { class: "kr-toc-merke" },
        h("span", { class: "kr-toc-num", "aria-hidden": "true" }, tva(k.nummer)),
        visaKat ? h("span", { class: "kr-toc-kat" }, k.kategori) : null),
      h("h3", { class: "kr-toc-titel" },
        // Kapitlet i flödet (rapport/#<id>); kapitelsidan <id>/ finns kvar för den som länkar dit
        h("a", { href: `rapport/#${k.id}` }, h("span", { class: "visually-hidden" }, `Kapitel ${tva(k.nummer)}: `), k.titel)),
      k.ingress ? h("p", { class: "kr-toc-ingress" }, k.ingress) : null,
      fordjEl.length ? h("div", { class: "kr-toc-fordj" }, ...fordjEl) : null));
  });

  const innehall = h("main", { class: "kr-innehall", id: "innehall", tabindex: "-1" },
    h("h2", { class: "kr-innehall-rubrik", id: "kapitel" }, "Innehåll"),
    lista);

  // ── FOT ──
  const footer = h("footer", { class: "kr-footer" },
    h("img", { class: "kr-footer-logo", src: LOGO, alt: r.utgivare }),
    h("div", { class: "kr-footer-meta" }, `Senast uppdaterad ${r.uppdaterad}`));

  // extra: valfritt DOM-element som flyttas in före foten
  const rot = h("div", { class: "kr-app" }, forsatt, innehall, extra || null, footer);
  rot._cleanup = () => stoppare.forEach((s) => s && s());
  return rot;
}
