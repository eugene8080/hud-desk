// Phone Settings UI for Chesly (Messaging and Email; 2026-12-15, docs/chesly.md).
// Renders inside Settings > Messaging networks (#chat-chesly-host) and Settings > Email accounts (#mail-chesly-host),
// using the shared saved-key pattern (phone-key-field.ts). One Chesly key on the phone powers both modules.
import {
  CHESLY_DISCOUNT_CODE, CHESLY_KEYS_URL, CHESLY_PRIVACY_URL, CHESLY_TERMS_URL,
  type CheslyModuleSource, type CheslyStatus,
} from './chesly';
import { t as tr } from './i18n';
import { createKeyField, type KeyFieldHandle } from './phone-key-field';

export type PhoneCheslyDeps = {
  status(): CheslyStatus;
  chatSource(): CheslyModuleSource;
  mailSource(): CheslyModuleSource;
  chatUsingChesly(): boolean;
  mailUsingChesly(): boolean;
  bridgeConnected(): boolean;
  bridgeHasChat(): boolean;
  bridgeHasMail(): boolean;
  demo(): boolean;
  setKey(key: string | null): Promise<void>;
  setChatSource(source: CheslyModuleSource): Promise<void>;
  setMailSource(source: CheslyModuleSource): Promise<void>;
  setAllowReplies(on: boolean): Promise<void>;
  keepInPlace?(anchor: Element, change: () => void): void;
  discountCode?: string;
};

function el<K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function planLabel(plan: CheslyStatus['plan']): string {
  switch (plan) {
    case 'read': return 'Read';
    case 'starter': return 'Starter';
    case 'personal': return 'Personal';
    case 'pro': return 'Pro';
    default: return '';
  }
}

export function cheslyStatusText(st: CheslyStatus): string {
  if (!st.keySaved) return '';
  if (st.checking) return tr('cheslyCheckingKey');
  if (st.errorCode === 'invalid_api_key') return tr('cheslyInvalidKey');
  if (st.errorCode === 'api_plan_required') return tr('cheslyPlanRequired');
  if (st.errorCode) return tr('chatUnavailable');
  const scopeText = st.scope === 'full' && st.plan !== 'read'
    ? tr('cheslyFullAccessKey')
    : st.scope ? tr('cheslyReadOnlyKey') : '';
  const plan = planLabel(st.plan);
  const parts: string[] = [];
  if (scopeText && plan) parts.push(tr('cheslyKeyStatus', scopeText, plan));
  else if (scopeText) parts.push(scopeText);
  if (st.streamState === 'streaming') parts.push(tr('cheslyStreamLive'));
  else if (st.streamState === 'polling') parts.push(tr('cheslyStreamPolling'));
  return parts.join(' · ');
}

type PanelRefs = {
  root: HTMLElement;
  sourceBox: HTMLDivElement;
  bridgeRadio: HTMLInputElement;
  bridgeRow: HTMLLabelElement;
  bridgeLabel: HTMLSpanElement;
  cheslyRadio: HTMLInputElement;
  cheslyRow: HTMLLabelElement;
  cheslyLabel: HTMLSpanElement;
  panel: HTMLDivElement;
  keyLabel: HTMLLabelElement;
  getKeyLink: HTMLButtonElement;
  keyField: KeyFieldHandle;
  statusNote: HTMLParagraphElement;
  explainer: HTMLParagraphElement;
  termsLink: HTMLButtonElement;
  privacyLink: HTMLButtonElement;
  privacyNote: HTMLParagraphElement;
  privacyPc: HTMLParagraphElement;
  discountNote: HTMLParagraphElement;
  aboutSummary: HTMLElement;
  sourceNow: HTMLParagraphElement;
  repliesRow: HTMLLabelElement;
  repliesInput: HTMLInputElement;
  repliesLabel: HTMLSpanElement;
  repliesNote: HTMLParagraphElement;
  emailReplyNote?: HTMLParagraphElement;
  replacing: boolean;
};

