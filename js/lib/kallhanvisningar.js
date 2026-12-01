// Gör källhänvisningarna i löptexten klickbara.
//
// Källförteckningen (.kr-rapport-kallor-lista i kapitlets _kallor.qmd) är den enda
// platsen där en källa beskrivs. Varje post börjar med "Namn (år)." och har en länk.
// Modulen läser posterna, letar upp hänvisningarna i kapitlets text och gör dem till
// länkar som öppnar källan i en ny flik. Hela referensen visas när pekaren hålls över
// länken. En post utan länk leder i stället till sin rad i källförteckningen.
//
// Skrivsätt som känns igen i löptexten:
//   (Riksbanken 2025a)                  hela "Riksbanken 2025a" blir länk
//   (SCB 2026a; Tillväxtverket 2026a)   en länk per källa
//   (Reglab 2014, 2018)                 "Reglab 2014" och "2018" blir var sin länk
//   (IFAU 2017, s. 30)                  sidhänvisningen står kvar som text
//   Riksbanken (2025a) visar att ...    hela "Riksbanken (2025a)" blir länk
//   Riksbankens (2025a) bedömning ...   genitiv-s går bra
//   Reglab (2014, 2018)                 åren blir var sin länk
//   (Thelin och Urbas 2025)             posten "Thelin, M. och Urbas, A. (2025)."
//   (Şahin m.fl. 2014)                  poster med tre eller fler författare
//
// Inget skrivs för hand i kapitelfilerna: en hänvisning blir länk så snart posten finns
// i källförteckningen. Kontrollen _claude_arbete/kontroll-kallor.mjs använder samma
// tolkning och rapporterar hänvisningar som saknar post och poster som aldrig används.

const AR = "\\d{4}[a-z]?|u\\.å\\.";
const BOKSTAV = "\\p{L}\\p{N}";

const slugga = (t) => t.toLowerCase()
  .replace(/[åä]/g, "a").replace(/ö/g, "o").replace(/[éè]/g, "e").replace(/ş/g, "s")
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

const escapa = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// "Thelin, M. och Urbas, A." → ["Thelin och Urbas"]
// "Şahin, A., Song, J., Topa, G. och Violante, G. L." → ["Şahin, Song, Topa och Violante", "Şahin m.fl."]
// "Riksbanken" → ["Riksbanken"]
export function namnvarianter(namn) {
  const utanInitialer = namn
    .replace(/,\s(?:[A-ZÅÄÖÉ]\.(?:\s|-)?)+/g, " ")
    .replace(/\s+,/g, ",").replace(/\s+/g, " ").replace(/,$/, "").trim();
  const varianter = [utanInitialer];
  const forfattare = utanInitialer.split(/,\s|\soch\s|\s&\s/).filter(Boolean);
  if (forfattare.length >= 3) varianter.push(`${forfattare[0]} m.fl.`);
  return varianter;
}

// Tolkar en post i källförteckningen. Returnerar null när posten inte börjar med "Namn (år)".
export function tolkaPost(text) {
  const m = text.trim().match(new RegExp(`^(.+?)\\s\\((${AR})\\)`, "u"));
  if (!m) return null;
  return { namn: m[1].trim(), ar: m[2], nycklar: namnvarianter(m[1].trim()).map((n) => `${n} ${m[2]}`) };
}

// Mönstret som hittar "Namn år" och "Namn (år" för de namn som finns i förteckningen.
// Längre namn prövas först, så att "Tillväxtverket och SCB" går före "SCB".
export function hanvisningsMonster(namn) {
  const alt = [...new Set(namn)].sort((a, b) => b.length - a.length).map(escapa).join("|");
  return new RegExp(`(?<![${BOKSTAV}])(${alt})(s?)\\s(\\()?(${AR})(?![${BOKSTAV}])`, "gu");
}

const FLER_AR = new RegExp(`(,\\s|\\soch\\s)(\\d{4}[a-z]?)(?![${BOKSTAV}])`, "uy");

