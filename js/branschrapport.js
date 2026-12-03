// =============================================================================
// BRANSCHRAPPORTEN — inledningens modell och omvärldsavsnittet på branscher/ (2026-12-03)
//
// Robin 2026-12-03: läsaren ska direkt få en modell över hur branschrapporten hänger ihop och
// vad den innehåller (omvärldsanalysen som en kvalitativ sammanställning, sedan statistiken),
// och omvärldsdelen ska vara ett riktigt avsnitt, inte en ruta. Ersätter omvarldInledning och
// omvarld i js/fordjupning.js på branschsidan (funktionerna finns kvar där men används inte).
//
//   branschmodell(spec, vald)
//     Branschrapportens delar i tre steg, från det kvalitativa till det kvantitativa:
//     spec: { rubrik, delar: [{ etikett, rubrik, text, avsnitt: [{ id, titel }] }],
//             valt?: { etikett, byt, val } }
//     Avsnitten numreras i följd genom alla delar (01, 02 …), i samma ordning som avsnitten på
//     sidan, och varje rad är en länk till avsnittet. vald är den valda branschen ({ namn, kod }).
//     All text kommer från sidan (spec); modulen ritar bara.
//
//   branschVidare(vald, { val, kapitel })
//     Sist på sidan: den valda branschen och knapparna Välj en annan bransch och tillbaka till
//     kapitlet som branschrapporterna fördjupar.
//
//   omvarldAvsnitt(post, { bransch, beskrivning, synligaStycken, saknas, merText })
//     Omvärldsanalysen för den valda branschen som löptext: branschens namn, beskrivningen,
//     sammanfattningen i en I korthet-ruta, de första styckena och resten bakom en knapp, och
//     källorna i en utfällbar förteckning. Texten är strategens, ordagrant ur Word-filen
//     (branscher/bearbetning_data/omvarld.R); modulen ändrar bara presentationen.
//
// CSS: style.scss, avsnittet BRANSCHRAPPORTEN.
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

const PIL = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M5 12h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const STEGPIL = '<svg viewBox="0 0 40 16" width="34" height="16" aria-hidden="true"><path d="M3 8h33" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M31 3l6 5-6 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CHEVRON = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// Mjuk rullning till ett ankare, med hänsyn till den som valt minskad rörelse
function rulla(sel) {
  const mal = document.querySelector(sel);
  if (!mal) return;
  const lugn = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  mal.scrollIntoView({ behavior: lugn ? "auto" : "smooth", block: "start" });
  try { history.replaceState(history.state, "", sel); } catch { /* file:// */ }
}

// Webbplatsen i en källas adress, utan www och undersidor (extra.skr.se blir skr.se)
const varden = (url) => {
  try {
    const delar = new URL(url).hostname.replace(/^www\./, "").split(".");
    return delar.slice(-2).join(".");
  } catch { return null; }
};

// Tankstreck i branschbeskrivningarna (arkivets texter) blir kolon i löptexten (skrivreglerna)
const utanTankstreck = (s) => String(s || "").replace(/\s+[–—]\s+/g, ": ");

// =============================================================================
// MODELLEN: branschrapportens delar
// =============================================================================
export function branschmodell(spec = {}, vald = null) {
  const { rubrik = "Branschrapportens delar", delar = [], valt = null } = spec;
  let nr = 0;
  const rot = h("nav", { class: "bm", "aria-label": rubrik });

  const huvud = h("div", { class: "bm-huvud" },
    h("div", { class: "bm-rubrik" }, rubrik));
  if (valt && vald) {
    huvud.appendChild(h("div", { class: "bm-valt" },
      h("span", { class: "bm-valt-etikett" }, valt.etikett || "Vald bransch"),
      h("strong", { class: "bm-valt-namn" }, vald.namn),
      h("a", { class: "bm-valt-byt", href: valt.val || "#val-bransch",
        onclick: (e) => { e.preventDefault(); rulla(valt.val || "#val-bransch"); } }, valt.byt || "Byt bransch")));
  }
  rot.appendChild(huvud);

  const flode = h("div", { class: "bm-flode" });
  delar.forEach((d, i) => {
    if (i > 0) flode.appendChild(h("span", { class: "bm-pil", "aria-hidden": "true", html: STEGPIL }));
    const lista = h("ol", { class: "bm-lankar" }, ...(d.avsnitt || []).map((a) => {
      nr += 1;
      const n = String(nr).padStart(2, "0");
      return h("li", {},
        h("a", { class: "bm-lank", href: `#${a.id}`, onclick: (e) => { e.preventDefault(); rulla(`#${a.id}`); } },
          h("span", { class: "bm-nr" }, n),
          h("span", { class: "bm-lank-text" }, a.titel),
          h("span", { class: "bm-lank-pil", html: PIL })));
    }));
    flode.appendChild(h("section", { class: `bm-del bm-del--${i + 1}`, "aria-label": d.rubrik },
      h("div", { class: "bm-del-steg" }, h("span", { class: "bm-del-stegnr" }, String(i + 1)), h("span", {}, d.etikett || "")),
      h("div", { class: "bm-del-rubrik" }, d.rubrik || ""),
      d.text ? h("p", { class: "bm-del-text" }, d.text) : null,
      lista));
  });
  rot.appendChild(flode);
  return rot;
}

