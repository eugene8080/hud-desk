// Preflight check of a glasses page against the limits the firmware and the SDK document (worker page-limits,
// 2026-12-08). The SDK's own validateEvenHubPageContainer covers the menu, brightness and z-order only; the other
// limits below are the ones a rejected page can break: container counts, names, content bytes, list items,
// geometry and the one event-capture container. The module is pure (JSON in, JSON out) so tests run it over every
// page the app builds.
import { clipBytes } from './text';

export const PAGE_LIMITS = {
  containersTotal: 12, texts: 8, images: 4, lists: 4,
  nameChars: 16,
  textBytesCreate: 1000, textBytesUpgrade: 2000,
  listItems: 20, listItemBytes: 64,
  menuItems: 10, menuNameBytes: 32,
  screenWidth: 576, screenHeight: 288,
  imageWidth: [20, 288], imageHeight: [20, 144],
} as const;

type Json = Record<string, unknown>;
export type PageLike = { containerTotalNum?: number; textObject?: Json[]; listObject?: Json[]; imageObject?: Json[]; menuObject?: { menuItems?: Json[] } };
export type Violation = {
  // Which field: 'text:body', 'list:items', 'menu', 'page'.
  field: string;
  // What is wrong, without any page text.
  rule: string;
  size: number;
  limit: number;
  // true when fitPage can cut the field; false for structure and geometry, which only get recorded.
  cuttable: boolean;
};

const enc = new TextEncoder();
const bytes = (s: unknown) => enc.encode(typeof s === 'string' ? s : '').length;
const arr = (v: unknown): Json[] => Array.isArray(v) ? v as Json[] : [];
const num = (v: unknown) => typeof v === 'number' ? v : 0;
const nameOf = (c: Json, kind: string, i: number) => typeof c.containerName === 'string' && c.containerName ? c.containerName : `${kind}#${i}`;

export function checkPage(page: PageLike, upgrade = false): Violation[] {
  const out: Violation[] = [];
  const texts = arr(page.textObject), lists = arr(page.listObject), images = arr(page.imageObject);
  const add = (field: string, rule: string, size: number, limit: number, cuttable: boolean) => out.push({ field, rule, size, limit, cuttable });
  if (!upgrade) {
    const total = texts.length + lists.length + images.length;
    if (total < 1 || total > PAGE_LIMITS.containersTotal) add('page', 'containers', total, PAGE_LIMITS.containersTotal, false);
    if (page.containerTotalNum !== undefined && page.containerTotalNum !== total) add('page', 'containerTotalNum', num(page.containerTotalNum), total, false);
    if (texts.length > PAGE_LIMITS.texts) add('page', 'text containers', texts.length, PAGE_LIMITS.texts, false);
    if (images.length > PAGE_LIMITS.images) add('page', 'image containers', images.length, PAGE_LIMITS.images, false);
    if (lists.length > PAGE_LIMITS.lists) add('page', 'list containers', lists.length, PAGE_LIMITS.lists, false);
    const capture = [...texts, ...lists].filter(c => c.isEventCapture === 1).length;
    if (capture !== 1) add('page', 'event-capture containers', capture, 1, false);
    const seen = new Set<unknown>();
    for (const c of [...texts, ...lists, ...images]) {
      if (c.containerID !== undefined && seen.has(c.containerID)) add('page', 'duplicate containerID', num(c.containerID), 0, false);
      seen.add(c.containerID);
    }
  }
  const inside = (kind: string, c: Json, i: number) => {
    const name = nameOf(c, kind, i);
    if (typeof c.containerName === 'string' && [...c.containerName].length > PAGE_LIMITS.nameChars) add(`${kind}:${name}`, 'name', [...c.containerName].length, PAGE_LIMITS.nameChars, true);
    if (upgrade) return;
    const [x, y, w, h] = [num(c.xPosition), num(c.yPosition), num(c.width), num(c.height)];
    if (x < 0 || y < 0 || w <= 0 || h <= 0 || x + w > PAGE_LIMITS.screenWidth || y + h > PAGE_LIMITS.screenHeight) {
      add(`${kind}:${name}`, 'geometry', Math.max(x + w, y + h), Math.max(PAGE_LIMITS.screenWidth, PAGE_LIMITS.screenHeight), false);
    }
  };
  texts.forEach((c, i) => {
    inside('text', c, i);
    const limit = upgrade ? PAGE_LIMITS.textBytesUpgrade : PAGE_LIMITS.textBytesCreate;
    if (bytes(c.content) > limit) add(`text:${nameOf(c, 'text', i)}`, 'content bytes', bytes(c.content), limit, true);
  });
  lists.forEach((c, i) => {
    inside('list', c, i);
    const names = Array.isArray((c.itemContainer as Json | undefined)?.itemName) ? (c.itemContainer as { itemName: string[] }).itemName : [];
    const name = nameOf(c, 'list', i);
    if (names.length > PAGE_LIMITS.listItems) add(`list:${name}`, 'items', names.length, PAGE_LIMITS.listItems, true);
    const longest = Math.max(0, ...names.map(bytes));
    if (longest > PAGE_LIMITS.listItemBytes) add(`list:${name}`, 'item bytes', longest, PAGE_LIMITS.listItemBytes, true);
  });
  images.forEach((c, i) => {
    inside('image', c, i);
    const [w, h] = [num(c.width), num(c.height)];
    if (w < PAGE_LIMITS.imageWidth[0] || w > PAGE_LIMITS.imageWidth[1]) add(`image:${nameOf(c, 'image', i)}`, 'image width', w, PAGE_LIMITS.imageWidth[1], false);
    if (h < PAGE_LIMITS.imageHeight[0] || h > PAGE_LIMITS.imageHeight[1]) add(`image:${nameOf(c, 'image', i)}`, 'image height', h, PAGE_LIMITS.imageHeight[1], false);
  });
  const menu = arr(page.menuObject?.menuItems);
  if (menu.length > PAGE_LIMITS.menuItems) add('menu', 'items', menu.length, PAGE_LIMITS.menuItems, true);
  const longest = Math.max(0, ...menu.map(item => bytes(item.itemName)));
  if (longest > PAGE_LIMITS.menuNameBytes) add('menu', 'name bytes', longest, PAGE_LIMITS.menuNameBytes, true);
  return out;
}

