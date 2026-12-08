// Reser läsnavigeringen för en delrapport.
// Anropas en gång per kapitelsida (via en OJS-cell i index.qmd).
// - en slank topbar som visar var läsaren befinner sig: AVSNITT › UNDERRUBRIK
// - en fast SIDOMENY till vänster (breda skärmar): hela rapportens kapitel,
//   aktuellt kapitel utfällt med avsnitt → underrubriker, aktiv rad markerad,
//   läsprogress i det aktiva avsnittet, samt länk till nästa/föregående kapitel
// - på smala skärmar: den utfällbara menyn i topbaren och en segmenterad
//   positions-bar (en ruta per avsnitt) som förut

import { initSynpunkter } from "./lib/synpunkt.js";
import { lankaKallhanvisningar } from "./lib/kallhanvisningar.js";

function h(tag, attrs = {}, ...barn) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null) continue;
    if (k === "class") el.className = v;
    else el.setAttribute(k, v);
  }
  for (const b of barn.flat()) {
    if (b == null) continue;
    el.appendChild(typeof b === "string" ? document.createTextNode(b) : b);
  }
  return el;
}

const tva = (n) => String(n).padStart(2, "0");
const klamp = (v) => Math.max(0, Math.min(1, v));

// ── Hopp inom sidan (2026-12-08, Robin: rapporten "bläddrar ner på ett inte så tilltalande sätt") ──
// Hela rapporten är omkring 300 000 pixlar hög, och med glidande rullning rusade varje hopp till ett
// kapitel genom alla kapitel ovanför. Korta hopp (högst en och en halv skärmhöjd) glider fortfarande;
// längre hopp görs direkt under en vit slöja som tonar bort (html.kr-landar → .kr-landat, style.scss).
const MARGINAL = 72;   // = scroll-padding-top i style.scss (plats för topbaren)
const lugnRorelse = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
function malY(el, block = "start") {
  const r = el.getBoundingClientRect();
  const y = block === "center" ? window.scrollY + r.top - (window.innerHeight - Math.min(r.height, window.innerHeight)) / 2
                               : window.scrollY + r.top - MARGINAL;
  return Math.max(0, y);
}
function visaSidan() {
  const d = document.documentElement;
  if (!d.classList.contains("kr-landar")) return;
  d.classList.remove("kr-landar", "kr-laddar");
  d.classList.add("kr-landat");
  setTimeout(() => d.classList.remove("kr-landat"), 400);
}
function hoppaTillY(y) {
  if (Math.abs(y - window.scrollY) <= 1.5 * window.innerHeight && !lugnRorelse()) {
    window.scrollTo({ top: y, behavior: "smooth" });
    return;
  }
  const d = document.documentElement;
  d.classList.remove("kr-landat");
  d.classList.add("kr-landar");
  requestAnimationFrame(() => { window.scrollTo({ top: y, behavior: "auto" }); requestAnimationFrame(visaSidan); });
}
const hoppaTill = (el, block = "start") => hoppaTillY(malY(el, block));

// Länkar till rubriker och avsnitt på samma sida (menyerna och hänvisningar i texten) går via
// hoppaTill. Andra ankare, till exempel källhänvisningarna, sköter sig själva (de lyssnar på hashchange).
const RUBRIKMAL = ".kr-flode-kapitel, section, h1, h2, h3, h4, .kr-rapport-sektion";

// Ankare i adressen när sidan laddas (rapport/#matchning, matchning/#matchning-efterfragan): kapitlen
// och avsnitten ovanför växer medan figurerna ritas. Målet hålls på plats vid varje storleksändring av
// sidan, så att det aldrig rusar eller glider iväg. I rapport/ ligger sidan dessutom under en vit slöja
// (skriptet i huvudet, se rapport/bygg-rapport.mjs), som tonar bort när målet har legat still en stund.
// Målet släpps när sidan har varit stilla i två och en halv sekund, efter tio sekunder eller när
// läsaren själv rör sidan. #graf- och #tabell- sköts av figurLankar, källposterna av kallhanvisningar.js.
// (Tidigare i rapport/: fem hopp efter 0–5 sekunder, som med glidande rullning blev en lång rusning.)
function hallKvarMal() {
  const mal = decodeURIComponent(location.hash.slice(1));
  if (!mal || /^(graf|tabell)-/.test(mal)) { visaSidan(); return; }
  let rord = false;
  ["wheel", "touchmove", "keydown", "pointerdown"].forEach((typ) =>
    window.addEventListener(typ, () => { rord = true; }, { passive: true, once: true }));
  const t0 = performance.now();
  let senast = t0, forst = null, slapp = false;
  const sluta = () => { slapp = true; ro.disconnect(); visaSidan(); };
  const pinna = () => {
    if (slapp || rord) return;
    const el = document.getElementById(mal);
    if (!el) return;
    if (!el.matches(RUBRIKMAL)) { sluta(); return; }
    const y = malY(el);
    if (Math.abs(y - window.scrollY) > 1) window.scrollTo({ top: y, behavior: "auto" });
    if (forst == null) forst = performance.now();
  };
  const ro = new ResizeObserver(() => { senast = performance.now(); pinna(); });
  ro.observe(document.body);
  const vakt = () => {
    if (slapp) return;
    const nu = performance.now();
    if (rord || nu - t0 > 10000) { sluta(); return; }
    pinna();
    if (forst != null && (nu - senast > 400 || nu - forst > 1200)) visaSidan();
    if (forst != null && nu - senast > 2500) { sluta(); return; }
    setTimeout(vakt, 100);
  };
  vakt();
}

