// Settings > Local or cloud AI (2026-12-05). One section with a Prefer switch, GPU status, and a
// row per task. PDF writes the Reader's existing setting; AI Chat is a pointer only.
import { api, type LocalCloudAiSettings, type LocalCloudAudioModel, type LocalCloudChoice, type LocalCloudPrefer, type LocalCloudTask } from './api';
import { intlLocale, t as tr, type Key } from './i18n';
import { syncPickRows } from './pick-rows';

export type PhoneLocalCloudDeps = {
  offered(): boolean;
  settingsShown(): boolean;
  // After a PDF row change, refresh the Reader card's PDF select.
  onPdfChange?: () => void;
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}
const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

// No row for 'ai-chat' (Eugene, 2026-12-08: the note was not needed; AI Chat has its own Settings card).
const TASK_TITLE: Record<Exclude<LocalCloudTask, 'ai-chat'>, Key> = {
  voice: 'localCloudVoice',
  cantonese: 'localCloudCantonese',
  pdf: 'localCloudPdf',
  image: 'localCloudImage',
};

const PREFER_LABEL: Record<LocalCloudPrefer, Key> = {
  local: 'localCloudPreferLocal',
  cloud: 'localCloudPreferCloud',
  mixed: 'localCloudPreferMixed',
};

function choiceLabel(task: string, id: string): string {
  if (task === 'voice') {
    if (id === 'local-cpu') return tr('localCloudVoiceCpu');
    if (id === 'local-gpu') return tr('localCloudVoiceGpu');
    if (id === 'gemini') return tr('localCloudVoiceGemini');
    if (id === 'openrouter') return tr('localCloudVoiceOpenRouter');
  }
  if (task === 'cantonese' && id === 'local') return tr('localCloudCantoneseLocal');
  if (task === 'pdf') {
    const key = ({ local: 'readerPdfLocal', text: 'readerPdfText', ask: 'readerPdfAsk',
      claude: 'readerEngineClaude', codex: 'readerEngineCodex' } as Record<string, Key>)[id];
    return key ? tr(key) : id;
  }
  if (task === 'image') {
    if (id === 'local') return tr('localCloudImageLocal');
    if (id === 'gemini') return tr('localCloudImageGemini');
    if (id === 'openrouter') return tr('localCloudImageOpenRouter');
    if (id === 'claude') return tr('localCloudImageClaude');
    if (id === 'codex') return tr('localCloudImageCodex');
  }
  return id;
}

function formatUsd(amount: number): string {
  try {
    return new Intl.NumberFormat(intlLocale(), {
      style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol', maximumFractionDigits: 4,
    }).format(amount);
  } catch {
    return `$${Number(amount.toFixed(4))}`;
  }
}

function shortAudioModelName(model: LocalCloudAudioModel): string {
  const name = (model.name || model.id).trim();
  const colon = /^[^:]{1,24}:\s+(.+)$/.exec(name);
  return colon ? colon[1] : name;
}

function audioModelOptionText(model: LocalCloudAudioModel, isDefault: boolean): string {
  const base = isDefault ? tr('localCloudVoiceDefault', model.name || model.id) : (model.name || model.id);
  if (model.id.endsWith(':free')) return `${base} · ${tr('aiModelFree')}`;
  if (model.audio !== undefined) return `${base} · ${tr('localCloudVoiceAudioPrice', formatUsd(model.audio))}`;
  const prices = [
    model.input !== undefined && tr('aiPriceInput', formatUsd(model.input)),
    model.output !== undefined && tr('aiPriceOutput', formatUsd(model.output)),
  ].filter(Boolean).join(' / ');
  return prices ? `${base} · ${tr('aiPricePerMillion', prices)}` : base;
}

