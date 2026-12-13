export type DeleteList = 'reader' | 'ai';

type SwipeDelete = {
  list: DeleteList;
  id: string;
  title: string;
  phoneCopy?: boolean;
  send: () => Promise<void>;
};

const UNDO_MS = 5000;

// One Undo across both phone pages. Keep in-flight rows hidden until the request settles.
export function swipeDeletes(changed: (list?: DeleteList, preview?: boolean) => void) {
  let pending: { item: SwipeDelete; timer: ReturnType<typeof setTimeout>; expires: number } | undefined;
  const inFlight = new Set<SwipeDelete>();
  const hides = (list: DeleteList, id: string) => (pending?.item.list === list && pending.item.id === id) ||
    [...inFlight].some(item => item.list === list && item.id === id);

  function commit() {
    if (!pending) return;
    const { item, timer } = pending;
    pending = undefined;
    clearTimeout(timer);
    inFlight.add(item);
    // Start the request synchronously in visibilitychange/pagehide, before the WebView can suspend.
    void item.send().finally(() => {
      if (inFlight.delete(item)) changed(item.list);
    }).catch(() => {});
    changed();
  }

  return {
    hides,
    item: () => pending?.item,
    start(item: SwipeDelete) {
      if (hides(item.list, item.id)) return;
      commit();
      pending = { item, timer: setTimeout(commit, UNDO_MS), expires: Date.now() + UNDO_MS };
      changed(item.list, true);
    },
    undo() {
      if (!pending) return;
      if (Date.now() >= pending.expires) return commit();
      const { item, timer } = pending;
      pending = undefined;
      clearTimeout(timer);
      changed(item.list, true);
    },
    commit,
    reset() {
      commit();
      inFlight.clear();
    },
  };
}

// Let the browser own vertical panning. Claim the pointer only once the first
// deliberate movement is horizontal, and suppress the click from that gesture.
export function bindSwipeDelete(row: HTMLElement, face: HTMLElement, remove: () => void) {
  let drag: { id: number; x: number; y: number; at: number; horizontal: boolean } | undefined;
  let suppressClick = false;
  row.addEventListener('pointerdown', ev => {
    if (!ev.isPrimary || ev.button !== 0) return;
    suppressClick = false;
    if (ev.pointerType === 'mouse') return;
    drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, at: ev.timeStamp, horizontal: false };
  });
  row.addEventListener('pointermove', ev => {
    if (!drag || ev.pointerId !== drag.id) return;
    const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
    if (!drag.horizontal) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
      if (Math.abs(dy) >= Math.abs(dx)) { drag = undefined; return; }
      drag.horizontal = suppressClick = true;
      row.setPointerCapture?.(ev.pointerId);
      row.classList.add('dragging');
    }
    face.style.transform = `translateX(${Math.max(-row.clientWidth, Math.min(0, dx))}px)`;
  });
  const finish = (ev: PointerEvent, released: boolean) => {
    if (!drag || ev.pointerId !== drag.id) return;
    const left = drag.x - ev.clientX, elapsed = Math.max(1, ev.timeStamp - drag.at);
    const crossed = left >= row.clientWidth * 0.4 || (left >= 40 && left / elapsed >= 0.5);
    const removeRow = released && drag.horizontal && crossed;
    drag = undefined;
    row.classList.remove('dragging');
    face.style.transform = '';
    if (removeRow) remove();
  };
  row.addEventListener('pointerup', ev => finish(ev, true));
  row.addEventListener('pointercancel', ev => finish(ev, false));
  row.addEventListener('lostpointercapture', ev => {
    // Taking capture from the tapped button also bubbles a loss event from that button.
    if (ev.target === row) finish(ev, false);
  });
  row.addEventListener('click', ev => {
    if (!suppressClick) return;
    suppressClick = false;
    if (ev.detail === 0) return; // Keyboard activation.
    ev.preventDefault();
    ev.stopImmediatePropagation();
  }, true);
}
