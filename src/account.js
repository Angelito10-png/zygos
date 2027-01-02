/**
 * Accounts: log in / sign up with Supabase (email + password), and keep the visitor's
 * saved data (portfolio, watchlists, profile, plan, language, theme) in one row per user.
 *
 * Everything keeps working from localStorage; an account only mirrors those keys.
 * Every sync reads the account first and merges three versions: this browser, the account, and what
 * this browser held at its last sync ("al-base"). That way a change that never reached the account
 * (page closed too soon, no network) and a change made on another device both survive.
 * Without SUPABASE_URL / SUPABASE_ANON_KEY (see config.js) the button explains that data
 * stays in the browser.
 */
import { t, getLang } from "./i18n.js?v=7aaf07f";
import "./i18n-site.js?v=7aaf07f";
import { SUPABASE_URL, SUPABASE_ANON_KEY, accountsEnabled, BRAND, MARK_SVG } from "./config.js?v=7aaf07f";

export const SYNC_KEYS = ["pf-holdings", "cs-watchlist", "ms-watchlist", "cs-profile", "dca-plan", "cs-lang", "cs-theme"];
const SDK = "./vendor/supabase-2.119.0.js"; // our own copy: this code handles log in, so it must not depend on an outside server
const TABLE = "user_data";

/* ---------------------------------------------------------------- pure helpers (unit-tested) */

/** The synced keys present in a storage-like object ({ getItem }). */
export function snapshot(storage) {
  const out = {};
  for (const k of SYNC_KEYS) {
    let v = null;
    try { v = storage.getItem(k); } catch { /* blocked */ }
    if (typeof v === "string") out[k] = v;
  }
  return out;
}

const LIST_KEYS = ["pf-holdings", "cs-watchlist", "ms-watchlist"]; // merged entry by entry; the other keys are one value
const entryId = (x) => (typeof x === "string" ? x : x && typeof x.id === "string" ? (x.kind ? x.kind + ":" : "") + x.id : null);

/** A saved list as Map(entry id → entry), or null when the text isn't such a list. */
function entries(k, text) {
  if (!LIST_KEYS.includes(k)) return null;
  try {
    const v = JSON.parse(text);
    return Array.isArray(v) && v.every((x) => entryId(x) !== null) ? new Map(v.map((x) => [entryId(x), x])) : null;
  } catch { return null; }
}

/** One value from three versions. A missing value never counts as a deletion: emptying a list saves "[]". */
function mergeValue(k, mine, theirs, base) {
  if (theirs === undefined || mine === theirs) return mine;
  if (mine === undefined || mine === base) return theirs;
  if (theirs === base) return mine;
  const L = entries(k, mine), R = entries(k, theirs);
  if (!L || !R) return base === undefined ? theirs : mine;
  const B = entries(k, base) || new Map(), out = [];
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  for (const [id, x] of L) {
    if (R.has(id)) out.push(!B.has(id) || same(x, B.get(id)) ? R.get(id) : x);
    else if (!B.has(id)) out.push(x); // added here; otherwise it was removed on another device
  }
  for (const [id, x] of R) if (!L.has(id) && !B.has(id)) out.push(x); // added on another device
  return JSON.stringify(out);
}

/** Merge this browser's keys with the account's. base = what this browser held at its last sync with this account. */
export function mergeSync(local, remote, base) {
  const r = remote && typeof remote === "object" ? remote : {}, b = base || {}, out = {};
  for (const k of SYNC_KEYS) {
    const v = mergeValue(k, local[k], typeof r[k] === "string" ? r[k] : undefined, b[k]);
    if (v !== undefined) out[k] = v;
  }
  return out;
}

/** This browser last synced with someone else's account: keep only what was added since, so their data stays out of this one. */
export function withoutOther(local, base) {
  const out = {};
  for (const [k, v] of Object.entries(local)) {
    const L = entries(k, v);
    if (L) {
      const B = entries(k, base[k]) || new Map(), left = [...L].filter(([id]) => !B.has(id)).map(([, x]) => x);
      if (left.length) out[k] = JSON.stringify(left);
    } else if (v !== base[k] || k === "cs-lang" || k === "cs-theme") out[k] = v;
  }
  return out;
}

