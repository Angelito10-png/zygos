/** Learn: the way in to the guide, the library, the articles and the news. */
import { t } from "./i18n.js?v=7aaf07f";
import "./i18n-compare.js?v=7aaf07f";
import "./i18n-scores.js?v=7aaf07f";
import { $, initChrome } from "./ui.js?v=7aaf07f";
import { typeTitle } from "./effects.js?v=7aaf07f";
import { sectionCards } from "./section-cards.js?v=7aaf07f";

function render() {
  document.title = t("ln_title");
  $("learnCards").replaceChildren(...sectionCards(["ranking", "compare", "invest", "library", "articles", "news"], "h2"));
}

initChrome(render);
render();
typeTitle();
