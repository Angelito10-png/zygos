/** The small page behind a shared score: tags for the link preview, and the way to the score. Pure function, tested in tests/share.test.js. */
import { cardPath, target } from "../src/share-cards.js?v=__V__";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** card: { key, lang, title, text, image, w, h }; image is a path from the site's root. Without a key it is the page for scores that have no ready picture. */
export function cardPage({ key, lang = "en", title, text, image, w, h }, site, version) {
  const url = key ? `${site}/${cardPath(key, lang)}` : `${site}/`, to = key ? target("/" + cardPath(key, lang)) : "/";
  const tags = [["og:type", "website"], ["og:site_name", "Zygos"], ["og:title", title], ["og:description", text], ["og:url", url], ["og:image", `${site}/${image}`], ["og:image:width", w], ["og:image:height", h], ["og:image:alt", title]]
    .map(([k, v]) => `<meta property="${k}" content="${esc(v)}">`);
  tags.push(...[["twitter:card", "summary_large_image"], ["twitter:title", title], ["twitter:description", text], ["twitter:image", `${site}/${image}`], ["twitter:image:alt", title]].map(([k, v]) => `<meta name="${k}" content="${esc(v)}">`));
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="robots" content="noindex">
<meta name="description" content="${esc(text)}">
${tags.join("\n")}
<script type="module" src="/src/go.js?v=${version}"></script>
</head>
<body><p><a href="${esc(to)}">${esc(title)}</a></p></body>
</html>
`;
}
