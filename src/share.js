/**
 * "Share" for a score: draws a card with the 3D balance on a canvas, in the size each app shows best, then offers
 * the phone's share sheet, a post on X, a download and a copy of the link.
 * Everything runs in the browser; nothing is uploaded. A website cannot post to Instagram itself: the phone's sheet opens it with the picture ready.
 */
import { t, getLang } from "./i18n.js?v=cef3f49";
import "./i18n-insights.js?v=cef3f49";
import { barClass, locale } from "./ui.js?v=cef3f49";
import { cardLink } from "./share-cards.js?v=cef3f49";

/** Sizes in pixels; safe = the height at the top and bottom that Instagram covers with its own buttons in a story. */
export const FORMATS = {
  story: { w: 1080, h: 1920, safe: [250, 330] },
  post: { w: 1080, h: 1350, safe: [0, 0] },
  wide: { w: 1200, h: 675, safe: [0, 0] },
};
const LIGHT = { bg: "#f2ede3", ink: "#1a1814", muted: "#5d574c", line: "#d8cfbe", accent: "#2a3d9e", tile: "#1a1814", paper: "#f2ede3", hi: "#1d6b3a", md: "#855508", lo: "#a3302a", hiSoft: "#dcecdf", mdSoft: "#f3e6cc", loSoft: "#f4ddd6" };
const DARK = { bg: "#13120f", ink: "#eee8db", muted: "#a59e8f", line: "#35312a", accent: "#a9b5ff", tile: "#eee8db", paper: "#13120f", hi: "#6cc68e", md: "#e2ac55", lo: "#f08470", hiSoft: "#17301f", mdSoft: "#35290f", loSoft: "#3c1f19" };
const TONE = { strong: "hi", good: "hi", mixed: "md" }; // the rest are low
const SERIF = '"Literata", Georgia, serif', SANS = '"Commissioner", "Segoe UI", system-ui, sans-serif', MONO = '"JetBrains Mono", ui-monospace, monospace';
const SITE = "zygos-app.vercel.app";

async function fontsReady() {
  if (!document.fonts) return;
  const sample = "AaΑα0";
  await Promise.all([`600 64px ${SERIF}`, `700 150px ${SERIF}`, `500 28px ${SANS}`, `700 28px ${SANS}`, `500 22px ${MONO}`].map((f) => document.fonts.load(f, sample).catch(() => null)));
}

/** The coin's logo (the large file: the small one is already cached by the page without the permission a canvas needs), or null when it is missing, slow, or its server doesn't let a canvas use it. */
function loadLogo(url) {
  if (!url) return Promise.resolve(null);
  const img = new Image();
  img.crossOrigin = "anonymous";
  const ready = new Promise((res) => { img.onload = () => res(img); img.onerror = () => res(null); });
  img.src = url;
  return Promise.race([ready, new Promise((res) => setTimeout(() => res(null), 2500))]);
}

/** The factors that count, split the way the balance holds them; the heaviest first. */
export function sides(factors, isStrong) {
  const used = factors.filter((f) => f.score !== null && f.effWeight > 0).sort((a, b) => b.effWeight - a.effWeight);
  return [used.filter(isStrong), used.filter((f) => !isStrong(f))];
}

/**
 * Draw the card. d: { name, symbol, kind, score, vKey, verdict, profile, capped, coverage, factors: [{ name, score, effWeight }], logo }.
 * profile is its name, null for custom weights.
 */
