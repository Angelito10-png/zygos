import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { ANSWERS, TOPICS, STARTERS, SURE, answer, nearly, norm, search, smallTalk, sound, starters } from "../src/help-search.js?v=__V__";
import { TERMS } from "../src/glossary.js?v=__V__";
import { pageKey, parseAnswer } from "../src/helpbot.js?v=__V__";
import { SITE_KEYS } from "../src/i18n-site.js?v=__V__";
import { QUESTIONS, OFF_TOPIC } from "./fixtures/help-questions.js";

const greek = (q) => (/[α-ωά-ώ]/i.test(q) ? "el" : "en");

test("help: every answer has English and Greek text, a unique id and a page that exists", () => {
  const ids = new Set();
  for (const e of ANSWERS) {
    assert.ok(!ids.has(e.id), e.id); ids.add(e.id);
    for (const l of ["en", "el"]) { assert.equal(e[l].length, 2, e.id + l); assert.ok(e[l][0].length > 5 && e[l][1].length > 40, e.id + l); }
    assert.match(e.el[1], /[α-ω]/, e.id);
    if (e.site) assert.match(e.site[0], /^https:\/\//, e.id);
    if (e.to) {
      const [file, term] = e.to.split("#");
      assert.ok(existsSync(new URL("../" + file, import.meta.url)), e.to);
      if (term) assert.ok(TERMS.some((x) => x.id === term), e.to);
    }
  }
  for (const list of Object.values(STARTERS)) for (const id of list) assert.ok(ids.has(id), id);
  assert.equal(starters("invest", "el").length, 3);
  assert.ok(Object.keys(SITE_KEYS.en).filter((k) => k.startsWith("hb_")).every((k) => k in SITE_KEYS.el));
});

test("help: every answer can be reached from the topics, once", () => {
  const listed = TOPICS.flatMap((x) => x.ids);
  assert.equal(new Set(listed).size, listed.length, "no answer is listed twice");
  assert.deepEqual([...listed].sort(), ANSWERS.map((e) => e.id).sort());
  assert.equal(answer("nope", "en"), null);
});

test("help: texts describe, they don't advise", () => {
  for (const e of ANSWERS) assert.doesNotMatch(e.en[1] + " " + e.el[1], /you should (buy|sell)|we recommend|guaranteed to|πρέπει να (αγοράσεις|πουλήσεις)|σου προτείνουμε/i, e.id);
});

test("help: real questions find the right answer", () => {
  const wrong = [];
  for (const [q, ids] of QUESTIONS) {
    const [top] = search(q, greek(q), 3);
    if (!top || top.score < SURE || !ids.split(",").includes(top.id)) wrong.push(`${q} → ${top ? top.id + " " + top.score.toFixed(2) : "nothing"}`);
  }
  assert.deepEqual(wrong, []);
});

test("help: unrelated questions are not answered as if they were understood", () => {
  for (const q of OFF_TOPIC) { const [top] = search(q, greek(q), 1); assert.ok(!top || top.score < SURE, `${q} → ${top && top.id} ${top && top.score}`); }
  assert.deepEqual(search("", "en"), []);
  assert.deepEqual(search("???", "el"), []);
});

test("help: accents, Greek in Latin letters and typing slips", () => {
  assert.equal(norm("Μεταβλητότητας;"), "μεταβλητοτητασ");
  assert.equal(norm("What is P/E?"), "what is p/e");
  assert.equal(sound("φόρος"), sound("foros"));
  assert.equal(sound("χαρτοφυλάκιο"), sound("xartofylakio"));
  assert.equal(sound("κωδικός"), sound("kwdikos"));
  for (const [a, b, ok] of [["tax", "tax", true], ["volatlity", "volatility", true], ["halvnig", "halving", true], ["stock", "stake", false], ["a", "abc", false]]) assert.equal(nearly(a, b), ok, a + "/" + b);
  assert.equal(search("P/E", "el", 1)[0].q.startsWith("Τι"), true, "answers come in the asked language");
});

test("help: hello and thanks get a short reply, questions don't", () => {
  assert.equal(smallTalk("Γεια σου!"), "hello"); assert.equal(smallTalk("hello"), "hello");
  assert.equal(smallTalk("Σ' ευχαριστώ"), "thanks"); assert.equal(smallTalk("thanks a lot"), "thanks");
  assert.equal(smallTalk("γεια τι ειναι το etf"), null); assert.equal(smallTalk("dividend"), null);
});

test("helpbot: questions stay in the browser", () => {
  for (const f of ["helpbot", "help-search", "help-faq", "help-kb"]) {
    const code = readFileSync(new URL(`../src/${f}.js`, import.meta.url), "utf8");
    assert.doesNotMatch(code, /fetch\(|functions\.invoke|XMLHttpRequest|sendBeacon/, f);
  }
});

test("helpbot: page names and the safe answer format", () => {
  assert.equal(pageKey("/zygos/"), "home");
  assert.equal(pageKey("/zygos/markets.html"), "markets");
  assert.equal(pageKey("/invest.html"), "invest");
  assert.equal(pageKey("/x/unknown.html"), "home");
  const b = parseAnswer("**P/E** is price ÷ earnings.\nIt compares value.\n\n- one **two**\n- three\n1. a\n2. b\n<script>x</script>");
  assert.equal(b[0].type, "p"); assert.deepEqual(b[0].items[0][0], { b: true, text: "P/E" });
  assert.equal(b[1].type, "ul"); assert.equal(b[1].items.length, 2); assert.deepEqual(b[1].items[0][1], { b: true, text: "two" });
  assert.equal(b[2].type, "ol"); assert.equal(b[2].items.length, 2);
  assert.equal(b[3].items[0][0].text, "<script>x</script>", "markup stays text");
});
