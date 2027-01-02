/**
 * Motion for the whole site: scores count up, bars grow, lines and icons draw themselves when they come into view.
 * It watches the page instead of being called by each app, so no render code knows about it.
 * Every effect is a Web Animation on top of the finished page: when it ends, or if this file fails, the real values are what's left.
 * Nothing moves for visitors who ask their system for reduced motion.
 */
const EASE = "cubic-bezier(.2, .7, .2, 1)", DRAW = "cubic-bezier(.6, 0, .2, 1)";
const BARS = ".bar10 > i, .track > i, .st-bar";
const LINES = ".kchart path, .kchart .fan80, .kchart .fan50";
const on = typeof document !== "undefined" && typeof IntersectionObserver === "function" && !!Element.prototype.animate && !matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- play when seen ---------- */
const waiting = new Map(); // element → what to start once it is on screen, and how much of it must be there
const io = on ? new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting && e.intersectionRatio >= (waiting.get(e.target)?.share ?? 0)) begin(e.target);
}, { rootMargin: "0px 0px -6% 0px", threshold: [0, 0.5] }) : null;
function begin(node) {
  const play = waiting.get(node)?.play;
  waiting.delete(node); io.unobserve(node);
  if (play) play();
}
function whenSeen(node, play, share = 0) { waiting.set(node, { play, share }); io.observe(node); }

/** Held on its first frame until played; removed when done, so the page's own styles take over again. */
function held(node, frames, { duration, delay = 0, easing = EASE, pseudoElement }) {
  const a = node.animate(frames, { duration, delay, easing, fill: "both", pseudoElement });
  a.pause();
  a.finished.then(() => a.cancel(), () => {});
  return a;
}

/* ---------- values: a redraw continues from what was on screen ---------- */
const shown = new Map(); // place on the page → { from, to, anim }
function current(rec) {
  if (!rec) return null;
  const p = rec.anim.playState === "idle" ? 1 : rec.anim.effect.getComputedTiming().progress ?? 1;
  return rec.from + (rec.to - rec.from) * p;
}
/** frames(from) builds the keyframes; the value starts at `zero` the first time and at the last shown value after that. */
function moveValue(key, node, seenBy, to, zero, frames, delay, tick) {
  const last = current(shown.get(key)), from = last ?? zero;
  if (Math.abs(from - to) < 0.01) return;
  const anim = held(node, frames(from), { duration: last === null ? 900 : 450, delay: last === null ? delay : 0 });
  const play = () => { shown.set(key, { from, to, anim }); anim.play(); if (tick) tick(anim, from); };
  if (tick) tick(null, from);
  if (last === null) whenSeen(seenBy, play); else play();
}

function dials() {
  document.querySelectorAll(".dial").forEach((box, i) => {
    if (box.dataset.fx || !box.querySelector(".arc")) return; // no arc: no score to count up to
    box.dataset.fx = "1";
    const arc = box.querySelector(".arc"), num = box.querySelector(".val b"), text = num.firstChild, to = parseFloat(text.data);
    const len = parseFloat(arc.getAttribute("stroke-dasharray")), off = (v) => len * (1 - (v - 1) / 9), final = text.data;
    num.parentNode.setAttribute("aria-hidden", "true"); // the dial's label already says the score; don't read out the counting
    moveValue("dial" + i, arc, box, to, 1, (from) => [{ strokeDashoffset: off(from) }, { strokeDashoffset: off(to) }], 0, (anim, from) => {
      if (!anim) { text.data = from.toFixed(1); return; }
      const step = () => {
        if (anim.playState !== "running") { text.data = final; return; }
        text.data = (from + (to - from) * (anim.effect.getComputedTiming().progress ?? 0)).toFixed(1);
        requestAnimationFrame(step);
      };
      step();
      anim.finished.then(() => { text.data = final; }, () => { text.data = final; });
    });
  });
}

