// Bildspelet på sammanfattningssidan (kapitel 00): rapportens berättelse i en bild i taget.
//
//   import { bildspel } from "../js/bildspel.js"
//   bildspel()
//
// På sammanfattningssidan läggs bildspelet över hela fönstret (document.body). I flödet med hela
// rapporten (rapport/, .kr-flode-kapitel) returneras i stället en kort ingång med länk till sidan.
// Utseendet står i sammanfattning/bildspel.css. Alla tal är hämtade ur kapitlens leads och
// _slutsatser.qmd; ändras ett tal där ska det ändras här.

const ROT = new URL("../", import.meta.url);
const lank = (p) => new URL(p, ROT).href;

// ── Berättelsens delar (förloppsindikatorn) ──
const DELAR = [
  { id: "fragan", namn: "Frågan" },
  { id: "bakgrund", namn: "Ramverket", nr: "01" },
  { id: "utgangslaget", namn: "Utgångsläget", nr: "02" },
  { id: "kompetensbehov", namn: "Efterfrågan", nr: "03" },
  { id: "kompetensforsorjning", namn: "Utbud", nr: "04" },
  { id: "matchning", namn: "Matchning", nr: "05" },
  { id: "utbildning", namn: "Framtidsutsikter", nr: "06" },
  { id: "slutsatser", namn: "Slutsatser" }
];