// A copy of the page with every cuttable field cut to its limit (as other pages already clip), and the violations
// that were found in the original. Structure and geometry violations stay in the list; nothing can cut them.
export function fitPage<T extends PageLike>(page: T, upgrade = false): { page: T; violations: Violation[] } {
  const violations = checkPage(page, upgrade);
  if (!violations.some(v => v.cuttable)) return { page, violations };
  const copy = structuredClone(page) as T;
  const limit = upgrade ? PAGE_LIMITS.textBytesUpgrade : PAGE_LIMITS.textBytesCreate;
  for (const c of arr(copy.textObject)) {
    if (bytes(c.content) > limit) c.content = clipBytes(c.content as string, limit);
    if (typeof c.containerName === 'string') c.containerName = [...c.containerName].slice(0, PAGE_LIMITS.nameChars).join('');
  }
  for (const c of arr(copy.listObject)) {
    if (typeof c.containerName === 'string') c.containerName = [...c.containerName].slice(0, PAGE_LIMITS.nameChars).join('');
    const items = c.itemContainer as { itemName?: string[]; itemCount?: number } | undefined;
    if (items?.itemName) {
      items.itemName = items.itemName.slice(0, PAGE_LIMITS.listItems).map(t => clipBytes(t, PAGE_LIMITS.listItemBytes));
      items.itemCount = items.itemName.length;
    }
  }
  for (const c of arr(copy.imageObject)) {
    if (typeof c.containerName === 'string') c.containerName = [...c.containerName].slice(0, PAGE_LIMITS.nameChars).join('');
  }
  if (copy.menuObject?.menuItems) {
    copy.menuObject.menuItems = copy.menuObject.menuItems.slice(0, PAGE_LIMITS.menuItems)
      .map(item => typeof item.itemName === 'string' ? { ...item, itemName: clipBytes(item.itemName, PAGE_LIMITS.menuNameBytes) } : item);
  }
  return { page: copy, violations };
}

// One line, sizes only: never a container's text. Used for Diagnostics and sent to the bridge.
export function describePage(kind: string, page: PageLike, violations: Violation[] = checkPage(page)): string {
  const containers = [
    ...arr(page.textObject).map((c, i) => `text:${nameOf(c, 'text', i)}=${bytes(c.content)}B`),
    ...arr(page.listObject).map((c, i) => {
      const names = (c.itemContainer as { itemName?: string[] } | undefined)?.itemName ?? [];
      return `list:${nameOf(c, 'list', i)}=${names.length}items/max${Math.max(0, ...names.map(bytes))}B`;
    }),
    ...arr(page.imageObject).map((c, i) => `image:${nameOf(c, 'image', i)}=${num(c.width)}x${num(c.height)}`),
  ];
  const menu = arr(page.menuObject?.menuItems);
  if (menu.length) containers.push(`menu=${menu.length}items/max${Math.max(0, ...menu.map(item => bytes(item.itemName)))}B`);
  const over = violations.length ? violations.map(v => `${v.field} ${v.rule} ${v.size}>${v.limit}`).join('; ') : 'none over a documented limit';
  return `page rejected kind=${kind} ${containers.join(' ')} | ${over}`;
}