/** The keys whose difference a visitor would see. Fresh prices inside the coin watchlist don't count. */
export function visibleChanges(a, b) {
  return SYNC_KEYS.filter((k) => {
    if (a[k] === b[k]) return false;
    const x = k === "cs-watchlist" && entries(k, a[k]), y = x && entries(k, b[k]);
    return !(x && y && x.size === y.size && [...x.keys()].every((id) => y.has(id)));
  });
}

export const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(e || "").trim());
export const validPassword = (p) => typeof p === "string" && p.length >= 8;

/**
 * An email link that didn't work comes back as "#error=access_denied&error_code=otp_expired&…".
 * → our message key, or null when the address carries no such error.
 */
export function linkErrorKey(hash) {
  const p = new URLSearchParams(String(hash || "").replace(/^#/, ""));
  const code = p.get("error_code");
  if (!code || !p.get("error")) return null;
  return code === "otp_expired" ? "ac_err_link" : "ac_err_linkOther";
}

/** Whether the last confirmation link this browser asked for (ms, or nothing) has surely expired: links work for an hour. */
export const linkIsOld = (sentAt, now = Date.now()) => !(Number(sentAt) > 0 && now - Number(sentAt) < 3600e3);

/** Supabase auth error → our message key. */
export function errorKey(err) {
  const m = String((err && (err.code || err.message)) || "").toLowerCase();
  // one code covers two limits: a minute between emails to one person, and a few emails an hour for the whole site
  if (/over_email_send_rate_limit|email rate limit/.test(m) && !/after \d+ second/i.test(String(err.message || ""))) return "ac_err_mailRate";
  if (/invalid_credentials|invalid login/.test(m)) return "ac_err_creds";
  if (/user_already_exists|already registered|already exists/.test(m)) return "ac_err_exists";
  if (/email_not_confirmed|not confirmed/.test(m)) return "ac_err_confirm";
  if (/rate|too many|over_email_send_rate_limit/.test(m)) return "ac_err_rate";
  if (/fetch|network|failed to/.test(m)) return "ac_err_net";
  if (/weak_password|password/.test(m)) return "ac_err_pw";
  return null;
}

/* ---------------------------------------------------------------- client */

let client = null, user = null, lastSync = null, syncState = "idle", syncErr = "", pushTimer = null, running = null, recovering = false;
const errText = (e) => String((e && (e.message || e.code)) || e || "").slice(0, 160);

export async function getClient() {
  if (client) return client;
  const { createClient } = await import(SDK);
  client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  return client;
}

/** The signed-in user, or null. */
export const signedInUser = () => user;

function local() { try { return localStorage; } catch { return { getItem: () => null, setItem() {} }; } }

const BASE_KEY = "al-base"; // { uid, data }: what this browser held when it last synced, and with which account
function readBase() {
  try { const v = JSON.parse(local().getItem(BASE_KEY)); return v && v.uid && v.data && typeof v.data === "object" ? v : null; } catch { return null; }
}
const writeBase = (uid, data) => rawSet(BASE_KEY, JSON.stringify({ uid, data }));

/**
 * One round: read the account, merge, save what it lacks.
 * apply: also bring the account's news into this browser (the page must then reload if the result is true).
 * Without it the open page keeps what it shows, and the news waits for the next page.
 */
async function syncOnce(apply) {
  const uid = user.id, sb = await getClient();
  const { data: row, error } = await sb.from(TABLE).select("data").eq("user_id", uid).maybeSingle();
  if (error) throw error;
  if (!user || user.id !== uid) return false;
  const remote = (row && row.data) || {}, saved = readBase(), other = !!saved && saved.uid !== uid;
  const held = snapshot(local()), base = saved && !other ? saved.data : null;
  // synced before and the row is gone: "Delete my saved data" was used. Don't put it back until something changes.
  if (!row && base && !visibleChanges(held, base).length) { syncState = "idle"; lastSync = null; return false; }
  const data = mergeSync(other ? withoutOther(held, saved.data) : held, remote, base);
  const write = apply || other;
  if (write) for (const k of SYNC_KEYS) if (data[k] !== held[k]) rawSet(k, data[k]);
  if (!row || SYNC_KEYS.some((k) => data[k] !== remote[k])) {
    const { error: e } = await sb.from(TABLE).upsert({ user_id: uid, data, updated_at: new Date().toISOString() });
    if (e) throw e;
  }
  writeBase(uid, write ? data : held);
  lastSync = Date.now(); syncState = "ok"; syncErr = "";
  return write && visibleChanges(held, data).length > 0;
}

/** Rounds run one after the other. Never rejects: a failure is shown in the panel and tried again later. */
function sync(apply = false) {
  clearTimeout(pushTimer); pushTimer = null;
  const next = (running || Promise.resolve()).then(async () => {
    if (!user) return false;
    syncState = "saving"; renderPanel();
    try { return await syncOnce(apply); } catch (e) { syncState = "error"; syncErr = errText(e); return false; } finally { renderPanel(); }
  });
  running = next;
  return next;
}

/** A synced key was written: save it shortly after the last of a burst of changes. */
function changed() {
  if (!user) return; // not known yet: the first sync of the page picks it up
  clearTimeout(pushTimer); pushTimer = setTimeout(() => sync(), 800);
}

/** Leaving or hiding the page: don't wait for the timer. What doesn't make it is saved on the next visit. */
function watchPage() {
  document.addEventListener("visibilitychange", () => { if (user && (pushTimer || (!document.hidden && syncState === "error"))) sync(); });
  addEventListener("pagehide", () => { if (user && pushTimer) sync(); });
  addEventListener("online", () => { if (user && syncState === "error") sync(); });
}

const RELOAD_KEY = "al-reloaded";
/** First sync of a page. The page read its data before the account's arrived, so news means one reload. */
async function firstSync(loggedInNow) {
  let last = 0;
  try { last = Number(sessionStorage.getItem(RELOAD_KEY)) || 0; } catch { /* blocked */ }
  const again = Date.now() - last < 15000; // never reload in a circle
  if (await sync(loggedInNow || !again)) {
    try { sessionStorage.setItem(RELOAD_KEY, String(Date.now())); } catch { /* blocked */ }
    location.reload();
  }
}

/* Mirror writes to synced keys. The apps write localStorage directly, so the hook sits on Storage. */
let rawSet = (k, v) => { try { if (v === undefined) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* blocked */ } };
function hookStorage() {
  const S = window.Storage && window.Storage.prototype;
  if (!S || S.__alHooked) return;
  const set = S.setItem, del = S.removeItem;
  rawSet = (k, v) => { try { if (v === undefined) del.call(localStorage, k); else set.call(localStorage, k, v); } catch { /* blocked */ } };
  S.setItem = function (k, v) { set.call(this, k, v); if (this === window.localStorage && SYNC_KEYS.includes(k)) changed(); };
  S.removeItem = function (k) { del.call(this, k); if (this === window.localStorage && SYNC_KEYS.includes(k)) changed(); };
  S.__alHooked = true;
}

/* ---------------------------------------------------------------- UI */

const h = (tag, attrs, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) { if (v == null || v === false) continue; if (k === "class") n.className = v; else n.setAttribute(k, v === true ? "" : v); }
  for (const kid of kids.flat()) if (kid != null && kid !== false) n.append(kid.nodeType ? kid : String(kid));
  return n;
};

let siteRoot = "", btn = null, dlg = null, view = "login", msg = null;

function renderButton() {
  if (!btn) return;
  btn.textContent = user ? (user.email || t("ac_account")).split("@")[0] : t("ac_login");
  btn.title = user ? t("ac_signedInAs", user.email) : t("ac_login");
  btn.classList.toggle("in", !!user);
}

function field(id, label, type, extra) {
  return h("div", { class: "ac-field" }, h("label", { class: "l", for: id }, label), h("input", { id, type, class: "ac-input", required: true, ...extra }));
}

function renderPanel() {
  renderButton();
  if (!dlg || !dlg.open) return;
  const card = dlg.querySelector(".ac-card");
  const head = (title) => h("div", { class: "quiz-head" }, h("h2", { id: "acTitle" }, title), closeX());
  const note = msg ? h("p", { class: "ac-msg " + (msg.err ? "err" : "ok"), role: msg.err ? "alert" : "status" }, t(msg.key, ...msg.args)) : null;
  let body;
  if (!accountsEnabled()) {
    body = [head(t("ac_account")), h("div", { class: "ac-body" }, h("p", {}, t("ac_off")), h("p", { class: "muted" }, t("ac_offLocal")))];
  } else if (recovering) {
    const f = h("form", { class: "ac-body", novalidate: true },
      field("acPw", t("ac_password2"), "password", { autocomplete: "new-password", minlength: 8 }), h("p", { class: "muted ac-hint" }, t("ac_pwHint")), note,
      h("button", { class: "primary", type: "submit" }, t("ac_savePw")));
    f.addEventListener("submit", (e) => { e.preventDefault(); savePassword(f.querySelector("#acPw").value); });
    body = [head(t("ac_newPw")), f];
  } else if (user) {
    const out = h("button", { type: "button", class: "ghost" }, t("ac_logout"));
    out.addEventListener("click", logout);
    const wipe = h("button", { type: "button", class: "linkbtn ac-wipe" }, t("ac_wipe"));
    wipe.addEventListener("click", wipeData);
    const st = syncState === "saving" ? t("ac_syncing") : syncState === "error" ? t("ac_syncErr") : lastSync ? t("ac_synced", new Date(lastSync).toLocaleTimeString(getLang() === "el" ? "el-GR" : "en-US", { hour: "2-digit", minute: "2-digit" })) : "";
    body = [head(t("ac_account")), h("div", { class: "ac-body" },
      h("p", {}, h("b", {}, t("ac_signedInAs", user.email))),
      st ? h("p", { class: "muted ac-sync" + (syncState === "error" ? " err" : "") }, st) : null,
      syncState === "error" && syncErr ? h("p", { class: "muted ac-hint" }, syncErr) : null,
      h("p", { class: "muted" }, t("ac_whatSaved")), note,
      h("div", { class: "ac-row" }, out, wipe))];
  } else if (view === "reset") {
    const f = h("form", { class: "ac-body", novalidate: true }, field("acEmail", t("ac_email"), "email", { autocomplete: "email" }), note,
      h("button", { class: "primary", type: "submit" }, t("ac_sendReset")), switchLink("", t("ac_back"), "login"));
    f.addEventListener("submit", (e) => { e.preventDefault(); sendReset(f.querySelector("#acEmail").value); });
    body = [head(t("ac_forgot")), f];
  } else if (view === "resend") {
    const f = h("form", { class: "ac-body", novalidate: true }, note, field("acEmail", t("ac_email"), "email", { autocomplete: "email" }),
      h("p", { class: "muted ac-hint" }, t("ac_resendHint")),
      h("button", { class: "primary", type: "submit" }, t("ac_resend")), switchLink("", t("ac_back"), "login"), switchLink("", t("ac_forgot"), "reset"));
    f.addEventListener("submit", (e) => { e.preventDefault(); resendConfirm(f.querySelector("#acEmail").value); });
    body = [head(t("ac_titleResend")), f];
  } else {
    const up = view === "signup";
    const f = h("form", { class: "ac-body", novalidate: true },
      h("p", { class: "muted" }, t("ac_why")),
      field("acEmail", t("ac_email"), "email", { autocomplete: "email" }),
      field("acPw", t("ac_password"), "password", { autocomplete: up ? "new-password" : "current-password", minlength: 8 }),
      up ? h("p", { class: "muted ac-hint" }, t("ac_pwHint"), " ", h("a", { href: privacyHref() }, t("ac_privacy"))) : null, note,
      h("button", { class: "primary", type: "submit" }, up ? t("ac_signup") : t("ac_login")),
      up ? switchLink(t("ac_haveYes"), t("ac_login"), "login") : switchLink(t("ac_haveNo"), t("ac_signup"), "signup"),
      up ? null : switchLink("", t("ac_forgot"), "reset"),
      up ? null : switchLink(t("ac_noMail"), t("ac_resend"), "resend"));
    f.addEventListener("submit", (e) => { e.preventDefault(); submit(up, f.querySelector("#acEmail").value, f.querySelector("#acPw").value); });
    body = [head(up ? t("ac_titleUp") : t("ac_titleIn")), f];
  }
  // keep what the visitor typed when the form is redrawn (an error message, a language switch)
  const typed = {};
  card.querySelectorAll("input[id]").forEach((i) => { typed[i.id] = i.value; });
  card.replaceChildren(...body);
  card.querySelectorAll("input[id]").forEach((i) => { if (typed[i.id]) i.value = typed[i.id]; });
  const first = card.querySelector("input");
  if (first && !card.contains(document.activeElement)) first.focus();
}

const privacyHref = () => siteRoot + "privacy.html" + (getLang() !== "en" ? "?lang=" + getLang() : "");

function closeX() {
  const b = h("button", { type: "button", class: "xbtn quiz-x", "aria-label": t("ac_close") }, "×");
  b.addEventListener("click", () => dlg.close());
  return b;
}
function switchLink(lead, label, to) {
  const b = h("button", { type: "button", class: "linkbtn" }, label);
  b.addEventListener("click", () => { view = to; msg = null; renderPanel(); });
  return h("p", { class: "ac-switch muted" }, lead ? lead + " " : "", b);
}

const say = (key, ...args) => { msg = { err: true, key, args }; renderPanel(); };
const done = (key, ...args) => { msg = { err: false, key, args }; };
const fail = (e) => { const k = errorKey(e); if (k) say(k); else say("ac_err_other", (e && e.message) || "?"); };
const busy = (on) => dlg && dlg.querySelectorAll("button, input").forEach((x) => { x.disabled = on; });

async function submit(up, email, pw) {
  email = String(email || "").trim();
  if (!validEmail(email)) return say("ac_err_email");
  if (!validPassword(pw)) return say("ac_err_pw");
  busy(true);
  try {
    const sb = await getClient();
    const redirect = location.origin + location.pathname;
    const res = up ? await sb.auth.signUp({ email, password: pw, options: { emailRedirectTo: redirect } }) : await sb.auth.signInWithPassword({ email, password: pw });
    if (res.error) throw res.error;
    // Supabase answers a sign-up for an existing email with a user that has no identities
    if (up && res.data.user && Array.isArray(res.data.user.identities) && res.data.user.identities.length === 0) return say("ac_err_exists");
    if (up && !res.data.session) { linkSent(); done("ac_checkMail", email); view = "login"; renderPanel(); return; }
    msg = null; // onAuthStateChange takes it from here
  } catch (e) {
    if (errorKey(e) !== "ac_err_confirm") return fail(e);
    // the password was right and only the confirmation is missing: if the link has expired, send a new one unasked
    view = "resend";
    let old = true;
    try { old = linkIsOld(localStorage.getItem(LINK_KEY)); } catch { /* blocked */ }
    if (!old) return fail(e);
    renderPanel(); // the form with the email in it; the button repeats this if sending fails
    await resendConfirm(email, "ac_autoResent");
  } finally { busy(false); }
}

const LINK_KEY = "al-link-at"; // when this browser last asked for a confirmation link
const linkSent = () => { try { localStorage.setItem(LINK_KEY, String(Date.now())); } catch { /* blocked */ } };

async function resendConfirm(email, key = "ac_resent") {
  email = String(email || "").trim();
  if (!validEmail(email)) return say("ac_err_email");
  busy(true);
  try {
    const sb = await getClient();
    const { error } = await sb.auth.resend({ type: "signup", email, options: { emailRedirectTo: location.origin + location.pathname } });
    if (error) throw error;
    linkSent(); done(key, email); renderPanel();
  } catch (e) { fail(e); } finally { busy(false); }
}

async function sendReset(email) {
  email = String(email || "").trim();
  if (!validEmail(email)) return say("ac_err_email");
  busy(true);
  try {
    const sb = await getClient();
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
    if (error) throw error;
    done("ac_resetSent", email); renderPanel();
  } catch (e) { fail(e); } finally { busy(false); }
}

async function savePassword(pw) {
  if (!validPassword(pw)) return say("ac_err_pw");
  busy(true);
  try {
    const sb = await getClient();
    const { error } = await sb.auth.updateUser({ password: pw });
    if (error) throw error;
    recovering = false; done("ac_pwSaved"); renderPanel();
  } catch (e) { fail(e); } finally { busy(false); }
}

async function logout() {
  busy(true);
  try {
    const sb = await getClient();
    // the last change first, but a slow network mustn't hold up the log out
    if (pushTimer || running) await Promise.race([pushTimer ? sync() : running, new Promise((ok) => setTimeout(ok, 4000))]);
    // "local": only this browser. The default would log the person out of their other devices too.
    const { error } = await sb.auth.signOut({ scope: "local" });
    if (error) throw error;
    msg = null; view = "login";
  } catch (e) { fail(e); } finally { busy(false); renderPanel(); }
}

async function wipeData() {
  if (!user) return;
  busy(true);
  try {
    const sb = await getClient();
    const { error } = await sb.from(TABLE).delete().eq("user_id", user.id);
    if (error) throw error;
    writeBase(user.id, snapshot(local())); // so that the next page doesn't save it all again
    lastSync = null; syncState = "idle"; done("ac_wiped");
  } catch (e) { fail(e); } finally { busy(false); renderPanel(); }
}

/** Open the account dialog (also used by the home page's "Create an account" button). */
export function openAccount(which = "login") {
  if (!dlg) return;
  if (!user) view = which;
  msg = null;
  dlg.showModal();
  renderPanel();
  // a save that failed earlier (offline, database not ready yet) is retried when the panel opens
  if (user && syncState === "error") sync();
}

/** Add the brand and the account button around the section links, and restore a saved session. */
export function mountAccount() {
  const nav = document.querySelector("nav.sections");
  if (!nav || document.getElementById("acctBtn")) return;
  const bar = h("div", { class: "topbar" });
  nav.replaceWith(bar);
  btn = h("button", { type: "button", id: "acctBtn", class: "acct-btn", "aria-haspopup": "dialog" });
  const root = siteRoot = nav.dataset.root || "";
  const brand = h("a", { class: "brand", "data-nav": root + "./", ...(document.querySelector(".home") ? { "aria-current": "page" } : {}) }, h("span", { class: "brand-name" }, BRAND));
  brand.insertAdjacentHTML("afterbegin", MARK_SVG);
  // the logo is the way home; like the section links, it carries the language
  const brandHref = () => { brand.href = brand.dataset.nav + (getLang() !== "en" ? "?lang=" + getLang() : ""); };
  brandHref();
  // the line under the open section; it slides when the page changes
  const here = h("i", { class: "nav-here", "aria-hidden": "true" }), markHere = () => nav.querySelector("[aria-current]")?.append(here);
  markHere();
  const prefs = document.getElementById("prefs");
  bar.append(brand, nav, ...(prefs ? [prefs] : []), btn);
  if (prefs) {
    document.addEventListener("click", (e) => { if (prefs.open && !prefs.contains(e.target)) prefs.open = false; });
    prefs.addEventListener("keydown", (e) => { if (e.key === "Escape" && prefs.open) { prefs.open = false; prefs.querySelector("summary").focus(); } });
  }
  dlg = h("dialog", { class: "quiz ac-dlg", "aria-labelledby": "acTitle" }, h("div", { class: "quiz-card ac-card" }));
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  document.body.append(dlg);
  btn.addEventListener("click", () => openAccount("login"));
  document.querySelectorAll("[data-account]").forEach((b) => b.addEventListener("click", () => openAccount(b.dataset.account || "signup")));
  // the language toggle re-renders labels
  document.querySelectorAll("[data-lang]").forEach((b) => b.addEventListener("click", () => setTimeout(() => { brandHref(); markHere(); renderPanel(); })));
  renderButton();
  if (!accountsEnabled()) return;
  hookStorage();
  watchPage();
  // back from an email link that no longer works: say so and offer a new one
  const badLink = linkErrorKey(location.hash);
  if (badLink) {
    history.replaceState(history.state, "", location.pathname + location.search);
    view = "resend"; dlg.showModal(); say(badLink);
  }
  getClient().then((sb) => {
    sb.auth.onAuthStateChange((event, session) => {
      const was = user;
      user = session ? session.user : null;
      if (user && badLink && msg && msg.key === badLink) msg = null; // already signed in: the old link doesn't matter
      if (event === "PASSWORD_RECOVERY") { recovering = true; if (!dlg.open) dlg.showModal(); }
      renderPanel();
      window.dispatchEvent(new CustomEvent("al-auth", { detail: { user } }));
      if (user && (!was || was.id !== user.id)) {
        // defer: Supabase asks not to await other calls inside this callback
        setTimeout(() => firstSync(event === "SIGNED_IN"), 0);
        if (dlg.open && !recovering && event === "SIGNED_IN") setTimeout(() => dlg.close(), 600);
      }
    });
  }).catch(() => { /* SDK unreachable: the site keeps working from this browser */ });
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountAccount); else mountAccount();
}