// ── Bilderna ──
const BILDER = [
  {
    del: "fragan", typ: "oppning",
    kicker: "Kompetens i Halland",
    rubrik: "Hittar arbetsgivarna i Halland personer att anställa, och kommer invånarna i arbete?",
    text: [
      "Det är kärnan i en god kompetensförsörjning. Svaret beror på hur platsen har vuxit, vilka jobb som finns här, vilka som kan ta dem och hur väl de två möts."
    ]
  },
  {
    del: "bakgrund",
    rubrik: "Utbud och efterfrågan har olika drivkrafter, och de måste mötas",
    text: [
      "Platsens attraktivitet för invånare och arbetsgivare avgör i första hand hur stora utbudet och efterfrågan blir. Efterfrågan är arbetsgivarnas behov av arbetskraft, utbudet är de personer som kan ta ett arbete i Halland, och matchningen är mötet mellan dem.",
      "Allt börjar därför med platsen."
    ],
    visual: [{ typ: "modell" }]
  },
  {
    del: "utgangslaget",
    rubrik: "Halland har vuxit mer än alla län utom Stockholm och Uppsala",
    text: [
      "Mellan 1990 och 2024 fick Sverige knappt två miljoner fler invånare och drygt 640 000 fler jobb, men nästan hälften av kommunerna har i dag färre invånare och färre jobb än 1990.",
      "I Halland har tillväxten nått hela kusten, inte bara kommunerna närmast Göteborg. Undantaget är Hylte."
    ],
    visual: [{
      typ: "tal", tal: "3:e plats",
      text: "bland länen i både befolknings- och jobbtillväxt 1990–2024, efter Stockholm och Uppsala"
    }]
  },
  {
    del: "utgangslaget",
    rubrik: "Länet har vuxit mer som en plats att bo på än som en plats att arbeta på",
    text: [
      "Det finns färre jobb i länet än det finns sysselsatta hallänningar, och pendlingen har vuxit med både jobben och de sysselsatta.",
      "Halland kan därför inte förstås som en sluten arbetsmarknad. Arbetsgivarna kan rekrytera i grannregionerna, och hallänningarnas kompetens används också utanför länet."
    ],
    visual: [{
      typ: "tal", tal: "1 av 3",
      text: "sysselsatta hallänningar arbetar i en annan kommun än den de bor i, nio procentenheter fler än 1993"
    }]
  },
  {
    del: "utgangslaget",
    rubrik: "Omvandlingen har gett Halland andra jobb, inte färre",
    text: [
      "Förskjutningen från industri till tjänster har varit kraftigare i Halland än i något annat län, och tjänsterna står i dag för tre av fyra jobb.",
      "I ett län som har omvandlats så snabbt vilar kompetensförsörjningen på att människor kan ställa om, genom utbildning, byte av yrke och bransch och pendling."
    ],
    visual: [{
      typ: "staplar", rubrik: "Jobb i Halland 1990–2024",
      rader: [
        { namn: "Nya jobb i de branscher som växte", v: 48964, varde: "48 964", farg: "h" },
        { namn: "Jobb som försvann i industrin och jordbruket", v: 12576, varde: "12 576", farg: "g2" }
      ]
    }]
  },
  {
    del: "kompetensbehov",
    rubrik: "Jobben i Halland kräver oftare gymnasial kompetens än jobben i riket",
    text: [
      "Handel, bygg och hotell och restaurang väger tyngre än i riket, och 61 procent av de lediga platserna gäller gymnasiala yrken.",
      "Tyngdpunkten ligger i yrken som kräver en gymnasial yrkesutbildning, som hantverks-, omsorgs- och industriyrken. Varför ser efterfrågan ut så?"
    ],
    visual: [{
      typ: "staplar", rubrik: "Andel av jobben som kräver gymnasial kompetens",
      rader: [
        { namn: "Halland", v: 57, varde: "57 procent", farg: "h" },
        { namn: "Riket", v: 50, varde: "50 procent", farg: "r" }
      ]
    }]
  },
  {
    del: "kompetensbehov",
    rubrik: "Efterfrågan följer befolkningen mer än i nästan alla andra län",
    text: [
      "Av jobben i Halland finns 57 procent i de branscher som följer befolkningen, den näst högsta andelen i landet. Andelen är hög för att de övriga jobben är få.",
      "Efterfrågan växer så länge befolkningen växer, men den blir beroende av att länet fortsätter att locka invånare, och den riktar kompetensbehovet mot de yrken som välfärden, handeln och bygget efterfrågar."
    ],
    visual: [{
      typ: "staplar", rubrik: "Jobb utanför de befolkningsdrivna branscherna, per 1 000 invånare",
      rader: [
        { namn: "Halland", v: 167, varde: "167", farg: "h" },
        { namn: "Riket", v: 227, varde: "227", farg: "r" }
      ]
    }]
  },
  {
    del: "kompetensforsorjning",
    rubrik: "Den kompetens som efterfrågas mest växer långsammast",
    text: [
      "I riket har de gymnasialt utbildade blivit 4 procent färre, så Halland har klarat sig bättre. Men 57 procent av jobben i länet kräver just gymnasial kompetens.",
      "Den eftergymnasiala kompetensen kan Halland delvis få utifrån. Den gymnasiala måste i första hand byggas i länet, genom gymnasiet, vuxenutbildningen och yrkeshögskolan."
    ],
    visual: [{
      typ: "staplar", rubrik: "Antal utbildade i Halland, förändring sedan 2010",
      rader: [
        { namn: "Eftergymnasialt utbildade", v: 43, varde: "+43 procent", farg: "h" },
        { namn: "Gymnasialt utbildade 25–64 år", v: 0.9, varde: "+0,9 procent", farg: "g2" }
      ]
    }]
  },
  {
    del: "kompetensforsorjning",
    rubrik: "Arbetskraften behöver växa genom att fler av dem som bor här arbetar",
    text: [
      "De som de närmaste åren kommer in i arbetsför ålder är ungefär lika många som de som lämnar den, och flyttningarna ger ett mindre tillskott än under 2010-talet.",
      "Räknat i personer finns den största möjligheten bland de utrikes födda i arbetsför ålder, där 71,5 procent har ett arbete mot 87,1 procent bland inrikes födda."
    ],
    visual: [{
      typ: "staplar", rubrik: "Väntad förändring av befolkningen i Halland fram till 2040",
      rader: [
        { namn: "65 år eller äldre", v: 17800, varde: "drygt 17 800 fler", farg: "g2" },
        { namn: "I arbetsför ålder", v: 4200, varde: "drygt 4 200 fler", farg: "h" }
      ]
    }]
  },
  {
    del: "kompetensforsorjning",
    rubrik: "Grannlänen använder en del av den halländska kompetensen",
    text: [
      "Av alla förvärvsarbetande hallänningar arbetar 22,5 procent i ett annat län, den näst högsta andelen i landet.",
      "Det som pendlar ut är framför allt den kunskapsintensiva kompetensen. Inom de kunskapsintensiva tjänsterna är det snarare jobben än kompetensen som saknas i Halland."
    ],
    visual: [{
      typ: "staplar", rubrik: "Andel av hallänningarna som arbetar i ett annat län",
      rader: [
        { namn: "Eftergymnasialt utbildade", v: 29, varde: "29 procent", farg: "h" },
        { namn: "Gymnasialt utbildade", v: 19, varde: "19 procent", farg: "g2" }
      ]
    }]
  },
  {
    del: "matchning",
    rubrik: "För de flesta fungerar matchningen bättre i Halland än i riket",
    text: [
      "Av hallänningarna mellan 20 och 64 år hade 84,0 procent ett arbete 2025, den tredje högsta andelen bland länen. Två av tre som arbetar i Halland har dessutom ett yrke som helt motsvarar utbildningen, den högsta andelen bland länen.",
      "Det gynnsamma läget gäller ändå inte alla."
    ],
    visual: [{
      typ: "staplar", rubrik: "Arbetslöshet 2025",
      rader: [
        { namn: "Halland", v: 5.4, varde: "5,4 procent", farg: "h" },
        { namn: "Riket", v: 6.9, varde: "6,9 procent", farg: "r" }
      ]
    }]
  },
  {
    del: "matchning",
    rubrik: "Matchningen har försämrats för dem som står sist i kön",
    text: [
      "Arbetslösheten är 1,5 procentenheter högre än 2008, trots att de lediga jobben i förhållande till arbetskraften är mer än dubbelt så många. De som har varit utan arbete i mer än tolv månader står för 82 procent av ökningen.",
      "Problemet är i första hand att kompetensen och kraven inte möts för dem som står sist, och inte att jobben är för få."
    ],
    visual: [{
      typ: "staplar", rubrik: "Långtidsarbetslösa i Halland, andel av arbetskraften",
      rader: [
        { namn: "2008", v: 0.9, varde: "0,9 procent", farg: "g2" },
        { namn: "2025", v: 2.2, varde: "2,2 procent", farg: "h" }
      ]
    }]
  },
  {
    del: "utbildning",
    rubrik: "Till 2040 väntas de gymnasialt utbildade inte räcka till",
    text: [
      "Jobben väntas bli fler i ungefär samma takt som arbetskraften, så arbetskraften tar inte slut. Obalanserna uppstår mellan utbildningarna.",
      "Vård- och omsorgsutbildningen står ensam för omkring 3 600 av de drygt 8 000 personer som väntas saknas på gymnasial nivå, medan flera eftergymnasiala utbildningar väntas växa snabbare än jobben."
    ],
    visual: [{
      typ: "staplar", rubrik: "Gymnasialt utbildade i Halland, väntad förändring till 2040",
      rader: [
        { namn: "Efterfrågan", v: 15.3, varde: "+15,3 procent", farg: "h" },
        { namn: "Tillgång", v: 0.8, varde: "+0,8 procent", farg: "g2" }
      ]
    }]
  },
  {
    del: "utbildning",
    rubrik: "Det mesta som behöver rekryteras fram till 2040 är ersättning",
    text: [
      "Industrin väntas inte växa, men tillgången på industritekniskt utbildade krymper med 40,7 procent, och bedömningen blir stor brist.",
      "Framskrivningen visar vart dagens mönster leder. Hur stora obalanserna blir avgörs av platser, lärare, vuxenutbildning och vägledning, och av hur arbetsgivarna rekryterar."
    ],
    visual: [{
      typ: "tal", tal: "54 600",
      text: "personer väntas lämna arbetskraften i de 40 utbildningsgrupperna, drygt tre gånger så många som efterfrågan väntas öka med"
    }]
  },
  {
    del: "slutsatser", typ: "slut",
    rubrik: "Slutsatserna om platsen och efterfrågan",
    kolumner: [
      {
        id: "utgangslaget", nr: "02", namn: "Utgångsläget",
        punkter: [
          ["hela-lanet", "Halland har vuxit i hela länet, inte bara närmast Göteborg"],
          ["regional", "Arbetsmarknaden har vuxit ihop med grannregionerna"],
          ["omvandling", "Halland har gått igenom en ovanligt stor omvandling"],
          ["omstallning", "Omvandlingen har burits av individens omställning"],
          ["bred", "En bred näringsstruktur gör länet mindre sårbart"]
        ]
      },
      {
        id: "kompetensbehov", nr: "03", namn: "Efterfrågan", bred: true,
        punkter: [
          ["befolkningen", "Efterfrågan i Halland följer befolkningen mer än i nästan alla andra län"],
          ["instegsjobb", "Den halländska arbetsmarknaden har många instegsjobb"],
          ["gymnasiala-yrkesutbildningar", "Det råder en särskilt stor efterfrågan på gymnasiala yrkesutbildningar i Halland"],
          ["strukturomvandling", "Det pågår en strukturomvandling på den halländska arbetsmarknaden"],
          ["inom-branscher", "Strukturomvandling sker inte endast mellan utan också inom branscher"],
          ["signalvarde", "En genomförd utbildning får ett allt större signalvärde"],
          ["ersattning", "Pensionsavgångarna väger tyngre än de nya jobben"],
          ["vard", "Vården och omsorgen dominerar rekryteringen"],
          ["konsskillnader", "Könsmönster påverkar kompetensförsörjningen"]
        ]
      }
    ]
  },
  {
    del: "slutsatser", typ: "slut",
    rubrik: "Slutsatserna om utbudet, matchningen och framtiden",
    kolumner: [
      {
        id: "kompetensforsorjning", nr: "04", namn: "Utbud",
        punkter: [
          ["befolkningen", "Befolkningen i arbetsför ålder växer långsamt"],
          ["tradar", "Flera trådar att dra i bland dem som redan bor här"],
          ["utbildning", "Den gymnasiala kompetensen växer långsammast"],
          ["pendling", "Grannlänen använder en del av den halländska kompetensen"]
        ]
      },
      {
        id: "matchning", nr: "05", namn: "Matchning",
        punkter: [
          ["platsen", "Platsen ger Halland ett gott utgångsläge"],
          ["arbetsloshet", "Matchningen har försämrats för dem som står sist i kön"],
          ["foretagen", "Bristen gäller enskilda yrken och har olika orsaker"],
          ["varfor", "En bättre matchning är värd mycket, för den enskilde och för länet"],
          ["utbildning", "Formell utbildning är inte den enda vägen till rätt kompetens"]
        ]
      },
      {
        id: "utbildning", nr: "06", namn: "Framtidsutsikter",
        punkter: [
          ["yrkesutbildningar", "Den gymnasiala yrkeskompetensen är den stora obalansen"],
          ["ersattning", "Pensionsavgångarna gör att även krympande yrken behöver rekrytera"],
          ["eftergymnasial", "Den eftergymnasiala tillgången vilar på inflyttningen"],
          ["generella-utbildningar", "Generella utbildningar innebär hårdare konkurrens om jobben"],
          ["anpassning", "Framskrivningen är ett underlag för anpassning, inte ett öde"]
        ]
      }
    ],
    fordjupningar: true
  }
];