// Hittar hänvisningarna i en textsträng. `finns(nyckel)` avgör om källan finns.
// Returnerar [{ start, slut, nyckel }] i stigande ordning, utan överlapp.
export function hittaHanvisningar(text, monster, finns) {
  const traffar = [];
  monster.lastIndex = 0;
  let m;
  while ((m = monster.exec(text))) {
    const [hela, namn, , parentes, ar] = m;
    const nyckel = `${namn} ${ar}`;
    let slut = m.index + hela.length;
    if (finns(nyckel)) {
      if (parentes && text[slut] === ")") traffar.push({ start: m.index, slut: slut + 1, nyckel });
      else if (parentes) traffar.push({ start: slut - ar.length, slut, nyckel });
      else traffar.push({ start: m.index, slut, nyckel });
    }
    // Fler år efter samma namn: "Reglab 2014, 2018" eller "Reglab (2014 och 2018)"
    for (;;) {
      FLER_AR.lastIndex = slut;
      const f = FLER_AR.exec(text);
      if (!f) break;
      const n2 = `${namn} ${f[2]}`;
      slut = FLER_AR.lastIndex;
      if (finns(n2)) traffar.push({ start: slut - f[2].length, slut, nyckel: n2 });
    }
    monster.lastIndex = Math.max(monster.lastIndex, slut);
  }
  return traffar;
}

// ── Webbläsardelen ──

const HOPPA_OVER = "a, script, style, svg, button, summary, h1, h2, h3, .kr-rapport-kallor-lista, .cell-output, .observablehq, .graf-ram, .kr-rapport-bildtext";

export function lankaKallhanvisningar(rapport) {
  const lista = rapport.querySelector(".kr-rapport-kallor-lista");
  if (!lista || rapport.dataset.kallor) return;
  rapport.dataset.kallor = "1";

  // Läs posterna: nyckel → { url, referens, id }
  const kallor = new Map();
  const namn = [];
  lista.querySelectorAll("p").forEach((p) => {
    const referens = p.textContent.replace(/\s+/g, " ").trim();
    const post = tolkaPost(referens);
    if (!post) return;
    if (!p.id) p.id = `kalla-${slugga(post.nycklar[0])}`;
    const lank = p.querySelector("a[href]");
    const uppgift = { url: lank ? lank.href : null, referens, id: p.id };
    post.nycklar.forEach((k) => {
      if (!kallor.has(k)) kallor.set(k, uppgift);
      namn.push(k.slice(0, k.length - post.ar.length - 1));
    });
  });
  if (!kallor.size) return;

  const monster = hanvisningsMonster(namn);
  const vandrare = document.createTreeWalker(rapport, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (!n.nodeValue.trim() || n.parentElement.closest(HOPPA_OVER))
      ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
  });
  const noder = [];
  while (vandrare.nextNode()) noder.push(vandrare.currentNode);

  noder.forEach((nod) => {
    const text = nod.nodeValue;
    const traffar = hittaHanvisningar(text, monster, (k) => kallor.has(k));
    if (!traffar.length) return;
    const frag = document.createDocumentFragment();
    let pos = 0;
    traffar.forEach(({ start, slut, nyckel }) => {
      if (start < pos) return;
      const k = kallor.get(nyckel);
      if (start > pos) frag.appendChild(document.createTextNode(text.slice(pos, start)));
      const a = document.createElement("a");
      a.className = "kr-kallhanvisning";
      a.textContent = text.slice(start, slut);
      a.title = k.referens;
      if (k.url) { a.href = k.url; a.target = "_blank"; a.rel = "noopener"; }
      else a.href = `#${k.id}`;
      frag.appendChild(a);
      pos = slut;
    });
    if (pos < text.length) frag.appendChild(document.createTextNode(text.slice(pos)));
    nod.parentNode.replaceChild(frag, nod);
  });
}
