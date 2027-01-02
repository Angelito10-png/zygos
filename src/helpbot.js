/**
 * Help assistant: a "?" button on every page that opens a small chat.
 * It answers from ready texts only (help-kb.js, help-faq.js and the Library's glossary), found by help-search.js.
 * There is no AI behind it: the question is searched in the browser and never leaves it.
 */
import { t, getLang } from "./i18n.js?v=7aaf07f";
import "./i18n-site.js?v=7aaf07f";
// The answers and their search load only when the visitor first opens the assistant.
let kbMod = null;
const loadKb = () => (kbMod ||= import("./help-search.js?v=7aaf07f").catch((e) => { kbMod = null; throw e; }));

/* ---------------------------------------------------------------- pure helpers (unit-tested) */

/** Which section the visitor is on. */
export function pageKey(path) {
  const f = String(path || "").split("/").pop() || "index.html";
  return { "": "home", "index.html": "home", "crypto.html": "crypto", "markets.html": "markets", "portfolio.html": "portfolio", "invest.html": "invest", "ranking.html": "crypto", "compare.html": "crypto" }[f] || "home";
}

/**
 * Tiny, safe Markdown subset for answers → blocks: [{ type: "p" | "ul" | "ol", items: [[{ b, text }]] }].
 * Only paragraphs, "- " / "1. " lists and **bold**; everything is rendered later with textContent.
 */
export function parseAnswer(text) {
  const inline = (s) => String(s).split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map((part) => (/^\*\*[^*]+\*\*$/.test(part) ? { b: true, text: part.slice(2, -2) } : { b: false, text: part.replace(/\*\*/g, "") }));
  const blocks = [];
  for (const raw of String(text || "").replace(/\r/g, "").split("\n")) {
    const line = raw.trim();
    if (!line) { blocks.push(null); continue; }
    const ul = line.match(/^[-*•]\s+(.*)$/), ol = line.match(/^\d+[.)]\s+(.*)$/);
    const type = ul ? "ul" : ol ? "ol" : "p";
    const body = inline(ul ? ul[1] : ol ? ol[1] : line.replace(/^#+\s*/, ""));
    const last = blocks[blocks.length - 1];
    if (last && last.type === type && type !== "p") last.items.push(body);
    else if (last && last.type === "p" && type === "p") last.items.push([{ b: false, text: " " }, ...body]);
    else blocks.push({ type, items: [body] });
  }
  return blocks.filter(Boolean).map((b) => (b.type === "p" ? { type: "p", items: [b.items.flat()] } : b));
}

/* ---------------------------------------------------------------- UI */

const h = (tag, attrs, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) { if (v == null || v === false) continue; if (k === "class") n.className = v; else n.setAttribute(k, v === true ? "" : v); }
  for (const kid of kids.flat()) if (kid != null && kid !== false) n.append(kid.nodeType ? kid : String(kid));
  return n;
};
const richText = (text) => parseAnswer(text).map((b) => {
  const runs = (items) => items.map((r) => (r.b ? h("b", {}, r.text) : r.text));
  return b.type === "p" ? h("p", {}, runs(b.items[0])) : h(b.type, {}, ...b.items.map((it) => h("li", {}, runs(it))));
});

let panel = null, log = null, input = null, chips = null;

function addMsg(who, ...content) {
  const m = h("div", { class: "hb-msg " + who }, ...content);
  log.append(m);
  log.scrollTop = log.scrollHeight;
  return m;
}

const chip = (label, onClick) => {
  const b = h("button", { type: "button", class: "hb-chip" }, label);
  b.addEventListener("click", onClick);
  return b;
};
const topicsChip = () => chip(t("hb_topics"), () => showTopics());

/** One answer: its question, the text, a link to the page it talks about, and related questions. */
function showAnswer(best, rest = []) {
  const m = addMsg("hb-bot",
    h("p", {}, h("b", {}, best.q)), ...richText(best.a),
    best.example ? h("p", { class: "hb-lead" }, h("b", {}, t("lib_example") + ": "), best.example) : null,
    best.to && !isHere(best.to) ? h("p", {}, h("a", { href: root + best.to }, best.kind === "term" ? t("hb_inLibrary") : t("hb_openPage", pageName(best.to)))) : null,
    best.site ? h("p", {}, h("a", { href: best.site[0], target: "_blank", rel: "noopener" }, best.site[1])) : null,
    h("div", { class: "hb-more" }, rest.length ? h("span", { class: "muted" }, t("hb_more")) : null, ...rest.map((x) => chip(x.q, () => { addMsg("hb-me", x.q); showAnswer(x); })), topicsChip()));
  toStart(m);
}

/** A long answer is read from its first line, so the log scrolls to where it starts. */
function toStart(m) { log.scrollTop = m.offsetTop - log.offsetTop - 12; }