// ── Hjälpare ──
function el(tag, attrs = {}, ...barn) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") n.className = v;
    else if (k === "style") n.setAttribute("style", v);
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? "" : v);
  }
  for (const b of barn.flat()) if (b != null) n.append(b);
  return n;
}

function laddaCss() {
  if (document.querySelector('link[href*="bildspel.css"]')) return;
  document.head.append(el("link", { rel: "stylesheet", href: lank("sammanfattning/bildspel.css") }));
}

const delAv = (id) => DELAR.find((d) => d.id === id);

// ── Bildernas innehåll ──
function ritaTal(v) {
  return el("div", { class: "bs-tal" },
    el("div", { class: "bs-tal-varde" }, v.tal),
    el("p", { class: "bs-tal-text" }, v.text));
}

function ritaStaplar(v) {
  const max = Math.max(...v.rader.map((r) => r.v));
  return el("div", { class: "bs-staplar" },
    el("p", { class: "bs-staplar-rubrik" }, v.rubrik),
    v.rader.map((r) => el("div", { class: `bs-stapel bs-stapel--${r.farg}` },
      el("div", { class: "bs-stapel-namn" }, r.namn),
      el("div", { class: "bs-stapel-spar" },
        el("span", { class: "bs-stapel-fyll", style: `--andel:${(r.v / max).toFixed(4)}` }),
        el("span", { class: "bs-stapel-varde" }, r.varde)))));
}