function bars() {
  document.querySelectorAll(BARS).forEach((bar, i) => {
    if (bar.dataset.fx) return;
    bar.dataset.fx = "1";
    const to = parseFloat(bar.style.width) || 0, row = [...bar.parentNode.parentNode.parentNode.children].indexOf(bar.parentNode.parentNode);
    moveValue("bar" + i, bar, bar.parentNode, to, 0, (from) => [{ width: from + "%" }, { width: to + "%" }], Math.max(0, row % 8) * 60);
  });
}

/* ---------- factor profile: the web opens, then each factor pulls its corner out; another coin bends the shape into its own ---------- */
const shapes = new Map(); // colour of a shape → where its corners are on screen now
const moving = new Map(); // chart → puts its real values back at once
const spring = (x) => 1 + 2.1 * (x - 1) ** 3 + 1.1 * (x - 1) ** 2; // goes a little too far and settles
function radars() {
  for (const svg of moving.keys()) if (!svg.isConnected) moving.delete(svg);
  document.querySelectorAll("svg.radar").forEach((svg) => {
    if (svg.dataset.fx) return;
    svg.dataset.fx = "1";
    const spokes = [...svg.querySelectorAll("line")], n = spokes.length, dots = [...svg.querySelectorAll(".rpt")];
    const mid = [+spokes[0].getAttribute("x1"), +spokes[0].getAttribute("y1")], fresh = !shapes.size;
    const all = [...svg.querySelectorAll('polygon:not([fill="none"])')].map((node, i) => {
      const to = node.getAttribute("points").split(" ").map((p) => p.split(",").map(Number)), key = node.getAttribute("fill"), was = shapes.get(key);
      const known = !!was && was.length === n;
      return { node, key, to, known, from: known ? was.map((p) => [...p]) : to.map(() => mid), dots: dots.slice(i * n, i * n + n), full: +node.getAttribute("fill-opacity") };
    });
    for (const key of shapes.keys()) if (!all.some((s) => s.key === key)) shapes.delete(key); // a compared coin was removed
    const change = all.filter((s) => s.to.some((p, i) => Math.hypot(p[0] - s.from[i][0], p[1] - s.from[i][1]) > 0.3));
    if (!change.length) return;

    /** Puts a shape where it is `ms` after the start; true once it has arrived. */
    const place = (s, ms) => {
      let end = true;
      const now = s.to.map((p, i) => {
        const x = Math.min(1, Math.max(0, s.known ? ms / 600 : (ms - i * 95) / 700)), k = s.known ? 1 - (1 - x) ** 3 : x && spring(x);
        if (x < 1) end = false;
        s.dots[i].style.opacity = s.known || x > 0 ? "" : "0";
        const at = [s.from[i][0] + (p[0] - s.from[i][0]) * k, s.from[i][1] + (p[1] - s.from[i][1]) * k];
        s.dots[i].setAttribute("transform", `translate(${at[0] - p[0]} ${at[1] - p[1]})`);
        return at;
      });
      s.node.setAttribute("points", now.map((p) => p.join(",")).join(" "));
      s.node.setAttribute("fill-opacity", s.known ? s.full : s.full * Math.min(1, Math.max(0, ms / (n * 95 + 700))));
      if (end) s.dots.forEach((d) => d.removeAttribute("transform"));
      return { now, end };
    };
    change.forEach((s) => place(s, 0));
    const web = fresh ? [...svg.querySelectorAll('polygon[fill="none"]'), ...spokes].map((node, i) => {
      node.style.transformOrigin = `${mid[0]}px ${mid[1]}px`;
      return held(node, [{ transform: "scale(0)" }, { transform: "none" }], { duration: 650, delay: i < 4 ? i * 90 : 0, easing: DRAW });
    }).concat([...svg.querySelectorAll("text")].map((node) => held(node, [{ opacity: 0 }, { opacity: 1 }], { duration: 400, delay: 450 }))) : [];

    whenSeen(svg, () => {
      web.forEach((a) => a.play());
      const start = performance.now() + (fresh ? 500 : 0);
      const settle = () => { moving.delete(svg); change.forEach((s) => { place(s, 1e6); shapes.set(s.key, s.to); }); };
      moving.set(svg, settle);
      const step = (now) => {
        if (!moving.has(svg)) return; // redrawn or settled for print
        let end = true;
        for (const s of change) { const at = place(s, now - start); shapes.set(s.key, at.now); end &&= at.end; }
        if (end) settle(); else requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }, 0.5);
  });
}

/* ---------- drawings: once each, not again when the page redraws ---------- */
const drawn = new Set();
function once(node, key, make) {
  if (node.dataset.fx) return;
  node.dataset.fx = "1";
  if (drawn.has(key)) return;
  const anims = make();
  whenSeen(node, () => { drawn.add(key); anims.forEach((a) => a.play()); });
}

function drawings() {
  document.querySelectorAll(".kchart").forEach((svg) => {
    const lines = [...svg.querySelectorAll(LINES)];
    once(svg, lines.map((l) => l.getAttribute("d") || l.getAttribute("points")).join(), () => lines.map((l) =>
      held(l, [{ clipPath: "inset(-6px 100% -6px -6px)" }, { clipPath: "inset(-6px -6px -6px -6px)" }], { duration: 1100, easing: DRAW })));
  });
  document.querySelectorAll(".card-ic").forEach((svg, i) => once(svg, "icon" + i, () => [...svg.children].map((shape) => {
    shape.setAttribute("pathLength", "1");
    return held(shape, [{ strokeDasharray: "1 1", strokeDashoffset: "1", opacity: 0 }, { opacity: 1, offset: 0.1 }, { strokeDasharray: "1 1", strokeDashoffset: "0", opacity: 1 }], { duration: 900, delay: (i % 5) * 110, easing: DRAW });
  })));
  document.querySelectorAll(".sec-h").forEach((h, i) => once(h, "rule" + i, () => [
    held(h, [{ transform: "scaleX(0)" }, { transform: "none" }], { duration: 800, easing: DRAW, pseudoElement: "::after" })]));
  document.querySelectorAll(".steps li").forEach((li, i) => once(li, "step" + i, () => [
    held(li, [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: 450, delay: i * 140 }),
    ...(li.nextElementSibling ? [held(li, [{ transform: "scaleY(0)" }, { transform: "none" }], { duration: 300, delay: i * 140 + 200, easing: DRAW, pseudoElement: "::after" })] : [])]));
}

function scan() {
  for (const node of waiting.keys()) if (!node.isConnected) { waiting.delete(node); io.unobserve(node); }
  dials(); bars(); radars(); drawings();
}

/** The headline's text with its own line ends written in, so they can't move while it is typed. */
function withLineEnds(h) {
  const node = h.firstChild, range = document.createRange();
  let out = "", top = null;
  for (let i = 0; i < node.length; i++) {
    range.setStart(node, i); range.setEnd(node, i + 1);
    const ch = node.data[i], y = range.getBoundingClientRect().top;
    if (ch !== " ") { if (top !== null && y - top > 5) out = out.trimEnd() + "\n"; top = y; }
    out += ch;
  }
  return out;
}

/**
 * Writes the page's headline out letter by letter and then, a bit faster, the text under it (class "typed"). Once per page and visit.
 * Both keep their place from the start, so nothing moves. A click or a key shows the rest at once.
 */
export async function typeTitle() {
  const all = [...document.querySelectorAll(".typed")];
  if (on) await Promise.race([document.fonts.ready, new Promise((go) => setTimeout(go, 800))]); // lines are measured in the real font
  const texts = all.filter((node) => node.offsetParent).map((node) => ({ node, ...(node.matches("h1") ? { letter: 80, rest: 140 } : { letter: 30, rest: 45 }) })); // ms per letter and per space; phones leave some texts out
  const fresh = on && texts.length > 0 && texts.every(({ node }) => getComputedStyle(node).visibility === "hidden"); // styles.css hides them for a moment; if that has run out, they stay as they are
  let seen = true;
  const key = "fx-title:" + location.pathname;
  try { seen = !!sessionStorage.getItem(key); sessionStorage.setItem(key, "1"); } catch { /* blocked: no typing */ }
  const lines = fresh && !seen ? texts.map(({ node }) => withLineEnds(node)) : [];
  all.forEach((node) => node.classList.add("ready"));
  if (!lines.length) return;

  const part = (cls, s, hide = true) => { const n = document.createElement("span"); n.className = cls; if (hide) n.setAttribute("aria-hidden", "true"); n.textContent = s; return n; };
  let at = 700; // the cursor blinks first
  const jobs = texts.map(({ node, letter, rest: space }, i) => {
    const text = lines[i], plain = node.textContent, done = part("tw-done", ""), caret = part("tw-caret", ""), rest = part("tw-rest", text);
    caret.hidden = i > 0;
    node.replaceChildren(part("tw-full", plain, false), done, caret, rest); // screen readers get the whole text
    const due = [...text].map((ch) => (at += /\s/.test(ch) ? space : letter)); // when each letter appears
    at += 350;
    return { node, text, plain, done, caret, rest, due };
  });
  const finish = (job) => { if (job.rest.isConnected) job.node.replaceChildren(job.plain); };
  let skip = false;
  const hurry = () => { skip = true; };
  addEventListener("pointerdown", hurry, { once: true }); addEventListener("keydown", hurry, { once: true });
  const width = innerWidth;
  addEventListener("resize", () => { if (innerWidth !== width) hurry(); }); // the lines were measured for the old width
  const start = performance.now();
  let k = 0;
  const step = (now) => {
    if (skip) { jobs.forEach(finish); return; }
    const job = jobs[k];
    if (!job.rest.isConnected) { jobs.forEach(finish); return; } // the language changed meanwhile
    const next = job.due.findIndex((ms) => ms > now - start), n = next < 0 ? job.text.length : next;
    if (n !== job.done.textContent.length) { job.done.textContent = job.text.slice(0, n); job.rest.textContent = job.text.slice(n); }
    if (n === job.text.length) {
      if (k === jobs.length - 1) { job.caret.classList.add("idle"); setTimeout(() => finish(job), 2200); return; }
      if (now - start > jobs[k + 1].due[0] - 200) { finish(job); jobs[++k].caret.hidden = false; }
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/* ---------- depth: a card leans towards the mouse, its logo and dial stand a little forward ---------- */
const TILT = ".scorecard, .front-ex, a.card, .art-card";
let card = null, rest = 0;
function level() { if (card) { card.style.removeProperty("--rx"); card.style.removeProperty("--ry"); } }
function leanCard(e) {
  if (e.pointerType !== "mouse") return;
  const now = e.target.closest ? e.target.closest(TILT) : null;
  if (now !== card) { level(); card?.classList.remove("fx-tilt"); card = now; card?.classList.add("fx-tilt"); }
  clearTimeout(rest);
  if (!card) return;
  const box = card.getBoundingClientRect(), max = Math.min(5, 1400 / Math.max(box.width, box.height)); // big cards lean less
  card.style.setProperty("--ry", ((e.clientX - box.left) / box.width - 0.5) * 2 * max + "deg");
  card.style.setProperty("--rx", (0.5 - (e.clientY - box.top) / box.height) * 2 * max + "deg");
  rest = setTimeout(level, 700); // the mouse has stopped: face the reader, so the numbers are sharp
}

if (on) {
  addEventListener("pointermove", leanCard, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => { clearTimeout(rest); level(); card?.classList.remove("fx-tilt"); card = null; });
  scan();
  new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true }); // runs before the new parts are painted
  addEventListener("beforeprint", () => { for (const node of [...waiting.keys()]) begin(node); moving.forEach((settle) => settle()); document.getAnimations().forEach((a) => { if (a.effect.getComputedTiming().iterations !== Infinity) a.finish(); }); });
}
