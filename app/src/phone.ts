// Phone page (the Even app's WebView): connection status, the same Filter by
// Agent / Filter by Workspace selections the glasses use, and provider usage.
// Session titles and workspace names come from the PC, so every value is set with
// textContent, never innerHTML.
import { api, type ReaderCloudProxy, type ReaderConvertEngine, type ReaderEngine, type ReaderFileAdded, type ReaderItem, type ReaderList, type ReaderPdfSetting, type Thread, type Usage, type UsageLimit, type Workspace } from './api';
import { orcaAgents, hermesOffered, originThreads, originLabel, SESSION_ORIGINS, workspaceSections, toggleWorkspace, workspaceSummary, type SessionOrigin } from './filters';
import { formatReset, RESET_MODES, type ResetMode } from './usage-reset';
import { intlLocale, t as tr, type Key } from './i18n';
import { accountName, mailLabelName, mailLabelUnread, matchesMailLabel, type AccountLabels } from './mail';
import { moduleLabel, type GlassModule } from './session-list';
import { chatTime } from './chat';
import { docActionLabel as actionLabel, docAsksFirst as asksFirst, readerKindLabel, readerTitle, choiceLabel, isConvertEngine, pdfEngineLabel, pdfSettingLabel, pdfSettingNote, cloudProxyLine, deleteFileNote, type DocAction, type LinkAction } from './reader-module';
import { createSendPages } from './reader-send';
import { aiEngineName, aiError } from './ai-chat';
import type { AiCatalog, AiCatalogModel, AiEngineId, AiSettings } from './api';

export type Connection =
  | { state: 'connected'; ms: number }
  | { state: 'demo' }
  | { state: 'offline'; error: string }
  | { state: 'unpaired' }
  | { state: 'connecting' };

export type PhoneDeps = {
  aiSupported(): boolean;
  updateAiEngines(engines: AiEngineId[]): void;
  modules(): { offered: readonly GlassModule[]; selected: GlassModule };
  setModule(module: GlassModule): Promise<void>;
  mailLabels(): Promise<AccountLabels[]>;
  selectedMailLabels(): ReadonlySet<string>;
  toggleMailLabel(key: string): Promise<void>;
  // Filter by email address: mailboxes switched off on both screens.
  mailAccount(): string | undefined;
  selectMailAccount(id: string): Promise<void>;
  chatNetworks(): Promise<string[]>;
  chatNetworkSelected(name: string): boolean;
  toggleChatNetwork(name: string, networks: string[]): Promise<void>;
  chatTranslate(): boolean;
  chatTranslateAvailable(): boolean;
  setChatTranslation(enabled: boolean): Promise<void>;
  // The glasses own these values; the phone reads and writes them through main.ts
  // so both screens stay in step (main re-renders the glasses after a phone change).
  // origin: Sessions All / Orca / Outside Orca (2026-11-30), applied before the agent and workspace.
  filters(): { origin: SessionOrigin; provider: string; orca: Set<string> | null; hermes: Set<string> | null };
  setSessionOrigin(origin: SessionOrigin): Promise<void>;
  setProvider(id: string): Promise<void>;
  setWorkspaces(hermes: boolean, value: Set<string> | null): Promise<void>;
  resetMode(): ResetMode;
  setResetMode(mode: ResetMode): Promise<void>;
  agentName(id: string): string;
  // The glasses reader's display (Settings tab): the long-press menu's Font, Background with its
  // Halo switch, and App Brightness. Lists and labels come from main.ts, as the glasses show them.
  // Menu font (2026-11-30): the module lists' own font ('list-text'), set apart from the reader font.
  reader(): ReaderSettings;
  setReaderFont(id: string): Promise<void>;
  setMenuFont(id: string): Promise<void>;
  setReaderBackground(id: string): Promise<void>;
  setReaderHalo(on: boolean): Promise<void>;
  setReaderInk(level: number): Promise<void>;
  // The Reader module's documents (Home tab, when Reader is the module): the list, a pasted link or
  // text to add, and per PDF the conversions the bridge offers; Remove for every document. main.ts
  // makes the bridge calls so the glasses' list follows.
  readerList(page: number): Promise<ReaderList>;
  readerChoices(item: ReaderItem): ReaderConvertEngine[];
  addToReader(value: string): Promise<string>;
  convertDocument(item: ReaderItem, engine: ReaderConvertEngine): Promise<void>;
  // Delete (2026-11-30): the document leaves the library (a PC folder file goes to its Recycle Bin).
  deleteDocument(item: ReaderItem): Promise<void>;
  // A tap on a document's title opens it on the glasses (2026-11-30).
  openOnGlasses(item: ReaderItem): Promise<void>;
  // A file from this phone (2026-11-30; capabilities.readerFiles): PDF, text or Markdown, up to 50 MB.
  readerFilesOffered(): boolean;
  uploadToReader(file: { name: string; size: number; arrayBuffer(): Promise<ArrayBuffer> }): Promise<ReaderFileAdded>;
  // Link documents (2026-11-30): Fetch again, and Save to Wayback for a failed one (it publishes the
  // link: the card asks first).
  readerLinkActions(item: ReaderItem): LinkAction[];
  linkDocument(item: ReaderItem, action: LinkAction): Promise<void>;
  // 'Send pages from Chrome' (2026-11-30): offered by the bridge (capabilities.readerPage), and the
  // bookmark's code (fresh = a new add-only key; older bookmarks stop working).
  readerPagesOffered(): boolean;
  readerBookmarklet(fresh: boolean): Promise<string>;
  // The 'PDF conversion' setting (2026-11-30; Settings tab), kept on the bridge: null when the bridge has
  // none. value: the saved setting (null until read); options: what the bridge takes now; choices: what
  // the list shows (the options, and a saved Claude or Codex whose CLI is gone, marked unavailable).
  // proxy (2026-11-30): the proxy the cloud runs go through; undefined from a bridge that does not say.
  pdfSetting(): { value: ReaderPdfSetting | null; options: readonly ReaderPdfSetting[]; choices: readonly ReaderPdfSetting[]; proxy?: ReaderCloudProxy } | null;
  setPdfSetting(setting: ReaderPdfSetting): Promise<void>;
};

