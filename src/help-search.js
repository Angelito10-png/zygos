/**
 * Finds the ready answer that fits a visitor's question. No AI and no network: everything runs in the browser.
 * It copes with Greek endings and accents, Greek typed in Latin letters ("foros" finds «φόρος»), and small typing mistakes.
 * Sources, in one index: help-kb.js (terms and figures), help-faq.js (visitors' questions) and the Library's glossary.
 */
import { KB } from "./help-kb.js?v=7aaf07f";
import { FAQ, TOPICS } from "./help-faq.js?v=7aaf07f";
import { TERMS } from "./glossary.js?v=7aaf07f";

export { TOPICS };
export const ANSWERS = [...KB, ...FAQ];

/** Lower case, no accents, letters and digits only. "P/E" and "10-K" stay one word. */
export const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/ς/g, "σ").replace(/[^\p{L}\p{N}/.\-]+/gu, " ").replace(/(^|\s)[/.\-]+|[/.\-]+(?=\s|$)/g, " ").replace(/\s+/g, " ").trim();

const STOP = new Set(norm(`the a an is are was be am what whats how why does do did of to in on for and or it its i im me my you your we can could would should this that these there with about from at by if have has get
  please tell explain mean means meaning exactly much many any some give want
  τι πως πωσ γιατι ειναι ειμαι εισαι το τα τη την τησ τον του των τισ τουσ οι ο η να και κι σε με για απο μου σου μασ μια μιασ ενα εναν ενασ στο στη στην στον στα στισ θα δεν μην αν οταν που αυτο αυτη αυτα ενω ή
  σημαινει σημαινουν πεσ εξηγησε θελω μπορω μπορεισ εχω εχει εχουν κανω κανει υπαρχει υπαρχουν ακριβωσ ποσο ποσα ποσοσ ποιο ποια ποιοσ ποτε πρεπει λεει
  ti pos pws giati einai to ta ti tin tis ton tou oi na kai se me gia apo mou sou mia ena sto sti stin sta tha den an pou auto thelo thelw mporo mporw exo exw exei kano kanw simainei poso posa poio poia pote prepei`).split(" "));

/** A word reduced to how it sounds in Latin letters, so Greek and Greek typed in Latin letters meet. */
const LETTERS = { α: "a", β: "v", γ: "g", δ: "d", ε: "e", ζ: "z", η: "i", θ: "th", ι: "i", κ: "k", λ: "l", μ: "m", ν: "n", ξ: "ks", ο: "o", π: "p", ρ: "r", σ: "s", τ: "t", υ: "i", φ: "f", χ: "x", ψ: "ps", ω: "o" };
export function sound(word) {
  let s = norm(word);
  if (/[α-ω]/.test(s)) s = s.replace(/ου/g, "u").replace(/αι/g, "e").replace(/[εοη]ι|υι/g, "i").replace(/([αε])υ/g, "$1v").replace(/[α-ω]/g, (c) => LETTERS[c] || c);
  else s = s.replace(/ou/g, "U").replace(/ai/g, "e").replace(/[eo]i/g, "i").replace(/([ae])[uy]/g, "$1v").replace(/8/g, "th").replace(/ch/g, "x").replace(/ph/g, "f").replace(/ks/g, "KS").replace(/w/g, "o").replace(/[hyu]/g, (c, i, all) => (c === "h" && all[i - 1] === "t" ? "h" : "i")).replace(/b/g, "v").replace(/c/g, "k").replace(/U/g, "u").replace(/KS/g, "ks").replace(/^x(?=[aeiou])/, "x");
  return s.replace(/([av])v/g, "$1v").replace(/ks/g, "x").replace(/(.)\1+/g, "$1");
}

/** Rough stem: long words lose their ending, so "φορολογία" meets "φορολογίας" and "taxes" meets "taxed". */
const stem = (w) => (w.length > 7 ? w.slice(0, -3) : w.length > 5 ? w.slice(0, -2) : w.length > 4 ? w.slice(0, -1) : w);

/** True when a and b differ by one typing slip: a wrong, missing, extra or swapped letter. */
export function nearly(a, b) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  let x = a.length - 1, y = b.length - 1;
  while (x >= i && y >= i && a[x] === b[y]) { x--; y--; }
  const da = x - i + 1, db = y - i + 1;
  return (da <= 1 && db <= 1) || (da === 2 && db === 2 && a[i] === b[i + 1] && a[i + 1] === b[i]);
}

