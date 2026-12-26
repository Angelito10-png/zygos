/** Everything the crypto score needs for one coin, shared by the crypto page and the home page's live example. */
import * as E from "./engine.js?v=cef3f49";
import { coinInfo, githubActivity, defiSnapshot, tokenSecurity, ApiError } from "./api.js?v=cef3f49";
import { pickContract, securityReport } from "./security.js?v=cef3f49";
import { t } from "./i18n.js?v=cef3f49";
import { safeUrl } from "./ui.js?v=cef3f49";

/** Load one coin (market data + GitHub activity) and normalise it. GitHub failures never fail the coin.
 *  row() gives the coin's row from the market list, when the page has one by then. onStep(text) reports progress. */
export async function loadCoin(id, { row, onStep } = {}) {
  const [info, defi] = await Promise.all([coinInfo(id), defiSnapshot()]);
  if (onStep) onStep(t("loadingGithub"));
  let gh = null, ghStatus = "ok";
  try {
    gh = await githubActivity(((info.links || {}).repos_url || {}).github);
    if (!gh) ghStatus = "none";
  } catch (e) {
    ghStatus = e instanceof ApiError && e.kind === "rate_limit" ? "rate_limit" : "error";
  }
  // Contract safety (GoPlus). A failure here never fails the coin either.
  const target = pickContract(info.platforms, info.asset_platform_id);
  let sec = target.native ? { state: "native" } : target.unsupported ? { state: "unsupported", list: target.unsupported } : null;
  if (!sec) {
    if (onStep) onStep(t("sec_loading"));
    try {
      const raw = await tokenSecurity(target.chainId, target.address);
      sec = raw ? { state: "ok", target, report: securityReport(raw) } : { state: "none", target };
    } catch { sec = { state: "error", target }; }
  }
  const defiRec = defi && defi.coins ? defi.coins[info.id] || null : null;
  return {
    c: E.normalize(info, row && row(), gh, { defi: defiRec, defiLoaded: !!defi, security: sec.report || null }),
    meta: { loadedAt: new Date(), ghStatus, sec, defiUpdated: defi ? defi.updated : null, logo: safeUrl((info.image || {}).small), logoLarge: safeUrl((info.image || {}).large), cgUrl: `https://www.coingecko.com/en/coins/${encodeURIComponent(info.id)}`, ghUrl: gh ? safeUrl(gh.url) : null, llamaUrl: defiRec && defiRec.kind === "protocol" && defiRec.slug ? `https://defillama.com/protocol/${encodeURIComponent(defiRec.slug)}` : defiRec ? `https://defillama.com/chain/${encodeURIComponent(defiRec.slug || defiRec.name)}` : null },
  };
}
