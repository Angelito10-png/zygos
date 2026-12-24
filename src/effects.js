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
const waiting = new Map(); // element → what to start once it is on screen
const io = on ? new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) begin(e.target);
}, { rootMargin: "0px 0px -6% 0px" }) : null;
function begin(node) {
  const play = waiting.get(node);
  waiting.delete(node); io.unobserve(node);
  if (play) play();
}
function whenSeen(node, play) { waiting.set(node, play); io.observe(node); }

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
    if (box.dataset.fx) return;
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
  dials(); bars(); drawings();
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

/** Writes a headline out letter by letter, once per visit. The whole text keeps its place, so nothing below it moves. */
export async function typeTitle(h) {
  if (on) await Promise.race([document.fonts.ready, new Promise((go) => setTimeout(go, 800))]); // lines are measured in the real font
  const fresh = on && getComputedStyle(h).visibility === "hidden"; // styles.css hides it for a moment; if that has run out, it stays as it is
  let seen = true;
  try { seen = !!sessionStorage.getItem("fx-title"); sessionStorage.setItem("fx-title", "1"); } catch { /* blocked: no typing */ }
  h.classList.add("ready");
  if (!fresh || seen) return;
  const text = withLineEnds(h), plain = h.textContent, part = (cls, s) => { const n = document.createElement("span"); n.className = cls; n.setAttribute("aria-hidden", "true"); n.textContent = s; return n; };
  const done = part("tw-done", ""), caret = part("tw-caret", ""), rest = part("tw-rest", text);
  h.setAttribute("aria-label", plain);
  h.replaceChildren(done, caret, rest);
  // an unhurried hand: the cursor blinks first, then a letter at a time with a short rest between words
  const LEAD = 700, LETTER = 80, REST = 140;
  let at = LEAD;
  const due = [...text].map((ch) => (at += ch === " " || ch === "\n" ? REST : LETTER)); // when each letter appears
  const start = performance.now();
  const step = (now) => {
    if (!rest.isConnected) { h.removeAttribute("aria-label"); return; } // the language changed meanwhile
    const next = due.findIndex((ms) => ms > now - start), n = next < 0 ? text.length : next;
    done.textContent = text.slice(0, n); rest.textContent = text.slice(n);
    if (n < text.length) { requestAnimationFrame(step); return; }
    caret.classList.add("idle");
    setTimeout(() => { if (rest.isConnected) h.replaceChildren(plain); h.removeAttribute("aria-label"); }, 2200);
  };
  requestAnimationFrame(step);
}

if (on) {
  scan();
  new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true }); // runs before the new parts are painted
  addEventListener("beforeprint", () => { for (const node of [...waiting.keys()]) begin(node); document.getAnimations().forEach((a) => { if (a.effect.getComputedTiming().iterations !== Infinity) a.finish(); }); });
}
