/** Text of the comparison page, in English and Greek. */
import { LANGS } from "./i18n.js?v=cef3f49";
import "./i18n-markets.js?v=cef3f49";
import "./i18n-insights.js?v=cef3f49";
import "./i18n-site.js?v=cef3f49";

const list = (names, and) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} ${and} ${names[names.length - 1]}`);

const en = {
  cp_title: "Zygos · Compare", cp_eyebrow: "Two investments on the same scale", cp_h1: "Compare",
  cp_lede: "Pick two cryptocurrencies and see which one fits your investor profile more closely, and why.",
  cp_vs: (a, b) => `${a} vs ${b}`, cp_pageTitle: (a, b) => `${a} vs ${b}: side-by-side comparison · Zygos`,
  cp_desc: (a, b) => `${a} and ${b} side by side: a 1 to 10 score for your investor profile, factor by factor, with the figures and risks behind it. Free, not financial advice.`,
  cp_first: "First", cp_second: "Second", cp_pickAria: "Choose two investments and a profile",
  cp_loading: (a) => `Loading ${a}…`, cp_need: "Choose a second investment to compare.", cp_same: "These are the same investment. Choose a different one.",
  cp_fail: (a) => `${a} could not be loaded`, cp_failBody: "The free data source is busy or doesn't know this name. Wait a minute and try again.", cp_retry: "Try again",
  cp_lead: (a, ta, tb, p) => `Closer to ${/^[aeiou]/i.test(p) ? "an" : "a"} ${p.toLowerCase()} profile today: ${a}, with ${ta} against ${tb}.`,
  cp_level: (p) => `About level for ${/^[aeiou]/i.test(p) ? "an" : "a"} ${p.toLowerCase()} profile today.`,
  cp_pull: (a, names) => `${a} scores higher on ${list(names, "and")}.`,
  cp_mixed: "These are different kinds of investment, so each is scored on its own factors. Read each total as how well it fits the profile, not as a ranking of one against the other.",
  cp_ph: "Bitcoin, Solana, XRP…",
  cp_keyTitle: "Want to compare stocks and funds too?", cp_keyTxt: "Their prices need a free Alpha Vantage key. Add it once and this comparison opens for stocks and funds as well. The key stays in this browser.",
  cp_keyOn: "Stocks and funds are open with your key. You can search for them above, for example Apple or VOO.", cp_keyNeeded: (a) => `${a} is a stock or fund. Add the free key below to compare it.`,
  cp_factors: "Factor by factor", cp_factorsNote: "Heaviest for this profile first. Open a row to see why.", cp_weight: (n) => `counts ${n}%`, cp_unused: "not used in this profile", cp_noData: "no data",
  cp_profiles: "For each profile", cp_figures: "The figures", cp_size: "Size (market cap or fund assets)", cp_cost: "Yearly fund fee", cp_noFee: "none", cp_flags: "Risks to know",
  cp_circ: "Coins in circulation", cp_max: "Most there can be",
  cp_about: "What each one is", cp_popular: "Popular comparisons", cp_full: "Full analysis", cp_balance: (a, ta, b, tb) => `Balance: ${a} ${ta}, ${b} ${tb}`,
  cp_dated: (d) => `Figures from ${d}. Live figures and the scores load when the page opens.`,
  cp_foot: "Scores describe how well an investment fits a profile today. They are not financial advice and do not predict prices. Data: CoinGecko, GitHub, SEC EDGAR and fund issuers.",
  cp_open: "See them side by side", h_c_compare: "Compare", h_c_compareTxt: "Put two cryptocurrencies on the same scale and see what sets them apart. Stocks and funds too, with a free key.",
};
const el = {
  cp_title: "Zygos · Σύγκριση", cp_eyebrow: "Δύο επενδύσεις στον ίδιο ζυγό", cp_h1: "Σύγκριση",
  cp_lede: "Διάλεξε δύο κρυπτονομίσματα και δες ποιο ταιριάζει περισσότερο στο επενδυτικό σου προφίλ, και γιατί.",
  cp_vs: (a, b) => `${a} vs ${b}`, cp_pageTitle: (a, b) => `${a} vs ${b}: σύγκριση δίπλα δίπλα · Zygos`,
  cp_desc: (a, b) => `${a} και ${b} δίπλα δίπλα: βαθμός 1 έως 10 για το επενδυτικό σου προφίλ, παράγοντα προς παράγοντα, με τα νούμερα και τους κινδύνους. Δωρεάν, δεν είναι επενδυτική συμβουλή.`,
  cp_first: "Πρώτη", cp_second: "Δεύτερη", cp_pickAria: "Διάλεξε δύο επενδύσεις και προφίλ",
  cp_loading: (a) => `Φορτώνω: ${a}…`, cp_need: "Διάλεξε και δεύτερη επένδυση για να γίνει η σύγκριση.", cp_same: "Είναι η ίδια επένδυση. Διάλεξε μια διαφορετική.",
  cp_fail: (a) => `Δεν φορτώθηκε: ${a}`, cp_failBody: "Η δωρεάν πηγή δεδομένων είναι απασχολημένη ή δεν γνωρίζει αυτό το όνομα. Περίμενε ένα λεπτό και δοκίμασε ξανά.", cp_retry: "Δοκίμασε ξανά",
  cp_lead: (a, ta, tb, p) => `Πιο κοντά σε ${p.toLowerCase()} προφίλ σήμερα: ${a}, με ${ta} έναντι ${tb}.`,
  cp_level: (p) => `Σχεδόν ισορροπία για ${p.toLowerCase()} προφίλ σήμερα.`,
  cp_pull: (a, names) => `${a}: υψηλότερος βαθμός σε ${list(names, "και")}.`,
  cp_mixed: "Είναι διαφορετικά είδη επένδυσης, γι' αυτό το καθένα βαθμολογείται με τους δικούς του παράγοντες. Διάβασε κάθε βαθμό ως το πόσο ταιριάζει στο προφίλ, όχι ως κατάταξη του ενός απέναντι στο άλλο.",
  cp_ph: "Bitcoin, Solana, XRP…",
  cp_keyTitle: "Θέλεις να συγκρίνεις και μετοχές ή funds;", cp_keyTxt: "Οι τιμές τους χρειάζονται ένα δωρεάν κλειδί Alpha Vantage. Το βάζεις μία φορά και η σύγκριση ανοίγει και για μετοχές και funds. Το κλειδί μένει σε αυτόν τον browser.",
  cp_keyOn: "Οι μετοχές και τα funds είναι ανοιχτά με το κλειδί σου. Αναζήτησέ τα πιο πάνω, για παράδειγμα Apple ή VOO.", cp_keyNeeded: (a) => `${a}: είναι μετοχή ή fund. Βάλε το δωρεάν κλειδί πιο κάτω για τη σύγκριση.`,
  cp_factors: "Παράγοντα προς παράγοντα", cp_factorsNote: "Πρώτα όσα μετρούν περισσότερο σε αυτό το προφίλ. Άνοιξε μια γραμμή για να δεις το γιατί.", cp_weight: (n) => `μετρά ${n}%`, cp_unused: "δεν μετρά σε αυτό το προφίλ", cp_noData: "χωρίς δεδομένα",
  cp_profiles: "Για κάθε προφίλ", cp_figures: "Τα νούμερα", cp_size: "Μέγεθος (κεφαλαιοποίηση ή κεφάλαια fund)", cp_cost: "Ετήσια χρέωση fund", cp_noFee: "καμία", cp_flags: "Κίνδυνοι που αξίζει να ξέρεις",
  cp_circ: "Νομίσματα σε κυκλοφορία", cp_max: "Ανώτατο όριο νομισμάτων",
  cp_about: "Τι είναι το καθένα", cp_popular: "Δημοφιλείς συγκρίσεις", cp_full: "Πλήρης ανάλυση", cp_balance: (a, ta, b, tb) => `Ζυγός: ${a} ${ta}, ${b} ${tb}`,
  cp_dated: (d) => `Νούμερα από ${d}. Τα ζωντανά νούμερα και οι βαθμοί φορτώνουν μόλις ανοίξει η σελίδα.`,
  cp_foot: "Οι βαθμοί περιγράφουν πόσο ταιριάζει μια επένδυση σε ένα προφίλ σήμερα. Δεν είναι επενδυτική συμβουλή και δεν προβλέπουν τιμές. Δεδομένα: CoinGecko, GitHub, SEC EDGAR και εκδότες των funds.",
  cp_open: "Δες τα δίπλα δίπλα", h_c_compare: "Σύγκριση", h_c_compareTxt: "Βάλε δύο κρυπτονομίσματα στον ίδιο ζυγό και δες σε τι διαφέρουν. Και μετοχές ή funds, με ένα δωρεάν κλειδί.",
};
Object.assign(LANGS.en, en);
Object.assign(LANGS.el, el);
export const COMPARE_KEYS = { en, el };
