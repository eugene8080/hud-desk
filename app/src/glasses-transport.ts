import type { CreateStartUpPageContainer, EvenAppBridge, ImageRawDataUpdate, ImageRawDataUpdateResult, RebuildPageContainer } from '@evenrealities/even_hub_sdk';
import type { MirrorImage, MirrorState } from './glasses-mirror';

type Sdk = Pick<EvenAppBridge, 'createStartUpPageContainer' | 'rebuildPageContainer' | 'shutDownPageContainer'
  | 'updateImageRawData' | 'getDeviceInfo'>;

export function createGlassesTransport(sdk: Sdk, mirror: MirrorState) {
  let tail: Promise<unknown> = Promise.resolve();
  const pending = new Map<MirrorImage, () => void>();

  function enqueue<T>(send: () => T | Promise<T>): Promise<T> {
    const result = tail.then(send);
    tail = result.catch(() => undefined);
    return result;
  }

  return {
    // A page change or device read shares the SDK with image transfers. Native text upgrades use their own path.
    createStartUpPageContainer: (page: CreateStartUpPageContainer) => enqueue(() => sdk.createStartUpPageContainer(page)),
    rebuildPageContainer: (page: RebuildPageContainer) => enqueue(() => sdk.rebuildPageContainer(page)),
    shutDownPageContainer: (mode: number) => enqueue(() => sdk.shutDownPageContainer(mode)),
    getDeviceInfo: () => enqueue(() => sdk.getDeviceInfo?.()),

    updateImageRawData(data: ImageRawDataUpdate, page = mirror.items): Promise<ImageRawDataUpdateResult | undefined> {
      // Each accepted rebuild replaces the mirror's page, even when it reuses every container ID and name.
      // Undefined means the write was skipped. Only an SDK success may update an acknowledged-pixel cache.
      const image = page.find((item): item is MirrorImage => item.kind === 'image'
        && item.id === data.containerID && item.name === data.containerName);
      if (page !== mirror.items || !image) return Promise.resolve(undefined);
      const pixels = data.imageData;
      // HUD Desk sends Gray8: one byte per pixel. The host converts these bytes to four-bit display levels.
      const length = Array.isArray(pixels) ? pixels.length : typeof pixels === 'object' ? pixels.byteLength : undefined;
      if (length !== image.w * image.h) {
        return Promise.reject(new Error(`Glasses image ${image.name}: ${length ?? 'invalid'} bytes for ${image.w}×${image.h}.`));
      }
      return new Promise((resolve, reject) => {
        const supersede = () => resolve(undefined);
        pending.get(image)?.();
        pending.set(image, supersede);
        void enqueue(() => {
          if (pending.get(image) !== supersede) return;
          pending.delete(image); // This write now owns the transport until the SDK settles.
          if (page === mirror.items) return sdk.updateImageRawData(data);
        }).then(resolve, reject);
      });
    },
  };
}
