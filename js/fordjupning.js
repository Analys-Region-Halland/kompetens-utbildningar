// =============================================================================
// FÖRDJUPNING — komponenter för fördjupningssidorna (branscher/, utbildningar/).
// Sidorna visar en vald bransch eller utbildning i taget; graferna ritas av de
// vanliga modulerna i js/grafer/ med den valda posten markerad.
//
//   valjare(poster, opts)   väljaren (OJS: viewof vald = valjare(...)). Värdet är
//                           den valda posten. Valet speglas i adressen (?param=id)
//                           så att en vy går att länka till, och en flytande
//                           knapp "Visar: … · Byt" leder tillbaka till väljaren.
//   nyckeltal(opts)         nyckeltalskort: stora värden med etikett, förklaring
//                           och rangordning ("3 av 15 bland branscherna i Halland").
//   omvarld(post, opts)     omvärldsanalysen: punktlista, utfällbar brödtext och
//                           källförteckning.
//   omvarldInledning(post)  inledningen till omvärldsanalysen (löptext med fotnoter
//                           och källor), samma för alla poster.
//   fmt                    formatterare på svenska (tal, procent, tecken, kvot).
//
// All CSS ligger i style.scss under FÖRDJUPNING.
// =============================================================================

function h(tag, attrs = {}, ...barn) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "html") el.innerHTML = v;
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const b of barn.flat()) {
    if (b == null || b === false) continue;
    el.appendChild(typeof b === "string" || typeof b === "number" ? document.createTextNode(String(b)) : b);
  }
  return el;
}

// ── Formatterare ──
const sv = (v, dec = 0) => v == null || isNaN(v) ? "–"
  : Number(v).toLocaleString("sv-SE", { minimumFractionDigits: dec, maximumFractionDigits: dec });
export const fmt = {
  tal: (v) => sv(v, 0),
  dec: (v, d = 1) => sv(v, d),
  pct: (v, d = 1) => v == null ? "–" : `${sv(v, d)} %`,
  tecken: (v, d = 0) => v == null ? "–" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${sv(Math.abs(v), d)}`,
  teckenPct: (v, d = 1) => v == null ? "–" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${sv(Math.abs(v), d)} %`,
  kvot: (v) => sv(v, 2)
};

// ── Adressen: ?param=id ──
const lasParam = (p) => { try { return new URLSearchParams(location.search).get(p); } catch { return null; } };
const skrivParam = (p, v) => {
  try {
    const u = new URL(location.href);
    u.searchParams.set(p, v);
    history.replaceState(history.state, "", u);
  } catch { /* t.ex. file:// */ }
};

