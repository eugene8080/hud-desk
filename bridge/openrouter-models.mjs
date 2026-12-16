import { orderedEfforts } from './ai-effort.mjs';

// Each group contributes its first available chat model, in recommendation order.
const recommended = [
  ['deepseek/deepseek-chat', 'deepseek/deepseek-v3.2'],
  ['meta-llama/llama-3.3-70b-instruct:free', 'meta-llama/llama-3.1-8b-instruct:free'],
  ['mistralai/mistral-small-3.2-24b-instruct', 'mistralai/mistral-small-3.1-24b-instruct'],
  ['qwen/qwen3-30b-a3b-instruct-2507', 'qwen/qwen3-235b-a22b-2507'],
  ['anthropic/claude-sonnet-4.6', 'anthropic/claude-sonnet-4.5'],
  ['openai/gpt-5.4-mini', 'openai/gpt-5-mini'],
  ['google/gemini-3-flash-preview', 'google/gemini-2.5-flash'],
];

function perMillion(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return undefined;
  const price = Number(value) * 1_000_000;
  return Number.isFinite(price) && price >= 0 ? price : undefined;
}

export function openRouterCatalog(rows) {
  const models = new Map();
  for (const row of rows) {
    const id = row?.id;
    if (typeof id !== 'string' || id.length > 200 || !/^[a-z0-9][a-z0-9./:_-]*$/i.test(id)) continue;
    const { input_modalities: inputs, output_modalities: outputs } = row.architecture ?? {};
    if (!Array.isArray(inputs) || !inputs.includes('text') || !Array.isArray(outputs) || !outputs.includes('text')) continue;
    const name = typeof row.name === 'string' ? row.name.replace(/\s+/g, ' ').trim().slice(0, 120) || id : id;
    // https://openrouter.ai/docs/guides/best-practices/reasoning-tokens
    const reasoning = row.reasoning;
    const levels = reasoning?.supported_efforts === null ? ['none', 'minimal', 'low', 'medium', 'high', 'xhigh']
      : orderedEfforts(reasoning?.supported_efforts);
    const efforts = levels.filter(level => level !== 'none' || !reasoning?.mandatory);
    const modalities = Array.isArray(inputs) ? [...new Set(inputs.filter(value => typeof value === 'string'))] : [];
    const audio = perMillion(row.pricing?.audio);
    models.set(id, { id, name, input: perMillion(row.pricing?.prompt), output: perMillion(row.pricing?.completion),
      ...(audio !== undefined && { audio }),
      inputs: modalities,
      ...(efforts.length && { efforts }) });
  }
  return {
    recommended: recommended.flatMap(group => group.find(id => models.has(id)) ?? []),
    models: [...models.values()].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)),
  };
}

// Interactive audio-input models for Voice to text (excludes batch endpoints, meta-routers, and music generators).
export function isOpenRouterVoiceModel(model) {
  if (!model || typeof model.id !== 'string') return false;
  if (!Array.isArray(model.inputs) || !model.inputs.includes('audio')) return false;
  if (/:batch$/i.test(model.id)) return false;
  if (/^(?:openrouter|typesafe)\//i.test(model.id)) return false;
  if (/^google\/lyria(?:-|\/|$)/i.test(model.id)) return false;
  return true;
}
