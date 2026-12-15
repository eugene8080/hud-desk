import type { BoardCard, BoardLane } from './api';
import { t as tr, type Key } from './i18n';

const defaultLabels: Record<string, [string, Key]> = {
  'todo': ['Todo', 'boardTodo'],
  'in-progress': ['In progress', 'boardInProgress'],
  'in-review': ['In review', 'boardInReview'],
  'completed': ['Done', 'boardDone'],
};

export function boardLaneLabel(lane: BoardLane) {
  if (lane.id === null) return tr('boardPinned');
  const standard = Object.hasOwn(defaultLabels, lane.id) ? defaultLabels[lane.id] : undefined;
  return standard?.[0] === lane.label ? tr(standard[1]) : lane.label;
}

export function boardCardStatus(card: BoardCard) {
  return card.agentState === 'working' ? tr('boardWorking') : card.agentState === 'waiting' ? tr('boardWaiting') : '';
}