// =============================================================================
// SIST PÅ SIDAN: vägarna vidare för den som har läst klart om en bransch
//   branschVidare(vald, { val, kapitel: { href, text } })
// =============================================================================
export function branschVidare(vald, { val = "#val-bransch", kapitel = null } = {}) {
  if (!vald) return h("div");
  return h("nav", { class: "bv", "aria-label": "Vidare" },
    h("p", { class: "bv-text" }, "Sidan visar ", h("strong", {}, vald.namn), "."),
    h("div", { class: "bv-knappar" },
      h("a", { class: "bv-knapp", href: val, onclick: (e) => { e.preventDefault(); rulla(val); } },
        h("span", { class: "bv-ikon bv-ikon--upp", html: PIL }), h("span", {}, "Välj en annan bransch")),
      kapitel ? h("a", { class: "bv-knapp bv-knapp--andra", href: kapitel.href },
        h("span", {}, kapitel.text), h("span", { class: "bv-ikon", html: PIL })) : null));
}

// =============================================================================
// OMVÄRLDSAVSNITTET
// =============================================================================
export function omvarldAvsnitt(post, {
  bransch = null, beskrivning = null, synligaStycken = 3,
  saknas = "Omvärldsanalys saknas för den här branschen.",
  merText = "Läs hela omvärldsanalysen", mindreText = "Visa mindre",
  kallRubrik = "Källor", ikorthet = true
} = {}) {
  const rot = h("div", { class: "bo" });
  const namn = bransch ? bransch.namn : (post ? post.titel : "");
  rot.appendChild(h("div", { class: "bo-huvud" },
    h("div", { class: "bo-namn", role: "heading", "aria-level": "3" }, namn),
    bransch && bransch.kod ? h("span", { class: "bo-sni" }, `SNI ${bransch.kod}`) : null));
  if (beskrivning) rot.appendChild(h("p", { class: "bo-beskrivning" }, utanTankstreck(beskrivning)));

  if (!post) {
    rot.appendChild(h("p", { class: "bo-saknas" }, saknas));
    return rot;
  }

  // Sammanfattningen överst, i samma ruta som delkapitlens I korthet
  const punkter = (post.sammanfattning || []).filter(Boolean);
  if (ikorthet && punkter.length) {
    rot.appendChild(h("div", { class: "kr-ikorthet bo-ikorthet" },
      h("ul", {}, ...punkter.map((s) => h("li", {}, s)))));
  }

  // Löptexten: de första styckena syns, resten fälls ut med knappen
  const mall = document.createElement("template");
  // Fotnoten sitter direkt efter ordet eller skiljetecknet (Word-filen har ofta ett mellanslag före);
  // mellanslaget mellan två fotnoter står kvar så att numren hålls isär
  mall.innerHTML = String(post.html || "").replace(/([^>\s])\s+(<sup class="kr-fotnot">)/g, "$1$2");
  const block = [...mall.content.children];
  const text = h("div", { class: "bo-text" });
  block.forEach((b, i) => { if (i >= synligaStycken) b.classList.add("bo-dold"); text.appendChild(b); });
  rot.appendChild(text);
  const doldaAntal = Math.max(0, block.length - synligaStycken);
  if (doldaAntal > 0) {
    text.classList.add("ar-stangd");
    const knapp = h("button", { type: "button", class: "bo-mer", "aria-expanded": "false" },
      h("span", { class: "bo-mer-text" }, merText),
      h("span", { class: "bo-mer-ikon", html: CHEVRON }));
    knapp.addEventListener("click", () => {
      const stangd = text.classList.toggle("ar-stangd");
      knapp.setAttribute("aria-expanded", String(!stangd));
      knapp.querySelector(".bo-mer-text").textContent = stangd ? merText : mindreText;
      if (stangd) rot.scrollIntoView({ behavior: "auto", block: "start" });
    });
    rot.appendChild(knapp);
  }

  // Källorna: numrerade som fotnoterna i texten, med länk där källan har en adress
  const f = post.fotnoter || [];
  let kallor = null;
  if (f.length) {
    kallor = h("details", { class: "kr-kallor bo-kallor" },
      h("summary", {}, h("span", { class: "bo-kallor-rubrik" }, kallRubrik), h("span", { class: "kr-kallor-antal" }, `(${f.length})`)),
      h("ol", { class: "bo-kallista" }, ...f.map((k) =>
        h("li", { id: `omvarld-${post.slug}-kalla-${k.n}`, value: String(k.n) },
          k.url ? h("a", { href: k.url, target: "_blank", rel: "noopener" }, k.text) : k.text,
          // Många källor heter som sin fil; webbplatsen säger vem som står bakom
          k.url && varden(k.url) ? h("span", { class: "bo-kalla-vard" }, ` (${varden(k.url)})`) : null))));
    rot.appendChild(kallor);
  }

  // En fotnot öppnar förteckningen, rullar till källan och markerar den en stund
  rot.addEventListener("click", (e) => {
    const a = e.target.closest(".kr-fotnot a");
    if (!a || !kallor) return;
    const mal = rot.querySelector(a.getAttribute("href"));
    if (!mal) return;
    e.preventDefault();
    kallor.open = true;
    mal.scrollIntoView({ behavior: "smooth", block: "center" });
    mal.classList.add("ar-markerad");
    setTimeout(() => mal.classList.remove("ar-markerad"), 1800);
  });
  return rot;
}
