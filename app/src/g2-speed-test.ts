import {
  ImageContainerProperty, ImageRawDataUpdate, ImageRawDataUpdateResult, RebuildPageContainer,
  TextContainerProperty, TextContainerUpgrade, type EvenAppBridge,
} from '@evenrealities/even_hub_sdk';
import { inkByte, SCREEN, Surface } from './fine-text';

type TestBridge = Pick<EvenAppBridge, 'rebuildPageContainer' | 'textContainerUpgrade'>
  & Pick<ReturnType<typeof import('./glasses-transport').createGlassesTransport>, 'updateImageRawData'>;
type ImageSize = readonly [number, number];
type Position = 'center' | 'corner';
type SpeedCase = { kind: 'image'; size: ImageSize; position: Position } | { kind: 'text' | 'overlay' };
type Timing = { frames: number; elapsedMs: number; fps: number; meanUpdateMs: number | null; error?: string };
type Result = { test: SpeedCase; timing: Timing };
const errorText = (error: unknown) => error instanceof Error ? error.message : String(error);

const sizes: readonly ImageSize[] = [[64, 64], [128, 64], [192, 96], [288, 144]];
export const G2_SPEED_CASES: readonly SpeedCase[] = [
  ...sizes.flatMap(size => (['center', 'corner'] as const).map(position => ({ kind: 'image' as const, size, position }))),
  { kind: 'text' }, { kind: 'overlay' },
];

// Count accepted writes over actual elapsed time, including the last in-flight acknowledgement.
// Mean SDK time excludes gaps between writes. Prep and report writes run outside this timer.
export async function measureG2Updates(send: (frame: number) => Promise<void>, signal: AbortSignal,
  durationMs = 5000, now: () => number = () => performance.now()): Promise<Timing> {
  const start = now();
  let frames = 0;
  let total = 0;
  let error: string | undefined;
  while (!signal.aborted && now() - start < durationMs) {
    const sent = now();
    try {
      await send(frames);
    } catch (reason) {
      error = errorText(reason);
      break;
    }
    total += now() - sent;
    frames++;
  }
  const elapsedMs = now() - start;
  return { frames, elapsedMs, fps: elapsedMs > 0 ? frames * 1000 / elapsedMs : 0, meanUpdateMs: frames ? total / frames : null, error };
}

const width = 576;
const height = 288;
const imageSlot = { containerID: 2, containerName: 'speed-image', zOrderIndex: 1 };
const titleSlot = { containerID: 3, containerName: 'speed-title', xPosition: 8, yPosition: 4, width: 560, height: 32, zOrderIndex: 2 };
const textSlot = { containerID: 4, containerName: 'speed-text', xPosition: 235, yPosition: 130, width: 108, height: 32, zOrderIndex: 3 };
const footerSlot = { containerID: 5, containerName: 'speed-footer', xPosition: 8, yPosition: 252, width: 560, height: 32, zOrderIndex: 4 };
const captureSlot = { containerID: 1, containerName: 'speed-input', xPosition: 0, yPosition: 0, width, height, zOrderIndex: 0 };

// Four copies of the same bitmap. The native labels are bright enough to identify a column
// even if that column's image level is completely invisible on the panel.
export function g2LevelProbe() {
  const w = 124, h = 80;
  const pattern = new Surface('terminus');
  pattern.text('Jarvis 8:42', 8, 2, 18);
  pattern.text('Market 2.5%', 8, 15, 18);
  pattern.rect(8, 34, 108, 1);
  pattern.rect(8, 46, 108, 2);
  for (let x = 0; x < 48; x++) {
    const y = 58 + Math.round(x / 3);
    pattern.set(8 + x, y);
    pattern.rect(68 + x, y, 1, 2);
  }
  return [1, 2, 3, 4].map((level, i) => {
    const xPosition = 16 + i * 140;
    const image = { containerID: [2, 6, 7, 8][i], containerName: `probe-${level}`, width: w, height: h,
      xPosition, yPosition: 64, zOrderIndex: 1 + i };
    const label = { containerID: 9 + i, containerName: `probe-label-${level}`, width: 94, height: 28,
      xPosition: xPosition + 45, yPosition: 36, zOrderIndex: 6 + i };
    const data = Array.from({ length: w * h }, (_, at) =>
      pattern.pixels[Math.floor(at / w) * SCREEN.width + at % w] ? inkByte(level) : 0);
    return { image, label, data, level };
  });
}

