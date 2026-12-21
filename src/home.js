/** Home page: language and theme toggles, and the live snapshot of the Bitcoin score. */
import { t, getLang } from "./i18n.js?v=__V__";
import "./i18n-site.js?v=__V__";
import { initChrome, el, locale } from "./ui.js?v=__V__";
import { score } from "./engine.js?v=__V__";
import { topCoins } from "./api.js?v=__V__";

const SECTIONS = [["crypto", "crypto.html"], ["markets", "markets.html"], ["portfolio", "portfolio.html"], ["invest", "invest.html"], ["library", "library.html"], ["articles", "articles.html"], ["news", "news.html"]];

function render() {
  document.title = t("h_title");
  // the live Bitcoin score is filled below if the market data arrives
}

async function snapshot() {
  try {
    const coins = await topCoins();
    const btc = coins.find((c) => c.symbol === "btc");
    if (!btc) return;
    const sc = score(btc, "aggressive");
    const box = document.getElementById("btcScore");
    if (box) box.textContent = sc.total.toFixed(1);
  } catch { /* optional */ }
}

initChrome(render);
render();
snapshot();
