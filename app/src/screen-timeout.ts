import {
  ImageRawDataUpdate, ImageRawDataUpdateResult, RebuildPageContainer, TextContainerProperty,
  TextContainerUpgrade, validateEvenHubPageContainer, type CreateStartUpPageContainer, type EvenAppBridge,
} from '@evenrealities/even_hub_sdk';
import { applyImage, applyPage, applyText, mirrorBridge, SCREEN_H, SCREEN_W, type MirrorState } from './glasses-mirror';
import type { PairingStore } from './demo-mode';

export const SCREEN_TIMEOUT_KEY = 'glasses-screen-timeout';
export const SCREEN_TIMEOUT_MS = { '30s': 30_000, '1m': 60_000, '10m': 600_000, '30m': 1_800_000, '1h': 3_600_000, never: 0 } as const;
type TimeoutChoice = keyof typeof SCREEN_TIMEOUT_MS;
const parseTimeout = (value: string): TimeoutChoice =>
  Object.hasOwn(SCREEN_TIMEOUT_MS, value) ? value as TimeoutChoice : 'never';

export function createScreenTimeout(mirror: MirrorState, changed: () => void, report: (error: unknown) => void) {
  let choice: TimeoutChoice = 'never';
  let timer: ReturnType<typeof setTimeout> | undefined;
  let page: CreateStartUpPageContainer | RebuildPageContainer | undefined;
  let sdk: EvenAppBridge;
  let asleep = false;
  let restoring: Promise<void> | undefined;
  let revision = 0;
  let writes: Promise<unknown> = Promise.resolve();
  let preferenceWrites = Promise.resolve();

  // A single black, borderless input region keeps the app and microphone route mounted.
  const blank = new RebuildPageContainer({ containerTotalNum: 1, textObject: [
    new TextContainerProperty({ containerID: 1, containerName: 'sleep-input', width: SCREEN_W, height: SCREEN_H,
      xPosition: 0, yPosition: 0, content: ' ', textColor: 0, isEventCapture: 1 }),
  ] });

  function enqueue<T>(send: () => Promise<T>, ordered = true): Promise<T> {
    const result = ordered ? writes.then(send) : send();
    writes = ordered ? result.catch(() => {}) : Promise.allSettled([writes, result]).then(() => {});
    return result;
  }

  function arm() {
    clearTimeout(timer);
    const delay = SCREEN_TIMEOUT_MS[choice];
    if (!delay || !page || asleep || restoring) return;
    timer = setTimeout(() => {
      const at = revision;
      asleep = true;
      void enqueue(async () => {
        if (at === revision && !await sdk.rebuildPageContainer(blank)) throw new Error('Glasses rejected the blank page.');
      }).catch(error => {
        report(error);
        if (at === revision) void activity();
      });
    }, delay);
  }

  // Reuse the accepted page definition for geometry, event capture and custom menus.
  // Apply the latest text and pixels from the logical page, including updates during sleep.
  async function restore() {
    const saved = page;
    if (!saved) return;
    const at = revision;
    const items = mirror.items;
    const rebuilt = RebuildPageContainer.fromJson(saved.toJson());
    const later: TextContainerUpgrade[] = [];
    for (const text of rebuilt.textObject ?? []) {
      const item = items.find(item => item.id === text.containerID && item.name === text.containerName);
      if (item?.kind !== 'text' || (item.content === (text.content ?? '') && item.level === (text.textColor ?? 4))) continue;
      // Rebuilds allow 1,000 bytes per text box. Use an upgrade for larger reader bodies.
      if (new TextEncoder().encode(item.content).length <= 1000) {
        text.content = item.content;
        text.textColor = item.level;
      } else {
        later.push(new TextContainerUpgrade({ containerID: item.id, containerName: item.name, content: item.content, textColor: item.level }));
      }
    }
    if (!await sdk.rebuildPageContainer(rebuilt)) throw new Error('Glasses rejected the restored page.');
    for (const update of later) {
      if (at !== revision) return;
      if (!await sdk.textContainerUpgrade(update)) throw new Error('Glasses rejected restored text.');
    }
    for (const item of items) {
      if (at !== revision) return;
      if (item.kind !== 'image' || !item.data) continue;
      const result = await sdk.updateImageRawData(new ImageRawDataUpdate({ containerID: item.id, containerName: item.name,
        imageData: Array.from(item.data) }));
      if (result !== ImageRawDataUpdateResult.success) throw new Error('Glasses rejected a restored image.');
    }
  }

  function activity(): Promise<void> | undefined {
    if (restoring) return restoring;
    if (!asleep) { arm(); return; }
    const at = revision;
    asleep = false;
    restoring = enqueue(restore).catch(error => {
      report(error);
      if (at === revision) asleep = true;
    }).finally(() => {
      if (at !== revision) return;
      restoring = undefined;
      arm();
    });
    return restoring;
  }

  function render<T>(live: () => Promise<T>, offscreen: () => T): Promise<T> {
    const virtual = asleep;
    return enqueue(async () => virtual || asleep ? offscreen() : live(), choice !== 'never' || virtual || !!restoring);
  }

  function attach(raw: EvenAppBridge): EvenAppBridge {
    sdk = raw;
    const visible = mirrorBridge(raw, mirror, changed);
    const renderers: Pick<EvenAppBridge, 'createStartUpPageContainer' | 'rebuildPageContainer' | 'textContainerUpgrade' | 'updateImageRawData'> = {
      async createStartUpPageContainer(next) {
        const result = await visible.createStartUpPageContainer(next);
        if (result === 0) { page = next; arm(); }
        return result;
      },
      rebuildPageContainer: next => render(async () => {
        const accepted = await visible.rebuildPageContainer(next);
        if (accepted) { const first = !page; page = next; if (first) arm(); }
        return accepted;
      }, () => {
        if (!validateEvenHubPageContainer(next.toJson()).valid) return false;
        page = next;
        applyPage(mirror, next);
        changed();
        return true;
      }),
      textContainerUpgrade: update => render(() => visible.textContainerUpgrade(update), () => {
        applyText(mirror, update);
        changed();
        return true;
      }),
      updateImageRawData: update => render(() => visible.updateImageRawData(update), () => {
        applyImage(mirror, update);
        changed();
        return ImageRawDataUpdateResult.success;
      }),
    };
    return new Proxy(visible, {
      get(target, key) {
        return Object.hasOwn(renderers, key) ? renderers[key as keyof typeof renderers] : Reflect.get(target, key);
      },
    });
  }

  function use(value: string) {
    choice = parseTimeout(value);
    if (choice === 'never') void activity();
    else arm();
  }

  return {
    attach, activity,
    enabled: () => choice !== 'never',
    // The wake input is consumed, including input arriving before restoration finishes.
    consumeInput: () => !!activity(),
    stop() {
      revision++;
      clearTimeout(timer);
      page = restoring = undefined;
      asleep = false;
    },
    async load(prefs: PairingStore, select: HTMLSelectElement | null) {
      await preferenceWrites;
      use(await prefs.get(SCREEN_TIMEOUT_KEY));
      if (select) select.value = choice;
    },
    async save(prefs: PairingStore, value: string) {
      const next = parseTimeout(value);
      const saved = preferenceWrites.then(async () => {
        if (await prefs.set(SCREEN_TIMEOUT_KEY, next) === false) throw new Error('Glasses screen timeout could not be saved.');
      });
      preferenceWrites = saved.catch(() => {});
      await saved;
    },
    use,
  };
}
