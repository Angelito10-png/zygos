/**
 * Visitor statistics: Vercel Web Analytics (free, no cookies, nothing stored in the browser).
 * It counts page views only. The address is cut down to the page itself first, because the part
 * after "?" or "#" can hold a visitor's portfolio (portfolio.html?h=…) or a log in link.
 * The page the visitor came from is limited to its site by the Referrer-Policy header (deploy/vercel-site.json).
 * Needs Analytics → Enable once in the Vercel dashboard; until then the script is simply not found.
 */
const SCRIPT = "/_vercel/insights/script.js";

/** What is sent for a page view: the same event, with only the page in its address. */
export function pageOnly(event) {
  const u = new URL(event.url);
  return { ...event, url: u.origin + u.pathname };
}

/** Not on a developer's own computer, and not for visitors whose browser asks not to be tracked. */
export function shouldCount(host, nav) {
  return !/^(localhost|127\.0\.0\.1)$/.test(host) && nav.globalPrivacyControl !== true && nav.doNotTrack !== "1";
}

if (typeof document !== "undefined" && shouldCount(location.hostname, navigator)) {
  window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
  window.va("beforeSend", pageOnly);
  const s = document.createElement("script");
  s.src = SCRIPT;
  s.defer = true;
  document.head.append(s);
}