export function createPhoneChesly(deps: PhoneCheslyDeps, doc: Document = document) {
  const discountCode = () => (deps.discountCode ?? CHESLY_DISCOUNT_CODE).trim();
  let busy = false;

  const buildPanel = (kind: 'chat' | 'mail', hostId: string): PanelRefs | null => {
    const root = doc.getElementById(hostId);
    if (!root) return null;

    const sourceBox = el(doc, 'div', 'chesly-source-box');
    const radioName = kind === 'chat' ? 'chat-source-choice' : 'mail-source-choice';

    const bridgeRow = el(doc, 'label', 'check');
    const bridgeRadio = el(doc, 'input');
    bridgeRadio.type = 'radio';
    bridgeRadio.name = radioName;
    bridgeRadio.value = 'bridge';
    const bridgeLabel = el(doc, 'span');
    bridgeRow.append(bridgeRadio, bridgeLabel);

    const cheslyRow = el(doc, 'label', 'check');
    const cheslyRadio = el(doc, 'input');
    cheslyRadio.type = 'radio';
    cheslyRadio.name = radioName;
    cheslyRadio.value = 'chesly';
    const cheslyLabel = el(doc, 'span');
    cheslyRow.append(cheslyRadio, cheslyLabel);

    sourceBox.append(bridgeRow, cheslyRow);

    const panel = el(doc, 'div', 'chesly-panel');
    const keyHead = el(doc, 'div', 'key-head');
    const keyLabel = el(doc, 'label');
    keyLabel.htmlFor = `chesly-key-${kind}`;
    // A button, not an anchor: the Even WebView has no external browser, so installExternalUrls() shows the address
    // to copy (tests/phone-navigation.test.mjs forbids anchors). Not a money link: no affiliate in the address.
    const getKeyLink = el(doc, 'button', 'key-get-link');
    getKeyLink.type = 'button';
    getKeyLink.dataset.externalUrl = CHESLY_KEYS_URL;
    keyHead.append(keyLabel, getKeyLink);

    const statusNote = el(doc, 'p', 'note chesly-status');
    statusNote.setAttribute('role', 'status');

    const explainer = el(doc, 'p', 'note chesly-explainer');
    const termsWrap = el(doc, 'p', 'note chesly-terms');
    const termsLink = el(doc, 'button', 'key-get-link');
    termsLink.type = 'button';
    termsLink.dataset.externalUrl = CHESLY_TERMS_URL;
    const privacyLink = el(doc, 'button', 'key-get-link');
    privacyLink.type = 'button';
    privacyLink.dataset.externalUrl = CHESLY_PRIVACY_URL;
    termsWrap.append(termsLink, ' ', privacyLink);
    // Chesly keeps a readable copy of what is connected (Eugene's review of its privacy policy, 2026-12-17).
    const privacyNote = el(doc, 'p', 'note chesly-privacy');
    const privacyPc = el(doc, 'p', 'note chesly-privacy-pc');

    const discountNote = el(doc, 'p', 'note chesly-discount');
    discountNote.hidden = true;

    // The long Chesly text (what it is, price, privacy facts, discount, terms) sits in one closed disclosure, like the other
    // folded notes in Settings; the summary is its one short line (Eugene, 2026-12-18).
    const about = el(doc, 'details', 'settings-advanced chesly-about');
    const aboutSummary = el(doc, 'summary');
    about.append(aboutSummary, explainer, privacyNote, privacyPc, discountNote, termsWrap);
    const sourceNow = el(doc, 'p', 'note chesly-source-now');

    // The Allow replies switch is one saved setting for Messaging and Email; each panel shows it so Email replies are findable.
    const repliesRow = el(doc, 'label', 'check chesly-replies-row');
    const repliesInput = el(doc, 'input');
    repliesInput.type = 'checkbox';
    repliesInput.id = kind === 'chat' ? 'chesly-allow-replies' : 'chesly-allow-replies-mail';
    repliesInput.setAttribute('role', 'switch');
    const repliesLabel = el(doc, 'span');
    repliesRow.append(repliesInput, repliesLabel);
    const repliesNote = el(doc, 'p', 'note chesly-replies-note');

    const refs: PanelRefs = {
      root, sourceBox, bridgeRadio, bridgeRow, bridgeLabel, cheslyRadio, cheslyRow, cheslyLabel,
      panel, keyLabel, getKeyLink, keyField: null as unknown as KeyFieldHandle,
      statusNote, explainer, termsLink, privacyLink, privacyNote, privacyPc, discountNote, aboutSummary, sourceNow,
      repliesRow, repliesInput, repliesLabel, repliesNote, replacing: false,
    };

    const toggleReplace = (replacing: boolean) => {
      const apply = () => {
        refs.replacing = replacing;
        render();
      };
      if (deps.keepInPlace) deps.keepInPlace(keyLabel, apply);
      else apply();
      if (replacing) refs.keyField.focusInput();
    };

    const saveKey = async (value: string | null) => {
      if (busy) return;
      busy = true;
      render();
      try {
        await deps.setKey(value);
        refs.replacing = false;
      } finally {
        busy = false;
        render();
      }
    };

    refs.keyField = createKeyField(doc, {
      onSave: value => { void saveKey(value); },
      onRemove: () => { void saveKey(null); },
      onReplace: () => toggleReplace(true),
      onCancel: () => toggleReplace(false),
    });

    repliesInput.addEventListener('change', () => {
      if (busy) { repliesInput.checked = deps.status().allowReplies; return; }
      const next = repliesInput.checked;
      busy = true;
      render();
      void deps.setAllowReplies(next).finally(() => { busy = false; render(); });
    });
    // Order: key, status, Allow replies directly under them (standard row spacing), then the closed About disclosure.
    panel.append(keyHead, refs.keyField.root, statusNote, repliesRow, repliesNote);
    if (kind === 'mail') {
      const emailReplyNote = el(doc, 'p', 'note chesly-email-reply-note');
      panel.append(emailReplyNote);
      refs.emailReplyNote = emailReplyNote;
    }
    panel.append(about);

    bridgeRadio.addEventListener('change', () => {
      if (!bridgeRadio.checked || busy) return;
      busy = true;
      render();
      const fn = kind === 'chat' ? deps.setChatSource : deps.setMailSource;
      void fn('bridge').finally(() => { busy = false; render(); });
    });

    cheslyRadio.addEventListener('change', () => {
      if (!cheslyRadio.checked || busy) return;
      busy = true;
      render();
      const fn = kind === 'chat' ? deps.setChatSource : deps.setMailSource;
      void fn('chesly').finally(() => { busy = false; render(); });
    });

    root.replaceChildren(sourceBox, sourceNow, panel);
    return refs;
  };

  const chatRefs = buildPanel('chat', 'chat-chesly-host');
  const mailRefs = buildPanel('mail', 'mail-chesly-host');

  function renderOne(refs: PanelRefs | null, kind: 'chat' | 'mail') {
    if (!refs) return;
    if (deps.demo()) {
      refs.root.hidden = true;
      return;
    }
    refs.root.hidden = false;
    const st = deps.status();
    if (!st.keySaved) refs.replacing = false;
    // The PC bridge is a source for a module only when it has that module (a bridge with no mail set up cannot serve Email).
    const bridgeAvailable = kind === 'chat'
      ? deps.bridgeConnected() && deps.bridgeHasChat()
      : deps.bridgeConnected() && deps.bridgeHasMail();
    const chosen = kind === 'chat' ? deps.chatSource() : deps.mailSource();
    const usingChesly = kind === 'chat' ? deps.chatUsingChesly() : deps.mailUsingChesly();
    const cheslySelected = chosen === 'chesly' || usingChesly || !bridgeAvailable;

    refs.bridgeRow.hidden = !bridgeAvailable;
    refs.bridgeLabel.textContent = tr(kind === 'chat' ? 'cheslySourceBridgeChat' : 'cheslySourceBridgeMail');
    refs.cheslyLabel.textContent = tr('cheslySourceOwn');
    refs.bridgeRadio.checked = bridgeAvailable && !cheslySelected;
    refs.cheslyRadio.checked = cheslySelected;
    refs.bridgeRadio.disabled = busy;
    refs.cheslyRadio.disabled = busy;

    // Show the Chesly setup panel whenever Chesly is selected or there is no PC bridge source.
    refs.panel.hidden = !cheslySelected;
    refs.keyLabel.textContent = tr('cheslyKeyLabel');
    refs.getKeyLink.textContent = tr('cheslyGetKey');
    refs.termsLink.textContent = tr('cheslyTermsLink');
    refs.privacyLink.textContent = tr('cheslyPrivacyLink');
    refs.privacyNote.textContent = tr('cheslyPrivacyNote');
    refs.privacyPc.textContent = tr('cheslyPrivacyPc');
    refs.explainer.textContent = tr(kind === 'chat' ? 'cheslyExplainer' : 'cheslyEmailExplainer');
    refs.aboutSummary.textContent = tr('cheslyAboutSummary');
    // Which source this module reads from right now (Chesly or the PC bridge), in plain words.
    refs.sourceNow.hidden = !st.keySaved && !bridgeAvailable;
    refs.sourceNow.textContent = tr('cheslySourceNow', tr(usingChesly
      ? 'cheslySourceOwn' : kind === 'chat' ? 'cheslySourceBridgeChat' : 'cheslySourceBridgeMail'));

    const code = discountCode();
    refs.discountNote.hidden = !code;
    // The code sits in its own span (user-select: all in external-url.css) so one tap selects it for copying.
    const discountText = code ? tr('cheslyDiscount', code) : '';
    const at = code ? discountText.indexOf(code) : -1;
    if (at < 0) refs.discountNote.textContent = discountText;
    else {
      const span = el(doc, 'span', 'key-short-url chesly-code', code);
      refs.discountNote.replaceChildren(discountText.slice(0, at), span, discountText.slice(at + code.length));
    }

    refs.keyField.update({
      saved: st.keySaved,
      replacing: st.keySaved && refs.replacing,
      hint: st.keySaved ? st.keyHint : '',
      canRemove: st.keySaved,
      disabled: busy,
      inputId: `chesly-key-${kind}`,
      placeholder: tr('cheslyKeyPlaceholder'),
      ariaLabel: tr('cheslyKeyLabel'),
      labels: {
        saved: tr('keySaved'),
        savedOnPc: tr('keySavedOnPc'),
        save: tr('aiSave'),
        replace: tr('aiReplaceKey'),
        remove: tr('aiRemoveKey'),
        cancel: tr('cancel'),
      },
    });

    const statusLine = cheslyStatusText(st);
    refs.statusNote.hidden = !statusLine;
    refs.statusNote.textContent = statusLine;
    refs.statusNote.classList.toggle('bad', !!st.errorCode || (st.keySaved && !st.checking && st.scope === 'read'));

    {
      const readOnly = st.keySaved && !st.checking && (st.scope === 'read' || st.plan === 'read');
      refs.repliesRow.hidden = !st.keySaved;
      refs.repliesNote.hidden = !st.keySaved;
      refs.repliesLabel.textContent = tr('cheslyAllowReplies');
      refs.repliesInput.checked = !readOnly && st.allowReplies;
      refs.repliesInput.disabled = busy || readOnly || st.checking;
      refs.repliesNote.textContent = tr(readOnly ? 'cheslyReadOnlyRepliesNote' : 'cheslyAllowRepliesNote');
      if (refs.emailReplyNote) {
        refs.emailReplyNote.hidden = !st.keySaved;
        refs.emailReplyNote.textContent = tr('cheslyEmailReplyNote');
      }
    }
  }

  function render() {
    renderOne(chatRefs, 'chat');
    renderOne(mailRefs, 'mail');
  }

  return { render };
}
