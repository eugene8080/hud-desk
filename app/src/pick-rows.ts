// Value rows in the style lab's form (D Lens, 2026-12-01 parity pass): a label on the left, the value on
// the right (a green lens chip when the glasses show it too, else muted text) and a 20 px chevron. The
// real control is the row's <select>, laid over the whole row and transparent, so a tap anywhere on the
// row opens the phone's own picker and screen readers meet a normal list. This module keeps the shown
// value in step with the select: after a change, and after code sets the value or rebuilds the options.
//
// Markup: <label class="row pick-row"><span class="row-l">Label</span><span class="row-v [mirror]"
//   aria-hidden="true"></span><span class="chev" aria-hidden="true"></span><select ...></select></label>

type Root = Pick<Document, 'querySelectorAll'>;

// The selected option's text (an empty list or no choice shows nothing).
export function pickText(select: Pick<HTMLSelectElement, 'selectedIndex' | 'options' | 'value'>): string {
  const options = Array.from(select.options ?? []);
  const option = options.find(item => item.value === select.value) ?? (select.selectedIndex >= 0 ? options[select.selectedIndex] : undefined);
  return option?.textContent?.trim() ?? '';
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
