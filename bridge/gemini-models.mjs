// Gemini API Standard text rates, USD per million tokens. Verified 2026-11-30.
export const GEMINI_PRICING_SOURCE = 'https://aistudio.google.com/docs/pricing';
export const GEMINI_PRICING_AS_OF = '2026-11-30';
const grounding = { perThousand: 14, monthlyAllowance: 5000 };
const prices = new Map([
  ['gemini-4-hydrogen', { input: 1.5, output: 7.5 }],
  ['gemini-4-neon', { input: 3, output: 15, paidOnly: true }],
  ['gemini-4-carbon', { input: 2, output: 10, paidOnly: true, change: ['2026-12-01', 4, 20] }],
  ['gemini-4-argon', { input: 2, output: 10, paidOnly: true, change: ['2026-12-01', 4, 20] }],
  ['gemini-3.8-flash', { input: 0.75, output: 3.75, change: ['2027-01-01', 1.5, 7.5] }],
  ['gemini-3.6-flash', { input: 0.75, output: 3.75, change: ['2027-01-01', 1.5, 7.5] }],
  ['gemini-3.5-flash-lite', { input: 0.3, output: 2.5 }],
  ['gemini-3.1-flash-lite', { input: 0.25, output: 1.5 }],
  ['gemini-3.1-pro-preview', { input: 2, output: 12, paidOnly: true, long: { above: 200_000, input: 4, output: 18 } }],
]);

const aliases = ['gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-pro-latest'];
const recommended = ['gemini-4-hydrogen', 'gemini-4-neon', 'gemini-4-carbon', 'gemini-4-argon', ...aliases];
const ranks = new Map(recommended.map((id, index) => [id, index]));
// https://aistudio.google.com/docs/deprecations (2026-11-30). Include retired reroutes and
// the 3 Flash preview even if a cached provider catalog still lists them.
const superseded = new Set(['gemini-3-flash-preview', 'gemini-3-pro-preview', 'gemini-3.1-flash-lite-preview',
  'gemini-3.5-flash', 'gemini-3.7-flash']);
const nonChat = /\b(?:tts|image|images|video|audio|omni|live|embedding|robotics|transcribe|speech|computer-use)\b/i;
const nonChatMethod = /(?:embed|generat(?:e|ion).*?(?:video|image|audio|speech)|synthesizeSpeech)/i;
const normalize = name => typeof name === 'string' ? name.replace(/^models\//, '') : '';
export const geminiTextId = id => /^gemini-(?:[a-z0-9]+(?:\.[0-9]+)?)(?:-[a-z0-9]+)*$/i.test(id) && !nonChat.test(id);

function familyVersion(id) {
  const match = /^gemini-(\d+)(?:\.(\d+))?-(flash-lite|flash|pro)(?:-(preview|exp|experimental)(?:-[a-z0-9-]+)?)?$/.exec(id);
  return match && { major: Number(match[1]), minor: Number(match[2] ?? 0), family: match[3], preview: Boolean(match[4]) };
}

export function geminiChatCatalog(rows) {
  const candidates = new Map();
  for (const row of rows) {
    const id = normalize(row?.name);
    const methods = row?.supportedGenerationMethods;
    if (!geminiTextId(id) || nonChat.test(row.displayName ?? '') || /^gemini-(?:1|2)(?:[.-]|$)/.test(id) ||
      superseded.has(id) || !Array.isArray(methods) || !methods.includes('generateContent') ||
      methods.some(method => typeof method === 'string' && nonChatMethod.test(method))) continue;
    // Aliases move. Only price an alias when Google's catalog names a priced model explicitly.
    const pricedAs = aliases.includes(id)
      ? [normalize(row.baseModelId), normalize(row.version)].find(candidate => prices.has(candidate))
      : id;
    candidates.set(id, { inputLimit: row.inputTokenLimit, pricedAs });
  }
  const stableFamilies = new Map();
  for (const id of candidates.keys()) {
    const version = familyVersion(id);
    if (!version || version.preview) continue;
    const latest = stableFamilies.get(version.family);
    if (!latest || latest.major < version.major || (latest.major === version.major && latest.minor < version.minor)) {
      stableFamilies.set(version.family, version);
    }
  }
  for (const id of candidates.keys()) {
    const version = familyVersion(id);
    if (!version?.preview) continue;
    const stable = stableFamilies.get(version.family);
    if (stable && (stable.major > version.major || (stable.major === version.major && stable.minor >= version.minor))) {
      candidates.delete(id);
    }
  }
  return new Map([...candidates].sort(([a], [b]) =>
    (ranks.get(a) ?? ranks.size) - (ranks.get(b) ?? ranks.size) || a.localeCompare(b)));
}

export function geminiPricing(catalog, day = new Date().toISOString().slice(0, 10)) {
  const models = {};
  for (const [id, { pricedAs }] of catalog ?? []) {
    const price = prices.get(pricedAs);
    if (!price) continue;
    const { change, ...standard } = price;
    models[id] = change && day >= change[0] ? { ...standard, input: change[1], output: change[2] } : standard;
  }
  return { source: GEMINI_PRICING_SOURCE, asOf: GEMINI_PRICING_AS_OF, models, grounding };
}