// font: the reader font; menuFont: the menu font. Both choose from `fonts` (Native first).
export type ReaderSettings = {
  font: string;
  menuFont: string;
  fonts: { id: string; label: string }[];
  background: string;
  backgrounds: { id: string; label: string }[];
  halo: boolean;
  ink: number;
  inks: number[];
};

// The Reader card reads its list again while shown: every 20 s, every 3 s while one converts.
export const DOCS_POLL_MS = 20_000, DOCS_CONVERTING_MS = 3000;

// Dictionary keys, looked up at render time so a language change applies at once.
const MODE_LABEL: Record<ResetMode, Key> = { computer: 'modeComputer', phone: 'modePhone', absolute: 'modeAbsolute' };
const WINDOWS = [['session', 'window5h'], ['weekly', 'windowWeekly'], ['monthly', 'windowMonthly']] as const;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export function createPhone(deps: PhoneDeps) {
  let threads: Thread[] = [];
  let catalog: Workspace[] = [];
  let usage: Usage | null = null;
  let usageError = '';
  let loaded = false;
  let loading: Promise<void> | null = null;
  let workspacesOpen = false;
  let lastConnection: Connection = { state: 'connecting' };
  let mailGroups: AccountLabels[] | null = null;
  let mailError = false;
  let mailRequest = 0;
  let mailLoading = false;
  let networkCatalog: string[] | undefined;
  let networkError = false;
  let networkRequest: Promise<void> | undefined;
  const names = new Map<string, string>();
  // Reader card: the documents (null = not read yet), a failed read, the request in flight (a newer
  // one wins), and the Claude/Codex/Remove choice waiting for Confirm.
  let docs: ReaderItem[] | null = null;
  let docsError = '';
  let docsRequest = 0;
  let docsLoading = false;
  let docsTimer: ReturnType<typeof setTimeout> | undefined;
  let confirming: { id: string; action: DocAction } | null = null;
  let docsBusy = false;
  let aiSettings: AiSettings | undefined;
  let aiRouterCatalog: AiCatalog | undefined;
  let aiRequest = false;
  let aiConnection = 0;
  // 'Send pages from Chrome' in the Reader card (app/src/reader-send.ts).
  const sendPages = createSendPages({ bookmarklet: fresh => deps.readerBookmarklet(fresh) }, id => byId(id));

  // Tabs: Home (status, filters, usage, composer) and Settings (setup and log).
  for (const [tab, page] of [['tab-home', 'page-home'], ['tab-settings', 'page-settings']] as const) {
    byId(tab).addEventListener('click', () => {
      for (const [t, p] of [['tab-home', 'page-home'], ['tab-settings', 'page-settings']] as const) {
        byId(t).classList.toggle('on', t === tab);
        byId(p).hidden = p !== page;
      }
      if (page === 'page-settings' && deps.aiSupported?.()) void loadAiSettings();
    });
  }
  byId('conn-toggle').addEventListener('click', () => setConnOpen(byId('conn-body').hidden));
  byId('ws-toggle').addEventListener('click', () => { workspacesOpen = !workspacesOpen; renderFilters(); });
  byId('usage-refresh').addEventListener('click', () => { void load(); });
  byId('mail-label-search').addEventListener('input', renderMail);
  byId('docs-refresh').addEventListener('click', () => { void loadDocs(); });
  // Choose file: the phone's file picker (if the WebView opens one), then the upload.
  const fileInput = byId<HTMLInputElement>('docs-file');
  byId('docs-upload').addEventListener('click', () => { fileInput.value = ''; fileInput.click(); });
  fileInput.addEventListener('change', () => { const file = fileInput.files?.[0]; if (file) void uploadDoc(file); });
  async function uploadDoc(file: { name: string; size: number; arrayBuffer(): Promise<ArrayBuffer> }) {
    if (docsBusy) return;
    docsBusy = true;
    const status = byId('docs-status');
    status.textContent = tr('readerUploading');
    try {
      const result = await deps.uploadToReader(file);
      status.textContent = result.existing ? tr('readerAlreadyAdded') : tr('readerAdded');
      void loadDocs();
    } catch (e) { status.textContent = (e as Error).message; }
    finally { docsBusy = false; fileInput.value = ''; }
  }
  // Add to Reader: a link alone is a link, anything else text (reader-module.ts parseReaderInput).
  byId('docs-form').addEventListener('submit', async ev => {
    ev.preventDefault();
    const input = byId<HTMLTextAreaElement>('docs-input');
    const status = byId('docs-status');
    if (docsBusy) return;
    docsBusy = true;
    status.textContent = tr('readerAdding');
    try {
      await deps.addToReader(input.value);
      input.value = '';
      status.textContent = tr('readerAdded');
      void loadDocs();
    } catch (e) { status.textContent = (e as Error).message; }
    finally { docsBusy = false; }
  });
  byId<HTMLSelectElement>('agent-filter').addEventListener('change', async ev => {
    const id = (ev.target as HTMLSelectElement).value;
    await deps.setProvider(id);
    renderFilters();
  });
  // Glasses reader settings: each control saves through main.ts, which redraws the glasses; the
  // card is redrawn from main's values, so a refused or failed change shows the saved one again.
  const readerControl = (id: string, set: (value: string) => Promise<void>) =>
    byId<HTMLSelectElement>(id).addEventListener('change', ev => {
      const select = ev.target as HTMLSelectElement;
      void set(select.value).finally(() => { select.blur(); renderReader(); });
    });
  readerControl('reader-font', id => deps.setReaderFont(id));
  readerControl('menu-font', id => deps.setMenuFont(id));
  readerControl('reader-background', id => deps.setReaderBackground(id));
  readerControl('reader-ink', level => deps.setReaderInk(Number(level)));
  byId<HTMLInputElement>('reader-halo').addEventListener('change', ev => {
    void deps.setReaderHalo((ev.target as HTMLInputElement).checked).finally(renderReader);
  });
  // PDF conversion (2026-11-30): saved on the bridge at once; the note under the list says what the
  // chosen setting does (Claude and Codex: where the PDF goes and whose plan it counts against).
  byId<HTMLSelectElement>('pdf-engine').addEventListener('change', ev => {
    const select = ev.target as HTMLSelectElement;
    const status = byId('pdf-engine-status');
    status.textContent = '';
    void deps.setPdfSetting(select.value as ReaderPdfSetting)
      .then(() => { status.textContent = tr('readerPdfSaved'); }, e => { status.textContent = (e as Error).message; })
      .finally(() => { select.blur(); renderPdfSetting(); });
  });
  // Sessions: All, Orca, Outside Orca, as on the glasses' toggle row (one saved setting).
  const origins = byId('origin-filter');
  for (const origin of SESSION_ORIGINS) {
    const button = el('button', 'seg-item', originLabel(origin));
    button.type = 'button';
    button.dataset.origin = origin;
    button.addEventListener('click', async () => { await deps.setSessionOrigin(origin); renderFilters(); });
    origins.append(button);
  }
  const modes = byId('reset-mode');
  for (const mode of RESET_MODES) {
    const button = el('button', 'seg-item', tr(MODE_LABEL[mode]));
    button.type = 'button';
    button.dataset.mode = mode;
    button.addEventListener('click', async () => { await deps.setResetMode(mode); renderUsage(); });
    modes.append(button);
  }

  function setConnOpen(open: boolean) {
    byId('conn-body').hidden = !open;
    // The chevron is drawn by CSS and turns with aria-expanded (D Lens, 2026-12-01).
    byId('conn-toggle').setAttribute('aria-expanded', String(open));
  }

  function connection(c: Connection) {
    aiConnection++;
    aiSettings = undefined;
    aiRouterCatalog = undefined;
    aiRequest = false;
    byId('ai-settings-status').textContent = '';
    lastConnection = c;
    const dot = byId('conn-dot');
    dot.className = `dot ${c.state === 'connected' || c.state === 'demo' ? 'ok' : c.state === 'offline' ? 'bad' : ''}`;
    byId('conn-text').textContent = connectionText(c);
    const usable = c.state === 'connected' || c.state === 'demo';
    mailRequest++;
    mailGroups = null;
    mailLoading = mailError = false;
    resetNetworks();
    resetDocs();
    if (!usable) sendPages.reset();
    if (c.state === 'unpaired' || c.state === 'offline') setConnOpen(true);
    if (usable) { setConnOpen(false); if (deps.modules().selected === 'coding') void load(); }
    render();
    if (!byId('page-settings').hidden && deps.aiSupported?.()) void loadAiSettings();
  }

  function connectionText(c: Connection) {
    return c.state === 'connected' ? tr('connConnected', c.ms)
      : c.state === 'demo' ? tr('connDemo')
      : c.state === 'offline' ? tr('connOffline', c.error)
      : c.state === 'connecting' ? tr('connConnecting') : tr('connUnpaired');
  }

  // Language change: redraw every text this module wrote; data-i18n text is
  // handled by applyPage() in main.ts.
  function retranslate() {
    byId('conn-text').textContent = connectionText(lastConnection);
    modes.querySelectorAll<HTMLButtonElement>('button').forEach(button => { button.textContent = tr(MODE_LABEL[button.dataset.mode as ResetMode]); });
    origins.querySelectorAll<HTMLButtonElement>('button').forEach(button => { button.textContent = originLabel(button.dataset.origin as SessionOrigin); });
    if (!loading) byId('usage-refresh').textContent = tr('refresh');
    render();
  }

  async function load() {
    if (loading) return loading;
    loading = (async () => {
      byId('usage-refresh').textContent = tr('refreshing');
      const [t, w, u] = await Promise.allSettled([api.threads(), api.workspaces(), api.usage()]);
      if (t.status === 'fulfilled') threads = t.value;
      if (w.status === 'fulfilled') catalog = w.value;
      if (u.status === 'fulfilled') { usage = u.value; usageError = ''; }
      else usageError = (u.reason as Error)?.message || '';
      for (const x of threads) if (x.workspaceId) names.set(x.workspaceId, (x.agent === 'hermes' ? x.workspaceLabel : x.workspaceName) || x.workspaceLabel || x.workspaceName || tr('workspaceFallback'));
      for (const x of catalog) names.set(x.id, x.name);
      loaded = true;
      render();
    })().finally(() => { loading = null; byId('usage-refresh').textContent = tr('refresh'); });
    return loading;
  }

  // The page redraws often (polls, filters): a list's options are rebuilt only when they change (a
  // language switch), and a list in use (focused: Android's picker may be open) keeps its value.
  const fill = (id: string, options: { id: string; label: string }[], value: string) => {
    const select = byId<HTMLSelectElement>(id);
    const signature = JSON.stringify(options);
    if (select.dataset.options !== signature) {
      select.replaceChildren(...options.map(o => { const opt = el('option', '', o.label); opt.value = o.id; return opt; }));
      select.dataset.options = signature;
    }
    if (document.activeElement !== select) select.value = value;
  };
  // The 'PDF conversion' card (2026-11-30): shown when the bridge has the setting and is connected.
  function renderPdfSetting() {
    const setting = deps.pdfSetting?.() ?? null;
    const usable = lastConnection.state === 'connected' || lastConnection.state === 'demo';
    byId('pdf-card').hidden = !setting || !usable;
    if (!setting || !usable) return;
    const options = setting.choices.map(id => ({ id,
      label: setting.options.includes(id) ? pdfSettingLabel(id) : tr('readerPdfNotAvailable', pdfSettingLabel(id)) }));
    fill('pdf-engine', options, setting.value ?? '');
    const select = byId<HTMLSelectElement>('pdf-engine');
    const shown = (document.activeElement === select ? select.value : setting.value) as ReaderPdfSetting | null;
    byId('pdf-engine-note').textContent = shown && setting.choices.includes(shown) ? pdfSettingNote(shown) : '';
    // How Claude and Codex connect (2026-11-30, Eugene: "I want it through the proxy").
    const route = byId('pdf-engine-route');
    route.hidden = !setting.proxy;
    route.textContent = setting.proxy ? cloudProxyLine(setting.proxy) : '';
  }
  function renderReader() {
    const r = deps.reader();
    fill('menu-font', r.fonts, r.menuFont);
    fill('reader-font', r.fonts, r.font);
    fill('reader-background', r.backgrounds, r.background);
    fill('reader-ink', r.inks.map(n => ({ id: String(n), label: String(n) })), String(r.ink));
    byId<HTMLInputElement>('reader-halo').checked = r.halo;
  }

  function render() {
    renderReader();
    renderPdfSetting();
    renderAiSettings();
    const usable = lastConnection.state === 'connected' || lastConnection.state === 'demo';
    const { offered, selected } = deps.modules();
    byId<HTMLInputElement>('mail-label-search').placeholder = tr('mailSearchLabel');
    const switcher = byId('module-switch');
    switcher.hidden = !usable;
    switcher.replaceChildren(...offered.map(module => {
      const button = el('button', `seg-item${module === selected ? ' on' : ''}`, moduleLabel(module));
      button.type = 'button';
      button.setAttribute('aria-pressed', String(module === selected));
      button.addEventListener('click', () => { void deps.setModule(module); });
      return button;
    }));
    const email = usable && selected === 'email';
    const chat = usable && selected === 'chat';
    const reading = usable && selected === 'reader';
    byId('mail-filters-card').hidden = !email;
    byId('chat-filters-card').hidden = !chat;
    byId('docs-card').hidden = !reading;
    byId('filters-card').hidden = byId('usage-card').hidden = !usable || selected !== 'coding';
    if (!chat) resetNetworks();
    if (!reading) resetDocs();
    if (reading) {
      byId('docs-upload-box').hidden = !deps.readerFilesOffered();
      sendPages.show(deps.readerPagesOffered());
      renderDocs();
      if (docs === null && !docsLoading && !docsError) void loadDocs();
    } else if (email) {
      renderMail();
      if (mailGroups === null && !mailLoading) void refreshLabels();
    } else if (chat) {
      renderNetworks();
      if (!networkCatalog && !networkRequest && !networkError) loadNetworks();
    } else if (usable) {
      if (!loaded && !loading) void load();
      renderFilters();
      renderUsage();
    }
  }

  async function changeAiSettings(action: () => Promise<AiSettings>) {
    if (aiRequest || byId('ai-card').hidden) return;
    const connection = aiConnection;
    const status = byId('ai-settings-status');
    aiRequest = true;
    status.textContent = tr('refreshing');
    try {
      const result = await action();
      if (connection !== aiConnection) return;
      aiSettings = result;
      deps.updateAiEngines(result.engines.filter(engine => engine.available).map(engine => engine.id));
      status.textContent = '';
    } catch (error) {
      if (connection === aiConnection) status.textContent = aiError((error as Error).message);
    } finally {
      if (connection === aiConnection) { aiRequest = false; renderAiSettings(); }
    }
  }

  function loadAiSettings() {
    const connection = aiConnection;
    return changeAiSettings(async () => {
      const [settings, catalog] = await Promise.all([
        api.ai.settings(),
        api.ai.openRouterModels?.().catch(() => undefined),
      ]);
      if (connection === aiConnection && Array.isArray(catalog?.models) && Array.isArray(catalog.recommended)) aiRouterCatalog = catalog;
      return settings;
    });
  }

  function routerModelLabel(model: AiCatalogModel, currency: Intl.NumberFormat) {
    if (model.id.endsWith(':free')) return model.name + ' · ' + tr('aiModelFree');
    const prices = [
      model.input !== undefined && tr('aiPriceInput', currency.format(model.input)),
      model.output !== undefined && tr('aiPriceOutput', currency.format(model.output)),
    ].filter(Boolean).join(' / ');
    return prices ? model.name + ' · ' + tr('aiPricePerMillion', prices) : model.name;
  }

  function renderAiSettings() {
    const card = byId('ai-card');
    card.hidden = !deps.aiSupported?.() || (lastConnection.state !== 'connected' && lastConnection.state !== 'demo');
    if (card.hidden || aiRequest) return;
    const body = byId('ai-settings');
    if (!aiSettings) { body.replaceChildren(); return; }
    const button = (label: Key, run: () => void) => {
      const item = el('button', 'pick', tr(label));
      item.type = 'button';
      item.addEventListener('click', run);
      return item;
    };
    const option = (value: string, name: string) => {
      const item = el('option', '', name);
      item.value = value;
      return item;
    };
    const more = ':more';
    const other = ':other';
    const currency = new Intl.NumberFormat(intlLocale(), {
      style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol', maximumFractionDigits: 6,
    });
    const number = new Intl.NumberFormat(intlLocale());
    const rates = (price: { input: number; output: number }) => tr('aiPricePerMillion',
      currency.format(price.input) + ' / ' + currency.format(price.output));
    const keyFields = {
      local: ['ollamaKey', 'aiOllamaKey'], openrouter: ['openRouterKey', 'aiKey'], gemini: ['geminiKey', 'aiGeminiKey'],
    } as const;
    const rows = aiSettings.engines.map(engine => {
      const section = el('section', 'ai-provider');
      section.dataset.engine = engine.id;
      const controls = el('div', 'ai-provider-controls');
      const row = el('div', 'ai-model-row');
      const name = aiEngineName(engine.id);
      const label = el('label', 'ai-provider-label', name);
      section.append(label, controls);
      controls.append(row);
      const select = el('select');
      select.id = label.htmlFor = 'ai-model-' + engine.id;
      select.setAttribute('aria-label', name + ' ' + tr('aiModel'));
      const pricing = engine.id === 'gemini' ? engine.pricing : undefined;
      const priceNote = el('p', 'note ai-gemini-price');
      const catalog = engine.id === 'openrouter' ? aiRouterCatalog : undefined;
      const routerLabels = new Map(catalog?.models.map(model => [model.id, routerModelLabel(model, currency)]));
      const supportsAuto = engine.id === 'codex' || engine.id === 'cursor';
      const ids = catalog ? [...catalog.recommended, ...(routerLabels.has(engine.model) ? [engine.model] : [])]
        : [...(supportsAuto ? ['auto'] : []), ...engine.models];
      const known = new Set(ids.filter(Boolean));
      if (!engine.model) select.append(option('', tr('aiPickModel')));
      for (const id of known) {
        const price = pricing?.models[id];
        const text = price ? [id, rates(price), ...(price.paidOnly ? [tr('aiGeminiPaidOnly')] : [])].join(' · ') :
          engine.id === 'codex' && id === 'auto' ? tr('aiCodexAuto') :
            engine.unavailableModels?.includes(id) ? tr('aiModelRejected', id) : routerLabels.get(id) ?? id;
        select.append(option(id, text));
      }
      if (catalog?.models.length) select.append(option(more, tr('aiMoreModels')));
      select.append(option(other, tr('aiOtherModel')));
      select.value = !engine.model || known.has(engine.model) ? engine.model : other;

      const custom = el('input', 'ai-model-detail');
      custom.id = select.id + '-custom';
      custom.type = 'text';
      custom.maxLength = 200;
      custom.autocomplete = 'off';
      custom.spellcheck = false;
      custom.placeholder = tr('aiCustomModel');
      custom.setAttribute('aria-label', name + ' ' + tr('aiCustomModel'));
      custom.value = engine.model;
      const rejection = el('p', 'note');
      const finder = el('div', 'ai-model-detail');
      const search = el('input');
      search.type = 'search';
      search.placeholder = tr('aiSearchModels');
      search.setAttribute('aria-label', tr('aiSearchModels'));
      const matches = el('select');
      matches.id = select.id + '-matches';
      matches.setAttribute('aria-label', name + ' · ' + tr('aiMoreModels'));
      finder.append(search, matches);

      const selected = () => select.value === other ? custom.value.trim() : select.value === more ? matches.value : select.value;
      const save = button('aiSave', () => {
        const value = selected();
        if (value) void changeAiSettings(() => api.ai.setSettings({ models: { [engine.id]: value } }));
      });
      const updateSave = () => {
        const value = selected();
        save.disabled = !value;
        const rejected = select.value === other && engine.unavailableModels?.includes(value);
        rejection.hidden = !rejected;
        if (rejected) rejection.textContent = tr('aiModelRejected', value);
        const price = known.has(value) ? pricing?.models[value] : undefined;
        priceNote.hidden = !price;
        if (price) {
          priceNote.textContent = [tr('aiGeminiStandardPrice', rates(price)),
            ...(price.long ? [tr('aiGeminiLongPrice', number.format(price.long.above), rates(price.long))] : []),
            ...(price.paidOnly ? [tr('aiGeminiPaidOnly')] : [])].join(' · ');
        }
      };
      const searchCatalog = () => {
        const query = search.value.toLowerCase().trim();
        const found = (catalog?.models ?? []).filter(model => `${model.name} ${model.id}`.toLowerCase().includes(query));
        const prior = matches.value;
        matches.replaceChildren(option('', tr(found.length ? 'aiPickModel' : 'aiNoModels')),
          ...found.map(model => option(model.id, routerLabels.get(model.id) ?? model.id)));
        matches.value = found.some(model => model.id === prior) ? prior : '';
        updateSave();
      };
      const updateMode = () => {
        custom.hidden = select.value !== other;
        finder.hidden = select.value !== more;
        if (!finder.hidden && matches.options.length === 0) searchCatalog();
        updateSave();
      };
      select.addEventListener('change', updateMode);
      custom.addEventListener('input', updateSave);
      search.addEventListener('input', searchCatalog);
      matches.addEventListener('change', updateSave);
      updateMode();
      row.append(select, custom);
      if (catalog?.models.length) row.append(finder);
      row.append(save);
      if (engine.id !== 'local' || engine.web) {
        const webLabel = el('label', 'check ai-web-switch');
        const toggle = el('input');
        toggle.type = 'checkbox';
        toggle.setAttribute('role', 'switch');
        toggle.setAttribute('aria-label', name + ' · ' + tr('aiWebSearch'));
        toggle.checked = engine.webEnabled !== false;
        toggle.addEventListener('change', () => {
          if (aiRequest) { toggle.checked = engine.webEnabled !== false; return; }
          const enabled = toggle.checked;
          toggle.disabled = true;
          void changeAiSettings(() => api.ai.setSettings({ webSearch: { [engine.id]: enabled } }));
        });
        webLabel.append(toggle, el('span', '', tr('aiWebSearch')));
        controls.append(webLabel);
      }
      if (engine.id === 'codex') controls.append(rejection, el('p', 'note', tr('aiCodexModelNote')));
      if (engine.id === 'cursor' && engine.available) {
        controls.append(button('aiCursorModels', () => { void changeAiSettings(api.ai.cursorModels); }));
      }
      if (engine.id === 'gemini' && aiSettings?.keySources.gemini) {
        controls.append(button('aiGeminiModels', () => { void changeAiSettings(api.ai.geminiModels); }));
      }
      if (pricing) {
        controls.append(priceNote, el('p', 'note ai-gemini-grounding', tr('aiGeminiGroundingPrice',
          currency.format(pricing.grounding.perThousand), number.format(1000), number.format(pricing.grounding.monthlyAllowance))));
      }
      if (engine.id === 'openrouter') controls.append(el('p', 'note', tr('aiOpenRouterWebCost')));
      const id = engine.id;
      if (id === 'local' || id === 'openrouter' || id === 'gemini') {
        const [field, labelKey] = keyFields[id];
        const source = aiSettings?.keySources[id];
        const keyName = tr(labelKey);
        const key = el('input');
        key.type = 'password';
        key.maxLength = 512;
        key.autocomplete = 'new-password';
        key.spellcheck = false;
        // The fixed mask discloses neither the key nor its length.
        key.placeholder = source ? '••••••••••••' : keyName;
        key.setAttribute('aria-label', keyName);
        const keyRow = el('div', 'ai-key-row');
        keyRow.append(key, button(source ? 'aiReplaceKey' : 'aiSave', () => {
          const value = key.value.trim();
          key.value = '';
          if (value) void changeAiSettings(() => api.ai.setSettings({ [field]: value }));
        }));
        if (source === 'phone') {
          const remove = button('aiRemoveKey', () => { void changeAiSettings(() => api.ai.setSettings({ [field]: null })); });
          remove.setAttribute('aria-label', `${tr('aiRemoveKey')} (${keyName})`);
          keyRow.append(remove);
        }
        const file = '.local/' + (id === 'local' ? 'ollama' : id) + '-key.txt';
        const sourceNote = source === 'phone' ? tr('aiKeyFromPhone', keyName) :
          source === 'file' ? tr('aiKeyFromFile', keyName, file) : tr('aiKeyMissing', keyName);
        const creditStatus = id === 'local' && source && aiSettings?.ollamaWebNeedsCredits ? ' · ' + tr('aiOllamaNoCredits') : '';
        controls.append(keyRow, el('p', 'note', sourceNote + creditStatus));
        if (id === 'local') controls.append(el('p', 'note', tr('aiOllamaWebCost')));
      }
      return section;
    });
    body.replaceChildren(...rows);
  }

  function resetNetworks() {
    networkCatalog = undefined;
    networkError = false;
    networkRequest = undefined;
  }

  function loadNetworks() {
    const request = deps.chatNetworks().then(networks => {
      if (networkRequest === request) networkCatalog = networks;
    }, () => {
      if (networkRequest === request) networkError = true;
    }).finally(() => {
      if (networkRequest === request) { networkRequest = undefined; renderNetworks(); }
    });
    networkRequest = request;
  }

  function renderNetworks() {
    // Hidden when the bridge PC has no local translation model.
    byId('chat-translation').replaceChildren(...(deps.chatTranslateAvailable()
      ? [checkbox(tr('chatTranslateEnglish'), deps.chatTranslate(), () => deps.setChatTranslation(!deps.chatTranslate()))]
      : [el('p', 'muted', tr('chatTranslateUnavailable'))]));
    const networks = networkCatalog ?? [];
    const rows = networks.map(name => checkbox(name, deps.chatNetworkSelected(name), () => deps.toggleChatNetwork(name, networks)));
    byId('chat-network-list').replaceChildren(...(rows.length ? rows :
      [el('p', 'muted', tr(networkError ? 'chatUnavailable' : networkCatalog ? 'chatNoNetworks' : 'refreshing'))]));
  }

  // ---- Reader card ----
  function resetDocs() {
    docsRequest++;
    clearTimeout(docsTimer);
    docs = null;
    docsError = '';
    docsLoading = false;
    confirming = null;
  }

  // The newest 32 documents (four bridge pages). While the card is shown it reads them again every
  // 20 s, every 3 s while one converts (2026-11-30: new pages from the bookmark, the folder or the
  // glasses show without a tap); Refresh reads at once.
  async function loadDocs() {
    if (deps.modules().selected !== 'reader') return;
    const request = ++docsRequest;
    clearTimeout(docsTimer);
    docsLoading = true;
    try {
      const items: ReaderItem[] = [];
      for (let page = 0; page < 4; page++) {
        const result = await deps.readerList(page);
        items.push(...result.items);
        if (!result.hasMore) break;
      }
      if (request !== docsRequest) return;
      docs = items;
      docsError = '';
    } catch (e) {
      if (request === docsRequest) docsError = (e as Error).message || tr('readerUnavailable');
    } finally {
      if (request === docsRequest && deps.modules().selected === 'reader') {
        docsTimer = setTimeout(() => { void loadDocs(); }, docs?.some(item => item.status === 'converting') ? DOCS_CONVERTING_MS : DOCS_POLL_MS);
      }
      if (request === docsRequest) { docsLoading = false; renderDocs(); }
    }
  }

  function refreshDocs() { if (deps.modules().selected === 'reader') void loadDocs(); }

  // A title tapped: the document opens on the glasses; the status line says so (or why not).
  async function openOnGlasses(item: ReaderItem) {
    const status = byId('docs-status');
    status.textContent = tr('readerOpening');
    try {
      await deps.openOnGlasses(item);
      if (status.textContent === tr('readerOpening')) status.textContent = '';
    } catch (e) { status.textContent = (e as Error).message; }
  }

  // A PDF's engine with where it ran (2026-11-30): 'Marker (local)', 'Text layer (local)', 'Claude
  // (cloud)', 'Codex (cloud)'; a web page's: Readability, an archive copy, your browser.
  const ENGINE_NAME: Partial<Record<ReaderEngine, () => string>> = {
    readability: () => 'Readability', archive: () => tr('readerEngineArchive'), browser: () => tr('readerEngineBrowser'),
  };
  const engineName = (engine: ReaderEngine) => isConvertEngine(engine) ? pdfEngineLabel(engine) : ENGINE_NAME[engine]?.() ?? '';
  // The row's state: converting (with the engine running it), failed (the reason), waiting for a choice.
  function docState(item: ReaderItem) {
    if (item.status === 'converting') return item.convertingWith ? tr('readerConvertingWith', pdfEngineLabel(item.convertingWith)) : tr('readerConverting');
    if (item.status === 'failed') return tr('readerFailed', item.error || tr('readerNotDone'));
    if (item.status === 'waiting') return item.error ? `${tr('readerWaitingChoice')}: ${item.error}` : tr('readerWaitingChoice');
    return '';
  }

  function renderDocs() {
    const list = byId('docs-list');
    if (!docs) {
      list.replaceChildren(el('p', 'muted', docsError ? `${tr('readerUnavailable')}: ${docsError}` : tr('refreshing')));
      return;
    }
    if (!docs.length) { list.replaceChildren(el('p', 'muted', tr('readerEmpty'))); return; }
    list.replaceChildren(...docs.map(item => {
      const row = el('div', 'doc');
      // Never opened: bold, as the glasses mark it '/'. A tap opens it on the glasses (2026-11-30).
      const title = el('button', `doc-title doc-open${item.opened ? '' : ' unread'}`, readerTitle(item));
      title.type = 'button';
      title.addEventListener('click', () => { void openOnGlasses(item); });
      row.append(title);
      const state = docState(item);
      const engine = item.engine && item.status !== 'waiting' ? engineName(item.engine) : '';
      row.append(el('div', 'muted', [readerKindLabel(item.kind), chatTime(item.addedAt), engine, state].filter(Boolean).join(' · ')));
      // A failed conversion of a document that still has text keeps its reason here too.
      if (item.status === 'ready' && item.error) row.append(el('div', 'muted', tr('readerFailed', item.error)));
      const wait = confirming?.id === item.id ? confirming.action : null;
      if (wait) {
        // Claude, Codex, Save to Wayback and Delete ask first, in place (no browser dialog: it would
        // block the Even WebView); the glasses do the same on a page of their own. Save to Wayback says
        // what it publishes; Delete asks Yes/No and says when a PC file goes to the Recycle Bin.
        const note = wait === 'delete' ? [tr('readerDeleteQuestion'), deleteFileNote(item)].filter(Boolean).join(' ')
          : wait === 'archive' ? tr('readerWaybackNote')
            : tr(wait === 'claude' ? 'readerSendsClaude' : 'readerSendsCodex');
        const yes = el('button', 'doc-confirm', wait === 'delete' ? tr('readerDeleteYes') : wait === 'archive' ? tr('readerSaveWaybackConfirm') : actionLabel(wait));
        yes.type = 'button';
        yes.addEventListener('click', () => { void act(item, wait); });
        const no = el('button', '', wait === 'delete' ? tr('readerDeleteNo') : tr('cancel'));
        no.type = 'button';
        no.addEventListener('click', () => { confirming = null; renderDocs(); });
        const actions = el('div', 'doc-actions');
        actions.append(yes, no);
        row.append(el('p', 'muted', note), actions);
        return row;
      }
      const actions = el('div', 'doc-actions');
      // A PDF waiting for a choice (2026-11-30, 'Ask each time'): one button per engine the bridge offers,
      // local first, each saying where it runs ('Claude · cloud: Anthropic'); a tap converts at once, as
      // on the glasses' choice page. Then Delete.
      if (item.status === 'waiting') {
        for (const engine of deps.readerChoices(item)) {
          const button = el('button', 'doc-choice', choiceLabel(engine));
          button.type = 'button';
          button.addEventListener('click', () => { void act(item, engine); });
          actions.append(button);
        }
      }
      // A link's Fetch again (and Save to Wayback when it failed) first, then a PDF's engines, Delete.
      const choices: DocAction[] = item.status === 'waiting' ? ['delete'] : [...deps.readerLinkActions(item), ...deps.readerChoices(item), 'delete'];
      for (const action of choices) {
        const button = el('button', '', actionLabel(action));
        button.type = 'button';
        button.addEventListener('click', () => {
          if (asksFirst(action)) { confirming = { id: item.id, action }; renderDocs(); }
          else void act(item, action);
        });
        actions.append(button);
      }
      row.append(actions);
      return row;
    }));
  }

  // The status line while the bridge works on it, and after it accepted.
  const workingText = (action: DocAction) => action === 'delete' ? '' : action === 'refetch' ? tr('readerFetching')
    : action === 'archive' ? tr('readerSavingWayback') : tr('readerConvertingWith', pdfEngineLabel(action));
  async function act(item: ReaderItem, action: DocAction) {
    if (docsBusy) return;
    docsBusy = true;
    confirming = null;
    const status = byId('docs-status');
    status.textContent = workingText(action);
    try {
      if (action === 'delete') await deps.deleteDocument(item);
      else if (action === 'refetch' || action === 'archive') await deps.linkDocument(item, action);
      else await deps.convertDocument(item, action);
      status.textContent = action === 'delete' ? tr('readerDeleted') : workingText(action);
    } catch (e) { status.textContent = (e as Error).message; }
    finally { docsBusy = false; void loadDocs(); }
  }

  async function refreshLabels(retries = 2) {
    if (deps.modules().selected !== 'email') return;
    const request = ++mailRequest;
    mailLoading = true;
    try {
      const groups = await deps.mailLabels();
      if (request === mailRequest) {
        mailGroups = groups;
        mailError = false;
        const active = groups.find(({ account }) => groups.length === 1 || account.id === deps.mailAccount());
        if (retries && active?.labels.some(label => label.unreadPending)) setTimeout(() => {
          if (request === mailRequest) void refreshLabels(retries - 1);
        }, 2000);
      }
    } catch {
      if (request === mailRequest) { mailGroups = []; mailError = true; }
    } finally {
      if (request === mailRequest) { mailLoading = false; renderMail(); }
    }
  }

  function checkbox(label: string, checked: boolean, onChange: () => Promise<void>) {
    const wrap = el('label', 'check');
    const box = el('input');
    box.type = 'checkbox';
    box.checked = checked;
    box.addEventListener('change', () => { void onChange(); });
    wrap.append(box, el('span', '', label));
    return wrap;
  }

  function choice(name: string, label: string, checked: boolean, onChange: () => Promise<void>) {
    const wrap = el('label', 'check');
    const input = el('input');
    input.type = 'radio';
    input.name = name;
    input.checked = checked;
    input.addEventListener('change', () => { if (input.checked) void onChange(); });
    wrap.append(input, el('span', '', label));
    return wrap;
  }

  function renderMail() {
    const list = byId('mail-label-list');
    const query = byId<HTMLInputElement>('mail-label-search').value.trim();
    const chosen = deps.selectedMailLabels();
    const currentAccount = deps.mailAccount();
    // One mailbox at a time: a choice per address (two or more mailboxes), and the labels of the
    // chosen one below. The glasses toggle the same choice from the row under row 0.
    const groups = mailGroups ?? [];
    const accounts = byId('mail-account-filter');
    accounts.hidden = groups.length < 2;
    byId('mail-account-list').replaceChildren(...groups.map(({ account }) =>
      choice('mail-account', accountName(account), account.id === currentAccount, async () => { await deps.selectMailAccount(account.id); })));
    const rows = groups.filter(({ account }) => groups.length < 2 || account.id === currentAccount).flatMap(({ account, labels }) => {
      const visible = labels.filter(label => matchesMailLabel(mailLabelName(label), query));
      if (query && !visible.length) return [];
      return [el('h5', 'section', accountName(account)), ...(!account.ok ? [el('p', 'muted', tr('mailUnavailable'))] : []),
        ...visible.map(label => {
          const key = `${account.id}:${label.id}`;
          return checkbox(`${mailLabelName(label)} (${mailLabelUnread(label)})`, chosen.has(key), async () => { await deps.toggleMailLabel(key); });
        })];
    });
    list.replaceChildren(...(rows.length ? rows : [el('p', 'muted', mailError ? tr('mailUnavailable') : mailGroups ? tr('mailNoMatches') : tr('refreshing'))]));
  }

  function renderFilters() {
    if (!loaded) return;
    const f = deps.filters();
    const hermes = f.provider === 'hermes';
    origins.querySelectorAll<HTMLButtonElement>('button').forEach(button => {
      const on = button.dataset.origin === f.origin;
      button.classList.toggle('on', on);
      button.setAttribute('aria-pressed', String(on));
    });
    // Agent select: Hermes Agent, a divider, then All Orca sessions and each agent,
    // with session counts so an empty filter is visible before choosing it. Counts and agents are
    // those under the Sessions setting; Hermes Agent and its divider only when it is offered there.
    const select = byId<HTMLSelectElement>('agent-filter');
    const shown = originThreads(threads, f.origin);
    const count = (id: string) => shown.filter(t => id === 'hermes' ? t.agent === 'hermes' : t.agent !== 'hermes' && (id === 'all' || t.agent === id)).length;
    const options: [string, string][] = [
      ...(hermesOffered(threads, f.provider, f.origin) ? [['hermes', 'Hermes Agent'], ['', '──────────']] as [string, string][] : []),
      ...orcaAgents(threads, f.provider, f.origin).map((id): [string, string] => [id, id === 'all' ? tr('allOrcaSessionsRow') : deps.agentName(id)])];
    select.replaceChildren(...options.map(([id, label]) => {
      const option = el('option', '', id ? `${label} (${count(id)})` : label);
      option.value = id;
      option.disabled = !id;
      option.selected = id === f.provider;
      return option;
    }));
    const chosen = hermes ? f.hermes : f.orca;
    byId('ws-label').textContent = hermes ? tr('filterWorkspaceHermes') : tr('filterWorkspace');
    byId('ws-toggle').textContent = workspaceSummary(chosen, names);
    byId('ws-toggle').setAttribute('aria-expanded', String(workspacesOpen));
    const list = byId('ws-list');
    list.hidden = !workspacesOpen;
    if (!workspacesOpen) return;
    const save = (value: Set<string> | null) => async () => { await deps.setWorkspaces(hermes, value); renderFilters(); };
    const sections = workspaceSections(threads, catalog, hermes, chosen, names, f.origin);
    list.replaceChildren(
      checkbox(tr('allWorkspaces'), chosen === null, save(null)),
      ...sections.flatMap(section => [
        ...(section.title ? [el('div', 'section', section.title)] : []),
        ...section.rows.map(([id, name]) => checkbox(name, !!chosen?.has(id), () => save(toggleWorkspace(deps.filters()[hermes ? 'hermes' : 'orca'], id))())),
      ]),
    );
  }

  function renderUsage() {
    if (!loaded) return;
    const mode = deps.resetMode();
    byId("reset-mode").querySelectorAll<HTMLButtonElement>("button").forEach(button => button.classList.toggle('on', button.dataset.mode === mode));
    const body = byId('usage-body');
    if (!usage) { body.replaceChildren(el('p', 'muted', usageError || tr('usageUnavailable'))); return; }
    const providers = Object.entries(usage).filter(([, v]) => v && typeof v === 'object' && 'provider' in v);
    const blocks = providers.map(([name, v]) => {
      const block = el('div', 'provider');
      block.append(el('div', 'provider-name', deps.agentName(v.provider || name)));
      if (v.status !== 'ok') { block.append(el('p', 'muted', tr('usageStatusUnavailable'))); return block; }
      const windows = WINDOWS.filter(([key]) => v[key]);
      if (!windows.length) block.append(el('p', 'muted', tr('usageNone')));
      for (const [key, label] of windows) {
        const limit = v[key] as UsageLimit;
        const percent = Math.max(0, Math.min(100, Math.round(limit.usedPercent * 10) / 10));
        const line = el('div', 'limit');
        line.append(el('span', 'pct', `${percent}%`), el('span', 'muted', tr('usageLimitLine', tr(label), formatReset(limit, mode))));
        const bar = el('div', 'bar');
        const fill = el('div', 'fill');
        fill.style.width = `${percent}%`;
        bar.append(fill);
        block.append(line, bar);
      }
      return block;
    });
    body.replaceChildren(...(blocks.length ? blocks : [el('p', 'muted', tr('usageNone'))]));
  }

  // Absolute (time remaining) changes every minute; nothing else needs a timer.
  setInterval(() => { if (deps.resetMode() === 'absolute') renderUsage(); }, 60000);

  return { connection, load, render, retranslate, refreshLabels, refreshDocs };
}
