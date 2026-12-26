/** Translations for the privacy page (privacy.html). Merged into the app dictionaries like i18n-site.js. */
import { LANGS } from "./i18n.js?v=__V__";

const en = {
  pv_title: "Zygos · Privacy",
  pv_eyebrow: "Privacy",
  pv_h1: "What Zygos knows about you",
  pv_lede: "Very little. You can use Zygos without an account, it sets no cookies and it shows no ads. This page says what is kept, where and for how long.",
  pv_date: "Last updated: 26 December 2026",

  pv_whoTitle: "Who is responsible",
  pv_who: "Zygos is a personal, non-commercial project by Aggelos, in Greece, who decides what data is kept and why.",
  pv_contact: "For a question or a request about your data, open an issue on GitHub. Issues are public, so don't write your email or anything else private there.",
  pv_contactLink: "Contact on GitHub",

  pv_browserTitle: "What stays in your browser",
  pv_browser: "Zygos saves these on your own device so that the page works the way you left it. They are not cookies. Clearing the site's data in your browser removes them.",
  pv_b1: "Your choices:", pv_b1Txt: "language, theme and investor profile.",
  pv_b2: "What you enter:", pv_b2Txt: "portfolio, watchlists, investing plan and the tax calculator. Tax amounts and exchange files never leave your browser.",
  pv_b3: "Your log in", pv_b3Txt: "and your Alpha Vantage key, if you use them. The key is sent only to Alpha Vantage.",
  pv_b4: "Copies of prices and pages,", pv_b4Txt: "so that the site opens faster and works offline.",

  pv_accTitle: "If you create an account",
  pv_acc1: "Zygos then keeps your email, your password in a form nobody can read, your portfolio, watchlists, investor profile, plan, language and theme. It uses them only to log you in and to show your data on your other devices.",
  pv_acc2: "They are stored with Supabase, in a database in Ireland, for as long as you have the account. “Delete my saved data” in the account window erases what you saved. To have the account and its email erased too, contact us as described above.",

  pv_aiTitle: "If you ask the AI helper",
  pv_ai1: "AI answers are only for people who are logged in. Your question, the latest messages of the chat and the result on your screen, which can include your portfolio, go to Google Gemini to write the answer. Your email is not sent. Google may keep them, have people review them and use them to improve its products, so don't write personal details.",
  pv_ai2: "Zygos doesn't save the chat. It keeps only how many questions you asked each day, for the daily limit.",

  pv_statTitle: "Visitor statistics",
  pv_stat1: "Vercel Web Analytics counts visits without cookies. It records the page, the site you came from, the time, your approximate location (country, region, city) and the type of device, browser and system.",
  pv_stat2: "Vercel tells visits apart with a code made from the request, which it discards after 24 hours. Zygos sees only totals. Your portfolio, and the coin or stock you look up, are cut from the address before it is sent. Only the ready-made comparison pages, such as Bitcoin vs Ethereum, show in their name what they compare.",
  pv_stat3: "If your browser sends “Do Not Track” or “Global Privacy Control”, your visit isn't counted.",

  pv_othTitle: "Other services",
  pv_oth: "To load a page or a price, your browser talks to the services below. As with every website, they see your IP address and what was asked for, and each one follows its own privacy policy.",
  pv_o1Txt: "hosts the site. Your portfolio is written in the address of the Portfolio page so that you can share it, so Vercel receives it when that page loads.",
  pv_o2Txt: "give the coin's price, logo, code activity, contract check and market mood.",
  pv_o3Txt: "shows the live price chart on stock pages. It also receives the page's address and the stock. TradingView says its charts set no cookies.",
  pv_o4Txt: "gives stock prices, only if you add your own key.",
  pv_othUs: "Some of these companies, and Google, are outside the European Union, mostly in the United States, so data may be handled there.",

  pv_rightsTitle: "Your rights",
  pv_rights1: "You can ask to see, correct, receive or erase your data, or object to its use. The account data and AI questions are used to give you the service you asked for. The statistics and technical logs are used because the project has a legitimate interest in knowing whether the site works and is visited.",
  pv_rights2: "If you think your data is not handled properly, you can complain to the Hellenic Data Protection Authority.",
  pv_dpa: "Hellenic Data Protection Authority",
  pv_change: "If ads, cookies or a new service that receives your data are ever added, this page will change first.",
};

