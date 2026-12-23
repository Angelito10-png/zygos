/**
 * The two worked examples on "How Zygos was built" (how-it-was-built.html).
 * Both are dated snapshots, so the text around them stays true. tests/story.test.js recomputes the first one with the engine.
 */
/** Ethereum on 25 November 2026 (tests/fixtures/live-2026-11-25.json): factor scores, 0 to 10. null = doesn't apply. */
export const EXAMPLE_DATE = "2026-11-25";
export const EXAMPLE = {
  coin: "ethereum",
  factors: { size: 9.1, tokenomics: 9.0, momentum: 0.8, stability: 5.7, development: 9.2, maturity: 10, community: 9.2, usage: null },
  totals: { aggressive: 7.0, defensive: 8.2, longterm: 8.5 },
};
/** The score backtest published on 18 December 2026 (backtest.json): average % return over the next 90 days, 8 scoring dates. */
export const BACKTEST = {
  aggressive: { top: 31.09, bottom: 5.16, all: 33.23, btc: -1.88 },
  defensive: { top: 13.93, bottom: 24.99, all: 33.23, btc: -1.88 },
  longterm: { top: 14.42, bottom: 11.73, all: 33.23, btc: -1.88 },
};