// Pages in subfolders (articles, comparisons) load this file from the site's root, so links start there too.
const root = typeof document === "undefined" ? "" : new URL("../", import.meta.url).href;
const PAGE_NAMES = { "index.html": "hb_p_home", "crypto.html": "nav_crypto", "markets.html": "hb_p_markets", "portfolio.html": "hb_p_portfolio", "invest.html": "nav_invest", "learn.html": "nav_learn", "library.html": "nav_library", "news.html": "nav_news", "compare.html": "hb_p_compare", "ranking.html": "hb_p_ranking", "privacy.html": "privacy", "how-it-was-built.html": "howBuilt" };
const pageName = (to) => t(PAGE_NAMES[to.split("#")[0]] || "hb_p_home");
const isHere = (to) => !to.includes("#") && new URL(to, root).pathname === location.pathname;

async function showTopics() {
  const { TOPICS, answer } = await loadKb();
  const lang = getLang();
  const box = h("div", { class: "hb-more" }, h("span", { class: "muted" }, t("hb_pickTopic")), ...TOPICS.map((topic) => chip(topic[lang] || topic.en, () => {
    addMsg("hb-me", topic[lang] || topic.en);
    const m = addMsg("hb-bot", h("div", { class: "hb-more" }, ...topic.ids.map((id) => answer(id, lang)).filter(Boolean).map((x) => chip(x.q, () => { addMsg("hb-me", x.q); showAnswer(x); })), topicsChip()));
    toStart(m);
  })));
  addMsg("hb-bot", box);
}

async function ask(question) {
  question = String(question || "").trim().slice(0, 300);
  if (!question) return;
  const lang = getLang();
  addMsg("hb-me", question);
  input.value = "";
  chips.hidden = true;
  let kb;
  try { kb = await loadKb(); } catch { addMsg("hb-bot", h("p", {}, t("hb_err_load"))); return; }
  const talk = kb.smallTalk(question);
  if (talk) { addMsg("hb-bot", h("p", {}, t("hb_" + talk)), h("div", { class: "hb-more" }, topicsChip())); return; }
  const found = kb.search(question, lang, 4, pageKey(location.pathname));
  if (!found.length) { addMsg("hb-bot", h("p", {}, t("hb_noMatch")), h("div", { class: "hb-more" }, topicsChip())); return; }
  const [best, ...rest] = found;
  if (best.score >= kb.SURE) showAnswer(best, rest);
  else addMsg("hb-bot", h("p", {}, t("hb_unsure")), h("div", { class: "hb-more" }, ...found.map((x) => chip(x.q, () => { addMsg("hb-me", x.q); showAnswer(x); })), topicsChip()));
}

async function renderChips() {
  const { starters } = await loadKb();
  chips.replaceChildren(h("span", { class: "muted" }, t("hb_try")), ...starters(pageKey(location.pathname), getLang()).map((x) => chip(x.q, () => { chips.hidden = true; addMsg("hb-me", x.q); showAnswer(x); })), topicsChip());
}

function build() {
  const fab = h("button", { type: "button", class: "hb-fab", "aria-haspopup": "dialog", "aria-expanded": "false", title: t("hb_open"), "aria-label": t("hb_open") }, h("span", { "aria-hidden": "true" }, "?"));
  log = h("div", { class: "hb-log", role: "log", "aria-live": "polite" });
  input = h("input", { type: "text", class: "hb-in", maxlength: "300", autocomplete: "off", placeholder: t("hb_ph"), "aria-label": t("hb_ph") });
  const sendBtn = h("button", { type: "submit", class: "primary hb-send", "aria-label": t("hb_send") }, "↑");
  chips = h("div", { class: "hb-chips" });
  const form = h("form", { class: "hb-form" }, input, sendBtn);
  form.addEventListener("submit", (e) => { e.preventDefault(); ask(input.value); });
  const x = h("button", { type: "button", class: "xbtn quiz-x", "aria-label": t("hb_close") }, "×");
  panel = h("section", { class: "hb-panel", role: "dialog", "aria-label": t("hb_title"), hidden: true },
    h("div", { class: "hb-head" }, h("b", {}, t("hb_title")), x),
    log, chips, form, h("p", { class: "hb-note muted" }, t("hb_note")));
  const toggle = (open) => {
    panel.hidden = !open; fab.setAttribute("aria-expanded", String(open)); fab.classList.toggle("on", open);
    if (open) { if (!log.childElementCount) { addMsg("hb-bot", h("p", {}, t("hb_hello"))); renderChips().catch(() => { chips.hidden = true; }); } input.focus(); }
  };
  fab.addEventListener("click", () => toggle(panel.hidden));
  x.addEventListener("click", () => { toggle(false); fab.focus(); });
  panel.addEventListener("keydown", (e) => { if (e.key === "Escape") { toggle(false); fab.focus(); } });
  document.body.append(panel, fab);
  // labels follow the language toggle
  document.querySelectorAll("[data-lang]").forEach((b) => b.addEventListener("click", () => setTimeout(() => {
    fab.title = fab.ariaLabel = t("hb_open"); input.placeholder = t("hb_ph"); panel.querySelector(".hb-head b").textContent = t("hb_title");
    panel.querySelector(".hb-note").textContent = t("hb_note"); if (!chips.hidden) renderChips().catch(() => {});
  })));
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build); else build();
}
