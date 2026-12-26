# Security

Zygos is a static site (served by Vercel) with optional accounts on Supabase.

- **No secrets in the code.** API keys (CryptoPanic, Alpha Vantage, SEC contact, Cloudflare Workers AI) live in GitHub Actions secrets or Supabase Edge Function secrets. The Supabase URL and publishable key in the page are public by design.
- **Accounts:** every table has row-level security; a signed-in user can read and change only their own row, and visitors who are not signed in can read nothing. Saved settings are capped at 100 KB per user.
- **AI help:** only signed-in users can ask; 15 questions per user per day and 300 per day for the whole site. The AI key never reaches the browser.
- **Page safety:** text from outside sources (news, coin data, AI answers) is inserted as plain text, never as HTML, and links must start with `http(s)://`. A Content-Security-Policy (`deploy/vercel-site.json`) lists the only scripts and services a page may use, and other sites cannot show Zygos inside a frame.
- **Log in code** (`src/vendor/`) is our own copy of Supabase's library, not loaded from an outside server.
- **Visitor statistics:** Vercel Web Analytics, no cookies. Addresses are cut to the page before they are sent (`src/visits.js`), and `Referrer-Policy: strict-origin` keeps them out of the referrer, because the portfolio page's address holds the holdings.
- **Tax calculator:** exchange files and amounts are read in the browser and are never uploaded.

## Reporting a problem

Please report security issues privately through GitHub: **Security → Report a vulnerability** on this repository, not in a public issue.
