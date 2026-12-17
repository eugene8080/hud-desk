// HUD Desk Design System checks (docs/design-system.md 'How colours are checked'): for each palette and theme, the
// contrast and colour-blind measures of the tokens AS THE UNIFIED MAPPING USES THEM (rating bands and the spread are
// semantic colours at BAND_STRENGTH over the surface). tests/design-tokens.test.mjs asserts the limits in LIMITS;
// `node scripts/design-check.mjs` prints the tables quoted in the doc.
import { BAND_STRENGTH, PALETTES } from '../app/src/design/tokens.mjs';
import { VISION, blend, contrast, deltaE } from './design-options.mjs';

// The limits every candidate palette must meet (the legacy 'current' palette is measured, not held to them).
export const LIMITS = {
  text: 4.5,        // WCAG 1.4.3: body text, labels, state text, links on ground and surface
  graphic: 3,       // WCAG 1.4.11: chart marks and the ANR target line against what they sit on
  priceOnBand: 4.5, // the 1 px price line on every rating band (thin, so held to the text ratio)
  bandsDE: 8,       // Buy / Hold / Sell bands apart in every vision type (OKLab dE x100; they also carry legend %)
  stateDE: 8.5,     // positive vs negative fills (dots beside a sign, the spread beside its zero line), every vision type
  stateTextDE: 6,   // positive vs negative text (it always also carries a sign or brackets)
  seriesDE: 7,      // adjacent series in every vision type (stacks also carry legend values and a Numbers table)
};

/** Measures of one palette and theme. */
export function measure(id, theme) {
  const t = PALETTES[id][theme];
  const band = token => blend(t[token], t.surface, BAND_STRENGTH[theme] / 100);
  const bands = { buy: band('series1'), hold: band('neutral'), sell: band('negative') };
  const text = ['text', 'muted', 'accent', 'positiveText', 'negativeText', 'warnText'].flatMap(token =>
    ['ground', 'surface', 'surface2'].map(on => ({ name: `${token} on ${on}`, ratio: contrast(t[token], t[on]), need: LIMITS.text })));
  // Warn is exempt: its fill is only a dot beside its own words (Eugene's bright dots, 2026-12-01).
  const fills = ['positive', 'negative'].map(token => ({ name: `${token} fill on surface`, ratio: contrast(t[token], t.surface), need: LIMITS.graphic }));
  const graphics = ['series1', 'series2', 'series3', 'series4', 'series5', 'series6', 'ruleStrong']
    .map(token => ({ name: `${token} on surface`, ratio: contrast(t[token], t.surface), need: LIMITS.graphic }));
  const lines = Object.entries(bands).flatMap(([name, colour]) => [
    { name: `target on ${name}`, ratio: contrast(t.accent, colour), need: LIMITS.graphic },
    { name: `price on ${name}`, ratio: contrast(t.text, colour), need: LIMITS.priceOnBand },
  ]);
  const minDE = (a, b) => Math.min(...VISION.map(v => deltaE(a, b, v)));
  const distances = [
    { name: 'buy/hold', dE: minDE(bands.buy, bands.hold), need: LIMITS.bandsDE },
    { name: 'hold/sell', dE: minDE(bands.hold, bands.sell), need: LIMITS.bandsDE },
    { name: 'buy/sell', dE: minDE(bands.buy, bands.sell), need: LIMITS.bandsDE },
    { name: 'positive/negative', dE: minDE(t.positive, t.negative), need: LIMITS.stateDE },
    { name: 'positiveText/negativeText', dE: minDE(t.positiveText, t.negativeText), need: LIMITS.stateTextDE },
    ...[1, 2, 3, 4, 5].map(i => ({ name: `series${i}/${i + 1}`, dE: minDE(t[`series${i}`], t[`series${i + 1}`]), need: LIMITS.seriesDE })),
  ];
  return { bands, ratios: [...text, ...fills, ...graphics, ...lines], distances };
}

/** Every failed limit of a candidate palette, as readable strings (empty = passes). */
export function failures(id) {
  const out = [];
  for (const theme of ['dark', 'light']) {
    const m = measure(id, theme);
    for (const r of m.ratios) if (r.ratio < r.need) out.push(`${id}/${theme}: ${r.name} ${r.ratio.toFixed(2)}:1 < ${r.need}`);
    for (const d of m.distances) if (d.dE < d.need) out.push(`${id}/${theme}: ${d.name} dE ${d.dE.toFixed(1)} < ${d.need}`);
  }
  return out;
}

if (process.argv[1]?.endsWith('design-check.mjs')) {
  for (const id of Object.keys(PALETTES)) {
    for (const theme of ['dark', 'light']) {
      const m = measure(id, theme);
      const low = [...m.ratios].sort((a, b) => a.ratio / a.need - b.ratio / b.need).slice(0, 3);
      console.log(`${id}/${theme}  bands ${Object.values(m.bands).join(' ')}`);
      console.log('  lowest ratios: ' + low.map(r => `${r.name} ${r.ratio.toFixed(1)}`).join(', '));
      console.log('  min dE: ' + m.distances.map(d => `${d.name} ${d.dE.toFixed(1)}`).join(', '));
    }
    if (!PALETTES[id].legacy) { const f = failures(id); console.log(f.length ? '  FAIL\n  ' + f.join('\n  ') : '  pass'); }
  }
}
