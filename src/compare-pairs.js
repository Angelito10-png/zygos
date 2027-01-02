/**
 * The comparisons that get their own page (compare/<slug>.html, built by scripts/build-compare.mjs), and one plain
 * sentence on what each of those coins is. Facts here change slowly; live figures come from the data sources.
 * Coins only: stock and fund prices need the visitor's own key, so a ready-made page would open without them.
 */

/** By CoinGecko id. name: how people search for it, slug: its part of the address. */
export const ASSETS = {
  bitcoin: { name: "Bitcoin", slug: "bitcoin", en: "Digital money that no company or state runs. There will never be more than 21 million coins.", el: "Ψηφιακό χρήμα που δεν το ελέγχει εταιρεία ή κράτος. Δεν θα υπάρξουν ποτέ πάνω από 21 εκατομμύρια νομίσματα." },
  ethereum: { name: "Ethereum", slug: "ethereum", en: "A network where apps run without a central owner. Its coin pays the network's fees, and its supply has no fixed limit.", el: "Δίκτυο όπου τρέχουν εφαρμογές χωρίς κεντρικό ιδιοκτήτη. Με το νόμισμά του πληρώνονται οι χρεώσεις του δικτύου και η ποσότητά του δεν έχει σταθερό όριο." },
  solana: { name: "Solana", slug: "solana", en: "A network for apps built for speed and very low fees. New coins are still issued every year.", el: "Δίκτυο εφαρμογών φτιαγμένο για ταχύτητα και πολύ χαμηλές χρεώσεις. Κάθε χρόνο εκδίδονται ακόμη νέα νομίσματα." },
  ripple: { name: "XRP", slug: "xrp", en: "A coin made for quick, cheap transfers between countries. All 100 billion were created at the start, and the company Ripple holds a large part.", el: "Νόμισμα για γρήγορες και φθηνές μεταφορές μεταξύ χωρών. Και τα 100 δισεκατομμύρια δημιουργήθηκαν στην αρχή, και μεγάλο μέρος το κρατά η εταιρεία Ripple." },
  cardano: { name: "Cardano", slug: "cardano", en: "A network for apps developed step by step from academic research, with a cap of 45 billion coins.", el: "Δίκτυο εφαρμογών που αναπτύσσεται σταδιακά πάνω σε ακαδημαϊκή έρευνα, με όριο τα 45 δισεκατομμύρια νομίσματα." },
  litecoin: { name: "Litecoin", slug: "litecoin", en: "An early variation of Bitcoin with faster blocks and a cap of 84 million coins.", el: "Παλιά παραλλαγή του Bitcoin με πιο γρήγορα μπλοκ και όριο τα 84 εκατομμύρια νομίσματα." },
  dogecoin: { name: "Dogecoin", slug: "dogecoin", en: "It started as a joke in 2013 and lives on its community. About 5 billion new coins are added every year.", el: "Ξεκίνησε ως αστείο το 2013 και στηρίζεται στην κοινότητά του. Κάθε χρόνο προστίθενται περίπου 5 δισεκατομμύρια νέα νομίσματα." },
  "shiba-inu": { name: "Shiba Inu", slug: "shiba-inu", en: "A meme token on Ethereum. Its price depends mostly on the attention it gets.", el: "Token τύπου meme πάνω στο Ethereum. Η τιμή του εξαρτάται κυρίως από την προσοχή που τραβά." },
};

export const PAIRS = [
  ["bitcoin", "ethereum"], ["ethereum", "solana"], ["bitcoin", "solana"], ["bitcoin", "ripple"], ["ethereum", "ripple"], ["solana", "ripple"],
  ["bitcoin", "litecoin"], ["bitcoin", "dogecoin"], ["ethereum", "cardano"], ["solana", "cardano"], ["ripple", "cardano"], ["dogecoin", "shiba-inu"],
];

export const assetName = (id) => (ASSETS[id] ? ASSETS[id].name : null);
export const aboutAsset = (id, lang) => { const a = ASSETS[id]; return a ? a[lang] || a.en : null; };
export const pairSlug = ([a, b]) => `${ASSETS[a].slug}-vs-${ASSETS[b].slug}`;
/** Address of a pair's own page, from the site's root. English pages sit in compare/, Greek ones in compare/el/. */
export const pairPath = (pair, lang) => `compare/${lang === "el" ? "el/" : ""}${pairSlug(pair)}.html`;