function ritaModell() {
  const del = (klass, rubrik, text) => el("div", { class: `bs-modell-del ${klass}` },
    el("div", { class: "bs-modell-namn" }, rubrik), el("div", { class: "bs-modell-text" }, text));
  return el("div", { class: "bs-modell" },
    el("div", { class: "bs-modell-plats" },
      el("div", { class: "bs-modell-namn" }, "Platsen"),
      el("div", { class: "bs-modell-text" }, "Hur befolkningen och jobben i Halland har utvecklats sedan 1990"),
      el("div", { class: "bs-modell-rad" },
        del("", "Efterfrågan", "Arbetsgivarnas behov av arbetskraft"),
        el("div", { class: "bs-modell-pil", "aria-hidden": "true" }, "→"),
        del("bs-modell-del--mitt", "Matchning", "Mötet mellan utbudet och efterfrågan"),
        el("div", { class: "bs-modell-pil", "aria-hidden": "true" }, "←"),
        del("", "Utbud", "De som kan ta ett arbete i Halland"))),
    el("div", { class: "bs-modell-pil bs-modell-pil--ned", "aria-hidden": "true" }, "↓"),
    del("bs-modell-framtid", "Framtidsutsikter", "Hur efterfrågan och utbudet väntas utvecklas fram till 2040"));
}