let hoppLankat = false;
function lankaHopp() {
  if (hoppLankat) return;
  hoppLankat = true;
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a) return;
    const id = decodeURIComponent(a.getAttribute("href").slice(1));
    const el = id && document.getElementById(id);
    if (!el || !el.matches(RUBRIKMAL)) return;
    e.preventDefault();
    hoppaTill(el);
    if (location.hash !== "#" + id) history.pushState(null, "", "#" + id);
  });
}

// Ren textetikett ur en rubrik (klona, kapa ev. Quarto-ankarlänkar)
function rubrikText(el, fallback) {
  if (!el) return fallback;
  const klon = el.cloneNode(true);
  klon.querySelectorAll("a").forEach((a) => a.remove());
  return klon.textContent.trim() || fallback;
}

// Kapitlets id = mappnamnet i sökvägen (…/befolkning/index.html → "befolkning")
function kapitelId() {
  const delar = location.pathname.split("/").filter(Boolean).filter((d) => !/\.html?$/i.test(d));
  return delar[delar.length - 1] || "";
}

// Figurens stabila id (grafgalleriet och djuplänkar): "graf-" + titelns slug.
const slugga = (t) => t.toLowerCase()
  .replace(/[åä]/g, "a").replace(/ö/g, "o").replace(/é/g, "e")
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
const arKarta = (el) => !!el.querySelector("iframe, .kr-karta-ram, .maplibregl-map, .mapboxgl-map, .kr-zonkarta, .tk-karta");

// Flyttar ut figurtitel/undertitel/källa till en rapport-bildtext UNDER rutan
// ("Figur N. …") och numrerar löpande per kapitel (steppern = en figur). Körs
// om via en observer eftersom OJS monterar figurerna asynkront. Varje figur
// får ett id (graf-<slug>) och data-figur/data-figtyp för grafgalleriet.
function numreraFigurer(root, { vidFlush = null } = {}) {
  const sattText = (el, txt) => { if (el && el.textContent !== txt) el.textContent = txt; };
  let obs = null;

  const flush = () => {
    if (obs) obs.disconnect();
    const enheter = [...root.querySelectorAll(".graf-stepper, .graf-container")]
      .filter((el) => el.classList.contains("graf-stepper") || !el.closest(".graf-stepper"));

    enheter.forEach((enhet, i) => {
      const titel = (enhet.querySelector(".graf-title")?.textContent || "").trim();

      let cap = enhet.nextElementSibling;
      if (!cap || !cap.classList.contains("kr-figurtext")) {
        cap = document.createElement("figcaption");
        cap.className = "kr-figurtext";
        ["num", "titel"].forEach((k) =>
          cap.appendChild(Object.assign(document.createElement("span"), { className: "kr-figurtext-" + k }))
        );
        enhet.insertAdjacentElement("afterend", cap);
      }
      const titelP = titel && !/[.!?:]$/.test(titel) ? titel + "." : titel;
      sattText(cap.querySelector(".kr-figurtext-num"), `Figur ${i + 1}.`);
      sattText(cap.querySelector(".kr-figurtext-titel"), titelP);
      if (enhet.dataset.figur !== String(i + 1)) enhet.dataset.figur = String(i + 1);
      if (!enhet.id && titel) {
        let id = "graf-" + slugga(titel), n = 2;
        while (document.getElementById(id)) id = "graf-" + slugga(titel) + "-" + n++;
        enhet.id = id;
        enhet.style.scrollMarginTop = "90px";
      }
      const typ = arKarta(enhet) ? "karta" : "graf";
      if (enhet.dataset.figtyp !== typ) enhet.dataset.figtyp = typ;
    });
    if (vidFlush) vidFlush(enheter);
    if (obs) obs.observe(root, { childList: true, subtree: true });
  };

  flush();
  let vantar = false;
  obs = new MutationObserver(() => {
    if (vantar) return;
    vantar = true;
    requestAnimationFrame(() => { vantar = false; flush(); });
  });
  obs.observe(root, { childList: true, subtree: true });
}

// Tabeller (.kr-tabell, se style.scss): "Tabell N. Titel" under rutan, löpande per
// kapitel, i samma bildtextstil som figurerna. Kolumnrubrikerna kopieras till
// cellernas data-etikett, som den staplade vyn på smala skärmar skriver ut.
// Tabellerna är statisk HTML, så det räcker att köra en gång.
function numreraTabeller(root) {
  root.querySelectorAll(".kr-tabell").forEach((tabell, i) => {
    const titel = (tabell.querySelector(".kr-tabell-titel")?.textContent || "").trim();
    const nasta = tabell.nextElementSibling;
    if (!nasta || !nasta.classList.contains("kr-figurtext")) {
      const cap = document.createElement("figcaption");
      cap.className = "kr-figurtext kr-figurtext--tabell";
      const num = Object.assign(document.createElement("span"), { className: "kr-figurtext-num", textContent: `Tabell ${i + 1}.` });
      const txt = Object.assign(document.createElement("span"), {
        className: "kr-figurtext-titel", textContent: titel && !/[.!?:]$/.test(titel) ? titel + "." : titel
      });
      cap.append(num, txt);
      tabell.insertAdjacentElement("afterend", cap);
    }
    tabell.dataset.tabell = String(i + 1);
    if (!tabell.id && titel) {
      let id = "tabell-" + slugga(titel), n = 2;
      while (document.getElementById(id)) id = "tabell-" + slugga(titel) + "-" + n++;
      tabell.id = id;
    }
    if (tabell.classList.contains("kr-tabell--matris")) return;   // matrisen staplas inte
    const rubriker = [...tabell.querySelectorAll("thead tr:last-child th")].map((th) => th.textContent.trim());
    tabell.querySelectorAll("tbody tr").forEach((tr) =>
      [...tr.children].forEach((cell, j) => { if (rubriker[j]) cell.dataset.etikett = rubriker[j]; }));
  });
}

