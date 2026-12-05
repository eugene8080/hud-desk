const levels = ['none', 'off', 'on', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];
const namedEffort = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,23}$/.test(value);
export const orderedEfforts = values => [...new Set(Array.isArray(values) ? values.filter(namedEffort) : [])]
  .sort((a, b) => (levels.indexOf(a) + 1 || levels.length + 1) - (levels.indexOf(b) + 1 || levels.length + 1));

// Antigravity's `agy models` and Cursor's catalog can encode effort in the model variant.
// Preserve the exact ID from the CLI. The first listed variant is the Default for that group.
export function modelGroups(rows) {
  const groups = new Map();
  for (const { id, name } of rows) {
    const match = /^(.+?)\s+\((Low|Medium|High|XHigh|Max|Minimal)\)$/i.exec(name);
    if (!match) continue;
    const [, label, effort] = match;
    if (!groups.has(label)) groups.set(label, { id, label, variants: {} });
    groups.get(label).variants[effort.toLowerCase()] ??= id;
  }
  return [...groups.values()];
}

// https://code.claude.com/docs/en/model-config#adjust-effort-level
export function claudeEfforts(model) {
  if (/^(?:opus|sonnet|haiku)$|^claude-(?:(?:opus|sonnet|haiku)-5(?:-|$)|opus-4-[78](?:-|$))/i.test(model)) {
    return ['low', 'medium', 'high', 'xhigh', 'max'];
  }
  return /^claude-(?:opus|sonnet)-4-6(?:-|$)/i.test(model) ? ['low', 'medium', 'high', 'max'] : [];
}

// https://ai.google.dev/gemini-api/docs/thinking and Google's supported thinking levels table.
// Use the concrete model behind a floating alias when the catalog identifies it.
export function geminiEfforts(model) {
  if (/^gemini-4-(?:hydrogen|neon)(?:-|$)/.test(model)) return ['low', 'medium', 'high', 'xhigh'];
  if (/^gemini-(?:4-(?:carbon|argon)|3\.[78]-flash)(?:-|$)/.test(model)) return ['low', 'medium', 'high'];
  if (/^gemini-3(?:\.1)?-pro(?:-|$)/.test(model)) return ['low', 'high'];
  // Minimal needs multi-turn thought signatures. This integration replays text-only history.
  if (/^gemini-3(?:\.[156])?-flash(?:-|$)/.test(model)) return ['low', 'medium', 'high'];
  if (/^gemini-2\.5-pro(?:-|$)/.test(model)) return ['low', 'medium', 'high'];
  if (/^gemini-2\.5-flash(?:-|$)/.test(model)) return ['off', 'low', 'medium', 'high'];
  return [];
}

export const geminiThinking = (model, effort) => model.startsWith('gemini-2.5-')
  ? { thinkingBudget: { off: 0, low: 1024, medium: 4096, high: 8192 }[effort] }
  : { thinkingLevel: effort.toUpperCase() };

// https://docs.ollama.com/capabilities/thinking: /api/show advertises the exact think values.
export function localEfforts(model, info) {
  if (Array.isArray(info?.thinking?.values)) {
    const values = info.thinking.values;
    if (values.every(value => value === false)) return [];
    return orderedEfforts(values.map(value => value === true ? 'on' : value === false ? 'off' : value));
  }
  if (/^gpt-oss(?::|$)/i.test(model)) return ['low', 'medium', 'high'];
  return info?.capabilities?.includes('thinking') ? ['off', 'on'] : [];
}
