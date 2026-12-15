import { api, type BoardCard, type CodingBoard } from './api';
import { boardCardStatus, boardLaneLabel } from './coding-board';
import { t as tr, type Key } from './i18n';

export function phoneCodingBoard(onTab: () => void, open: (card: BoardCard) => Promise<void>) {
  const tabs = document.querySelector<HTMLElement>('#coding-board-tabs')!;
  const sessions = document.querySelector<HTMLButtonElement>('#coding-sessions-tab')!;
  const tab = document.querySelector<HTMLButtonElement>('#coding-board-tab')!;
  const panel = document.querySelector<HTMLElement>('#coding-board-card')!;
  const lanes = document.querySelector<HTMLSelectElement>('#coding-board-lanes')!;
  const refresh = document.querySelector<HTMLButtonElement>('#coding-board-refresh')!;
  const status = document.querySelector<HTMLElement>('#coding-board-status')!;
  const cards = document.querySelector<HTMLElement>('#coding-board-cards')!;

  let active = false, loading = false, moving = false, connection = 0;
  let board: CodingBoard | undefined, laneId: string | null | undefined, note: Key | undefined;
  let renderedLane: object | undefined, renderedLabels = '';

  function draw() {
    const visible = !tabs.hidden && active;
    panel.hidden = !visible;
    for (const [button, selected] of [[sessions, !active], [tab, active]] as const) {
      button.classList.toggle('on', selected);
      button.setAttribute('aria-pressed', String(selected));
    }
    if (!visible) return;
    const options = board?.lanes ?? [];
    const lane = options.find(option => option.id === laneId) ?? options[0];
    laneId = lane?.id;
    const message = note ?? (loading ? 'refreshing' : !lane?.cards.length ? 'boardEmpty' : undefined);
    status.textContent = message ? tr(message) : '';
    status.hidden = !message;
    refresh.disabled = loading || moving;
    lanes.disabled = !options.length || moving;
    const labels = options.map(option => `${boardLaneLabel(option)} (${option.cards.length})`);
    const signature = JSON.stringify([labels, tr('boardMove'), tr('boardMoveButton'), tr('boardUnread'), tr('boardWorking'), tr('boardWaiting')]);
    if (signature !== renderedLabels) {
      lanes.replaceChildren(...labels.map(label => new Option(label)));
      renderedLabels = signature;
      renderedLane = undefined;
    }
    lanes.selectedIndex = lane ? options.indexOf(lane) : -1;
    if (renderedLane !== lane || (!lane && cards.childElementCount)) {
      cards.replaceChildren(...(lane?.cards ?? []).map(card => cardRow(card, options)));
      renderedLane = lane;
    }
    cards.querySelectorAll('select').forEach(select => { select.disabled = moving || loading; });
  }

  function cardRow(card: BoardCard, options: CodingBoard['lanes']) {
    const row = document.createElement('div');
    row.className = 'coding-board-row';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `glist-row${card.unread ? ' unread' : ''}`;
    const detail = [card.project, boardCardStatus(card)].filter(Boolean).join(' · ');
    button.setAttribute('aria-label', [card.name, detail, card.unread ? tr('boardUnread') : ''].filter(Boolean).join(' · '));
    const mark = document.createElement('span');
    mark.className = 'glist-m';
    mark.textContent = card.unread ? '•' : '';
    mark.setAttribute('aria-hidden', 'true');
    const content = document.createElement('span');
    content.className = 'glist-b';
    const title = document.createElement('span');
    title.className = 'glist-tt';
    title.textContent = card.name;
    const project = document.createElement('span');
    project.className = 'glist-r';
    project.textContent = detail;
    content.append(title, project);
    button.append(document.createElement('span'), mark, content);
    button.addEventListener('click', () => { void open(card); });
    row.append(button);
    const destinations = options.filter(option => option.movable && option.id !== null && option.id !== card.status);
    if (destinations.length) {
      const move = document.createElement('select');
      move.setAttribute('aria-label', `${tr('boardMove')} ${card.name}`);
      move.append(new Option(tr('boardMoveButton'), ''), ...destinations.map(option => new Option(boardLaneLabel(option), option.id!)));
      move.addEventListener('change', () => {
        const destination = move.value;
        move.value = '';
        if (destination) void moveCard(card, destination);
      });
      row.append(move);
    }
    return row;
  }

  async function load() {
    if (loading) return;
    const revision = connection;
    loading = true;
    note = undefined;
    draw();
    try {
      const latest = await api.codingBoard();
      if (revision === connection) board = latest;
    } catch {
      if (revision === connection) note = 'boardUnavailable';
    } finally {
      if (revision === connection) { loading = false; draw(); }
    }
  }

  async function moveCard(card: BoardCard, destination: string) {
    if (moving || loading) return;
    const revision = connection;
    moving = true;
    draw();
    try {
      await api.moveCodingCard(card.id, destination);
      if (revision !== connection) return;
      laneId = card.pinned ? null : destination;
      await load();
    } catch {
      if (revision === connection) note = 'boardMoveUnconfirmed';
    } finally {
      if (revision === connection) { moving = false; draw(); }
    }
  }

  sessions.addEventListener('click', () => { active = false; onTab(); });
  tab.addEventListener('click', () => { active = true; onTab(); void load(); });
  refresh.addEventListener('click', () => { void load(); });
  lanes.addEventListener('change', () => { laneId = board?.lanes[lanes.selectedIndex]?.id; draw(); });
  return {
    active: () => !tabs.hidden && active,
    render(offered: boolean) { tabs.hidden = !offered; draw(); },
    reset() {
      connection++;
      active = loading = moving = false;
      laneId = board = note = renderedLane = undefined;
      tabs.hidden = true;
      draw();
    },
  };
}
