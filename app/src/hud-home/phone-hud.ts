// Settings > HUD home on the phone (2026-12-11, worker hud-complications): what each slot of the HUD shows.
// Eugene: "when I go to settings there's no way to change these complications. I want to be able to swap the stocks
// or change the stock exchange", and "we should always be able to select standard things no matter the style we
// choose". One row per slot of the bundled design, mirror partners side by side; each row picks the slot's field
// (the standard complications that suit its kind) and the field's choice (exchange, index, ticker). A change is
// saved on this phone over the design and drawn on the glasses at once; 'Reset to v1.2' (the bundled design) clears them. The weather
// place and unit are set here too. No editing on the glasses (its menu's 'Edit on phone' opens this card).
import { getLang, intlLocale, t as tr, type Key } from '../i18n';
import type { ImuHudDebug, ImuHudStatus } from '../imu';
import type { LicenceErrorCode, LicenceResult } from '../licence';
import type { HudDesign, HudRenderer, HudSlot } from './hud-pure.mjs';
import { checkOverride, DEFAULT_HUD_NIGHT_MODE, DEFAULT_HUD_TEXT_SIZE, fieldsForSlot, HUD_NIGHT_MODES, HUD_TEXT_SIZES, indexSymbol, INDICES, isTickerField, parseHudCodeLabel, parseHudNames, parseHudNightMode, parseHudTextSize, slotGroupOf, slotNumbers, slotOverrideOf, slotPosition, slotRows, textPerspectiveOf, tickerName, withTextPerspective, type HudCodeLabel, type HudNames, type HudNightMode, type HudOverrides, type HudTextSize, type SlotOverride, type SlotPosition, type TextPerspective } from './hud-catalog';
import { EXCHANGES, EXCHANGE_IDS, type ExchangeId } from './exchanges';
import type { HudWeatherSource, WeatherUnit } from './hud-weather';
import { privateHudStyle, privateHudStyles, privateHudText } from './styles/private-registry';
import { hudStylePickerName } from './styles';

export type PhoneHudStyleItem = {
  id: string;
  name: string;
  resetLabel: string;
  perspective?: boolean;
  twoBand?: boolean;
  premium?: boolean;
  locked?: boolean;
  price?: string;
};

export type PhoneHudLicenceView = {
  status: 'none' | 'active' | 'error';
  error?: LicenceErrorCode;
  shortId?: string;
  mode?: 'styles' | 'pack';
  unlockedIds: readonly string[];
  packCount?: number;
  picks?: readonly string[];
  expiresAt?: string;
  buyUrl?: string;
  packPrices?: Readonly<Record<number, string>>;
};

export type PhoneHudDeps = {
  design(): HudDesign;            // the active style's base design (positions, kinds)
  hud(): HudRenderer;             // its renderer (field types, kinds)
  overrides(): HudOverrides;
  save(next: HudOverrides): Promise<void>;
  // The available (unlocked) HUD styles and the one on the glasses.
  styles(): PhoneHudStyleItem[];
  // All installed styles (free + locked/unlocked premium) for the phone picker.
  allStyles?(): PhoneHudStyleItem[];
  // Live 4-tile 576x288 G2 preview frame for a locked premium style.
  previewStyle?(id: string): { tiles: readonly (readonly number[])[] } | null;
  licence?(): PhoneHudLicenceView | null;
  activateLicence?(raw: string): Promise<LicenceResult>;
  removeLicence?(): Promise<void>;
  togglePackPick?(styleId: string): Promise<{ ok: boolean; reason?: 'limit' | 'unknown' }>;
  revealLicence?(): void;
  style(): string;
  setStyle(id: string): Promise<void>; // the same shared save-and-redraw path as the glasses picker
  textSize?(): HudTextSize;
  setTextSize?(size: HudTextSize): Promise<void>; // shared phone-wide HUD small-text size path
  names?(): HudNames;
  setNames?(value: HudNames): Promise<void>;
  codeLabel?(): HudCodeLabel;
  setCodeLabel?(value: HudCodeLabel): Promise<void>;
  nightMode?(): HudNightMode;
  setNightMode?(mode: HudNightMode): Promise<void>; // shared phone-wide HUD night mode path
  headMotion?(): boolean;
  headMotionStatus?(): ImuHudStatus;
  headMotionDebug?(): ImuHudDebug;
  headMotionCalibration?(): { calibratedAt?: number } | null;
  setHeadMotion?(on: boolean): void;
  provider(): string;             // the selected Markets source ('demo' in Demo mode)
  providerName(): string;
  watchlist(): Promise<string[]>; // the selected source's watchlist, in its own symbol form
  // A typed symbol, asked of the selected source once: true when it gives a price.
  checkTicker(symbol: string): Promise<boolean>;
  unavailable(): ReadonlySet<string>;
  weather: HudWeatherSource;
  weatherChanged(): void;         // the place or unit changed: the HUD reads the weather again
  keepInPlace?: typeof import('../phone').keepInPlace;
};

const SVG_NS = 'http://www.w3.org/2000/svg';
const TILE_OFFSETS: readonly [number, number][] = [[0, 0], [288, 0], [0, 144], [288, 144]];
const styleText = (key: string, ...args: (string | number)[]) => privateHudText(getLang(), key, ...args);

