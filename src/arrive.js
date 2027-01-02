/**
 * Runs in the head, before the page is drawn. When the visitor comes from another page of the site, the first picture of
 * this page waits for its scripts, so the change of page fades between two finished pages: right language, menu in place.
 * The old page stays on screen meanwhile. Someone arriving from outside doesn't wait: they get the first paint as fast as before.
 */
(function () {
  var me = document.currentScript, from = document.referrer.indexOf(location.origin + "/") === 0;
  if (!from || !window.CSSViewTransitionRule || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  var url = new URL(me.src);
  [me.dataset.app, "account.js", "helpbot.js"].forEach(function (f) {
    document.write('<script type="module" blocking="render" src="' + new URL(f + url.search, url).href.replace(/"/g, "%22") + '"><\/script>');
  });
})();
