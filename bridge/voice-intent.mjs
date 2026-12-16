import { ollamaJson } from './ollama.mjs';

export function createVoiceIntent({ transport = fetch, model = process.env.HUD_DESK_VOICE_INTENT_MODEL } = {}) {
  let catalog;
  let busy = false;
  async function findModel() {
    const { models } = await ollamaJson('/api/tags', undefined, transport, 2500);
    const rows = (models ?? []).filter(row => typeof row.name === 'string' && !row.name.endsWith('-cloud'));
    rows.sort((a, b) => (a.size ?? Infinity) - (b.size ?? Infinity));
    for (const row of rows.filter(row => !model || row.name === model || row.name === model + ':latest')) {
      const info = await ollamaJson('/api/show', { model: row.name }, transport, 2500).catch(() => null);
      if (info?.model_info?.['general.architecture'] && !info.remote_host && !info.remote_model
        && (!Array.isArray(info.capabilities) || info.capabilities.includes('completion'))) return row.name;
    }
  }

  return async input => {
    const { messages, ids, markets, assetClasses } = input ?? {};
    const stock = Array.isArray(ids) && ids.includes('NONE_OF_THE_ABOVE')
      && ids.every(id => id === 'NONE_OF_THE_ABOVE' || typeof id === 'string' && /^STOCK_[1-9]\d{0,2}$/.test(id));
    // The stock lookup's companion answers (app/src/voice-intent.ts understandStock): the market named and whether
    // a company is named at all, in the same JSON object as the listing choice.
    const marketIds = markets === undefined ? undefined : Array.isArray(markets) && stock && markets.length >= 2
      && markets.length <= 40 && new Set(markets).size === markets.length && markets.includes('UNSPECIFIED')
      && markets.every(id => typeof id === 'string' && /^(?:[A-Z]{2}|UNSPECIFIED)$/.test(id)) ? markets : null;
    // The kind of instrument meant (app/src/voice-intent.ts stockAssetClasses): class ids in capitals + UNSPECIFIED,
    // only next to the market question.
    const classIds = assetClasses === undefined ? undefined : marketIds && Array.isArray(assetClasses) && assetClasses.length >= 2
      && assetClasses.length <= 12 && new Set(assetClasses).size === assetClasses.length && assetClasses.includes('UNSPECIFIED')
      && assetClasses.every(id => typeof id === 'string' && /^[A-Z][A-Z_]{1,15}$/.test(id)) ? assetClasses : null;
    if (marketIds === null || classIds === null || !Array.isArray(messages) || messages.length !== 2 || !Array.isArray(ids) || ids.length < 2 || ids.length > 255
      || new Set(ids).size !== ids.length || !stock && !ids.includes('UNKNOWN')
      || ids.some(id => typeof id !== 'string' || !/^[a-zA-Z][a-zA-Z0-9_]{0,31}$/.test(id))
      || messages.some((m, i) => m?.role !== (i === 0 ? 'system' : 'user') || typeof m.content !== 'string'
        || !m.content.length || m.content.length > 16_000)) return { error: 'invalid intent request', reason: 'invalid' };
    if (busy) return { error: 'local intent busy', reason: 'busy' };
    busy = true;
    try {
      if (!catalog || Date.now() - catalog.at > 60_000) catalog = { at: Date.now(), model: await findModel() };
      if (!catalog.model) return { error: 'local intent model unavailable', reason: 'unavailable' };
      const choice = { type: 'string', enum: ids };
      const score = { type: 'integer' };
      const extra = marketIds ? { market: { type: 'string', enum: marketIds }, names_company: score,
        ...(classIds && { asset_class: { type: 'string', enum: classIds } }) } : {};
      const result = await ollamaJson('/api/chat', {
        model: catalog.model, stream: false, think: false, messages: messages.map(({ role, content }) => ({ role, content })),
        // A stock request lists up to 30 candidates and the market list: 4096 tokens holds both.
        options: { temperature: 0, num_ctx: stock ? 4096 : 2048, num_predict: 128 },
        format: { type: 'object', additionalProperties: false,
          required: ['first', 'second', 'confidence', 'alternative', ...Object.keys(extra)],
          properties: { first: choice, second: choice, confidence: score, alternative: score, ...extra } },
      }, transport, 10_000);
      const content = result.message?.content;
      return result.done_reason === 'stop' && typeof content === 'string' && content.length <= 4096
        ? JSON.parse(content) : { error: 'local intent incomplete', reason: 'invalid' };
    } catch (error) {
      if (Number.isInteger(error?.ollamaStatus)) return { error: 'local intent unavailable', reason: 'http', status: error.ollamaStatus };
      return { error: 'local intent unavailable', reason: error?.name === 'TimeoutError' ? 'timeout'
        : error?.name === 'SyntaxError' ? 'invalid' : 'unavailable' };
    } finally {
      busy = false;
    }
  };
}