const RITA = { tal: ritaTal, staplar: ritaStaplar, modell: ritaModell };

function ritaSlut(b) {
  return el("div", { class: "bs-bild-inre bs-slut" },
    el("h2", { class: "bs-rubrik" }, b.rubrik),
    el("div", { class: `bs-slut-kolumner bs-slut-kolumner--${b.kolumner.length}` },
      b.kolumner.map((k) => el("div", { class: "bs-slut-kolumn" + (k.bred ? " bs-slut-kolumn--bred" : "") },
        el("h3", { class: "bs-slut-kapitel" },
          el("a", { href: lank(`rapport/#${k.id}`) }, `${k.nr} · ${k.namn}`)),
        el("ul", { class: "bs-slut-lista" },
          k.punkter.map(([id, text]) => el("li", {},
            el("a", { href: lank(`rapport/#${k.id}-slutsatser-${id}`) }, text)))),
        el("a", { class: "bs-slut-las", href: lank(`rapport/#${k.id}`) }, `Läs kapitel ${k.nr}`)))),
    b.fordjupningar ? el("p", { class: "bs-slut-fordj" },
      "Fördjupningar: ",
      el("a", { href: lank("branscher/") }, "branschrapporterna"),
      " för Hallands 15 branscher och ",
      el("a", { href: lank("utbildningar/") }, "utbildningsrapporterna"),
      " för de 110 utbildningsgrupperna.") : null);
}

function ritaBild(b, i) {
  const d = delAv(b.del);
  const kicker = b.kicker || (d.nr ? `${d.nr} · ${d.namn}` : d.namn);
  let inre;
  if (b.typ === "slut") inre = ritaSlut(b);
  else if (b.typ === "oppning") {
    inre = el("div", { class: "bs-bild-inre bs-oppning" },
      el("p", { class: "bs-kicker" }, kicker),
      el("h2", { class: "bs-rubrik" }, b.rubrik),
      b.text.map((t) => el("p", { class: "bs-text" }, t)));
  } else {
    inre = el("div", { class: "bs-bild-inre bs-tva" },
      el("div", { class: "bs-sida-text" },
        el("p", { class: "bs-kicker" }, kicker),
        el("h2", { class: "bs-rubrik" }, b.rubrik),
        b.text.map((t) => el("p", { class: "bs-text" }, t))),
      el("div", { class: "bs-sida-visual" }, (b.visual || []).map((v) => RITA[v.typ](v))));
  }
  return el("section", {
    class: `bs-bild bs-bild--${b.typ || "nedslag"}`, id: `bild-${i + 1}`,
    "aria-roledescription": "bild", "aria-label": `${i + 1} av ${BILDER.length}: ${b.rubrik}`
  }, inre);
}

// ── Ingången i flödet med hela rapporten ──
function ingang() {
  return el("div", { class: "bs-ingang" },
    el("p", {},
      "Rapportens huvuddrag finns samlade i ett bildspel: frågan, ramverket, nedslag ur varje kapitel och kapitlens slutsatser."),
    el("p", {}, el("a", { class: "bs-ingang-lank", href: lank("sammanfattning/") }, "Öppna bildspelet")));
}