const LICENCE_ERROR_KEY: Record<LicenceErrorCode, Key> = {
  empty: 'hudLicenceErrEmpty',
  format: 'hudLicenceErrFormat',
  version: 'hudLicenceErrVersion',
  product: 'hudLicenceErrProduct',
  key_id: 'hudLicenceErrKeyId',
  signature: 'hudLicenceErrSignature',
  expired: 'hudLicenceErrExpired',
  payload: 'hudLicenceErrPayload',
  unavailable: 'hudLicenceErrUnavailable',
};

const motionStatusKey = {
  active: 'imuHudActive', style: 'imuHudStyle', paused: 'imuHudPaused',
  waiting: 'imuHudWaiting', refused: 'imuHudRefused', noReports: 'imuHudNoReports',
} satisfies Record<Exclude<ImuHudStatus, 'off'>, string>;

// The i18n key of a field's name, a position, a kind.
export const fieldKey = (field: string) => (`hudF_${field.replace(/\./g, '_')}`) as Key;
const privateFieldNames = new Map(privateHudStyles.flatMap(style => (style.fields ?? []).map(field => [field.id, field.label])));
const fieldName = (field: string) => styleText(fieldKey(field)) || (privateFieldNames.get(field) ?? tr(fieldKey(field)));
const POSITION_KEY: Record<string, Key> = {
  topLeft: 'hudPosTopLeft', top: 'hudPosTop', topRight: 'hudPosTopRight', upperLeft: 'hudPosUpperLeft', upper: 'hudPosUpper',
  upperRight: 'hudPosUpperRight', lowerLeft: 'hudPosLowerLeft', lower: 'hudPosLower', lowerRight: 'hudPosLowerRight',
  bottomLeft: 'hudPosBottomLeft', bottom: 'hudPosBottom', bottomRight: 'hudPosBottomRight',
};
const KIND_KEY: Record<string, Key> = { dial: 'hudKindDial', readout: 'hudKindReadout', bar: 'hudKindBar', list: 'hudKindList', arc: 'hudKindArc', modules: 'hudKindRail' };
const GROUP_KIND_KEY: Record<string, Key> = { dial: 'hudKindDials', readout: 'hudKindReadouts', bar: 'hudKindBars', list: 'hudKindLists', arc: 'hudKindArcs', modules: 'hudKindRail' };
// Composable visible-element Settings headings ('<band>:<element>', e.g. 'middleRight:box', ':rail').
// Uses strictly non-overlapping spatial bands (Upper / Middle / Lower / Centre) so no style ever mixes Top/Upper or Lower/Bottom.
const BAND_KEY: Record<string, Key> = {
  upperLeft: 'hudBandUpperLeft',
  upperRight: 'hudBandUpperRight',
  middleLeft: 'hudBandMiddleLeft',
  middleRight: 'hudBandMiddleRight',
  lowerLeft: 'hudBandLowerLeft',
  lowerRight: 'hudBandLowerRight',
  lower: 'hudBandLower',
  centre: 'hudBandCentre',
};
const ELEMENT_KEY: Record<string, Key> = {
  box: 'hudKindReadout',
  boxes: 'hudElBoxes',
  bars: 'hudKindBars',
  bar: 'hudKindBar',
  list: 'hudKindList',
  dial: 'hudKindDial',
  dials: 'hudKindDials',
  clock: 'hudElClock',
  readout: 'hudElReadout',
  block: 'hudElBlock',
  header: 'hudElHeader',
  arc: 'hudKindArc',
};
function formatVisibleGroup(group: string): string | null {
  if (group === ':rail') return tr('hudElModuleBar');
  const sep = group.indexOf(':');
  if (sep <= 0) return null;
  const band = BAND_KEY[group.slice(0, sep)];
  const element = group.slice(sep + 1);
  const publicKey = ELEMENT_KEY[element];
  const privateKey = 'hudEl' + element.slice(0, 1).toUpperCase() + element.slice(1);
  const label = publicKey ? tr(publicKey) : styleText(privateKey);
  return band && label ? tr('hudSlotGroup', tr(band), label) : null;
}
const WEATHER = /^(weather\.|sun\.(next|progress)$|day\.rose$)/;

// What a slot shows, in words: the field and its choice ('Index move · S&P 500', 'Price · NVDA').
export function slotShows(slot: Pick<HudSlot, 'field' | 'params'>): string {
  const field = fieldName(slot.field);
  const p = slot.params ?? {};
  if (p.exchange) return `${field} · ${EXCHANGES[p.exchange as ExchangeId]?.short ?? p.exchange}`;
  if (p.index) return `${field} · ${INDICES.find(i => i.id === p.index)?.name ?? p.index}`;
  if (p.ticker) return `${field} · ${p.ticker}`;
  return field;
}
// Heading for a multi-slot group ('Upper left box', 'Middle right box', 'Lower left bars').
export const slotGroupHeading = (position: SlotPosition, kind: string, group?: string): string => {
  const visible = group ? formatVisibleGroup(group) : null;
  if (visible) return visible;
  return tr('hudSlotGroup', tr(POSITION_KEY[position]), tr(GROUP_KIND_KEY[kind] ?? KIND_KEY[kind] ?? 'hudKindReadout'));
};
// The slot's own unique label without repeating its field ('Middle right box 1', 'Lower left list', 'Module bar').
export const slotName = (slot: HudSlot, num?: number): string => {
  const grp = slotGroupOf(slot);
  const visible = grp ? formatVisibleGroup(grp) : null;
  if (visible) return num ? `${visible} ${num}` : visible;
  const kind = tr(KIND_KEY[slot.kind] ?? 'hudKindReadout');
  return tr('hudSlotGroup', tr(POSITION_KEY[slotPosition(slot)]), num ? `${kind} ${num}` : kind);
};
// Row label: never repeats the field name because the picker already shows it.
export const slotTitle = (slot: HudSlot, num?: number) => slotName(slot, num);

