/** Learn: the way in to the guide, the library, the articles and the news. */
import { t } from "./i18n.js?v=cef3f49";
import "./i18n-compare.js?v=cef3f49";
import "./i18n-scores.js?v=cef3f49";
import { $, initChrome } from "./ui.js?v=cef3f49";
import { typeTitle } from "./effects.js?v=cef3f49";
import { sectionCards } from "./section-cards.js?v=cef3f49";

function render() {
  document.title = t("ln_title");
  $("learnCards").replaceChildren(...sectionCards(["ranking", "compare", "invest", "library", "articles", "news"], "h2"));
}

initChrome(render);
render();
typeTitle();
