// Shared collapsible-card component and controller for every phone UI card
// (Eugene, 2026-12-14: every card in HUD Desk is collapsible, closed by default,
// and closed again whenever the user leaves the page and returns or reopens the app).
//
// Markup contract (one header row, 44 px tap target, 20 px chevron with .15s rotation):
//   <section class="card" id="..." aria-labelledby="...">
//     <h4 class="card-t">
//       <button type="button" class="card-toggle" id="...-toggle" aria-expanded="false" aria-controls="...-fold">
//         <span class="card-tt" id="...">Title</span>
//         [<span class="chip" id="..."></span>]
//         <span class="chev" aria-hidden="true"></span>
//       </button>
//     </h4>
//     <div id="...-fold" hidden>...</div>
//   </section>
// Cards with a right-side tool button (Refresh) wrap the heading in <header class="card-h has-tool">
// with a <span class="tool-slot" aria-hidden="true"></span> inside .card-toggle and a sibling .card-tool;
// cards with a variable-width action button (New chat) use <header class="card-h has-action">.

export type KeepInPlaceFn = (
  anchor: Element,
  change: () => void,
  again?: () => Element | null | undefined,
) => void;

export type CollapsibleCardOptions = {
  id: string;
  foldId: string;
  toggleId: string;
  titleId: string;
  title: string;
  chipId?: string;
  hidden?: boolean;
};

export type CardControllerOptions = {
  keepInPlace?: KeepInPlaceFn;
  onToggle?: (foldId: string, expanded: boolean) => void;
};

export type CardController = {
  // Attach any newly-added .card-toggle[aria-controls] buttons inside root (idempotent).
  bind(root?: ParentNode): void;
  // Set one fold open or closed by its aria-controls fold id.
  setOpen(foldId: string, expanded: boolean): boolean;
  isOpen(foldId: string): boolean;
  // Collapse every collapsible card and <details> inside scope (default: the whole document).
  collapseAll(scope?: ParentNode | null): void;
  // Open every collapsible card fold and <details> that wraps target.
  reveal(target: Element | null | undefined): boolean;
  // Sync DOM aria-expanded / hidden attributes with current in-memory state.
  sync(): void;
  // All registered fold ids (in document order).
  folds(): string[];
};

export function createCollapsibleCard(doc: Document, options: CollapsibleCardOptions) {
  const section = doc.createElement('section');
  section.className = 'card';
  section.id = options.id;
  section.setAttribute('aria-labelledby', options.titleId);
  if (options.hidden) section.hidden = true;

  const heading = doc.createElement('h4');
  heading.className = 'card-t';

  const toggle = doc.createElement('button');
  toggle.type = 'button';
  toggle.className = 'card-toggle';
  toggle.id = options.toggleId;
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', options.foldId);

  const title = doc.createElement('span');
  title.className = 'card-tt';
  title.id = options.titleId;
  title.textContent = options.title;
  toggle.append(title);

  let chip: HTMLSpanElement | undefined;
  if (options.chipId) {
    chip = doc.createElement('span');
    chip.className = 'chip';
    chip.id = options.chipId;
    toggle.append(chip);
  }

  const chev = doc.createElement('span');
  chev.className = 'chev';
  chev.setAttribute('aria-hidden', 'true');
  toggle.append(chev);

  heading.append(toggle);

  const fold = doc.createElement('div');
  fold.id = options.foldId;
  fold.hidden = true;

  section.append(heading, fold);
  return { section, heading, toggle, title, chip, fold };
}

export function createCardController(doc: Document = document, options: CardControllerOptions = {}): CardController {
  const open = new Set<string>();
  const toggles = new Map<string, HTMLButtonElement>();
  const bound = new WeakSet<HTMLButtonElement>();

  function apply(foldId: string, expanded: boolean): boolean {
    const toggle = toggles.get(foldId);
    const fold = doc.getElementById(foldId);
    if (!toggle || !fold) return false;
    if (expanded) open.add(foldId); else open.delete(foldId);
    toggle.setAttribute('aria-expanded', String(expanded));
    fold.hidden = !expanded;
    return true;
  }

  function bind(root: ParentNode = doc) {
    const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('button.card-toggle[aria-controls]'));
    for (const toggle of buttons) {
      const foldId = toggle.getAttribute('aria-controls');
      if (!foldId) continue;
      const fold = doc.getElementById(foldId);
      if (!fold) continue;
      toggles.set(foldId, toggle);
      const expanded = open.has(foldId);
      toggle.setAttribute('aria-expanded', String(expanded));
      fold.hidden = !expanded;
      if (bound.has(toggle)) continue;
      bound.add(toggle);
      toggle.addEventListener('click', () => {
        const next = !open.has(foldId);
        const run = () => {
          apply(foldId, next);
          options.onToggle?.(foldId, next);
        };
        if (options.keepInPlace) options.keepInPlace(toggle, run);
        else run();
      });
    }
  }

  function collapseAll(scope: ParentNode | null = doc) {
    if (!scope) return;
    for (const toggle of Array.from(scope.querySelectorAll<HTMLButtonElement>('button.card-toggle[aria-controls]'))) {
      const foldId = toggle.getAttribute('aria-controls');
      if (foldId) apply(foldId, false);
    }
    for (const details of Array.from(scope.querySelectorAll<HTMLDetailsElement>('details'))) {
      details.open = false;
    }
  }

  function reveal(target: Element | null | undefined): boolean {
    if (!target) return false;
    let opened = false;
    for (let node: Element | null = target; node; node = node.parentElement) {
      if (node.id && toggles.has(node.id)) {
        apply(node.id, true);
        opened = true;
      }
      if (node.tagName === 'DETAILS') {
        (node as HTMLDetailsElement).open = true;
        opened = true;
      }
    }
    return opened;
  }

  function sync() {
    for (const foldId of toggles.keys()) {
      apply(foldId, open.has(foldId));
    }
  }

  bind(doc);

  return {
    bind,
    setOpen: apply,
    isOpen: foldId => open.has(foldId),
    collapseAll,
    reveal,
    sync,
    folds: () => [...toggles.keys()],
  };
}