// ── Bildspelet ──
export function bildspel() {
  laddaCss();
  if (document.querySelector(".kr-flode-kapitel")) return ingang();

  document.querySelectorAll("body > .bs").forEach((n) => n.remove());
  const n = BILDER.length;
  const bilder = BILDER.map(ritaBild);
  const scen = el("div", { class: "bs-scen" }, bilder);

  // Förloppet: en del per kapitel, ett streck per bild
  const forstaI = (id) => BILDER.findIndex((b) => b.del === id);
  const streck = [];
  const delKnappar = DELAR.map((d) => {
    const antal = BILDER.filter((b) => b.del === d.id).length;
    const egna = BILDER.map((b, i) => (b.del === d.id ? i : -1)).filter((i) => i >= 0)
      .map((i) => { const s = el("span", { class: "bs-streck" }); streck[i] = s; return s; });
    return el("li", { class: "bs-del", style: `--antal:${antal}` },
      el("button", { type: "button", class: "bs-del-knapp", "data-del": d.id, onclick: () => visa(forstaI(d.id)) },
        el("span", { class: "bs-del-streck" }, egna),
        el("span", { class: "bs-del-namn" }, d.namn)));
  });

  const bak = el("button", { type: "button", class: "bs-knapp bs-knapp--bak", onclick: () => visa(nu - 1) },
    el("span", { "aria-hidden": "true" }, "←"), " Föregående");
  const fram = el("button", { type: "button", class: "bs-knapp bs-knapp--fram", onclick: () => visa(nu + 1) },
    "Nästa ", el("span", { "aria-hidden": "true" }, "→"));
  const rakna = el("span", { class: "bs-rakna", "aria-live": "polite" });

  const rot = el("div", { class: "bs", role: "region", "aria-roledescription": "bildspel", "aria-label": "Rapporten i korthet", tabindex: "-1" },
    el("header", { class: "bs-topp" },
      el("a", { class: "bs-hem", href: lank("") }, "Kompetens i Halland"),
      el("ol", { class: "bs-forlopp" }, delKnappar),
      el("a", { class: "bs-hela", href: lank("rapport/") }, "Hela rapporten")),
    scen,
    el("footer", { class: "bs-fot" }, bak, rakna, fram));

  let nu = -1;
  function visa(i, { hash = true } = {}) {
    i = Math.max(0, Math.min(n - 1, i));
    if (i === nu) return;
    const fore = nu;
    nu = i;
    bilder.forEach((b, j) => {
      b.classList.toggle("ar-aktiv", j === i);
      b.classList.toggle("ar-fore", j < i);
      b.toggleAttribute("inert", j !== i);
      b.setAttribute("aria-hidden", j === i ? "false" : "true");
    });
    streck.forEach((s, j) => { s.classList.toggle("ar-fylld", j <= i); s.classList.toggle("ar-nu", j === i); });
    const del = BILDER[i].del;
    delKnappar.forEach((li) => {
      const k = li.firstChild;
      const aktiv = k.getAttribute("data-del") === del;
      li.classList.toggle("ar-aktiv", aktiv);
      if (aktiv) k.setAttribute("aria-current", "step"); else k.removeAttribute("aria-current");
    });
    rot.classList.toggle("bs--gron", BILDER[i].typ === "oppning");
    bak.disabled = i === 0;
    fram.disabled = i === n - 1;
    rakna.textContent = `${i + 1} / ${n}`;
    bilder[i].scrollTop = 0;
    if (hash && fore >= 0) history.replaceState(null, "", `#bild-${i + 1}`);
  }

  // Tangenter: pilar, blanksteg, PageUp/PageDown, Home/End
  function tangent(e) {
    if (!rot.isConnected) { document.removeEventListener("keydown", tangent); return; }
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const iKnapp = e.target instanceof Element && e.target.closest("a, button, input, select, textarea");
    if (e.key === "ArrowRight" || e.key === "PageDown" || (e.key === " " && !iKnapp)) { e.preventDefault(); visa(nu + 1); }
    else if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); visa(nu - 1); }
    else if (e.key === "Home") { e.preventDefault(); visa(0); }
    else if (e.key === "End") { e.preventDefault(); visa(n - 1); }
  }
  document.addEventListener("keydown", tangent);

  // Svep
  let x0 = null, y0 = null;
  scen.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  scen.addEventListener("touchend", (e) => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    x0 = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) visa(nu + (dx < 0 ? 1 : -1));
  }, { passive: true });

  const start = (location.hash.match(/^#bild-(\d+)$/) || [])[1];
  visa(start ? +start - 1 : 0, { hash: false });
  window.addEventListener("hashchange", () => {
    const m = location.hash.match(/^#bild-(\d+)$/);
    if (m && rot.isConnected) visa(+m[1] - 1, { hash: false });
  });

  document.documentElement.classList.add("bs-aktiv");
  document.body.append(rot);
  return el("span", { class: "bs-ankare", hidden: true });
}