const wordsOf = (s) => norm(s).split(" ").filter((w) => w.length > 1 || /\d/.test(w));
const token = (w) => { const s = sound(w); return { w, stem: stem(w), sound: s, soundStem: stem(s), greek: /[α-ω]/.test(w) }; };

/** How well a question word matches a word of an answer, from 0 to 1. */
function match(q, t) {
  if (q.w === t.w) return 1;
  if (q.w.length > 3 && t.w.length > 3 && q.stem === t.stem) return 0.9;
  if (q.w.length > 3 && t.w.length > 4 && (t.w.startsWith(q.stem) || q.w.startsWith(t.stem)) && Math.abs(q.w.length - t.w.length) < 6) return 0.75;
  if (!q.greek && t.greek && q.w.length > 2) { // Greek typed in Latin letters
    if (q.sound === t.sound) return 0.9;
    if (q.sound.length > 3 && t.sound.length > 3 && q.soundStem === t.soundStem) return 0.8;
  }
  if (q.w.length > 5 && t.w.length > 5 && (q.w[0] === t.w[0] || q.sound[0] === t.sound[0])) {
    if (nearly(q.w, t.w)) return 0.6;
    if (q.w.length > 6 && nearly(q.stem, t.stem)) return 0.5;
    if (!q.greek && t.greek && q.sound.length > 4 && nearly(q.soundStem, t.soundStem)) return 0.5;
  }
  return 0;
}

/** Names of investments say little about what is being asked ("should I buy X?"), so they weigh less than other words. */
const NAMES = new Set("bitcoin btc ethereum eth ether solana sol xrp ripple cardano ada dogecoin doge bnb apple aapl tesla tsla nvidia nvda microsoft msft amazon amzn google googl meta voo spy qqq μπιτκοιν ιθεριουμ crypto κρυπτο κρυπτονομισμα κρυπτονομισματα".split(" "));

const phrase = (s) => wordsOf(s).map(token);
/** Small words that carry the question itself: "when should I buy" is not "should I buy". */
const ASKING = new Set("ποτε που ποσο ποσα ποιο ποια πως τι pote pou poso posa poio poia pws pos ti when where how which what why γιατι giati".split(" "));

/** How alike two whole phrases are, from 0 to 1. Small words count a little; without a real word in common it is 0. */
function alike(a, b) {
  const size = (t) => (ASKING.has(t.w) ? 0.7 : STOP.has(t.w) ? 0.3 : 1);
  const sum = (x) => x.reduce((n, t) => n + size(t), 0);
  const shared = (x, y) => x.filter((p) => y.some((q) => match(p, q) >= 0.6 || match(q, p) >= 0.6));
  const ab = shared(a, b), ba = shared(b, a);
  if (a.some((t) => size(t) === 1) && !ab.some((t) => size(t) === 1)) return 0;
  return (sum(ab) + sum(ba)) / (sum(a) + sum(b) || 1);
}

let index = null;
function build() {
  const docs = [
    ...ANSWERS.map((e) => ({ id: e.id, kind: "answer", to: e.to || null, site: e.site || null, en: e.en, el: e.el, title: `${e.en[0]} ${e.el[0]}`, keys: e.k, phrases: [e.en[0], e.el[0], ...(e.ask || [])].map(phrase), body: `${e.en[1]} ${e.el[1]}` })),
    ...TERMS.map((e) => ({ id: "lib:" + e.id, kind: "term", to: "library.html#" + e.id, en: e.en, el: e.el, title: `${e.en[0]} ${e.el[0]} ${e.id.replace(/-/g, " ")}`, keys: "", phrases: [], body: `${e.en[1]} ${e.el[1]}` })),
  ];
  const tokens = new Map(); // word -> token
  const post = new Map(); // word -> Map(doc index -> weight of the best field it is in)
  const add = (d, text, weight) => {
    for (const w of new Set(wordsOf(text))) {
      if (STOP.has(w)) continue;
      if (!tokens.has(w)) { tokens.set(w, token(w)); post.set(w, new Map()); }
      const m = post.get(w);
      m.set(d, Math.max(m.get(d) || 0, weight));
    }
  };
  docs.forEach((d, i) => { add(i, d.title, 1); add(i, d.keys, 0.85); add(i, d.body, 0.25); });
  docs.forEach((d) => { d.titleSize = { en: 0, el: 0 }; for (const l of ["en", "el"]) d.titleSize[l] = Math.max(1, wordsOf(d[l][0]).filter((w) => !STOP.has(w)).length); });
  return { docs, tokens, post };
}