// =============================================================================
// VÄLJARE
//   poster: [{ id, namn, kod?, kort?, grupp? }]
//   opts: { id = "kod", namn = "namn", etikett = null (liten text över namnet, t.ex. "SNI A"),
//           tips = null (fält för hovertext), grupp = null (fält för tvånivåval),
//           gruppOrdning = null, param = "val", rubrik = "Välj", standard = null,
//           sok = false (sökruta), visas = "Visar",
//           panel = null (funktion grupp → Node: visas mellan flikarna och posterna, t.ex.
//                         områdets siffror; ritas om när en annan flik väljs),
//           rubrik2 = null (rubrik över posterna, t.ex. "Steg 2 · Välj utbildning"),
//           detalj = null (funktion post → Node: extra rad i varje kort),
//           rullaTill = null (selektor: dit sidan rullar när en post har valts) }
// =============================================================================
export function valjare(poster, {
  id = "kod", namn = "namn", etikett = null, tips = null, grupp = null, gruppOrdning = null,
  param = "val", rubrik = "Välj", standard = null, sok = false, visas = "Visar",
  panel = null, rubrik2 = null, detalj = null, rullaTill = null
} = {}) {
  const hitta = (v) => poster.find((p) => String(p[id]) === String(v));
  let vald = hitta(lasParam(param)) || hitta(standard) || poster[0];

  const rot = h("div", { class: "kr-val" + (grupp ? " kr-val--grupper" : ""), id: `val-${param}` });
  rot.appendChild(h("div", { class: "kr-val-rubrik" }, rubrik));

  // Tvånivåval: områdesflikar överst, posterna i valt område under
  const grupper = grupp
    ? (gruppOrdning || [...new Set(poster.map((p) => p[grupp]))])
    : [null];
  let aktivGrupp = grupp ? vald[grupp] : null;
  const flikar = grupp ? h("div", { class: "kr-val-flikar", role: "tablist" }) : null;
  const sokfalt = sok ? h("input", { class: "kr-val-sok", type: "search", placeholder: "Sök…", "aria-label": "Sök" }) : null;
  const rutnat = h("div", { class: "kr-val-rutnat", role: "listbox", "aria-label": rubrik });
  const panelBox = panel ? h("div", { class: "kr-val-panel" }) : null;
  if (flikar) rot.appendChild(flikar);
  if (panelBox) rot.appendChild(panelBox);
  if (rubrik2) rot.appendChild(h("div", { class: "kr-val-rubrik kr-val-rubrik--steg2" }, rubrik2));
  if (sokfalt) rot.appendChild(sokfalt);
  rot.appendChild(rutnat);
  const ritaPanel = () => { if (panelBox) panelBox.replaceChildren(panel(aktivGrupp) || h("div")); };

  const ritaFlikar = () => {
    if (!flikar) return;
    flikar.replaceChildren(...grupper.map((g) => h("button", {
      type: "button", role: "tab", class: "kr-val-flik" + (g === aktivGrupp ? " ar-aktiv" : ""),
      "aria-selected": String(g === aktivGrupp),
      onclick: () => { aktivGrupp = g; if (sokfalt) sokfalt.value = ""; ritaFlikar(); ritaPanel(); ritaRutnat(); }
    }, g, h("span", { class: "kr-val-flik-n" }, String(poster.filter((p) => p[grupp] === g).length)))));
  };

  const ritaRutnat = () => {
    const q = sokfalt ? sokfalt.value.trim().toLowerCase() : "";
    const urval = poster.filter((p) => q
      ? String(p[namn]).toLowerCase().includes(q)
      : (!grupp || p[grupp] === aktivGrupp));
    rutnat.replaceChildren(...urval.map((p) => {
      const ar = p === vald;
      return h("button", {
        type: "button", role: "option", class: "kr-val-kort" + (ar ? " ar-vald" : ""),
        "aria-selected": String(ar), title: tips && p[tips] ? p[tips] : null,
        onclick: () => valj(p)
      },
      etikett ? h("span", { class: "kr-val-kod" }, typeof etikett === "function" ? etikett(p) : p[etikett]) : null,
      h("span", { class: "kr-val-namn" }, p[namn]),
      detalj ? detalj(p) : null);
    }));
    if (!urval.length) rutnat.appendChild(h("p", { class: "kr-val-tomt" }, "Inga träffar."));
  };
  if (sokfalt) sokfalt.addEventListener("input", ritaRutnat);

  // Flytande knapp när väljaren är utanför skärmen
  const pill = h("button", { type: "button", class: "kr-val-pill", "aria-label": `${visas}: byt` },
    h("span", { class: "kr-val-pill-etikett" }, visas),
    h("span", { class: "kr-val-pill-namn" }), h("span", { class: "kr-val-pill-byt" }, "Byt"));
  pill.addEventListener("click", () => rot.scrollIntoView({ behavior: "smooth", block: "start" }));
  const visaPill = (syns) => pill.classList.toggle("ar-synlig", syns);

  function valj(p) {
    const rulla = () => {
      if (!rullaTill) return;
      setTimeout(() => { const m = document.querySelector(rullaTill); if (m) m.scrollIntoView({ behavior: "smooth", block: "start" }); }, 120);
    };
    if (p === vald) { rulla(); return; }
    const bytGrupp = grupp && p[grupp] !== aktivGrupp;
    vald = p;
    if (grupp) aktivGrupp = p[grupp];
    ritaFlikar(); if (bytGrupp) ritaPanel(); ritaRutnat();
    pill.querySelector(".kr-val-pill-namn").textContent = p[namn];
    skrivParam(param, p[id]);
    rot.value = vald;
    rot.dispatchEvent(new Event("input", { bubbles: true }));
    rulla();
  }

  ritaFlikar(); ritaPanel(); ritaRutnat();
  pill.querySelector(".kr-val-pill-namn").textContent = vald[namn];
  rot.value = vald;

  // Monteras när OJS satt in väljaren i sidan
  requestAnimationFrame(() => {
    if (!document.body.contains(pill)) document.body.appendChild(pill);
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver(([e]) => visaPill(!e.isIntersecting && e.boundingClientRect.top < 0));
      io.observe(rot);
    }
  });
  return rot;
}