export async function drawCard(d, format = "post", dark = false) {
  const [scale, logo] = await Promise.all([import("./scale3d.js?v=cef3f49"), loadLogo(d.logo), fontsReady()]);
  const { w: W, h: H, safe } = FORMATS[format], C = dark ? DARK : LIGHT, wide = format === "wide";
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d");
  /** One line of text; shrinks to fit maxW. Returns its width. */
  const text = (s, x, y, { font = SANS, weight = 500, size, color = C.ink, align = "left", maxW = W }) => {
    ctx.textAlign = align; ctx.fillStyle = color;
    let px = size;
    do { ctx.font = `${weight} ${px}px ${font}`; } while (ctx.measureText(s).width > maxW && --px > size * 0.5);
    ctx.fillText(s, x, y, maxW);
    return Math.min(maxW, ctx.measureText(s).width);
  };
  const box = (x, y, w, h, r, color) => { ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); ctx.fill(); };
  const rule = (y, h = 2, color = C.line) => { ctx.fillStyle = color; ctx.fillRect(M, y, W - 2 * M, h); };
  const M = wide ? 56 : 72, top = safe[0] + (wide ? 40 : 60), bottom = H - safe[1] - (wide ? 34 : 54);
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);

  // masthead: the mark, the name, the date, a double rule as on the site
  const k = wide ? 40 : 54;
  box(M, top, k, k, k * 0.1, C.tile);
  ctx.save(); ctx.translate(M, top); ctx.scale(k / 64, k / 64);
  ctx.strokeStyle = C.paper; ctx.lineCap = ctx.lineJoin = "round";
  ctx.lineWidth = 3; ctx.stroke(new Path2D("M32 14v32M23 48h18M12 20h40"));
  ctx.lineWidth = 2; ctx.stroke(new Path2D("M12 20 7.5 33M12 20l4.5 13M52 20l-4.5 13M52 20l4.5 13"));
  ctx.fillStyle = dark ? "#2a3d9e" : "#a9b5ff";
  ctx.fill(new Path2D("M6 33h12a6 6 0 0 1-12 0zM46 33h12a6 6 0 0 1-12 0z")); ctx.beginPath(); ctx.arc(32, 13, 3, 0, 7); ctx.fill();
  ctx.restore();
  text("Zygos", M + k + 16, top + k * 0.74, { font: SERIF, weight: 600, size: k * 0.76 });
  text(new Date().toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" }), W - M, top + k * 0.7, { size: wide ? 20 : 26, color: C.muted, align: "right" });
  rule(top + k + 18, 4, C.ink); rule(top + k + 26, 1, C.ink);
  const y0 = top + k + 27;

  // what was scored
  const left = wide ? 440 : 520; // width of the name's column
  const ny = y0 + (wide ? 34 : 46), badge = wide ? 64 : 92;
  if (logo) { ctx.imageSmoothingQuality = "high"; ctx.drawImage(logo, M, ny, badge, badge); }
  const nx = logo ? M + badge + 20 : M, nameW = left - (nx - M);
  text(d.name, nx, ny + badge * 0.52, { font: SERIF, weight: 600, size: wide ? 50 : 72, maxW: nameW });
  text(`${d.symbol} · ${d.kind}`, nx, ny + badge * 0.98, { font: MONO, size: wide ? 20 : 26, color: C.muted, maxW: nameW });

  // the score and what it means; what limits it, and how much of the data was there
  const caveat = [d.capped ? t("share_capped") : "", d.coverage < 70 ? t("share_partial", d.coverage) : ""].filter(Boolean).join(" ");
  const tone = TONE[d.vKey] || "lo", num = d.score.toFixed(1), pill = t("fitFor", d.verdict, d.profile);
  const drawPill = (x, y, h, size, maxW) => {
    ctx.font = `700 ${size}px ${SANS}`;
    const w = Math.min(maxW, ctx.measureText(pill).width + h * 0.8);
    box(x, y, w, h, 4, C[tone + "Soft"]);
    text(pill, x + w / 2, y + h * 0.66, { weight: 700, size, color: C[tone], align: "center", maxW: w - h * 0.5 });
  };
  if (wide) {
    const by = ny + badge + 190, w = text(num, M - 6, by, { font: SERIF, weight: 700, size: 210 });
    text("/10", M + w + 10, by, { font: MONO, size: 34, color: C.muted });
    drawPill(M, by + 36, 50, 24, left);
    if (caveat) text(caveat, M, by + 116, { size: 18, color: d.capped ? C.lo : C.muted, maxW: left });
  } else {
    const tw = text("/10", W - M, ny + 158, { font: MONO, size: 38, color: C.muted, align: "right" });
    text(num, W - M - tw - 10, ny + 158, { font: SERIF, weight: 700, size: 216, align: "right" });
    drawPill(M, ny + 196, 62, 32, W - 2 * M);
    if (caveat) text(caveat, M, ny + 296, { size: 24, color: d.capped ? C.lo : C.muted, maxW: W - 2 * M });
  }

  // footer: the invitation, the address, the caveat
  const fy = bottom - (wide ? 62 : 104);
  rule(fy, 1);
  const cta = text(t("share_cta"), M, fy + (wide ? 34 : 52), { weight: 700, size: wide ? 22 : 32, maxW: W / 2 - M });
  text(SITE, wide ? M + cta + 16 : W - M, fy + (wide ? 34 : 52), { font: MONO, weight: 600, size: wide ? 22 : 30, color: C.accent, align: wide ? "left" : "right" });
  text(t("share_foot"), M, fy + (wide ? 60 : 94), { size: wide ? 16 : 21, color: C.muted, maxW: W - 2 * M });

  // the balance, and under each pan what it holds
  const cx = wide ? M + left + 24 + (W - 2 * M - left - 24) / 2 : W / 2, areaW = wide ? W - 2 * M - left - 24 : W - 2 * M;
  const rowH = wide ? 30 : 44, rows = 4, colW = areaW / 2 - (wide ? 18 : 28);
  const cy = fy - (wide ? 16 : 26) - rowH * rows - (wide ? 34 : 50); // where the columns start
  const sy = wide ? y0 + 6 : ny + (caveat ? 304 : 264), sh = cy - sy;
  const discs = scale.weights({ factors: d.factors, total: d.score });
  ctx.imageSmoothingQuality = "high";
  if (!scale.drawScale(Math.round(areaW * 2), Math.round(sh * 2), discs, dark, (c) => ctx.drawImage(c, cx - areaW / 2, sy, areaW, sh))) { // drawn at twice the size, for smooth edges
    // no WebGL: the same balance, flat
    const a = -discs[discs.length - 1].lean, s = sh / 3.4;
    ctx.save(); ctx.translate(cx, sy + sh * 0.2); ctx.scale(s, s);
    ctx.strokeStyle = C.ink; ctx.fillStyle = dark ? "#5a6ee0" : C.accent; ctx.lineWidth = 0.07; ctx.lineCap = "round";
    ctx.stroke(new Path2D("M0 0V2.5M-.6 2.5H.6"));
    const [bx, dy] = [1.2 * Math.cos(a), 1.2 * Math.sin(a)];
    ctx.stroke(new Path2D(`M${-bx} ${-dy}L${bx} ${dy}`));
    for (const [px, py] of [[-bx, -dy], [bx, dy]]) { ctx.lineWidth = 0.03; ctx.stroke(new Path2D(`M${px - 0.45} ${py + 1.2}L${px} ${py}L${px + 0.45} ${py + 1.2}`)); ctx.fill(new Path2D(`M${px - 0.5} ${py + 1.2}h1a.5.3 0 0 1-1 0z`)); }
    ctx.restore();
  }
  sides(d.factors, scale.isStrong).forEach((list, i) => {
    const x = i ? cx + areaW / 2 - colW : cx - areaW / 2, size = wide ? 19 : 28;
    text(t(i ? "share_weak" : "share_strong"), x, cy + size, { weight: 700, size: size * 0.92, color: C.muted, maxW: colW });
    box(x, cy + size * 1.5, colW, 2, 0, C.ink);
    const shown = list.length > rows ? list.slice(0, rows - 1) : list;
    let y = cy + size * 1.5 + rowH * 0.8;
    for (const f of shown) {
      text(f.name, x, y, { size, maxW: colW - size * 2.6 });
      text(f.score.toFixed(1), x + colW, y, { font: MONO, weight: 600, size, color: C[barClass(f.score).slice(2)], align: "right" });
      y += rowH;
    }
    if (list.length !== shown.length) text(t("share_more", list.length - shown.length), x, y, { size, color: C.muted, maxW: colW });
    if (!list.length) text(t("share_none"), x, y, { size, color: C.muted, maxW: colW });
  });
  return cv;
}

