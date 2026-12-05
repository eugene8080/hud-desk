import type { ReaderStructure } from './api';
import { choiceNumber } from './text';

export function goToOffset(value: string, length: number, pages: readonly number[]): number | null {
  const normalized = value.normalize('NFKC').trim().toLowerCase()
    .replace(/^(?:page|number)\s+/, '').replace(/(?:[.!。]|\s*(?:%|percent))$/, '');
  const digits = /^\d+$/.test(normalized) ? normalized : choiceNumber(normalized) ?? (normalized === 'zero' ? '0' : '');
  if (!digits) return null;
  const number = Number(digits);
  if (pages.length) return Number.isSafeInteger(number) && number >= 1 && number <= pages.length ? pages[number - 1] : null;
  return Number.isSafeInteger(number) && number >= 0 && number <= 100 ? Math.round(number * length / 100) : null;
}

export function currentSection(contents: ReaderStructure['contents'], position: number): number {
  let index = -1;
  for (let i = 0; i < contents.length; i++) {
    if (contents[i].offset <= position && (index < 0 || contents[i].offset >= contents[index].offset)) index = i;
  }
  return index;
}

export function sourcePage(pages: readonly number[], position: number): number {
  let low = 0, high = pages.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (pages[mid] <= position) low = mid + 1;
    else high = mid;
  }
  return Math.max(1, low);
}

// Store raw offsets so the return place survives a font change. One return is consumed on use.
export class ReaderNavigation {
  back: number | undefined;
  jump(from: number, target: number) {
    if (from !== target) this.back = from;
    return target;
  }
  returnTo(): number | undefined {
    const target = this.back;
    this.back = undefined;
    return target;
  }
}