const el = {
  pv_title: "Zygos · Απόρρητο",
  pv_eyebrow: "Απόρρητο",
  pv_h1: "Τι ξέρει το Zygos για σένα",
  pv_lede: "Πολύ λίγα. Χρησιμοποιείς το Zygos και χωρίς λογαριασμό, δεν βάζει cookies και δεν έχει διαφημίσεις. Εδώ θα δεις τι κρατάει, πού και για πόσο.",
  pv_date: "Τελευταία ενημέρωση: 26 Δεκεμβρίου 2026",

  pv_whoTitle: "Ποιος είναι υπεύθυνος",
  pv_who: "Το Zygos είναι προσωπικό, μη εμπορικό project του Aggelos, στην Ελλάδα, που αποφασίζει ποια δεδομένα κρατιούνται και γιατί.",
  pv_contact: "Για ερώτηση ή αίτημα σχετικά με τα δεδομένα σου, άνοιξε ένα issue στο GitHub. Τα issues είναι δημόσια, οπότε μη γράψεις εκεί το email σου ή κάτι άλλο προσωπικό.",
  pv_contactLink: "Επικοινωνία στο GitHub",

  pv_browserTitle: "Τι μένει στον browser σου",
  pv_browser: "Το Zygos τα αποθηκεύει στη δική σου συσκευή, για να βρίσκεις τη σελίδα όπως την άφησες. Δεν είναι cookies. Σβήνονται αν καθαρίσεις τα δεδομένα του site από τον browser.",
  pv_b1: "Οι επιλογές σου:", pv_b1Txt: "γλώσσα, θέμα και προφίλ επενδυτή.",
  pv_b2: "Όσα συμπληρώνεις:", pv_b2Txt: "χαρτοφυλάκιο, λίστες παρακολούθησης, επενδυτικό πλάνο και ο υπολογιστής φόρου. Τα ποσά του φόρου και τα αρχεία των ανταλλακτηρίων δεν φεύγουν ποτέ από τον browser σου.",
  pv_b3: "Η σύνδεσή σου", pv_b3Txt: "και το κλειδί σου για το Alpha Vantage, αν τα χρησιμοποιείς. Το κλειδί στέλνεται μόνο στο Alpha Vantage.",
  pv_b4: "Αντίγραφα τιμών και σελίδων,", pv_b4Txt: "για να ανοίγει πιο γρήγορα το site και να λειτουργεί χωρίς σύνδεση.",

  pv_accTitle: "Αν φτιάξεις λογαριασμό",
  pv_acc1: "Τότε το Zygos κρατάει το email σου, τον κωδικό σου σε μορφή που δεν διαβάζεται από κανέναν, το χαρτοφυλάκιο, τις λίστες παρακολούθησης, το προφίλ επενδυτή, το πλάνο, τη γλώσσα και το θέμα. Τα χρησιμοποιεί μόνο για να συνδέεσαι και να βρίσκεις τα δεδομένα σου στις άλλες συσκευές σου.",
  pv_acc2: "Αποθηκεύονται στο Supabase, σε βάση δεδομένων στην Ιρλανδία, για όσο έχεις τον λογαριασμό. Η «Διαγραφή των αποθηκευμένων δεδομένων» στο παράθυρο του λογαριασμού σβήνει όσα έχεις αποθηκεύσει. Για να σβηστεί και ο ίδιος ο λογαριασμός με το email του, επικοινώνησε όπως γράφει πιο πάνω.",

  pv_aiTitle: "Αν ρωτήσεις τον βοηθό AI",
  pv_ai1: "Απαντήσεις AI παίρνουν μόνο όσοι έχουν συνδεθεί. Η ερώτησή σου, τα τελευταία μηνύματα της συνομιλίας και το αποτέλεσμα που βλέπεις στην οθόνη, που μπορεί να περιέχει το χαρτοφυλάκιό σου, στέλνονται στο Google Gemini για να γραφτεί η απάντηση. Το email σου δεν στέλνεται. Η Google μπορεί να τα κρατήσει, να τα δουν άνθρωποι και να τα χρησιμοποιήσει για να βελτιώσει τα προϊόντα της, οπότε μη γράφεις προσωπικά στοιχεία.",
  pv_ai2: "Το Zygos δεν αποθηκεύει τη συνομιλία. Κρατάει μόνο πόσες ερωτήσεις έκανες κάθε μέρα, για το ημερήσιο όριο.",

  pv_statTitle: "Στατιστικά επισκέψεων",
  pv_stat1: "Το Vercel Web Analytics μετράει τις επισκέψεις χωρίς cookies. Καταγράφει τη σελίδα, το site από το οποίο ήρθες, την ώρα, την τοποθεσία σου κατά προσέγγιση (χώρα, περιφέρεια, πόλη) και το είδος της συσκευής, του browser και του λειτουργικού.",
  pv_stat2: "Το Vercel ξεχωρίζει τις επισκέψεις με έναν κωδικό που φτιάχνει από το αίτημα του browser και τον σβήνει μετά από 24 ώρες. Το Zygos βλέπει μόνο σύνολα. Το χαρτοφυλάκιό σου και το νόμισμα ή η μετοχή που ψάχνεις κόβονται από τη διεύθυνση πριν σταλεί. Μόνο οι έτοιμες σελίδες σύγκρισης, όπως Bitcoin και Ethereum, δείχνουν στο όνομά τους τι συγκρίνουν.",
  pv_stat3: "Αν ο browser σου στέλνει «Do Not Track» ή «Global Privacy Control», η επίσκεψή σου δεν μετριέται.",

  pv_othTitle: "Άλλες υπηρεσίες",
  pv_oth: "Για να φορτώσει μια σελίδα ή μια τιμή, ο browser σου επικοινωνεί με τις παρακάτω υπηρεσίες. Όπως σε κάθε site, βλέπουν τη διεύθυνση IP σου και τι ζητήθηκε, και καθεμία έχει τη δική της πολιτική απορρήτου.",
  pv_o1Txt: "φιλοξενεί το site. Το χαρτοφυλάκιό σου γράφεται στη διεύθυνση της σελίδας «Χαρτοφυλάκιο» για να μπορείς να τη μοιραστείς, οπότε το Vercel το λαμβάνει όταν φορτώνει αυτή η σελίδα.",
  pv_o2Txt: "δίνουν την τιμή, το λογότυπο, τη δραστηριότητα στον κώδικα, τον έλεγχο συμβολαίου και το κλίμα της αγοράς για τα νομίσματα.",
  pv_o3Txt: "δείχνει το ζωντανό γράφημα τιμής στις σελίδες των μετοχών. Λαμβάνει και τη διεύθυνση της σελίδας και τη μετοχή. Το TradingView αναφέρει ότι τα γραφήματά του δεν βάζουν cookies.",
  pv_o4Txt: "δίνει τιμές μετοχών, μόνο αν βάλεις δικό σου κλειδί.",
  pv_othUs: "Κάποιες από αυτές τις εταιρείες, και η Google, βρίσκονται εκτός Ευρωπαϊκής Ένωσης, κυρίως στις ΗΠΑ, οπότε τα δεδομένα μπορεί να υποβάλλονται σε επεξεργασία εκεί.",

  pv_rightsTitle: "Τα δικαιώματά σου",
  pv_rights1: "Μπορείς να ζητήσεις να δεις, να διορθώσεις, να πάρεις ή να σβήσεις τα δεδομένα σου, ή να αντιταχθείς στη χρήση τους. Τα στοιχεία του λογαριασμού και οι ερωτήσεις στον βοηθό AI χρησιμοποιούνται για να σου δοθεί η υπηρεσία που ζήτησες. Τα στατιστικά και τα τεχνικά αρχεία καταγραφής χρησιμοποιούνται επειδή το project έχει έννομο συμφέρον να ξέρει αν το site λειτουργεί και αν έχει επισκέψεις.",
  pv_rights2: "Αν πιστεύεις ότι τα δεδομένα σου δεν αντιμετωπίζονται σωστά, μπορείς να κάνεις καταγγελία στην Αρχή Προστασίας Δεδομένων Προσωπικού Χαρακτήρα.",
  pv_dpa: "Αρχή Προστασίας Δεδομένων",
  pv_change: "Αν κάποτε προστεθούν διαφημίσεις, cookies ή νέα υπηρεσία που λαμβάνει δεδομένα σου, πρώτα θα αλλάξει αυτή η σελίδα.",
};

Object.assign(LANGS.en, en);
Object.assign(LANGS.el, el);
export const PRIVACY_KEYS = { en, el };
