// Shared API key field for phone Settings (AI Chat and Markets; 2026-12-12).
// Saved state renders a read-only status line (never an <input>) with a check mark, 'Key saved' + a masked star hint
// (known prefix + last 4 chars for phone-held keys) or 'Saved on PC' (for bridge-held keys the phone never sees),
// plus Replace / Remove key buttons. Pressing Replace switches to an empty password input with Save and Cancel.
// The masked hint is computed when drawn; nothing new is stored and raw keys are never logged.

const KNOWN_KEY_PREFIX = /^(?:sk-or-v\d+-|sk-or-|sk-proj-|sk-ant-|sk-|AIza|ck_live_)/;
const SVG_NS = 'http://www.w3.org/2000/svg';

/** Mask a phone-held API key using ASCII stars (*): known prefix + '****' + last 4, or '********' + last 4.
 *  Never includes middle characters; short values (< 8 chars) return all stars. */
export function maskApiKey(raw: string): string {
  const clean = raw.trim();
  if (!clean) return '';
  if (clean.length < 8) return '********';
  const tail = clean.slice(-4);
  const match = KNOWN_KEY_PREFIX.exec(clean);
  if (match && clean.length >= match[0].length + 8) {
    return `${match[0]}****${tail}`;
  }
  return `********${tail}`;
}

export type KeyFieldState = {
  saved: boolean;
  replacing: boolean;
  /** Masked hint from maskApiKey() when the phone holds the key; ignored when storedOnPc is true. */
  hint?: string;
  /** True for keys stored on the PC bridge (phone never sees the key; shows 'Saved on PC'). */
  storedOnPc?: boolean;
  /** Whether to show Remove key in the saved state (false for PC file-only keys). */
  canRemove: boolean;
  disabled?: boolean;
  inputId: string;
  placeholder: string;
  ariaLabel: string;
  labels: {
    saved: string;
    savedOnPc: string;
    save: string;
    replace: string;
    remove: string;
    removeAria?: string;
    cancel: string;
  };
  submitButton?: boolean;
  maxLength?: number;
  autocomplete?: AutoFill;
};

export type KeyFieldCallbacks = {
  onSave: (value: string) => void;
  onRemove: () => void;
  onReplace: () => void;
  onCancel: () => void;
};

export type KeyFieldHandle = {
  root: HTMLDivElement;
  update(state: KeyFieldState): void;
  submit(): void;
  clear(): void;
  focusInput(): void;
};

function checkIcon(doc: Document): SVGElement {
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

export function createKeyField(doc: Document, callbacks: KeyFieldCallbacks, extraClass = ''): KeyFieldHandle {
  const root = doc.createElement('div');
  root.className = extraClass ? `key-field ${extraClass}` : 'key-field';

  let mode: 'saved' | 'input' | null = null;
  let current: KeyFieldState | null = null;

  // Saved-mode nodes
  const savedBox = doc.createElement('div');
  savedBox.className = 'key-saved';
  const savedStatus = doc.createElement('span');
  savedStatus.className = 'key-saved-status';
  const savedLabel = doc.createElement('span');
  savedStatus.append(checkIcon(doc), savedLabel);
  const savedHint = doc.createElement('code');
  savedHint.className = 'key-saved-hint';
  savedHint.dir = 'ltr';
  savedBox.append(savedStatus);

  const savedActions = doc.createElement('div');
  savedActions.className = 'key-field-actions';
  const replaceBtn = doc.createElement('button');
  replaceBtn.type = 'button';
  replaceBtn.className = 'sec';
  const removeBtn = doc.createElement('button');
  removeBtn.type = 'button';
  removeBtn.className = 'sec';
  replaceBtn.addEventListener('click', () => { if (!current?.disabled) callbacks.onReplace(); });
  removeBtn.addEventListener('click', () => { if (!current?.disabled) callbacks.onRemove(); });

  // Input-mode nodes (only attached to the DOM when empty or replacing; never in saved state)
  const input = doc.createElement('input');
  input.type = 'password';
  input.spellcheck = false;
  input.setAttribute('autocapitalize', 'off');
  const inputActions = doc.createElement('div');
  inputActions.className = 'key-field-actions';
  const saveBtn = doc.createElement('button');
  const cancelBtn = doc.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'sec';

  const submit = () => {
    if (mode !== 'input' || current?.disabled) return;
    const value = input.value.trim();
    input.value = '';
    if (value) callbacks.onSave(value);
  };
  saveBtn.addEventListener('click', () => {
    // Inside a <form>, type="submit" fires the form's submit handler instead of double-saving.
    if (!current?.submitButton) submit();
  });
  cancelBtn.addEventListener('click', () => {
    if (current?.disabled) return;
    input.value = '';
    callbacks.onCancel();
  });
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !current?.submitButton) {
      event.preventDefault();
      submit();
    } else if (event.key === 'Escape' && current?.replacing) {
      event.preventDefault();
      input.value = '';
      callbacks.onCancel();
    }
  });

  function update(state: KeyFieldState) {
    current = state;
    const nextMode: 'saved' | 'input' = state.saved && !state.replacing ? 'saved' : 'input';
    const disabled = !!state.disabled;

    if (nextMode === 'saved') {
      savedLabel.textContent = state.storedOnPc ? state.labels.savedOnPc : state.labels.saved;
      const hintText = state.storedOnPc ? '' : (state.hint ?? '');
      savedHint.textContent = hintText;
      if (hintText && !savedHint.parentNode) savedBox.append(savedHint);
      else if (!hintText && savedHint.parentNode) savedHint.remove();

      replaceBtn.textContent = state.labels.replace;
      replaceBtn.disabled = disabled;
      removeBtn.textContent = state.labels.remove;
      removeBtn.disabled = disabled;
      if (state.labels.removeAria) removeBtn.setAttribute('aria-label', state.labels.removeAria);
      else removeBtn.removeAttribute('aria-label');

      const actionButtons = state.canRemove ? [replaceBtn, removeBtn] : [replaceBtn];
      savedActions.replaceChildren(...actionButtons);

      if (mode !== 'saved') {
        input.value = '';
        root.replaceChildren(savedBox, savedActions);
        mode = 'saved';
      }
      return;
    }

    input.id = state.inputId;
    input.maxLength = state.maxLength ?? 512;
    input.autocomplete = state.autocomplete ?? 'new-password';
    input.placeholder = state.placeholder;
    input.setAttribute('aria-label', state.ariaLabel);
    input.disabled = disabled;

    saveBtn.type = state.submitButton ? 'submit' : 'button';
    saveBtn.textContent = state.labels.save;
    saveBtn.disabled = disabled;
    cancelBtn.textContent = state.labels.cancel;
    cancelBtn.disabled = disabled;

    const actionButtons = state.replacing ? [saveBtn, cancelBtn] : [saveBtn];
    inputActions.replaceChildren(...actionButtons);

    if (mode !== 'input') {
      input.value = '';
      root.replaceChildren(input, inputActions);
      mode = 'input';
    }
  }

  return {
    root,
    update,
    submit,
    clear() { input.value = ''; },
    focusInput() {
      if (mode !== 'input') return;
      try { input.focus({ preventScroll: true }); }
      catch { input.focus?.(); }
    },
  };
}
