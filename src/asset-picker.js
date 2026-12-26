/** A search field that suggests coins, US stocks and funds and hands back the one chosen. */
import { t } from "./i18n.js?v=cef3f49";
import { el } from "./ui.js?v=cef3f49";
import { findAssets, coinItems } from "./search.js?v=cef3f49";
import { topCoins, searchCoins } from "./api.js?v=cef3f49";

let coins = [], asked = null;
/** One coin list for every field on the page, fetched when someone starts to search. */
const askCoins = () => (asked ||= topCoins().then((rows) => { coins = coinItems(rows); }).catch(() => { asked = null; }));

/**
 * input, list and msg are elements already on the page; onPick gets { type, id, sym, name }.
 * allow(x) says whether a match can be chosen now, and refused(x) is the message for one that can't.
 */
export function assetPicker({ input, list, msg, onPick, allow = () => true, refused = () => "" }) {
  const find = (text, max = 7) => findAssets(text, coins, 60).filter(allow).slice(0, max);
  let hits = [], active = -1;
  const draw = () => {
    list.hidden = !hits.length;
    list.replaceChildren(...hits.map((x, i) => {
      const li = el("li", { role: "option", id: `${list.id}-${i}`, "aria-selected": String(i === active) }, el("b", {}, x.name), el("span", { class: "num" }, x.sym), el("span", { class: "find-t" }, t("h_t_" + x.type)));
      li.addEventListener("pointerdown", (e) => e.preventDefault()); // keep the focus in the field
      li.addEventListener("click", () => pick(x));
      return li;
    }));
    input.setAttribute("aria-expanded", String(hits.length > 0));
    if (active >= 0) { input.setAttribute("aria-activedescendant", `${list.id}-${active}`); list.children[active].scrollIntoView({ block: "nearest" }); } else input.removeAttribute("aria-activedescendant");
  };
  const close = () => { hits = []; active = -1; draw(); };
  const suggest = () => { hits = find(input.value); active = -1; draw(); const best = findAssets(input.value, coins, 1)[0]; msg.textContent = best && !allow(best) ? refused(best) : hits.length ? t("h_findCount", hits.length) : ""; };
  const pick = (x) => { close(); msg.textContent = ""; onPick(x); };

  async function submit() {
    if (hits[active]) return pick(hits[active]);
    const text = input.value.trim();
    if (!text) { msg.textContent = t("h_findEmpty"); return; }
    msg.textContent = t("h_findBusy");
    await askCoins();
    const best = findAssets(text, coins, 1)[0];
    if (best && !allow(best)) { msg.textContent = refused(best); return; }
    let hit = best;
    if (!hit) { try { const [c] = await searchCoins(text); if (c) hit = { type: "coin", id: c.id, name: c.name, sym: c.symbol }; } catch { /* reported as not found */ } }
    if (hit) return pick(hit);
    close();
    msg.textContent = t("h_findNone", text);
  }

  input.addEventListener("focus", () => { input.select(); askCoins().then(() => { if (document.activeElement === input && hits.length) suggest(); }); });
  input.addEventListener("input", suggest);
  input.addEventListener("blur", close);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
    if (e.key === "Enter") { e.preventDefault(); submit(); }
    if ((e.key !== "ArrowDown" && e.key !== "ArrowUp") || !hits.length) return;
    e.preventDefault();
    active = e.key === "ArrowDown" ? (active + 1) % hits.length : (active <= 0 ? hits.length : active) - 1;
    draw();
  });
}
