/** Text of the ranking page and of the "what changed in the score" panel, in English and Greek. */
import { LANGS } from "./i18n.js?v=cef3f49";
import "./i18n-markets.js?v=cef3f49";
import "./i18n-insights.js?v=cef3f49";
import "./i18n-site.js?v=cef3f49";

const an = (p) => `${/^[aeiou]/i.test(p) ? "an" : "a"} ${p.toLowerCase()}`;
const en = {
  rk_title: "Zygos · Coin ranking", rk_eyebrow: "The 100 largest coins on the scale", rk_h1: "Coin ranking",
  rk_lede: "Every coin with its full score for your investor profile. Switch the profile and the order changes with it.",
  rk_filters: "Profile and filters", rk_search: "Find a coin", rk_searchPh: "Name or symbol", rk_size: "By size", rk_all: "All", rk_top: (n) => `${n} largest`, rk_cats: "Category", rk_catAll: "All categories",
  rk_place: "Place", rk_coin: "Coin", rk_score: "Score", rk_change: "Change", rk_mcap: "Market cap", rk_month: "30 days",
  rk_count: (n, p) => `${n} ${n === 1 ? "coin" : "coins"}, scored for ${an(p)} profile`, rk_measured: (d) => `Measured on ${d}`,
  rk_since: (d) => `Change since ${d}, with the factor that moved it most.`, rk_noChange: "Changes will show here after the next measurements.",
  rk_none: "No coin matches these filters.", rk_clear: "Clear filters", rk_missing: "There is no measurement to show yet. The first ranking appears here within a day.",
  rk_note: "Scores are measured once a day. A coin's own page recalculates with live data, so it can differ a little. Stablecoins and copies of other coins are left out, and so is any coin whose sources didn't all answer.",
  rk_foot: "A high place means a coin fits the profile more closely today. It is not a suggestion to buy and does not predict prices. Data: CoinGecko, GitHub, DefiLlama and GoPlus.",
  rk_same: "no change", rk_up: (d) => `up ${d}`, rk_down: (d) => `down ${d}`, rk_open: "Coin ranking",
  h_c_ranking: "Coin ranking", h_c_rankingTxt: "The 100 largest coins in order of score for your profile, with what changed since last week.",

  sh_title: "What changed in the score", sh_note: (d) => `Measured every week since ${d}`,
  sh_week: "Last week", sh_month: "Last month", sh_start: "Since the start", sh_from: (d) => `Since ${d}`, sh_rangeAria: "Compare with",
  sh_moved: (p, a, d, b, x) => `For ${an(p)} profile the score went from ${a} on ${d} to ${b} now (${x}).`, sh_stayed: (p, a, d) => `For ${an(p)} profile the score is still ${a}, as on ${d}.`,
  sh_main: (up, names) => `${up ? "Lifted" : "Lowered"} mostly by: ${names}.`, sh_against: (names) => `Pulling the other way: ${names}.`, sh_quiet: "No factor moved enough to matter.",
  sh_factor: (a, b) => `${a} to ${b} out of 10`,
  sh_data: "Data available", sh_lost: (names) => `No data this time for: ${names}. This isn't a change in the coin.`, sh_gained: (names) => `Data now available for: ${names}. This isn't a change in the coin.`,
  sh_limit: "Safety limit", sh_limitTxt: "A limit that holds the score down was added, lifted or felt differently.",
  sh_chart: (p) => `Weekly score, ${p.toLowerCase()} profile`, sh_chartAria: (n, a, b) => `Score over ${n} measurements, from ${a} to ${b}`, sh_now: "now",
  sh_pts: "In score points. The figures underneath show what moved.", sh_custom: "The history uses the profile's own weights, not the ones you set.",
  sh_none: "The weekly history covers the 100 largest coins. This one isn't among them yet.", sh_first: (d) => `The first weekly measurement was on ${d}. The chart starts with the second one.`, sh_method: "The scoring rules changed since the last measurement. The comparison starts again with the next one.",
  si_rank: "Rank", si_to: "Volume / cap", si_fl: "In circulation", si_fdv: "FDV / cap", si_w: "7 days", si_m: "30 days", si_y: "1 year", si_ath: "From its high", si_rg: "24h range",
  si_cm: "Commits in 4 weeks", si_ct: "Contributors", si_push: "Days since last code", si_watch: "Watchlists", si_sent: "Positive votes", si_pf: "Price / fees", si_tvl: "Deposits",
};
const el = {
  rk_title: "Zygos · Κατάταξη νομισμάτων", rk_eyebrow: "Τα 100 μεγαλύτερα νομίσματα στον ζυγό", rk_h1: "Κατάταξη νομισμάτων",
  rk_lede: "Κάθε νόμισμα με τον πλήρη βαθμό του για το επενδυτικό σου προφίλ. Άλλαξε προφίλ και αλλάζει και η σειρά.",
  rk_filters: "Προφίλ και φίλτρα", rk_search: "Βρες νόμισμα", rk_searchPh: "Όνομα ή σύμβολο", rk_size: "Κατά μέγεθος", rk_all: "Όλα", rk_top: (n) => `${n} μεγαλύτερα`, rk_cats: "Κατηγορία", rk_catAll: "Όλες οι κατηγορίες",
  rk_place: "Θέση", rk_coin: "Νόμισμα", rk_score: "Βαθμός", rk_change: "Αλλαγή", rk_mcap: "Κεφαλαιοποίηση", rk_month: "30 ημέρες",
  rk_count: (n, p) => `${n} ${n === 1 ? "νόμισμα" : "νομίσματα"}, με βαθμό για ${p.toLowerCase()} προφίλ`, rk_measured: (d) => `Μέτρηση: ${d}`,
  rk_since: (d) => `Αλλαγή από ${d}, με τον παράγοντα που μέτρησε περισσότερο.`, rk_noChange: "Οι αλλαγές θα φαίνονται εδώ μετά τις επόμενες μετρήσεις.",
  rk_none: "Κανένα νόμισμα δεν ταιριάζει με αυτά τα φίλτρα.", rk_clear: "Καθάρισε τα φίλτρα", rk_missing: "Δεν υπάρχει ακόμη μέτρηση. Η πρώτη κατάταξη θα εμφανιστεί εδώ μέσα σε μία ημέρα.",
  rk_note: "Οι βαθμοί μετριούνται μία φορά την ημέρα. Η σελίδα κάθε νομίσματος υπολογίζει ξανά με ζωντανά δεδομένα, οπότε μπορεί να διαφέρει λίγο. Λείπουν τα stablecoins, τα αντίγραφα άλλων νομισμάτων και όποιο νόμισμα δεν είχε απάντηση από όλες τις πηγές.",
  rk_foot: "Υψηλή θέση σημαίνει ότι το νόμισμα ταιριάζει περισσότερο στο προφίλ σήμερα. Δεν είναι πρόταση αγοράς και δεν προβλέπει τιμές. Δεδομένα: CoinGecko, GitHub, DefiLlama και GoPlus.",
  rk_same: "καμία αλλαγή", rk_up: (d) => `άνοδος ${d}`, rk_down: (d) => `πτώση ${d}`, rk_open: "Κατάταξη νομισμάτων",
  h_c_ranking: "Κατάταξη νομισμάτων", h_c_rankingTxt: "Τα 100 μεγαλύτερα νομίσματα με σειρά βαθμού για το προφίλ σου, και τι άλλαξε από την περασμένη εβδομάδα.",

  sh_title: "Τι άλλαξε στη βαθμολογία", sh_note: (d) => `Μέτρηση κάθε εβδομάδα από ${d}`,
  sh_week: "Τελευταία εβδομάδα", sh_month: "Τελευταίος μήνας", sh_start: "Από την αρχή", sh_from: (d) => `Από ${d}`, sh_rangeAria: "Σύγκριση με",
  sh_moved: (p, a, d, b, x) => `Για ${p.toLowerCase()} προφίλ ο βαθμός πήγε από ${a} (${d}) σε ${b} τώρα (${x}).`, sh_stayed: (p, a, d) => `Για ${p.toLowerCase()} προφίλ ο βαθμός μένει στο ${a}, όπως και στη μέτρηση: ${d}.`,
  sh_main: (up, names) => `Τον ${up ? "ανέβασε" : "κατέβασε"} κυρίως: ${names}.`, sh_against: (names) => `Προς την άλλη πλευρά τραβά: ${names}.`, sh_quiet: "Κανένας παράγοντας δεν άλλαξε αρκετά ώστε να μετρήσει.",
  sh_factor: (a, b) => `από ${a} σε ${b} στα 10`,
  sh_data: "Διαθέσιμα στοιχεία", sh_lost: (names) => `Αυτή τη φορά λείπουν στοιχεία για: ${names}. Δεν είναι αλλαγή στο νόμισμα.`, sh_gained: (names) => `Τώρα υπάρχουν στοιχεία για: ${names}. Δεν είναι αλλαγή στο νόμισμα.`,
  sh_limit: "Όριο ασφαλείας", sh_limitTxt: "Ένα όριο που συγκρατεί τον βαθμό μπήκε, βγήκε ή μέτρησε διαφορετικά.",
  sh_chart: (p) => `Βαθμός ανά εβδομάδα, ${p.toLowerCase()} προφίλ`, sh_chartAria: (n, a, b) => `Βαθμός σε ${n} μετρήσεις, από ${a} σε ${b}`, sh_now: "τώρα",
  sh_pts: "Σε μονάδες βαθμού. Από κάτω φαίνεται ποια νούμερα κινήθηκαν.", sh_custom: "Το ιστορικό χρησιμοποιεί τα βάρη του προφίλ, όχι αυτά που όρισες εσύ.",
  sh_none: "Το εβδομαδιαίο ιστορικό καλύπτει τα 100 μεγαλύτερα νομίσματα. Αυτό δεν είναι ακόμη ανάμεσά τους.", sh_first: (d) => `Η πρώτη εβδομαδιαία μέτρηση έγινε: ${d}. Το γράφημα ξεκινά με τη δεύτερη.`, sh_method: "Οι κανόνες βαθμολόγησης άλλαξαν μετά την τελευταία μέτρηση. Η σύγκριση ξεκινά ξανά από την επόμενη.",
  si_rank: "Κατάταξη", si_to: "Όγκος / κεφ.", si_fl: "Σε κυκλοφορία", si_fdv: "FDV / κεφ.", si_w: "7 ημέρες", si_m: "30 ημέρες", si_y: "1 έτος", si_ath: "Από το υψηλό του", si_rg: "Εύρος 24ω",
  si_cm: "Commits σε 4 εβδομάδες", si_ct: "Συνεισφέροντες", si_push: "Ημέρες από τον τελευταίο κώδικα", si_watch: "Σε λίστες", si_sent: "Θετικές ψήφοι", si_pf: "Τιμή / χρεώσεις", si_tvl: "Καταθέσεις",
};
Object.assign(LANGS.en, en);
Object.assign(LANGS.el, el);
export const SCORE_KEYS = { en, el };
