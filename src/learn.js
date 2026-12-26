/** Learn: the way in to the guide, the library, the articles and the news. */
import { t } from "./i18n.js?v=__V__";
import "./i18n-compare.js?v=__V__";
import "./i18n-scores.js?v=__V__";
import { $, initChrome } from "./ui.js?v=__V__";
import { typeTitle } from "./effects.js?v=__V__";
import { sectionCards } from "./section-cards.js?v=__V__";

function render() {
  document.title = t("ln_title");
  $("learnCards").replaceChildren(...sectionCards(["ranking", "compare", "invest", "library", "articles", "news"], "h2"));
}

initChrome(render);
render();
typeTitle();