export function speedImagePlacement([w, h]: ImageSize, position: Position) {
  return { ...imageSlot, width: w, height: h, xPosition: position === 'center' ? (width - w) / 2 : 8,
    yPosition: position === 'center' ? (height - h) / 2 : 42 };
}

// The same sparse artwork is used at all sizes and both positions, so the trial changes
// the image bounds and black padding while holding the wireframe pixel size fixed.
const vertices = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const frameCount = 48;
const textFrames = ['|', 'J /', 'JA -', 'JAR \\', 'JARV |', 'JARVI /', 'JARVIS -', 'JARVIS \\'];
export function speedWireframe([w, h]: ImageSize, frame: number): number[] {
  const pixels = Array<number>(w * h).fill(0);
  const x = w / 2, y = h / 2;
  // Dotted orbit plus a bright satellite makes motion visible even on sparse frames.
  const angle = frame * Math.PI * 2 / frameCount;
  const orbit = (step: number) => {
    const a = step * Math.PI * 2 / frameCount;
    return [Math.round(x + 26 * Math.cos(a)), Math.round(y + 21 * Math.sin(a))];
  };
  for (let i = 0; i < frameCount; i += 2) {
    const [px, py] = orbit(i);
    pixels[py * w + px] = 102;
  }
  const c = Math.cos(angle), s = Math.sin(angle);
  const points = vertices.map(([vx, vy, vz]) => {
    const rx = vx * c + vz * s, rz = vz * c - vx * s;
    return [x + rx * 20, y + (vy * 0.83 - rz * 0.55) * 20];
  });
  for (let a = 0; a < points.length; a++) {
    for (let b = a + 1; b < points.length; b++) {
      if (Math.floor(a / 2) === Math.floor(b / 2)) continue;
      const [ax, ay] = points[a], [bx, by] = points[b];
      const steps = Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay)));
      for (let i = 0; i <= steps; i++) {
        const t = steps ? i / steps : 0;
        const px = Math.round(ax + t * (bx - ax)), py = Math.round(ay + t * (by - ay));
        pixels[py * w + px] = 204;
      }
    }
  }
  const [sx, sy] = orbit(frame);
  pixels[sy * w + sx] = pixels[sy * w + sx + 1] = pixels[(sy + 1) * w + sx] = pixels[(sy + 1) * w + sx + 1] = 255;
  return pixels;
}

function speedLabel(test: SpeedCase) {
  if (test.kind === 'image') return `${test.size.join('x')} ${test.position}`;
  return test.kind === 'overlay' ? 'Text over static image' : 'Native text';
}

export function formatG2SpeedResults(results: readonly Result[]): string {
  return results.map(({ test, timing }) => {
    const time = timing.meanUpdateMs === null ? '—' : timing.meanUpdateMs.toFixed(1);
    const summary = `${timing.fps.toFixed(1)} fps, ${time} ms/update, ${timing.frames} accepted in ${(timing.elapsedMs / 1000).toFixed(2)} s`;
    return `${speedLabel(test)}  ${summary}${timing.error ? ` (${timing.error})` : ''}`;
  }).join('\n');
}

function compactResult(result?: Result) {
  const timing = result?.timing;
  return !timing ? '—' : timing.error ? 'Error' : `${timing.fps.toFixed(1)}/${Math.round(timing.meanUpdateMs ?? 0)}`;
}

type Slot = Omit<Partial<TextContainerProperty>, 'toJson'>;
const text = (slot: Slot, content: string, isEventCapture = 0) =>
  new TextContainerProperty({ ...slot, content, isEventCapture, paddingLength: 0, textColor: 4 });