// =============================================================================
// NYCKELTAL
//   nyckeltal({ titel, namn, rader: [{ varde, etikett, beskrivning?, info?,
//               jamfor?: [{ rang, av, text, info? }], sma?: [{ varde, etikett, info? }] }] })
// =============================================================================
//   Jämförelsechips: { rang, av, text } ger "3 av 15 text"; { varde, text } ger "varde text".
//   noter: [{ text, info?, typ: "varning" | "info" }] visas som etiketter under huvudet.
//   Rad med grupper: { grupper: [{ rubrik, typ, poster: [{ namn, info? }] }] } (t.ex. prognosläget).
export function nyckeltal({ titel, namn = null, rader = [], noter = [] }) {
  const kort = h("div", { class: "kr-nyckeltal" },
    h("div", { class: "kr-nyckeltal-huvud" },
      h("span", { class: "kr-nyckeltal-titel" }, titel),
      namn ? h("span", { class: "kr-nyckeltal-namn" }, namn) : null));
  const nn = (noter || []).filter(Boolean);
  if (nn.length) kort.appendChild(h("div", { class: "kr-nyckeltal-noter" }, ...nn.map((n) =>
    h("span", { class: `kr-nyckeltal-not kr-nyckeltal-not--${n.typ || "info"}`, title: n.info || null }, n.text))));
  rader.filter(Boolean).forEach((r) => {
    if (r.grupper) {
      kort.appendChild(h("div", { class: "kr-nyckeltal-rad" },
        r.rubrik ? h("div", { class: "kr-nyckeltal-etikett" }, r.rubrik) : null,
        h("div", { class: "kr-nyckeltal-grupper" }, ...r.grupper.filter((g) => g.poster.length).map((g) =>
          h("div", { class: `kr-nyckeltal-grupp kr-nyckeltal-grupp--${g.typ || "neutral"}` },
            h("div", { class: "kr-nyckeltal-grupprubrik" }, g.rubrik, h("span", {}, String(g.poster.length))),
            h("div", { class: "kr-nyckeltal-grupposter" }, ...g.poster.map((p) =>
              h("span", { class: "kr-nyckeltal-post", title: p.info || null }, p.namn))))))));
      return;
    }
    const varde = r.sma
      ? h("div", { class: "kr-nyckeltal-sma" }, ...r.sma.map((s) => h("div", { class: "kr-nyckeltal-litet", title: s.info || null },
          h("span", { class: "kr-nyckeltal-varde kr-nyckeltal-varde--litet" }, s.varde),
          h("span", { class: "kr-nyckeltal-etikett" }, s.etikett))))
      : h("div", { class: "kr-nyckeltal-huvudvarde" },
          h("span", { class: "kr-nyckeltal-varde" }, r.varde),
          h("span", { class: "kr-nyckeltal-etikett", title: r.info || null }, r.etikett,
            r.info ? h("span", { class: "kr-nyckeltal-info", "aria-label": r.info, tabindex: "0" }, "?") : null));
    const jamfor = (r.jamfor || []).filter((j) => j && (j.rang != null || j.varde != null));
    kort.appendChild(h("div", { class: "kr-nyckeltal-rad" },
      varde,
      r.beskrivning ? h("p", { class: "kr-nyckeltal-beskrivning" }, r.beskrivning) : null,
      jamfor.length ? h("div", { class: "kr-nyckeltal-jamfor" }, ...jamfor.map((j) =>
        h("span", { class: "kr-nyckeltal-chip", title: j.info || null },
          h("strong", {}, j.varde != null ? j.varde : `${j.rang} av ${j.av}`), " ", j.text))) : null));
  });
  return kort;
}

// Skillnad i procentenheter som jämförelsetext ("+2,3 procentenheter", "samma som …")
export function diffText(d, { grans = 0.5, dec = 1 } = {}) {
  if (d == null || isNaN(d)) return null;
  if (Math.abs(d) < grans) return "i nivå med";
  return `${fmt.tecken(d, dec)} procentenheter`;
}

