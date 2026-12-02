// Value rows in the style lab's form (D Lens, 2026-12-01 parity pass): a label on the left, the value on
// the right (a green lens chip when the glasses show it too, else muted text) and a 20 px chevron. The
// real control is the row's <select>, laid over the whole row and transparent, so a tap anywhere on the
// row opens the phone's own picker and screen readers meet a normal list. This module keeps the shown
// value in step with the select: after a change, and after code sets the value or rebuilds the options.
//
// Markup: <label class="row pick-row"><span class="row-l">Label</span><span class="row-v [mirror]"
//   aria-hidden="true"></span><span class="chev" aria-hidden="true"></span><select ...></select></label>

type Root = Pick<Document, 'querySelectorAll'>;

// The selected option's text. No choice yet shows the select's data-placeholder ('Choose a model'), or
// nothing. A placeholder is never an <option>: Android's picker in the Even WebView draws a radio
// button for every option, so a non-choice in the list reads as a choice (Eugene, 2026-12-01:
// "sometimes there are selection bubbles where there is no option"). Code leaves the select with no
// option selected (value '' with no '' option: selectedIndex -1) and the row shows the placeholder.
// An option's data-row-text, when set, is what the closed row shows instead of the option's text: the
// Menu font's 'Native ~10x27 (Fastest)' (2026-12-02) shows 'Native ~10x27', the name the glasses use,
// because the longer text is cut by the row's ellipsis at 360 px in Spanish, French and Italian.
export function pickText(select: Pick<HTMLSelectElement, 'selectedIndex' | 'options' | 'value'> & { dataset?: DOMStringMap }): string {
  const options = Array.from(select.options ?? []);
  const option = options.find(item => item.value === select.value) ?? (select.selectedIndex >= 0 ? options[select.selectedIndex] : undefined);
  return (option?.dataset?.rowText || option?.textContent)?.trim() || select.dataset?.placeholder || '';
}

export function syncPickRows(root: Root | undefined = typeof document === 'undefined' ? undefined : document): void {
  root?.querySelectorAll?.<HTMLElement>('.pick-row')?.forEach(row => {
    const select = row.querySelector('select');
    const value = row.querySelector('.row-v');
    if (select && value) {
      const text = pickText(select);
      if (value.textContent !== text) value.textContent = text;
    }
  });
}

// One listener for every pick row, present and future: a change redraws the row's value at once (the
// page's own handlers then save it).
export function watchPickRows(doc: Pick<Document, 'addEventListener' | 'querySelectorAll'> | undefined = typeof document === 'undefined' ? undefined : document): void {
  doc?.addEventListener?.('change', event => {
    const target = event.target as HTMLElement | null;
    if (target?.tagName === 'SELECT' && target.closest?.('.pick-row')) syncPickRows(doc);
  }, true);
}
