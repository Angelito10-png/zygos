/** On a card's page (s/<lang>/<card>.html): take the visitor to the score. Link previews don't run scripts, so they stay and read the picture. */
import { target } from "./share-cards.js?v=cef3f49";
location.replace(target(location.pathname) || "/");