export async function runG2SpeedTest(bridge: TestBridge, signal: AbortSignal,
  update: (status: string, results: string) => void) {
  const results: Result[] = [];
  let cachedSize: ImageSize | undefined;
  let images: number[][] = [];
  async function writeImage(slot: { containerID: number; containerName: string }, imageData: number[]) {
    signal.throwIfAborted();
    const result = await bridge.updateImageRawData(new ImageRawDataUpdate({
      containerID: slot.containerID, containerName: slot.containerName, imageData,
    }));
    if (result === undefined) throw new Error('Image update skipped after the page changed');
    if (result !== ImageRawDataUpdateResult.success) throw new Error(`Image update rejected (${result})`);
  }
  for (const [index, test] of G2_SPEED_CASES.entries()) {
    if (signal.aborted) return;
    const title = `${index + 1}/${G2_SPEED_CASES.length}  ${speedLabel(test)}`;
    update(title, formatG2SpeedResults(results));
    const image = test.kind === 'image' ? speedImagePlacement(test.size, test.position)
      : test.kind === 'overlay' ? speedImagePlacement([192, 96], 'center') : undefined;
    if (test.kind === 'image' && test.size !== cachedSize) {
      cachedSize = test.size;
      images = Array.from({ length: frameCount }, (_, frame) => speedWireframe(test.size, frame));
    }
    let timing: Timing;
    try {
      const textObject = [text(captureSlot, ' ', 1), text(titleSlot, title), text(footerSlot, 'Double tap to exit')];
      if (test.kind !== 'image') textObject.push(text(textSlot, ' '));
      if (!await bridge.rebuildPageContainer(new RebuildPageContainer({
        containerTotalNum: textObject.length + Number(!!image), textObject,
        ...(image && { imageObject: [new ImageContainerProperty(image)] }),
      }))) throw new Error('Page setup rejected');
      if (signal.aborted) return;
      if (image) await writeImage(image, test.kind === 'image' ? images[frameCount - 1] : speedWireframe([192, 96], 8));
      timing = await measureG2Updates(async frame => {
        if (test.kind === 'image') {
          await writeImage(imageSlot, images[frame % frameCount]);
        } else {
          const accepted = await bridge.textContainerUpgrade(new TextContainerUpgrade({
            containerID: textSlot.containerID, containerName: textSlot.containerName,
            content: textFrames[frame % textFrames.length], textColor: 4,
          }));
          if (!accepted) throw new Error('Text update rejected');
        }
      }, signal);
    } catch (error) {
      // A failed layout or seed write has no timed sample and leaves the other cases available.
      timing = { frames: 0, elapsedMs: 0, fps: 0, meanUpdateMs: null, error: errorText(error) };
    }
    if (signal.aborted) return;
    results.push({ test, timing });
    update(title, formatG2SpeedResults(results));
  }
  const lines = sizes.map(([w, h], index) => `${w}x${h} ${compactResult(results[index * 2])} ${compactResult(results[index * 2 + 1])}`);
  const summary = [`${lines[0]}     ${lines[1]}`, `${lines[2]}     ${lines[3]}`,
    `Text ${compactResult(results[8])}     Overlay ${compactResult(results[9])}`].join('\n');
  const probe = g2LevelProbe();
  const report = [text(captureSlot, ' ', 1), text({ ...titleSlot, zOrderIndex: 5 }, 'Panel levels   Text and 1 px / 2 px lines'),
    ...probe.map(({ label, level }) => text(label, `L${level}`)),
    text({ ...textSlot, xPosition: 8, yPosition: 153, width: 560, height: 90, zOrderIndex: 10 }, summary),
    text({ ...footerSlot, zOrderIndex: 11 }, 'Center / corner FPS/ms    Double tap to exit')];
  const output = formatG2SpeedResults(results);
  update('Showing the panel level check…', output);
  try {
    const shown = await bridge.rebuildPageContainer(new RebuildPageContainer({
      containerTotalNum: report.length + probe.length, textObject: report,
      imageObject: probe.map(({ image }) => new ImageContainerProperty(image)),
    }));
    if (!shown) throw new Error('Page setup rejected');
    for (const { image, data } of probe) await writeImage(image, data);
    if (!signal.aborted) update('Complete. Compare L1–L4 on the glasses and note the first level with solid text and lines. Double tap to exit.', output);
  } catch (reason) {
    if (!signal.aborted) update(`Complete. Panel level check unavailable (${errorText(reason)}). Double tap to exit.`, output);
  }
}