const toBlob = (cv) => new Promise((res) => cv.toBlob(res, "image/png"));
const fileName = (d, format) => `zygos-${String(d.symbol || d.name).toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${d.score.toFixed(1)}-${format}.png`;
/** What the post says; the link goes beside it. */
export const postText = (d) => `${d.name}: ${d.score.toFixed(1)}/10. ${t("fitFor", d.verdict, d.profile)}.`;
/** X's own "write a post" page with the words and the link filled in. When the link brings the picture, the picture says the score. */
export const xUrl = (d, pictured) => "https://x.com/intent/tweet?" + new URLSearchParams({ text: pictured ? t("share_text", d.name, d.profile) : postText(d), url: d.url });

function el(tag, attrs, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v != null) { if (k === "class") n.className = v; else n.setAttribute(k, v); }
  for (const kid of kids.flat()) if (kid != null) n.append(kid.nodeType ? kid : String(kid));
  return n;
}

/** The ready cards of this release (see share-cards.js), or null when there are none. */
let ready = null;
const readyCards = () => (ready = ready || fetch(new URL("../s/index.json", import.meta.url), { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).catch(() => null));

/**
 * Open the share dialog for the score in d (see drawCard), plus url: the link back to the same view, and card: the name of its ready card, if any.
 * With a ready card, the link shows the picture by itself wherever it is posted. Without one, on X the picture has to be pasted.
 */
export async function openShare(d) {
  const phone = matchMedia("(pointer: coarse)").matches;
  const theme = document.documentElement.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  const index = await readyCards(), link = cardLink(index, d.card, d.score, getLang(), new URL("../", import.meta.url));
  if (link) d = { ...d, url: link };
  let format = phone ? "story" : "wide", dark = theme === "dark", blob = null, file = null, url = null, turn = 0;
  const alt = t("share_alt", d.name, d.score.toFixed(1), d.verdict);
  const img = el("img", { alt });
  const msg = el("p", { class: "muted share-msg", "aria-live": "polite" });
  const btn = (label, cls, fn) => { const b = el("button", { type: "button", class: cls }, label); b.addEventListener("click", fn); return b; };

  /** Draws the chosen picture ahead of the click, because browsers allow sharing only right after one. */
  async function redraw() {
    const mine = ++turn, made = await toBlob(await drawCard(d, format, dark));
    if (mine !== turn) return; // another size was picked meanwhile
    blob = made;
    file = typeof File === "function" ? new File([blob], fileName(d, format), { type: "image/png" }) : null;
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(blob);
    img.src = url; img.width = FORMATS[format].w; img.height = FORMATS[format].h;
  }
  const copy = async () => { try { await navigator.clipboard.writeText(d.url); return true; } catch { return false; } };
  const native = async () => {
    const copied = copy(); // not awaited: the share sheet must open straight from the click
    try { await navigator.share({ files: [file], title: `${d.name} · Zygos`, text: `${postText(d)} ${d.url}` }); } catch { /* cancelled */ }
    if (await copied) msg.textContent = t("share_storyLink");
  };
  const download = () => { const a = el("a", { href: url, download: fileName(d, format) }); document.body.append(a); a.click(); a.remove(); };
  const openX = () => { const w = window.open(xUrl(d, !!link), "_blank"); if (w) w.opener = null; else location.href = xUrl(d, !!link); };
  /** Without a ready card, X takes the picture only by pasting, so the dialog says so first and opens X from a second button: a note left behind in this tab was missed. */
  const toX = async () => {
    if (link) { openX(); return; }
    let copied = false;
    try { await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]); copied = true; } catch { download(); } // no clipboard here: the picture is saved instead
    const open = btn(t("share_xOpen"), "primary", openX);
    const paste = /Mac/.test(navigator.platform) ? "⌘V" : "Ctrl+V";
    msg.textContent = "";
    dlg.querySelector(".share-x")?.remove();
    actions.before(el("div", { class: "share-x", role: "status" },
      el("ol", {}, (copied ? [t("share_xCopied"), t("share_xPaste", paste)] : [t("share_xSaved"), t("share_xAttach")]).map((line) => el("li", {}, line))), open));
    actions.hidden = true;
    open.focus();
  };

  const choice = (name, label, options, value, pick) => el("div", { class: "seg seg-auto", role: "radiogroup", "aria-label": label }, options.map(([key, text]) => {
    const input = el("input", { type: "radio", name, value: key }); input.checked = key === value;
    input.addEventListener("change", () => { pick(key); dlg.querySelector(".share-x")?.remove(); actions.hidden = false; redraw(); });
    return el("label", {}, input, el("span", {}, text));
  }));
  await redraw();
  const canFiles = !!(file && navigator.canShare && navigator.canShare({ files: [file] }));
  const sheet = canFiles ? btn(t(phone ? "share_native" : "share_other"), phone ? "primary" : "ghost", native) : null;
  const actions = el("div", { class: "share-actions" },
    phone ? sheet : null,
    phone && canFiles ? null : btn(t("share_x"), "primary", toX), // the phone's sheet has X in it, and passes the picture along
    btn(t("share_download"), "ghost", download),
    btn(t("share_copy"), "ghost", async () => { msg.textContent = (await copy()) ? t("share_copied") : d.url; }),
    phone ? null : sheet,
    btn(t("share_close"), "ghost", () => dlg.close()));
  const dlg = el("dialog", { class: "share-dlg", "aria-labelledby": "shareTitle" });
  dlg.addEventListener("close", () => { turn++; URL.revokeObjectURL(url); dlg.remove(); });
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  dlg.append(el("div", { class: "share-card" },
    el("h2", { id: "shareTitle" }, t("share_title")),
    el("div", { class: "share-picks" },
      choice("shareFormat", t("share_size"), Object.keys(FORMATS).map((f) => [f, t("share_f_" + f)]), format, (v) => { format = v; }),
      choice("shareTheme", t("share_look"), [["light", t("share_light")], ["dark", t("share_dark")]], dark ? "dark" : "light", (v) => { dark = v === "dark"; })),
    img,
    msg,
    actions));
  if (link) msg.textContent = t("share_auto", new Date(index.made).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit", hour12: false }));
  document.body.append(dlg);
  dlg.showModal();
}

/** A "Share" button; getData is called on click so it always shares what's on screen. */
export function shareButton(getData) {
  const b = el("button", { type: "button", class: "watch-btn share-btn" }, el("span", { "aria-hidden": "true" }, "↗"), " ", t("share_btn"));
  b.addEventListener("click", async () => { b.disabled = true; try { await openShare(getData()); } finally { b.disabled = false; } });
  return b;
}