// =============================================================================
// TEXTRUTA — bedömning, beskrivning och liknande löpande text per post
//   textruta({ etikett, titel, stycken: [..], markering?: { text, typ }, utfallbar?: { rubrik, stycken },
//              not?, saknas? })
// =============================================================================
export function textruta({ etikett, titel, stycken = [], markering = null, utfallbar = null, not = null, saknas = "Text saknas." }) {
  const st = (stycken || []).filter(Boolean);
  const rot = h("div", { class: "kr-omvarld kr-textruta" },
    h("div", { class: "kr-omvarld-etikett" }, etikett),
    h("div", { class: "kr-omvarld-titel" }, titel),
    markering ? h("div", { class: "kr-textruta-markering" },
      h("span", {}, markering.etikett || "Prognos 2040"),
      h("span", { class: `kr-status kr-status--${markering.typ || "neutral"}` }, markering.text)) : null,
    ...(st.length ? st.map((s) => h("p", { class: "kr-textruta-stycke" }, s)) : [h("p", { class: "kr-textruta-stycke kr-textruta-saknas" }, saknas)]));
  const ut = utfallbar && (utfallbar.stycken || []).filter(Boolean);
  if (ut && ut.length) rot.appendChild(h("details", { class: "kr-omvarld-brod" },
    h("summary", {}, h("span", { class: "kr-omvarld-las" }, utfallbar.rubrik), h("span", { class: "kr-omvarld-dolj" }, "Dölj")),
    h("div", { class: "kr-omvarld-text" }, ...ut.map((s) => h("p", {}, s)))));
  if (not) rot.appendChild(h("p", { class: "kr-textruta-not" }, not));
  return rot;
}

// =============================================================================
// OMVÄRLDSANALYS
//   post: { kod, slug, titel, sammanfattning: [..], html, fotnoter: [{ n, text, url }] } | undefined
//   opts: { ingress = null, saknas = "Omvärldsanalys saknas för denna bransch." }
// =============================================================================
// Källistan till en omvärldstext: numrerad, med länk när källan har en adress
function omvarldKallor(post) {
  const f = post.fotnoter || [];
  if (!f.length) return [];
  return [h("div", { class: "kr-omvarld-kallrubrik" }, "Källor"),
    h("ol", { class: "kr-omvarld-kallor" }, ...f.map((k) =>
      h("li", { id: `omvarld-${post.slug}-kalla-${k.n}`, value: String(k.n) },
        k.url ? h("a", { href: k.url, target: "_blank", rel: "noopener" }, k.text) : k.text)))];
}
// En fotnotslänk rullar till källan och markerar den en stund
function fotnotKlick(rot) {
  rot.addEventListener("click", (e) => {
    const a = e.target.closest(".kr-fotnot a");
    if (!a) return;
    const mal = rot.querySelector(a.getAttribute("href"));
    if (mal) { e.preventDefault(); mal.scrollIntoView({ behavior: "smooth", block: "center" }); mal.classList.add("ar-markerad"); setTimeout(() => mal.classList.remove("ar-markerad"), 1600); }
  });
  return rot;
}

// Inledningen till omvärldsanalysen (samma för alla branscher): löptext och källor
export function omvarldInledning(post) {
  if (!post) return h("div");
  return fotnotKlick(h("div", { class: "kr-omvarld-inledning" },
    h("div", { class: "kr-omvarld-text", html: post.html }),
    ...omvarldKallor(post)));
}

export function omvarld(post, { ingress = null, saknas = "Omvärldsanalys saknas för denna bransch." } = {}) {
  if (!post) return h("div", { class: "kr-omvarld kr-omvarld--saknas" }, h("p", {}, saknas));
  const brod = fotnotKlick(h("details", { class: "kr-omvarld-brod" },
    h("summary", {}, h("span", { class: "kr-omvarld-las" }, "Läs hela omvärldsanalysen"),
      h("span", { class: "kr-omvarld-dolj" }, "Dölj omvärldsanalysen")),
    h("div", { class: "kr-omvarld-text", html: post.html }),
    ...omvarldKallor(post)));
  return h("div", { class: "kr-omvarld" },
    h("div", { class: "kr-omvarld-etikett" }, "Omvärldsbevakning"),
    h("div", { class: "kr-omvarld-titel" }, post.titel),
    ingress ? h("p", { class: "kr-omvarld-ingress" }, ingress) : null,
    h("ul", { class: "kr-omvarld-punkter" }, ...(post.sammanfattning || []).map((s) => h("li", {}, s))),
    brod);
}