/**
 * Best answers for a question: [{ id, kind, q, a, example, to, score }], best first; score is from 0 to about 1.
 * page (optional) gives a small push to the topics of the page the visitor is on.
 */
export function search(question, lang = "en", n = 4, page = "") {
  index ||= build();
  const { docs, tokens, post } = index;
  const all = [...new Set(wordsOf(question))];
  const useful = all.filter((w) => !STOP.has(w));
  const qs = useful.map(token);
  const asked = phrase(question);
  if (!asked.length) return [];
  const whatIs = /^(τι ειναι|τι σημαινει|τι εννοει|what is|what are|what does|whats|ti einai|ti simainei) /.test(norm(question));
  const got = docs.map(() => 0), titleHits = docs.map(() => 0);
  let total = 0;
  for (const q of qs) {
    const best = new Map(); // doc -> best match for this word
    for (const [w, t] of tokens) {
      const m = match(q, t);
      if (!m) continue;
      for (const [d, weight] of post.get(w)) if (m * weight > (best.get(d) || 0)) best.set(d, m * weight);
    }
    const strong = [...best.values()].filter((v) => v >= 0.4).length;
    const rarity = strong ? Math.log(1 + docs.length / strong) : 4; // an unknown word still counts, so the match looks weaker
    const weightOfWord = NAMES.has(q.w) ? Math.min(rarity, 1) : rarity;
    total += weightOfWord;
    for (const [d, v] of best) { got[d] += v * weightOfWord; if (v >= 0.5) titleHits[d]++; }
  }
  const topic = TOPICS.find((x) => x.id === { crypto: "crypto", markets: "stocks", portfolio: "portfolio", invest: "invest" }[page]);
  return docs.map((d, i) => {
    let score = total ? got[i] / total : 0;
    const same = Math.max(0, ...d.phrases.map((p) => alike(asked, p)));
    if (same >= 0.7) score = Math.max(score + 0.8 * (same - 0.6), 0.6 + 0.6 * same);
    if (d.kind === "term" && whatIs && titleHits[i] >= Math.min(qs.length, d.titleSize.el, d.titleSize.en) && qs.length === 1) score += 0.2 / Math.min(d.titleSize.el, d.titleSize.en); // "what is X?" → the Library's definition
    if (score) {
      score += 0.12 * Math.min(1, titleHits[i] / d.titleSize[lang === "el" ? "el" : "en"]); // the question is most of the title
      if (topic && topic.ids.includes(d.id)) score += 0.03;
      if (d.kind === "answer") score += 0.02;
    }
    const [q, a, example] = d[lang] || d.en;
    return { id: d.id, kind: d.kind, q, a, example: example || null, to: d.to, site: d.site || null, score };
  }).filter((x) => x.score >= 0.3).sort((a, b) => b.score - a.score).slice(0, n);
}

/** Below this, the best answer is offered as a guess and not as the answer. */
export const SURE = 0.57;

const byId = new Map(ANSWERS.map((e) => [e.id, e]));
/** One ready answer by id, in the shape search() gives. */
export function answer(id, lang) {
  const e = byId.get(id);
  if (!e) return null;
  const [q, a] = e[lang] || e.en;
  return { id, kind: "answer", q, a, example: null, to: e.to || null, site: e.site || null, score: 1 };
}

/** A hello or a thank-you gets a short reply instead of a search. */
export function smallTalk(question) {
  const s = norm(question);
  if (s.split(" ").length > 4) return null;
  if (/^(γεια|γεια σου|γεια σασ|καλημερα|καλησπερα|χαιρετε|hello|hi|hey|geia|geia sou|kalimera|kalispera)( |$)/.test(s) && s.split(" ").length <= 2) return "hello";
  if (/^(ευχαριστω|σ ευχαριστω|thanks|thank you|thx|efxaristo|euxaristo|eyxaristo|efharisto|ok|οκ|ενταξει|τελεια)( |$)/.test(s)) return "thanks";
  return null;
}

/** Starter questions for each page. */
export const STARTERS = {
  home: ["start", "verdicts", "beginner"],
  crypto: ["lowscore", "contract", "predict"],
  markets: ["whichstocks", "fairvalue", "avhow"],
  portfolio: ["pfadd", "pflimits", "montecarlo"],
  invest: ["beginner", "howmuch", "when"],
};
export const starters = (page, lang) => (STARTERS[page] || STARTERS.home).map((id) => answer(id, lang)).filter(Boolean);