// The default choice when a field is picked: the slot's own (design or override) if it suits, else the first.
function defaultParams(field: string, before: Record<string, string>, watch: string[], provider: string): Record<string, string> {
  if (field === 'market.open' || field === 'market.close') return { exchange: before.exchange || 'NYSE' };
  if (field === 'index.move') return { index: before.index || 'SPX' };
  if (isTickerField(field)) {
    if (before.ticker) return { ...before };
    return watch[0] ? { ticker: tickerName(watch[0]), symbol: watch[0], provider } : { ticker: 'NVDA' };
  }
  return {};
}

function paintLockedPreviewCanvas(canvas: HTMLCanvasElement, tiles: readonly (readonly number[])[]) {
  const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
  if (!ctx || typeof ctx.createImageData !== 'function') return;
  const img = ctx.createImageData(576, 288);
  const dst = img.data;
  for (let i = 3; i < dst.length; i += 4) dst[i] = 255;
  for (let t = 0; t < Math.min(4, tiles.length); t++) {
    const src = tiles[t];
    const [ox, oy] = TILE_OFFSETS[t];
    for (let y = 0; y < 144; y++) {
      const rowOff = y * 288;
      const dstRow = (oy + y) * 576 + ox;
      for (let x = 0; x < 288; x++) {
        const level = src[rowOff + x] ?? 0;
        if (level <= 0) continue;
        const p = (dstRow + x) * 4;
        dst[p + 1] = level;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}

function safeBuyHref(url: string | undefined): string {
  const clean = (url ?? '').trim();
  return /^https:\/\/[^\s]+$/i.test(clean) ? clean : '';
}

function checkIcon(doc: Document): SVGElement | HTMLSpanElement {
  if (typeof doc.createElementNS !== 'function') {
    const fallback = doc.createElement('span');
    fallback.textContent = '✓';
    return fallback;
  }
  const svg = doc.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const path = doc.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', 'M3 8.5l3.2 3.2L13 4.8');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '2');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  svg.append(path);
  return svg;
}

export function createPhoneHud(doc: Document, deps: PhoneHudDeps) {
  const byId = (id: string) => doc.getElementById(id);
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
    const node = doc.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  };
  let watch: string[] = [];
  let status = '';
  let statusSlot = '';
  let typing = '';
  let previewLockedId = '';
  let licenceReplacing = false;
  let licenceError: LicenceErrorCode | '' = '';
  let licenceNotice = '';
  let licenceBusy = false;

  const effective = (slot: HudSlot): HudSlot => {
    const o = slotOverrideOf(deps.overrides(), slot.id);
    return o ? { ...slot, field: o.field, params: { ...o.params } } : slot;
  };
  async function set(slot: HudSlot, next: SlotOverride) {
    const checked = checkOverride(deps.design(), deps.hud(), slot.id, next);
    if (!checked) return;
    const all = { ...deps.overrides() };
    const base = deps.design().slots.find(s => s.id === slot.id)!;
    // The design's own choice again: no override.
    if (base.field === checked.field && JSON.stringify(base.params) === JSON.stringify(checked.params)) delete all[slot.id];
    else all[slot.id] = checked;
    await deps.save(all);
  }

  function select(label: string, options: { value: string; text: string; disabled?: boolean }[], value: string, onChange: (v: string) => void, showLabel = true) {
    const sel = el('select');
    sel.setAttribute('aria-label', label);
    for (const o of options) {
      const opt = el('option', '', o.text);
      opt.value = o.value;
      if (o.disabled) opt.disabled = true;
      // The current choice marked on its option (not select.value: the page's stub DOM in tests has no setter).
      if (o.value === value) opt.selected = true;
      sel.append(opt);
    }
    sel.addEventListener('change', () => onChange(sel.value));
    if (!showLabel) return sel;
    const row = el('label', 'row hud-pick');
    const name = el('span', 'row-l', label);
    row.append(name, sel);
    return row;
  }

  function openLicenceSection() {
    const licence = deps.licence?.();
    if (licence?.status === 'active') licenceReplacing = true;
    licenceError = '';
    licenceNotice = '';
    if (deps.revealLicence) {
      deps.revealLicence();
    } else {
      const fold = byId('part-licence-fold');
      const toggle = byId('part-licence-toggle');
      if (fold) fold.hidden = false;
      toggle?.setAttribute('aria-expanded', 'true');
    }
    render();
    const input = byId('hud-licence-input') as HTMLTextAreaElement | null;
    if (input) {
      try { input.focus({ preventScroll: true }); }
      catch { input.focus?.(); }
    }
  }

  function makeBuyLink(href: string): HTMLButtonElement {
    const link = el('button', 'btn-link sec', tr('hudLicenceBuy'));
    link.type = 'button';
    link.dataset.externalUrl = href;
    return link;
  }

  function lockedPreviewBox(picked: PhoneHudStyleItem, licence: PhoneHudLicenceView | null): HTMLElement {
    const box = el('div', 'hud-locked');
    box.id = 'hud-locked-preview';
    box.dataset.style = picked.id;

    const stage = el('div', 'hud-locked-stage');
    const canvas = el('canvas', 'hud-locked-canvas');
    canvas.width = 576;
    canvas.height = 288;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', tr('hudLockedPreviewAlt', picked.name));
    const frame = deps.previewStyle?.(picked.id);
    if (frame?.tiles?.length) paintLockedPreviewCanvas(canvas, frame.tiles);
    stage.append(canvas);
    box.append(stage);

    const meta = el('div', 'hud-locked-meta');
    const head = el('div', 'hud-locked-head');
    head.append(
      el('p', 'hud-locked-price', tr('hudLockedPrice', picked.name, picked.price ?? '$4.99')),
      el('span', 'hud-locked-badge', `🔒 ${tr('hudStylePremium')}`),
    );
    meta.append(head);
    const pack5 = licence?.packPrices?.[5] ?? '$15';
    const pack10 = licence?.packPrices?.[10] ?? '$35';
    meta.append(el('p', 'hud-locked-packs', tr('hudLockedPacks', pack5, pack10)));
    box.append(meta);

    const actions = el('div', 'btns hud-locked-actions');
    const remaining = licence?.status === 'active' && licence.mode === 'pack'
      ? Math.max(0, (licence.packCount ?? 0) - (licence.picks?.length ?? 0))
      : 0;
    if (remaining > 0 && deps.togglePackPick) {
      const unlock = el('button', '', tr('hudLicenceUnlockWithPack', remaining));
      unlock.type = 'button';
      unlock.id = 'hud-locked-pack-unlock';
      unlock.disabled = licenceBusy;
      unlock.addEventListener('click', () => {
        if (licenceBusy) return;
        licenceBusy = true;
        licenceNotice = '';
        void deps.togglePackPick!(picked.id).then(res => {
          licenceBusy = false;
          if (res.ok) {
            previewLockedId = '';
            void deps.setStyle(picked.id);
          } else {
            licenceNotice = tr('hudLicencePackLimit');
            render();
          }
        }, () => { licenceBusy = false; render(); });
      });
      actions.append(unlock);
    } else {
      const enter = el('button', '', tr('hudLicenceEnterKey'));
      enter.type = 'button';
      enter.id = 'hud-locked-enter-key';
      enter.addEventListener('click', () => openLicenceSection());
      actions.append(enter);
    }
    const buyHref = safeBuyHref(licence?.buyUrl);
    if (buyHref) actions.append(makeBuyLink(buyHref), el('p', 'note in-place-note', tr('inPlaceNote')));
    box.append(actions);
    return box;
  }

  function renderLicenceSection(allStyles: readonly PhoneHudStyleItem[], licence: PhoneHudLicenceView | null) {
    const wrap = byId('hud-licence');
    const fold = byId('part-licence-fold');
    const chip = byId('hud-licence-chip');
    if (!wrap || !fold) return;
    if (!licence) {
      wrap.hidden = true;
      if (chip) chip.textContent = '';
      fold.replaceChildren();
      return;
    }
    wrap.hidden = false;
    if (chip) {
      if (licence.status === 'active') {
        chip.textContent = licence.mode === 'pack'
          ? `${licence.picks?.length ?? 0}/${licence.packCount ?? 0}`
          : tr('hudLicenceChipActive');
      } else {
        chip.textContent = '';
      }
    }

    const parts: HTMLElement[] = [];
    const nameById = new Map(allStyles.map(s => [s.id, s.name]));
    const premiumStyles = allStyles.filter(s => s.premium);

    if (licence.status === 'active' && !licenceReplacing) {
      const summary = el('div', 'hud-licence-summary');
      const head = el('div', 'hud-licence-head');
      const ok = el('span', 'hud-licence-ok');
      ok.append(checkIcon(doc), el('span', '', tr('hudLicenceActive')));
      head.append(ok);
      if (licence.shortId) {
        const badge = el('code', 'hud-licence-id', tr('hudLicenceId', licence.shortId));
        badge.dir = 'ltr';
        head.append(badge);
      }
      summary.append(head);
      const unlockedNames = licence.unlockedIds.map(id => nameById.get(id) ?? id);
      summary.append(el('p', 'note', tr('hudLicenceUnlockedList', unlockedNames.length ? unlockedNames.join(', ') : tr('hudLicenceNoneSelected'))));
      if (licence.expiresAt) {
        let formatted = licence.expiresAt;
        const parsedMs = Date.parse(licence.expiresAt);
        if (Number.isFinite(parsedMs)) {
          try { formatted = new Intl.DateTimeFormat(intlLocale('en-GB'), { dateStyle: 'medium', timeZone: 'UTC' }).format(parsedMs); }
          catch { formatted = licence.expiresAt; }
        }
        summary.append(el('p', 'note', tr('hudLicenceExpires', formatted)));
      }
      parts.push(summary);

      if (licence.mode === 'pack' && (licence.packCount ?? 0) > 0 && premiumStyles.length > 0 && deps.togglePackPick) {
        const picks = new Set(licence.picks ?? []);
        const max = licence.packCount ?? 0;
        const pickBox = el('div', 'hud-licence-picks');
        pickBox.append(el('p', 'note', tr('hudLicencePackChoose', max, picks.size)));
        for (const st of premiumStyles) {
          const row = el('label', 'check hud-pack-pick');
          const box = el('input');
          box.type = 'checkbox';
          box.setAttribute('role', 'switch');
          box.dataset.style = st.id;
          const checked = picks.has(st.id);
          box.checked = checked;
          box.disabled = licenceBusy || (!checked && picks.size >= max);
          box.addEventListener('change', () => {
            if (licenceBusy) return;
            licenceBusy = true;
            licenceNotice = '';
            void deps.togglePackPick!(st.id).then(res => {
              licenceBusy = false;
              if (!res.ok) {
                licenceNotice = tr('hudLicencePackLimit');
                render();
                return;
              }
              if (!checked && previewLockedId === st.id) {
                previewLockedId = '';
                void deps.setStyle(st.id);
              }
            }, () => { licenceBusy = false; render(); });
          });
          row.append(box, el('span', '', st.name));
          pickBox.append(row);
        }
        parts.push(pickBox);
      }

      const actions = el('div', 'btns hud-licence-actions');
      const replaceBtn = el('button', 'sec', tr('hudLicenceReplace'));
      replaceBtn.type = 'button';
      replaceBtn.id = 'hud-licence-replace';
      replaceBtn.disabled = licenceBusy;
      replaceBtn.addEventListener('click', () => {
        licenceReplacing = true;
        licenceError = '';
        licenceNotice = '';
        render();
        const input = byId('hud-licence-input') as HTMLTextAreaElement | null;
        try { input?.focus({ preventScroll: true }); } catch { input?.focus?.(); }
      });
      const removeBtn = el('button', 'sec', tr('hudLicenceRemove'));
      removeBtn.type = 'button';
      removeBtn.id = 'hud-licence-remove';
      removeBtn.disabled = licenceBusy;
      removeBtn.addEventListener('click', () => {
        if (licenceBusy || !deps.removeLicence) return;
        licenceBusy = true;
        licenceReplacing = false;
        licenceError = '';
        licenceNotice = '';
        void deps.removeLicence().finally(() => {
          licenceBusy = false;
          render();
        });
      });
      actions.append(replaceBtn, removeBtn);
      parts.push(actions);
    } else {
      const input = el('textarea');
      input.id = 'hud-licence-input';
      input.rows = 2;
      input.dir = 'ltr';
      input.setAttribute('autocomplete', 'off');
      input.setAttribute('autocapitalize', 'off');
      input.spellcheck = false;
      input.placeholder = tr('hudLicencePlaceholder');
      input.setAttribute('aria-label', tr('hudLicenceInputLabel'));
      input.disabled = licenceBusy;
      parts.push(input);

      const submit = () => {
        if (licenceBusy || !deps.activateLicence) return;
        const raw = input.value;
        const targetPreview = previewLockedId;
        input.value = '';
        licenceBusy = true;
        licenceError = '';
        licenceNotice = '';
        void deps.activateLicence(raw).then(res => {
          licenceBusy = false;
          if (!res.ok) {
            licenceError = res.error;
            render();
            return;
          }
          licenceReplacing = false;
          licenceError = '';
          if (targetPreview && res.unlockedStyles.includes(targetPreview)) {
            previewLockedId = '';
            void deps.setStyle(targetPreview);
          } else {
            render();
          }
        }, () => {
          licenceBusy = false;
          licenceError = 'unavailable';
          render();
        });
      };

      const actions = el('div', 'btns hud-licence-actions');
      const activateBtn = el('button', '', tr('hudLicenceActivate'));
      activateBtn.type = 'button';
      activateBtn.id = 'hud-licence-activate';
      activateBtn.disabled = licenceBusy;
      activateBtn.addEventListener('click', submit);
      actions.append(activateBtn);

      if (licenceReplacing) {
        const cancelBtn = el('button', 'sec', tr('cancel'));
        cancelBtn.type = 'button';
        cancelBtn.id = 'hud-licence-cancel';
        cancelBtn.disabled = licenceBusy;
        cancelBtn.addEventListener('click', () => {
          licenceReplacing = false;
          licenceError = '';
          licenceNotice = '';
          render();
        });
        actions.append(cancelBtn);
      }

      const buyHref = safeBuyHref(licence.buyUrl);
      if (buyHref) actions.append(makeBuyLink(buyHref), el('p', 'note in-place-note', tr('inPlaceNote')));
      parts.push(actions);
    }

    const errCode = licenceError || (licence.status === 'error' ? licence.error : '');
    if (errCode) {
      const errLine = el('p', 'note hud-licence-error', tr(LICENCE_ERROR_KEY[errCode]));
      errLine.id = 'hud-licence-status';
      errLine.setAttribute('role', 'status');
      parts.push(errLine);
    } else if (licenceNotice) {
      const note = el('p', 'note', licenceNotice);
      note.id = 'hud-licence-status';
      note.setAttribute('role', 'status');
      parts.push(note);
    } else if (licence.status !== 'active') {
      const note = el('p', 'note', tr('hudLicenceLocalNote'));
      note.id = 'hud-licence-status';
      note.setAttribute('role', 'status');
      parts.push(note);
    }
    fold.replaceChildren(...parts);
  }

  function slotCard(slot: HudSlot, num?: number, grouped = false): HTMLElement {
    const shown = effective(slot);
    const box = el('div', 'hud-slot');
    const uniqueName = slotName(slot, num);
    box.dataset.slot = slot.id;
    box.dataset.slotName = uniqueName;
    if (grouped && num !== undefined) box.append(el('span', 'hud-slot-n', String(num)));
    else box.append(el('p', 'hud-slot-t', uniqueName));
    if (slot.kind === 'modules') return box;
    const controls = el('div', 'hud-ctls');
    const fields = fieldsForSlot(deps.hud(), deps.design(), slot, deps.unavailable(), deps.style());
    controls.append(select(tr('hudShows'), fields.map(f => ({ value: f.field, text: f.available ? fieldName(f.field) : `${fieldName(f.field)} ${tr('hudUnavailable')}`,
      disabled: !f.available })), shown.field, field => {
      if (WEATHER.test(field) && !deps.weather.place()) void askGps();
      void set(slot, { field, params: defaultParams(field, shown.params, watch, deps.provider()) });
    }, false));
    const p = shown.params;
    let hasSub = false;
    if (shown.field === 'market.open' || shown.field === 'market.close') {
      hasSub = true;
      controls.append(select(tr('hudExchange'), EXCHANGE_IDS.map(id => ({ value: id, text: `${EXCHANGES[id].short} · ${EXCHANGES[id].name}` })), p.exchange,
        exchange => { void set(slot, { field: shown.field, params: { exchange } }); }, false));
    } else if (shown.field === 'index.move') {
      hasSub = true;
      const provider = deps.provider();
      controls.append(select(tr('hudIndex'), INDICES.map(i => ({ value: i.id,
        text: provider !== 'demo' && !indexSymbol(i.id, provider) ? `${i.name} ${tr('hudNotFromSource', deps.providerName())}` : i.name })), p.index,
        index => { void set(slot, { field: shown.field, params: { index } }); }, false));
    } else if (isTickerField(shown.field)) {
      hasSub = true;
      const current = p.symbol && p.provider === deps.provider() ? p.symbol : '';
      const options = watch.map(sym => ({ value: sym, text: sym }));
      if (!current) options.unshift({ value: '', text: p.ticker });
      else if (!watch.includes(current)) options.unshift({ value: current, text: current });
      options.push({ value: '*type*', text: tr('hudTickerType') });
      controls.append(select(tr('hudTicker'), options, typing === slot.id ? '*type*' : current, value => {
        if (value === '*type*') { typing = slot.id; render(); return; }
        typing = '';
        if (value) void set(slot, { field: shown.field, params: { ticker: tickerName(value), symbol: value, provider: deps.provider() } });
        else render();
      }, false));
    }
    if (hasSub) controls.classList.add('hud-ctls-2');
    else box.classList.add('hud-slot-1');
    box.append(controls);
    if (isTickerField(shown.field) && typing === slot.id) {
      const row = el('div', 'row hud-type');
      const input = el('input');
      input.type = 'text'; input.maxLength = 40; input.autocapitalize = 'characters';
      input.setAttribute('aria-label', tr('hudTicker'));
      const check = el('button', 'btn', tr('hudTickerCheck'));
      check.type = 'button';
      check.addEventListener('click', () => { void typed(slot, shown.field, input.value); });
      row.append(input, check);
      box.append(row);
    }
    if (status && statusSlot === slot.id) box.append(el('p', 'note', status));
    return box;
  }

  // A typed symbol: asked of the selected source once; refused when it gives no price.
  async function typed(slot: HudSlot, field: string, raw: string) {
    const symbol = raw.trim().replace(/\s+/g, ' ');
    if (!symbol) return;
    statusSlot = slot.id; status = tr('hudTickerChecking'); render();
    const ok = await deps.checkTicker(symbol).catch(() => false);
    if (!ok) { status = tr('hudTickerBad', symbol, deps.providerName()); render(); return; }
    typing = ''; status = '';
    await set(slot, { field, params: { ticker: tickerName(symbol), symbol, provider: deps.provider() } });
  }

  async function askGps() {
    try { await deps.weather.useGps(); deps.weatherChanged(); }
    catch (e) { /* The place row says what happened and offers the typed place. */ void e; }
    render();
  }

  function weatherPart(): HTMLElement {
    const part = el('div', 'hud-weather');
    const head = el('div', 'hud-weather-head');
    head.append(el('p', 'hud-slot-t', tr('hudWeatherTitle')));
    const gps = el('button', 'btn', tr('hudWeatherGps'));
    gps.type = 'button';
    gps.addEventListener('click', () => { void askGps(); });
    head.append(gps);
    part.append(head);
    const place = deps.weather.place();
    const err = deps.weather.error();
    part.append(el('p', 'note', place ? tr('hudWeatherAt', place.source === 'gps' ? tr('hudWeatherMyLocation') : place.name)
      : err === 'unavailable' || err === 'denied' || err === 'failed' ? tr('hudWeatherGpsDenied', tr(err === 'denied' ? 'hudGpsDenied' : 'hudGpsUnavailable'))
      : tr('hudWeatherNone')));
    const row = el('div', 'row hud-type');
    const input = el('input');
    input.type = 'text'; input.maxLength = 80;
    input.setAttribute('aria-label', tr('hudWeatherPlace'));
    input.placeholder = tr('hudWeatherPlace');
    const find = el('button', 'btn', tr('hudWeatherFind'));
    find.type = 'button';
    find.addEventListener('click', () => {
      const name = input.value;
      void deps.weather.findPlace(name).then(() => { status = ''; deps.weatherChanged(); render(); },
        () => { statusSlot = '*weather*'; status = tr('hudWeatherNotFound', name.trim()); render(); });
    });
    row.append(input, find);
    part.append(row);
    if (status && statusSlot === '*weather*') part.append(el('p', 'note', status));
    const unit = select(tr('hudWeatherUnit'), [{ value: 'c', text: tr('hudWeatherC') }, { value: 'f', text: tr('hudWeatherF') }], deps.weather.unit(),
      next => { void deps.weather.setUnit(next as WeatherUnit).then(() => { deps.weatherChanged(); render(); }); });
    unit.classList.add('hud-unit');
    part.append(unit);
    part.append(el('p', 'note', tr('hudWeatherNote')));
    return part;
  }

  function draw() {
    // 'HUD style' and its choices: the styles' proper names (not translated). Each keeps its own slot choices.
    const style = byId('hud-style');
    const unlockedStyles = deps.styles();
    const pickerStyles = deps.allStyles?.() ?? unlockedStyles;
    const licence = deps.licence?.() ?? null;
    const previewLocked = previewLockedId
      ? pickerStyles.find(s => s.id === previewLockedId && s.locked)
      : undefined;
    if (!previewLocked) previewLockedId = '';

    if (style) {
      const active = unlockedStyles.find(s => s.id === deps.style());
      const nightMode = deps.nightMode?.() ?? DEFAULT_HUD_NIGHT_MODE;
      const rows: HTMLElement[] = [
        select(tr('hudTextSizeLabel'), HUD_TEXT_SIZES.map(size => ({
          value: size,
          text: tr(size === 'large' ? 'hudTextSizeLarge' : size === 'larger' ? 'hudTextSizeLarger' : 'hudTextSizeNormal'),
        })), deps.textSize?.() ?? DEFAULT_HUD_TEXT_SIZE, next => {
          void deps.setTextSize?.(parseHudTextSize(next));
        }),
        select(tr('hudNightModeLabel'), HUD_NIGHT_MODES.map(mode => ({
          value: mode,
          text: tr(mode === 'on' ? 'hudNightModeOn' : mode === 'auto' ? 'hudNightModeAuto' : 'hudNightModeOff'),
        })), nightMode, next => {
          void deps.setNightMode?.(parseHudNightMode(next));
        }),
        select(tr('hudNamesLabel'), [
          { value: 'full', text: tr('hudNamesFull') }, { value: 'initials', text: tr('hudNamesInitials') },
        ], deps.names?.() ?? 'full', next => { void deps.setNames?.(parseHudNames(next)); }),
        select(tr('hudCodeLabel'), [
          { value: 'workspace', text: tr('hudCodeWorkspace') }, { value: 'session', text: tr('hudCodeSession') },
        ], deps.codeLabel?.() ?? 'workspace', next => { void deps.setCodeLabel?.(parseHudCodeLabel(next)); }),
      ];
      if (pickerStyles.length > 1) {
        const premiumLabel = tr('hudStylePremium');
        const selectedValue = previewLocked ? previewLocked.id : deps.style();
        const styleSelect = select(
          tr('hudStyleLabel'),
          pickerStyles.map(s => ({ value: s.id, text: hudStylePickerName(s, premiumLabel, !!s.locked) })),
          selectedValue,
          id => {
            const picked = pickerStyles.find(s => s.id === id);
            if (picked?.locked) {
              previewLockedId = id;
              render();
              return;
            }
            previewLockedId = '';
            typing = '';
            status = '';
            void deps.setStyle(id);
          },
        );
        if (previewLocked) rows.unshift(styleSelect, lockedPreviewBox(previewLocked, licence));
        else rows.unshift(styleSelect);
      }
      if (nightMode === 'auto' && !deps.weather?.place()) {
        rows.push(el('p', 'note hud-night-note', tr('hudNightModeFallbackNote')));
      }
      if (active?.perspective) {
        rows.push(select(tr('hudPerspectiveLabel'), [
          { value: 'off', text: tr('hudPerspectiveOff') },
          { value: 'subtle', text: tr('hudPerspectiveSubtle') },
          { value: 'full', text: tr('hudPerspectiveFull') },
        ], textPerspectiveOf(deps.overrides()), next => {
          void deps.save(withTextPerspective(deps.overrides(), next as TextPerspective));
        }));
      }
      for (const control of privateHudStyle(deps.style())?.settings ?? []) {
        rows.push(select(styleText(control.label), control.options.map(({ value, label }) => ({
          value, text: styleText(label),
        })), control.read(deps.overrides()), next => {
          void deps.save(control.write(deps.overrides(), next));
        }));
      }
      style.replaceChildren(...rows);
      const motion = byId('imu-test');
      if (motion && motionSwitch) {
        const motionActive = !!(active && privateHudStyle(active.id)?.motion);
        const motionOffered = unlockedStyles.some(s => privateHudStyle(s.id)?.motion);
        motion.hidden = !deps.setHeadMotion || !motionOffered || (!motionActive && !deps.headMotion?.());
        for (const option of Array.from(motionSwitch.options)) {
          option.selected = option.value === (deps.headMotion?.() ? 'on' : 'off');
        }
        for (const label of Array.from(motion.querySelectorAll<HTMLElement>('[data-hud-style-text]'))) {
          const key = label.dataset.hudStyleText;
          label.textContent = key === 'imuHudSwitch' ? tr(key) : styleText(key ?? '');
        }
        motion.toggleAttribute('data-other-style', !motionActive);
        for (const id of ['imu-run', 'imu-pace-options', 'hud-motion-hint', 'hud-motion-calibration']) {
          const node = byId(id);
          if (node) node.hidden = !motionActive;
        }
        const source = byId('hud-motion-calibration');
        const calibration = deps.headMotionCalibration?.();
        if (source) source.textContent = !calibration ? styleText('imuDefaultG2') : calibration.calibratedAt
          ? styleText('imuCalibratedDate', new Intl.DateTimeFormat(getLang(), { dateStyle: 'medium' }).format(calibration.calibratedAt))
          : styleText('imuCalibratedUndated');
      }
      renderHeadMotionStatus();
    }
    renderLicenceSection(pickerStyles, licence);
    const host = byId('hud-slots');
    if (!host) return;
    const parts: HTMLElement[] = [];
    const design = deps.design();
    const numbers = slotNumbers(design);
    for (const item of slotRows(design)) {
      if (item.layout === 'group') {
        const grp = el('div', 'hud-group');
        grp.append(el('p', 'hud-group-h', slotGroupHeading(item.position, item.kind, item.group)));
        const list = el('div', 'hud-group-list');
        for (const slot of item.slots) list.append(slotCard(slot, numbers.get(slot.id), true));
        grp.append(list);
        parts.push(grp);
      } else if (item.layout === 'pair') {
        const row = el('div', 'hud-pair');
        for (const slot of item.slots) row.append(slotCard(slot, numbers.get(slot.id), false));
        parts.push(row);
      } else {
        const row = el('div', 'hud-single');
        row.append(slotCard(item.slot, numbers.get(item.slot.id), false));
        parts.push(row);
      }
    }
    parts.push(weatherPart());
    host.replaceChildren(...parts);
    const reset = byId('hud-reset') as HTMLButtonElement | null;
    if (reset) {
      // 'Reset to v1.2' / 'Reset to Archival Index': the active style's own defaults.
      reset.textContent = tr('hudReset', unlockedStyles.find(s => s.id === deps.style())?.resetLabel ?? '');
      reset.disabled = !Object.keys(deps.overrides()).length;
    }
  }

  function renderHeadMotionStatus() {
    const line = byId('hud-motion-status');
    if (!line) return;
    const status = deps.headMotionStatus?.() ?? 'off';
    line.hidden = status === 'off';
    const label = status === 'off' ? '' : styleText(motionStatusKey[status]);
    if (line.textContent !== label) line.textContent = label;
    const debug = byId('hud-motion-debug');
    const data = deps.headMotionDebug?.();
    if (!debug) return;
    debug.hidden = status === 'off' || !data;
    if (data && !debug.hidden) {
      const { y, roll = 0 } = data.offset;
      const enabled = data.enabled === undefined ? '…' : tr(data.enabled ? 'hudNightModeOn' : 'hudNightModeOff');
      debug.textContent = styleText('imuHudDebug', data.samples, enabled, `${y} px / ${roll}°`);
    }
  }

  function render() {
    // Saving any choice redraws this section. Carry the focus to the same picker
    // without asking the WebView to scroll it into view a second time.
    const active = doc.activeElement;
    if (!deps.keepInPlace || active?.tagName !== 'SELECT') { draw(); return; }
    const scope = active.closest<HTMLElement>('#hud-style, #hud-slots .hud-slot, #hud-slots .hud-weather');
    if (!scope) { draw(); return; }
    const slot = scope.dataset.slot;
    const index = Array.from(scope.querySelectorAll('select')).indexOf(active as HTMLSelectElement);
    const label = active.getAttribute('aria-label');
    const selector = slot !== undefined ? `#hud-slots [data-slot="${CSS.escape(slot)}"]`
      : scope.id === 'hud-style' ? '#hud-style' : '#hud-slots .hud-weather';
    let replacement: HTMLSelectElement | undefined;
    deps.keepInPlace(active, () => {
      draw();
      const select = doc.querySelector(selector)?.querySelectorAll('select')[index];
      if (select?.getAttribute('aria-label') !== label) return;
      replacement = select;
      replacement?.focus({ preventScroll: true });
    }, () => replacement);
  }

  byId('hud-reset')?.addEventListener('click', () => { typing = ''; status = ''; void deps.save({}); });
  const motionSwitch = byId('hud-motion-switch') as HTMLSelectElement | null;
  motionSwitch?.addEventListener('change', () => deps.setHeadMotion?.(motionSwitch.value === 'on'));

  return {
    render,
    renderHeadMotionStatus,
    async refreshWatchlist() {
      watch = await deps.watchlist().catch(() => []);
      render();
    },
  };
}
export type PhoneHud = ReturnType<typeof createPhoneHud>;