// ── Figurlänkar och grafvy ──
// Figurernas id sätts först när OJS har ritat dem, så webbläsarens egen
// ankarhoppning (#graf-…) missar. Hoppa dit när figuren dyker upp och
// markera den kort. ?grafvy=<id> (grafgalleriets visare) visar BARA den
// figuren: allt annat döljs med CSS (html.kr-grafvy) och föräldrakedjan
// nollställs, så att figuren behåller kapitlets accent och stil.
function figurLankar() {
  const grafvyId = new URLSearchParams(location.search).get("grafvy");
  if (grafvyId) document.documentElement.classList.add("kr-grafvy");
  let hoppat = false, klar = false;
  return (enheter) => {
    if (grafvyId && !klar) {
      const mal = enheter.find((e) => e.id === grafvyId);
      if (!mal) return;
      klar = true;
      mal.classList.add("kr-grafvy-mal");
      const cap = mal.nextElementSibling;
      if (cap && cap.classList.contains("kr-figurtext")) cap.classList.add("kr-grafvy-cap");
      for (let el = mal.parentElement; el && el !== document.documentElement; el = el.parentElement) el.classList.add("kr-grafvy-kedja");
      window.scrollTo(0, 0);
      // vänta en bildruta så att grafen hunnit rita klart innan visaren tonar in
      requestAnimationFrame(() => setTimeout(() => {
        try { parent.postMessage({ kr: "graf-klar", id: grafvyId }, "*"); } catch (_) { /* */ }
      }, 250));
      return;
    }
    if (hoppat || grafvyId || !/^#graf-/.test(location.hash)) return;
    const mal = enheter.find((e) => "#" + e.id === decodeURIComponent(location.hash));
    if (!mal) return;
    hoppat = true;
    setTimeout(() => {
      hoppaTill(mal, "center");
      mal.classList.add("kr-figur-markerad");
      setTimeout(() => mal.classList.remove("kr-figur-markerad"), 2400);
    }, 300);
  };
}

// ── Sidomeny (vänster) ──
// Avsnittsträd för ett kapitel. Tre nivåer: avsnitt (h2) → underrubrik eller
// delkapitel (h3) → delkapitlets underrubriker (h4, bara i "Data och resultat").
// Används av kapitelsidans sidomeny (ett träd) och flödessidans (ett träd per kapitel).
function byggAvsnittstrad(data) {
  const grupper = [];
  const subLankar = [];
  const subGrupper = [];    // [avsnitt][h3] → omslaget kring ett delkapitel med h4-länkar, annars null
  const sub2Lankar = [];    // [avsnitt][h3] → h4-länkarna
  const avsnitt = h("div", { class: "kr-sidnav-avsnitt" });
  data.forEach((d) => {
    const grupp = h("div", { class: "kr-sidnav-grupp" });
    const fyll = h("span", { class: "kr-sidnav-fyll" });
    const lank = h(
      "a",
      { class: "kr-sidnav-lank", href: "#" + d.id },
      h("span", { class: "kr-sidnav-num" }, d.nr),
      h("span", { class: "kr-sidnav-text" }, d.titel),
      fyll
    );
    grupp.appendChild(lank);
    const subs = [];
    const omslag = [];
    const lankar2 = [];
    if (d.subs.length) {
      const sub = h("div", { class: "kr-sidnav-sub" }, h("div", { class: "kr-sidnav-sub-inner" }));
      d.subs.forEach((s) => {
        const sl = h("a", { class: "kr-sidnav-sublank", href: "#" + s.id }, h("span", {}, s.titel));
        subs.push(sl);
        const under = s.subs2 || [];
        if (under.length) {
          const inre = h("div", { class: "kr-sidnav-sub2-inner" });
          const l2 = under.map((u) => {
            const a = h("a", { class: "kr-sidnav-sub2lank", href: "#" + u.id }, u.titel);
            inre.appendChild(a);
            return a;
          });
          const og = h("div", { class: "kr-sidnav-subgrupp" }, sl, h("div", { class: "kr-sidnav-sub2" }, inre));
          sub.firstChild.appendChild(og);
          omslag.push(og);
          lankar2.push(l2);
        } else {
          sub.firstChild.appendChild(sl);
          omslag.push(null);
          lankar2.push([]);
        }
      });
      grupp.appendChild(sub);
    }
    subLankar.push(subs);
    subGrupper.push(omslag);
    sub2Lankar.push(lankar2);
    grupper.push({ el: grupp, lank, fyll });
    avsnitt.appendChild(grupp);
  });

  return {
    el: avsnitt,
    settAktiv(si, sub, sub2 = -1) {
      grupper.forEach((g, i) => {
        g.el.classList.toggle("ar-aktiv", i === si);
        g.lank.classList.toggle("ar-aktiv", i === si && sub < 0);
      });
      subLankar.forEach((arr, i) => arr.forEach((l, j) => l.classList.toggle("ar-aktiv", i === si && j === sub)));
      subGrupper.forEach((arr, i) => arr.forEach((og, j) => og && og.classList.toggle("ar-oppen", i === si && j === sub)));
      sub2Lankar.forEach((arr, i) => arr.forEach((l2, j) => l2.forEach((l, k) => l.classList.toggle("ar-aktiv", i === si && j === sub && k === sub2))));
    },
    // Raden som ska hållas synlig i menyn
    rad(si, sub, sub2 = -1) {
      return sub >= 0 ? (sub2 >= 0 ? sub2Lankar[si]?.[sub]?.[sub2] : subLankar[si]?.[sub]) : grupper[si]?.lank;
    },
    settFyll(i, f) { if (grupper[i]) grupper[i].fyll.style.transform = `scaleX(${f})`; }
  };
}

// Håll den aktiva raden synlig i menyns egen rullyta (aldrig dokumentet)
function visaRadI(nav, el) {
  if (!el) return;
  const topp = el.offsetTop, botten = topp + el.offsetHeight;
  const synTopp = nav.scrollTop + 60, synBotten = nav.scrollTop + nav.clientHeight - 60;
  if (topp < synTopp || botten > synBotten) nav.scrollTo({ top: Math.max(0, topp - nav.clientHeight * 0.4), behavior: "smooth" });
}

// Kapitelsidans sidomeny: rapportens kapitellista (ur data/kapitel.json) med aktuellt kapitel
// utfällt: avsnitt → underrubriker. Returnerar krokar som scrollspyn anropar.
function byggSidnav(data, kapitel, aktuelltId, fordjupningar = []) {
  const nav = h("nav", { class: "kr-sidnav", "aria-label": "Innehåll" });
  const trad = byggAvsnittstrad(data);
  const avsnitt = trad.el;

  nav.appendChild(h("a", { class: "kr-sidnav-rapport", href: "../" }, "Kompetens i Halland"));

  const lista = h("div", { class: "kr-sidnav-kapitel" });
  let fore = null, nasta = null;
  if (kapitel && kapitel.length) {
    const idx = kapitel.findIndex((k) => k.id === aktuelltId);
    kapitel.forEach((k, i) => {
      const ar = k.id === aktuelltId;
      const rad = h(
        "a",
        { class: "kr-sidnav-kap" + (ar ? " ar-aktiv" : ""), href: ar ? "#" : `../${k.id}/`, "aria-current": ar ? "page" : null },
        h("span", { class: "kr-sidnav-num" }, tva(k.nummer ?? i + 1)),
        h("span", { class: "kr-sidnav-text" }, k.titel)
      );
      if (ar) rad.addEventListener("click", (e) => { e.preventDefault(); hoppaTillY(0); });
      lista.appendChild(rad);
      if (ar) lista.appendChild(avsnitt);
      // Fördjupningen (data/kapitel.json: fordjupningar) hör till sitt kapitel och
      // ligger direkt under det, inte i en egen grupp sist i menyn
      (fordjupningar || []).filter((f) => f.kapitel === k.id).forEach((f) => {
        const arF = f.id === aktuelltId;
        const fr = h(
          "a",
          { class: "kr-sidnav-kap kr-sidnav-kap--fordj" + (arF ? " ar-aktiv" : ""), href: arF ? "#" : `../${f.id}/`, "aria-current": arF ? "page" : null },
          h("span", { class: "kr-sidnav-num", "aria-hidden": "true" }, "↳"),
          h("span", { class: "kr-sidnav-text" }, h("span", { class: "kr-sidnav-fordj-etikett" }, "Fördjupning"), f.namn || f.kategori)
        );
        if (arF) fr.addEventListener("click", (e) => { e.preventDefault(); hoppaTillY(0); });
        lista.appendChild(fr);
        if (arF) lista.appendChild(avsnitt);
      });
    });
    if (idx > 0) fore = kapitel[idx - 1];
    if (idx >= 0 && idx < kapitel.length - 1) nasta = kapitel[idx + 1];
    const arFordj = (fordjupningar || []).some((f) => f.id === aktuelltId);
    // Fördjupningar utan känt kapitel (saknar f.kapitel) hamnar sist
    (fordjupningar || []).filter((f) => !kapitel.some((k) => k.id === f.kapitel)).forEach((f) => {
      const arF = f.id === aktuelltId;
      lista.appendChild(h("a", { class: "kr-sidnav-kap kr-sidnav-kap--fordj" + (arF ? " ar-aktiv" : ""), href: arF ? "#" : `../${f.id}/` },
        h("span", { class: "kr-sidnav-num", "aria-hidden": "true" }, "↳"), h("span", { class: "kr-sidnav-text" }, f.namn || f.kategori)));
      if (arF) lista.appendChild(avsnitt);
    });
    if (idx < 0 && !arFordj) lista.appendChild(avsnitt);   // okänt kapitel: visa bara avsnitten
  } else {
    lista.appendChild(avsnitt);
  }
  nav.appendChild(lista);

  if (fore || nasta) {
    const fot = h("div", { class: "kr-sidnav-fot" });
    if (nasta) fot.appendChild(h(
      "a", { class: "kr-sidnav-steg", href: `../${nasta.id}/` },
      h("span", { class: "kr-sidnav-steg-etikett" }, "Nästa kapitel"),
      h("span", { class: "kr-sidnav-steg-titel" }, `${tva(nasta.nummer)} ${nasta.titel}`)
    ));
    if (fore) fot.appendChild(h(
      "a", { class: "kr-sidnav-steg kr-sidnav-steg--fore", href: `../${fore.id}/` },
      h("span", { class: "kr-sidnav-steg-etikett" }, "Föregående"),
      h("span", { class: "kr-sidnav-steg-titel" }, `${tva(fore.nummer)} ${fore.titel}`)
    ));
    nav.appendChild(fot);
  }

  return {
    el: nav,
    settAktiv(si, sub, sub2 = -1) {
      trad.settAktiv(si, sub, sub2);
      visaRadI(nav, trad.rad(si, sub, sub2));
    },
    settFyll(i, f) { trad.settFyll(i, f); }
  };
}

// ── Flödessidans sidomeny (rapport/) ──
// Hela rapportens kapitel med varsitt avsnittsträd; bara det aktiva kapitlets träd är utfällt.
// Kapitlens länkar är ankare i flödet (#<kapitel>), fördjupningarna egna sidor.
function byggFlodesnav(kapData, kapitel, fordjupningar = []) {
  const nav = h("nav", { class: "kr-sidnav kr-sidnav--flode", "aria-label": "Rapportens innehåll" });
  nav.appendChild(h("a", { class: "kr-sidnav-rapport", href: "../" }, "Kompetens i Halland"));
  const lista = h("div", { class: "kr-sidnav-kapitel" });
  const rader = [];
  const ordning = (kapitel && kapitel.length ? kapitel : kapData.map((k) => ({ id: k.id, titel: k.titel, nummer: k.nummer })));
  ordning.forEach((k) => {
    const ci = kapData.findIndex((d) => d.id === k.id);
    if (ci < 0) return;
    const trad = byggAvsnittstrad(kapData[ci].data);
    trad.el.hidden = true;
    const lank = h("a", { class: "kr-sidnav-kap", href: `#${k.id}` },
      h("span", { class: "kr-sidnav-num" }, tva(k.nummer ?? ci)),
      h("span", { class: "kr-sidnav-text" }, k.titel || kapData[ci].titel));
    lista.append(lank, trad.el);
    (fordjupningar || []).filter((f) => f.kapitel === k.id).forEach((f) => lista.appendChild(h(
      "a", { class: "kr-sidnav-kap kr-sidnav-kap--fordj", href: `../${f.id}/` },
      h("span", { class: "kr-sidnav-num", "aria-hidden": "true" }, "↳"),
      h("span", { class: "kr-sidnav-text" }, h("span", { class: "kr-sidnav-fordj-etikett" }, "Fördjupning"), f.namn || f.kategori))));
    rader[ci] = { lank, trad };
  });
  nav.appendChild(lista);

  let aktivCi = -1;
  return {
    el: nav,
    settAktiv(ci, si, sub, sub2 = -1) {
      if (ci !== aktivCi) {
        rader.forEach((r, i) => {
          if (!r) return;
          r.lank.classList.toggle("ar-aktiv", i === ci);
          if (i === ci) r.lank.setAttribute("aria-current", "location"); else r.lank.removeAttribute("aria-current");
          r.trad.el.hidden = i !== ci;
        });
        aktivCi = ci;
      }
      const r = rader[ci];
      if (!r) return;
      r.trad.settAktiv(si, sub, sub2);
      visaRadI(nav, si >= 0 ? r.trad.rad(si, sub, sub2) : r.lank);
    },
    settFyll(ci, i, f) { rader[ci]?.trad.settFyll(i, f); }
  };
}

// Läs vidare (2026-12-03): kapitlets sista block länkar till nästa kapitel i läsordningen
// (data/kapitel.json), så att rapporten kan läsas från försättssidans knapp "Läs hela
// rapporten" till sista kapitlet i ett svep. Fördjupningarna (okänt kapitel-id) får inget block.
function lasVidare(rapport, kapitel, id) {
  if (!kapitel || !kapitel.length || rapport.querySelector(".kr-nasta")) return;
  const idx = kapitel.findIndex((k) => k.id === id);
  if (idx < 0) return;
  const nasta = kapitel[idx + 1];
  const block = h("nav", { class: "kr-nasta", "aria-label": "Läs vidare" });
  if (nasta) {
    block.appendChild(h("span", { class: "kr-nasta-etikett" }, "Nästa kapitel"));
    block.appendChild(h("a", { class: "kr-nasta-lank", href: `../${nasta.id}/` },
      h("span", { class: "kr-nasta-num" }, tva(nasta.nummer ?? idx + 1)),
      h("span", { class: "kr-nasta-titel" }, nasta.titel),
      nasta.ingress ? h("span", { class: "kr-nasta-ingress" }, nasta.ingress) : null));
  } else {
    block.appendChild(h("span", { class: "kr-nasta-etikett" }, "Rapportens sista kapitel"));
  }
  block.appendChild(h("a", { class: "kr-nasta-innehall", href: "../#innehall" }, "Till innehållet"));
  rapport.appendChild(block);
}

// ── Avsnittsdata för ett kapitel (id + titel + underrubriker) ──
// Ett avsnitt med klassen .kr-rapport-onumrerad (t.ex. källförteckningen)
// räknas inte in i numreringen, varken i CSS-räknaren eller här.
// prefix: id-prefix för avsnitt utan eget id (flödessidan har flera kapitel på en sida).
function avsnittsData(rapport, prefix = "") {
  const sektioner = [...rapport.querySelectorAll(".kr-rapport-sektion")];
  let lopnr = 0;
  return sektioner.map((sek, i) => {
    let id = sek.id;
    if (!id) { id = `${prefix}sektion-${i + 1}`; sek.id = id; }
    const onumrerad = sek.classList.contains("kr-rapport-onumrerad");
    const titel = rubrikText(sek.querySelector("h2"), `Avsnitt ${i + 1}`);
    const subs = [...sek.querySelectorAll("h3")].map((h3, j) => {
      let sid = h3.id;
      if (!sid) { sid = `${id}-h3-${j + 1}`; h3.id = sid; }
      return { el: h3, id: sid, titel: rubrikText(h3, `Del ${j + 1}`), subs2: [] };
    });
    // Tredje nivån: underrubrikerna (h4) i ett delkapitel i "Data och resultat" hör
    // till närmast föregående h3 (delrubriken).
    [...sek.querySelectorAll("h4.kr-rapport-underrubrik")].forEach((h4) => {
      let agare = null;
      for (const s of subs) if (s.el.compareDocumentPosition(h4) & Node.DOCUMENT_POSITION_FOLLOWING) agare = s;
      if (!agare) return;
      if (!h4.id) h4.id = `${agare.id}-h4-${agare.subs2.length + 1}`;
      agare.subs2.push({ el: h4, id: h4.id, titel: rubrikText(h4, "") });
    });
    if (!onumrerad) lopnr += 1;
    return { sek, id, titel, nr: onumrerad ? "" : tva(lopnr), onumrerad, subs };
  });
}

export function byggToc() {
  const rapport = document.querySelector(".kr-rapport");
  if (!rapport || rapport.dataset.toc) return;
  if (!rapport.querySelector(".kr-rapport-sektion")) return;
  rapport.dataset.toc = "1";

  const accent = getComputedStyle(rapport).getPropertyValue("--accent").trim();
  const data = avsnittsData(rapport);

  // Platt rubriklista i dokumentordning för scrollspy: h2, dess h3:or (med h4:or), nästa h2 …
  const flat = [];
  data.forEach((d, si) => {
    flat.push({ el: d.sek.querySelector("h2") || d.sek, si, sub: -1, sub2: -1 });
    d.subs.forEach((s, sj) => {
      flat.push({ el: s.el, si, sub: sj, sub2: -1 });
      s.subs2.forEach((u, sk) => flat.push({ el: u.el, si, sub: sj, sub2: sk }));
    });
  });

  // ── Meny (utfällbar innehållsförteckning i topbaren, smala skärmar) ──
  const sekLankar = [];
  const subLankar = [];
  const meny = h("div", { class: "kr-rapport-meny" });
  data.forEach((d) => {
    const grupp = h("div", { class: "kr-rapport-meny-grupp" });
    const sekLank = h(
      "a",
      { class: "kr-rapport-meny-lank kr-rapport-meny-lank--sek", href: "#" + d.id },
      h("span", { class: "kr-rapport-meny-num" }, d.nr),
      h("span", {}, d.titel)
    );
    sekLankar.push(sekLank);
    grupp.appendChild(sekLank);

    const subArr = [];
    if (d.subs.length) {
      const sublista = h("div", { class: "kr-rapport-meny-sub" });
      d.subs.forEach((s) => {
        const sl = h("a", { class: "kr-rapport-meny-sublank", href: "#" + s.id }, s.titel);
        subArr.push(sl);
        sublista.appendChild(sl);
      });
      grupp.appendChild(sublista);
    }
    subLankar.push(subArr);
    meny.appendChild(grupp);
  });

  // ── Toppbar (övre raden) ──
  const nuNum = h("span", { class: "kr-rapport-topbar-num" }, data[0].nr);
  const nuTitel = h("span", { class: "kr-rapport-topbar-titel" }, data[0].titel);
  const nuSub = h("span", { class: "kr-rapport-topbar-sub" });
  const toggle = h(
    "button",
    { class: "kr-rapport-topbar-toggle", type: "button", "aria-expanded": "false", "aria-label": "Visa innehåll" },
    nuNum, nuTitel, nuSub,
    h("span", { class: "kr-rapport-topbar-chevron" }, "▾")
  );
  const hoger = h("div", { class: "kr-rapport-topbar-hoger" }, toggle, meny);
  const tillbaka = h("a", { class: "kr-rapport-topbar-tillbaka", href: "../" }, "← Alla kapitel");

  // ── Segmenterad positions-bar (en ruta per avsnitt, smala skärmar) ──
  const segFyll = [];
  const segEl = [];
  const segbar = h("div", { class: "kr-rapport-segbar" });
  data.forEach((d) => {
    const fyll = h("span", { class: "kr-rapport-seg-fyll" });
    const tip = h(
      "span", { class: "kr-rapport-seg-tip" },
      h("span", { class: "kr-rapport-seg-tip-num" }, d.nr),
      d.titel
    );
    const seg = h("button", { class: "kr-rapport-seg", type: "button", "aria-label": `Gå till ${d.titel}` }, fyll, tip);
    seg.addEventListener("click", () => hoppaTill(d.sek));
    segbar.appendChild(seg);
    segEl.push(seg);
    segFyll.push(fyll);
  });

  const bar = h(
    "div",
    { class: "kr-rapport-topbar" },
    h("div", { class: "kr-rapport-topbar-inner" }, tillbaka, hoger),
    segbar
  );
  if (accent) bar.style.setProperty("--accent", accent);
  document.body.appendChild(bar);
  document.body.classList.add("har-topbar"); // ger innehållet plats under baren

  // Öppna/stäng menyn
  let oppen = false;
  const settOppen = (v) => {
    oppen = v;
    bar.classList.toggle("ar-meny", v);
    toggle.setAttribute("aria-expanded", String(v));
  };
  toggle.addEventListener("click", (e) => { e.stopPropagation(); settOppen(!oppen); });
  document.addEventListener("click", () => oppen && settOppen(false));
  meny.addEventListener("click", () => settOppen(false));

  // ── Scrollspy (sista rubriken ovanför tröskeln är aktiv) ──
  const TROSKEL = 120;
  let aktivSi = -1;
  let aktivSub = -2;
  let aktivSub2 = -2;
  let sidnav = null;
  const spy = () => {
    let idx = 0;
    for (let i = 0; i < flat.length; i++) {
      if (flat[i].el.getBoundingClientRect().top - TROSKEL <= 0) idx = i;
    }
    const f = flat[idx];
    if (f.si === aktivSi && f.sub === aktivSub && f.sub2 === aktivSub2) return;
    aktivSi = f.si;
    aktivSub = f.sub;
    aktivSub2 = f.sub2;
    const d = data[aktivSi];
    nuNum.textContent = d.nr;
    nuTitel.textContent = d.titel;
    nuSub.textContent = f.sub >= 0 ? d.subs[f.sub].titel : "";
    sekLankar.forEach((l, si) => l.classList.toggle("ar-aktiv", si === aktivSi));
    subLankar.forEach((arr, si) =>
      arr.forEach((l, sj) => l.classList.toggle("ar-aktiv", si === aktivSi && sj === f.sub))
    );
    segEl.forEach((s, si) => s.classList.toggle("ar-aktiv", si === aktivSi));
    if (sidnav) sidnav.settAktiv(aktivSi, aktivSub, aktivSub2);
  };

  // ── Läsprogress per avsnitt (segbar + sidomeny) ──
  // Fyll = hur långt läsraden (TROSKEL) passerat genom avsnittet. Sista avsnittet
  // hinner aldrig scrollas så att läsraden når dess botten, så där skalar vi om
  // intervallet [0, max-möjlig] → [0, 1] så det fylls jämnt 0→100% till sidans slut.
  const fyllSeg = () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const y = window.scrollY;
    data.forEach((d, i) => {
      const rect = d.sek.getBoundingClientRect();
      const topDoc = rect.top + y;
      let f;
      if (i === data.length - 1) {
        const intraMax = (max + TROSKEL - topDoc) / rect.height;
        const intraNu = (y + TROSKEL - topDoc) / rect.height;
        f = intraMax > 0 ? klamp(intraNu / intraMax) : klamp(intraNu);
      } else {
        f = klamp((TROSKEL - rect.top) / rect.height);
      }
      segFyll[i].style.width = (f * 100) + "%";
      if (sidnav) sidnav.settFyll(i, f);
    });
  };

  // ── Sidomeny (vänster) ──
  // Kapitellistan hämtas ur data/kapitel.json; går det inte visas bara
  // kapitlets egna avsnitt.
  const resSidnav = (kapitel, fordjupningar = []) => {
    sidnav = byggSidnav(data, kapitel, kapitelId(), fordjupningar);
    if (accent) sidnav.el.style.setProperty("--accent", accent);
    document.body.appendChild(sidnav.el);
    document.body.classList.add("har-sidnav");
    sidnav.settAktiv(Math.max(0, aktivSi), aktivSub, aktivSub2);
    lasVidare(rapport, kapitel, kapitelId());
    fyllSeg();
  };
  fetch("../data/kapitel.json")
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => resSidnav(j && j.kapitel ? j.kapitel : null, j && j.fordjupningar ? j.fordjupningar : []))
    .catch(() => resSidnav(null));

  let ko = false;
  const vidScroll = () => {
    if (ko) return;
    ko = true;
    requestAnimationFrame(() => { ko = false; spy(); fyllSeg(); });
  };
  window.addEventListener("scroll", vidScroll, { passive: true });
  window.addEventListener("resize", vidScroll, { passive: true });
  spy();
  fyllSeg();

  numreraTabeller(rapport);
  // Källhänvisningar i löptexten blir länkar till källan (js/lib/kallhanvisningar.js)
  lankaKallhanvisningar(rapport);
  numreraFigurer(rapport, { vidFlush: figurLankar() });
  initSynpunkter(rapport);
  hallKvarMal();
  lankaHopp();
}