export function createPhoneLocalCloudAi(deps: PhoneLocalCloudDeps) {
  let settings: LocalCloudAiSettings | null = null;
  let error = '';
  let note = '';
  let request = 0;
  let loading = false;
  let saving = false;

  function reset() {
    request++;
    settings = null;
    error = note = '';
    loading = saving = false;
  }

  async function load() {
    if (loading || !deps.offered()) return;
    const mine = ++request;
    loading = true;
    try {
      const next = await api.localCloudAi.get();
      if (mine === request) { settings = next; error = ''; }
    } catch (e) {
      if (mine === request) error = (e as Error).message || tr('unavailable', 'Local or cloud AI');
    } finally {
      if (mine === request) { loading = false; render(); }
    }
  }

  async function save(body: { prefer?: LocalCloudPrefer; task?: LocalCloudTask; value?: string; voiceOpenRouterModel?: string; download?: string }) {
    if (saving) return;
    const mine = request;
    saving = true;
    note = tr('refreshing');
    render();
    try {
      const next = await api.localCloudAi.set(body);
      if (mine === request) {
        settings = next;
        note = tr('localCloudSaved');
        error = '';
        if (body.task === 'pdf') deps.onPdfChange?.();
      }
    } catch (e) {
      if (mine === request) { note = ''; error = (e as Error).message; }
    } finally {
      if (mine === request) { saving = false; render(); }
    }
  }

  function renderGpu(gpu: LocalCloudAiSettings['gpu']) {
    const line = byId('local-cloud-gpu');
    const warn = byId('local-cloud-gpu-warn');
    if (!gpu?.found) {
      line.textContent = tr('localCloudGpuNone');
      warn.hidden = true;
      warn.textContent = '';
      return;
    }
    line.textContent = tr('localCloudGpuLine', gpu.name || '',
      String(gpu.memoryUsedMiB ?? 0), String(gpu.memoryTotalMiB ?? 0),
      (gpu.tasks || []).join('; '));
    if (gpu.warning) {
      warn.hidden = false;
      warn.textContent = gpu.warning;
    } else {
      warn.hidden = true;
      warn.textContent = '';
    }
  }

  function renderRow(row: LocalCloudAiSettings['rows'][number]) {
    const task = row.task as Exclude<LocalCloudTask, 'ai-chat'>;
    const box = el('div', 'local-cloud-row');
    const label = el('label', 'row pick-row');
    label.append(el('span', 'row-l', tr(TASK_TITLE[task])));
    label.append(el('span', 'row-v mirror', ''));
    label.append(el('span', 'chev', ''));
    const select = el('select');
    select.setAttribute('aria-label', tr(TASK_TITLE[task]));
    for (const choice of row.choices || []) {
      const opt = el('option', '', choiceLabel(row.task, choice.id));
      opt.value = choice.id;
      opt.disabled = !choice.available;
      if (!choice.available && choice.why) opt.title = choice.why;
      select.append(opt);
    }
    select.value = row.value || '';
    select.addEventListener('change', () => {
      void save({ task: row.task, value: select.value });
    });
    label.append(select);
    box.append(label);
    const chosen = (row.choices || []).find(c => c.id === row.value);
    if (row.task === 'voice' && row.value === 'openrouter' && chosen?.models?.length) {
      const sub = el('div', 'local-cloud-sub');
      const modelLabel = el('label', 'row pick-row');
      modelLabel.append(el('span', 'row-l', tr('localCloudVoiceAudioModel')));
      modelLabel.append(Object.assign(el('span', 'row-v', ''), { ariaHidden: 'true' }));
      modelLabel.append(Object.assign(el('span', 'chev', ''), { ariaHidden: 'true' }));
      const modelSelect = el('select');
      modelSelect.id = 'local-cloud-voice-openrouter-model';
      modelSelect.setAttribute('aria-label', tr('localCloudVoiceAudioModel'));
      const currentId = chosen.modelId || settings?.voiceOpenRouterModel || chosen.defaultModelId || chosen.models[0]?.id || '';
      for (const model of chosen.models) {
        const isDefault = model.default === true || (!!chosen.defaultModelId && model.id === chosen.defaultModelId);
        const opt = el('option', '', audioModelOptionText(model, isDefault));
        opt.value = model.id;
        opt.dataset.rowText = shortAudioModelName(model);
        modelSelect.append(opt);
      }
      if (currentId && chosen.models.some(model => model.id === currentId)) {
        modelSelect.value = currentId;
      } else if (currentId) {
        modelSelect.value = '';
        modelSelect.dataset.placeholder = currentId;
      }
      modelSelect.addEventListener('change', () => {
        void save({ voiceOpenRouterModel: modelSelect.value });
      });
      modelLabel.append(modelSelect);
      sub.append(modelLabel);
      box.append(sub);
    }
    const notes: string[] = [];
    if (row.task === 'image' && row.value === 'local' && chosen?.modelId) notes.push(chosen.modelId);
    if (chosen?.leaves) notes.push(chosen.leaves);
    if (chosen?.latency) notes.push(chosen.latency);
    if (chosen && !chosen.available && chosen.why) notes.push(chosen.why);
    let downloadBtn: HTMLButtonElement | null = null;
    if (row.task === 'voice') {
      const gpu = (row.choices || []).find(c => c.id === 'local-gpu') as LocalCloudChoice | undefined;
      if (gpu?.model && !gpu.model.installed) {
        const mb = String(Math.round((gpu.model.bytes || 0) / 1_048_576));
        if (gpu.model.downloadable) {
          notes.push(tr('localCloudVoiceModelNeed', mb));
          downloadBtn = el('button', 'sec', tr('localCloudVoiceModelDownload'));
          downloadBtn.type = 'button';
          downloadBtn.addEventListener('click', () => { void save({ download: 'voice-gpu-model' }); });
        } else {
          notes.push(tr('localCloudVoiceModelPlace', gpu.model.name || 'ggml-large-v3-turbo-q5_0.bin',
            gpu.model.folder || '.local/voice', mb));
        }
      }
    }
    if (notes.length || downloadBtn) {
      const extra = el('div', 'local-cloud-extra');
      if (notes.length) extra.append(el('p', 'note', notes.join(' ')));
      if (downloadBtn) extra.append(downloadBtn);
      box.append(extra);
    }
    return box;
  }

  function render() {
    const card = byId('local-cloud-ai-card');
    if (!deps.offered()) { card.hidden = true; return; }
    card.hidden = false;
    byId('local-cloud-status').textContent = error || note;
    if (!settings) {
      byId('local-cloud-rows').replaceChildren(el('p', 'muted', loading ? tr('refreshing') : error || tr('refreshing')));
      return;
    }
    const prefer = byId<HTMLSelectElement>('local-cloud-prefer');
    const preferOptions: LocalCloudPrefer[] = ['local', 'cloud', 'mixed'];
    const signature = preferOptions.join();
    if (prefer.dataset.options !== signature) {
      prefer.replaceChildren(...preferOptions.map(id => {
        const opt = el('option', '', tr(PREFER_LABEL[id]));
        opt.value = id;
        if (id === 'mixed') opt.disabled = true;
        return opt;
      }));
      prefer.dataset.options = signature;
    }
    if (document.activeElement !== prefer) prefer.value = settings.prefer;
    renderGpu(settings.gpu);
    byId('local-cloud-rows').replaceChildren(...settings.rows.filter(row => row.task !== 'ai-chat').map(renderRow));
    syncPickRows();
  }

  byId<HTMLSelectElement>('local-cloud-prefer').addEventListener('change', ev => {
    const value = (ev.target as HTMLSelectElement).value as LocalCloudPrefer;
    if (value === 'mixed') return;
    void save({ prefer: value });
  });

  return {
    reset,
    load,
    render,
    settings: () => settings,
  };
}