// ── Hela rapporten i ett flöde (rapport/, byggs av rapport/bygg-rapport.mjs, 2026-12-03) ──
// Alla kapitel på en sida, vart och ett i sitt omslag (.kr-flode-kapitel, id = kapitlets id).
// En sidomeny för hela rapporten med det aktiva kapitlet utfällt, en topbar som visar kapitel
// och avsnitt, scrollspy över alla kapitel och en adress som följer med till kapitlets ankare
// (rapport/#matchning), så att länken går att dela. Figurer, tabeller, källor och synpunkter
// numreras per kapitel som på kapitelsidorna.
export function byggFlode() {
  const rotter = [...document.querySelectorAll(".kr-flode-kapitel")];
  if (!rotter.length || document.body.dataset.flode) return;
  document.body.dataset.flode = "1";
  const accent = getComputedStyle(rotter[0]).getPropertyValue("--accent").trim();

  const kapData = rotter.map((root) => {
    const id = root.dataset.kapitel || root.id;
    const kicker = (root.querySelector(".kr-rapport-kicker")?.textContent || "").trim();
    const nr = kicker.match(/^\d+/);
    return {
      id, root,
      nummer: nr ? +nr[0] : null,
      titel: rubrikText(root.querySelector(".kr-rapport-hero h1, h1"), id),
      data: avsnittsData(root, `${id}-`)
    };
  });
  const nrText = (k) => (k.nummer == null ? "" : tva(k.nummer));

  // Platt rubriklista i dokumentordning: kapitlets början, avsnitten (h2), h3, h4 …
  const flat = [];
  kapData.forEach((k, ci) => {
    flat.push({ el: k.root, ci, si: -1, sub: -1, sub2: -1 });
    k.data.forEach((d, si) => {
      flat.push({ el: d.sek.querySelector("h2") || d.sek, ci, si, sub: -1, sub2: -1 });
      d.subs.forEach((s, sj) => {
        flat.push({ el: s.el, ci, si, sub: sj, sub2: -1 });
        s.subs2.forEach((u, sk) => flat.push({ el: u.el, ci, si, sub: sj, sub2: sk }));
      });
    });
  });

  // ── Topbar: kapitel och avsnitt, menyn och en ruta per kapitel (smala skärmar) ──
  const meny = h("div", { class: "kr-rapport-meny" });
  kapData.forEach((k) => {
    const grupp = h("div", { class: "kr-rapport-meny-grupp" },
      h("a", { class: "kr-rapport-meny-lank kr-rapport-meny-lank--sek", href: "#" + k.id },
        h("span", { class: "kr-rapport-meny-num" }, nrText(k)), h("span", {}, k.titel)));
    if (k.data.length) grupp.appendChild(h("div", { class: "kr-rapport-meny-sub" },
      ...k.data.map((d) => h("a", { class: "kr-rapport-meny-sublank", href: "#" + d.id }, d.titel))));
    meny.appendChild(grupp);
  });
  const nuNum = h("span", { class: "kr-rapport-topbar-num" });
  const nuTitel = h("span", { class: "kr-rapport-topbar-titel" });
  const nuSub = h("span", { class: "kr-rapport-topbar-sub" });
  const toggle = h("button",
    { class: "kr-rapport-topbar-toggle", type: "button", "aria-expanded": "false", "aria-label": "Visa innehåll" },
    nuNum, nuTitel, nuSub, h("span", { class: "kr-rapport-topbar-chevron" }, "▾"));
  const segFyll = [], segEl = [];
  const segbar = h("div", { class: "kr-rapport-segbar" });
  kapData.forEach((k) => {
    const fyll = h("span", { class: "kr-rapport-seg-fyll" });
    const seg = h("button", { class: "kr-rapport-seg", type: "button", "aria-label": `Gå till ${k.titel}` }, fyll,
      h("span", { class: "kr-rapport-seg-tip" }, h("span", { class: "kr-rapport-seg-tip-num" }, nrText(k)), k.titel));
    seg.addEventListener("click", () => hoppaTill(k.root));
    segbar.appendChild(seg); segEl.push(seg); segFyll.push(fyll);
  });
  const bar = h("div", { class: "kr-rapport-topbar" },
    h("div", { class: "kr-rapport-topbar-inner" },
      h("a", { class: "kr-rapport-topbar-tillbaka", href: "../" }, "← Försättssidan"),
      h("div", { class: "kr-rapport-topbar-hoger" }, toggle, meny)),
    segbar);
  if (accent) bar.style.setProperty("--accent", accent);
  document.body.appendChild(bar);
  document.body.classList.add("har-topbar", "har-flode");

  let oppen = false;
  const settOppen = (v) => { oppen = v; bar.classList.toggle("ar-meny", v); toggle.setAttribute("aria-expanded", String(v)); };
  toggle.addEventListener("click", (e) => { e.stopPropagation(); settOppen(!oppen); });
  document.addEventListener("click", () => oppen && settOppen(false));
  meny.addEventListener("click", () => settOppen(false));

  // ── Scrollspy och läsprogress ──
  const TROSKEL = 120;
  let aktiv = { ci: -2, si: -2, sub: -2, sub2: -2 };
  let sidnav = null;
  let harRullat = false;   // läsaren har själv rört sidan: adressen får följa med
  const spy = () => {
    let idx = 0;
    for (let i = 0; i < flat.length; i++) if (flat[i].el.getBoundingClientRect().top - TROSKEL <= 0) idx = i;
    const f = flat[idx];
    if (f.ci === aktiv.ci && f.si === aktiv.si && f.sub === aktiv.sub && f.sub2 === aktiv.sub2) return;
    const nyttKapitel = f.ci !== aktiv.ci;
    aktiv = { ci: f.ci, si: f.si, sub: f.sub, sub2: f.sub2 };
    const k = kapData[f.ci];
    nuNum.textContent = nrText(k);
    nuTitel.textContent = k.titel;
    nuSub.textContent = f.si >= 0 ? k.data[f.si].titel : "";
    segEl.forEach((s, i) => s.classList.toggle("ar-aktiv", i === f.ci));
    if (sidnav) sidnav.settAktiv(f.ci, f.si, f.sub, f.sub2);
    if (nyttKapitel && harRullat && location.hash !== "#" + k.id) history.replaceState(null, "", "#" + k.id);
  };
  const fyll = () => {
    const vh = window.innerHeight;
    kapData.forEach((k, ci) => {
      const r = k.root.getBoundingClientRect();
      segFyll[ci].style.width = klamp((TROSKEL - r.top) / Math.max(1, r.height - vh + TROSKEL)) * 100 + "%";
    });
    if (sidnav && aktiv.ci >= 0) kapData[aktiv.ci].data.forEach((d, i) => {
      const r = d.sek.getBoundingClientRect();
      sidnav.settFyll(aktiv.ci, i, klamp((TROSKEL - r.top) / r.height));
    });
  };

  const resSidnav = (kapitel, fordjupningar = []) => {
    sidnav = byggFlodesnav(kapData, kapitel, fordjupningar);
    if (accent) sidnav.el.style.setProperty("--accent", accent);
    document.body.appendChild(sidnav.el);
    document.body.classList.add("har-sidnav");
    aktiv = { ci: -2, si: -2, sub: -2, sub2: -2 };
    spy(); fyll();
  };
  fetch("../data/kapitel.json")
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => resSidnav(j && j.kapitel ? j.kapitel : null, j && j.fordjupningar ? j.fordjupningar : []))
    .catch(() => resSidnav(null));

  let ko = false;
  const vidScroll = () => {
    if (ko) return;
    ko = true;
    requestAnimationFrame(() => { ko = false; spy(); fyll(); });
  };
  window.addEventListener("scroll", vidScroll, { passive: true });
  window.addEventListener("resize", vidScroll, { passive: true });
  ["wheel", "touchmove", "keydown", "pointerdown"].forEach((typ) =>
    window.addEventListener(typ, () => { harRullat = true; }, { passive: true, once: true }));
  spy(); fyll();

  // Ankare i adressen: målet hålls på plats medan kapitlen ovanför ritas (hallKvarMal ovan)
  hallKvarMal();
  lankaHopp();

  kapData.forEach((k) => {
    numreraTabeller(k.root);
    lankaKallhanvisningar(k.root);
    numreraFigurer(k.root, { vidFlush: figurLankar() });
    initSynpunkter(k.root);
  });
}
