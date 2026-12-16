import type { ImuHudStreamFactory } from '../../imu';
import type { Lang } from '../../i18n';
import type { PhoneExtra } from '../../phone-extras';
import type { HudContext, HudDesign, HudField, HudRenderer } from '../hud-pure.mjs';
import type { HudOverrides } from '../hud-catalog';
import type { HudCanvas } from '../hud-render';
import type { HudJarvisOptions, HudJarvisPower, HudJarvisState } from './jarvis-panel';
import type { TextWarpSpec } from './text-warp';
import type { HudBandOrder, HudJarvisLook, HudStyle, HudTextSize, TextPerspective } from './types';

type Rect = { x: number; y: number; w: number; h: number };
export type HudImageTile = {
  containerID: number; containerName: string;
  xPosition: number; yPosition: number; width: number; height: number;
};
type ImageBand = HudImageTile;

export type BandJarvisFrame = {
  look: HudJarvisLook;
  mode: 'off' | 'listening' | 'wake' | 'live' | 'thinking' | 'final' | 'followup';
  text?: string;
  right?: string;
  dim?: boolean;
  progress?: number;
  phase?: number;
  irisFrame?: number;
  idleAnimated?: boolean;
  standbyLabel?: string;
  // Short standby label where the full one does not fit (wakeStandbyShort, 'Jarvis standby').
  standbyShort?: string;
  power?: HudJarvisPower;
};

export type HudBandRenderer = {
  frameMs: number;
  openSteps: readonly number[];
  closeSteps: readonly number[];
  railSteps: readonly number[];
  layout(order: HudBandOrder): { order: HudBandOrder; fast: ImageBand; slow: ImageBand; jarvisRect: Rect };
  extract(tiles: readonly (readonly number[])[], order: HudBandOrder): { slow: number[]; fast: number[] };
  interpolateOrb(from: number, to: number, count: number, progress: number, x: number, width: number):
    { x: number; trail: [number, number][] };
  renderFast(canvas: HudCanvas, opts: {
    hud: HudRenderer; order: HudBandOrder; modules: string[]; active: number; ball: number;
    orbX?: number; orbTrail?: [number, number][]; numbered?: boolean; jarvis: BandJarvisFrame;
    night: boolean; crisp?: boolean; textSize: HudTextSize; userLevel: number; inkHex: string;
  }): number[];
};

export type MsgJarvisLayout = {
  x0: number; w: number; r1Cy: number; r1RuleY: number; r2Cy: number; cap: number; irisCy?: number;
  dayFill?: number | ((x: number, y: number) => number);
  markX?: number;
  textWarp?: (y: number) => TextWarpSpec | undefined;
  replaceAt?: (x: number, y: number) => boolean;
  rect: Rect;
};
export type JarvisPalette = { label: number; body: number; rule: number; mark: number };

export type PrivateHudStyle = {
  id: string;
  factory(hud: HudRenderer): HudStyle;
  fields?: readonly HudField[];
  settings?: readonly {
    label: string;
    options: readonly { value: string; label: string }[];
    read(overrides: HudOverrides): string;
    write(overrides: HudOverrides, value: string): HudOverrides;
  }[];
  bands?: HudBandRenderer;
  tiles?: readonly HudImageTile[];
  motion?: { createStream: ImuHudStreamFactory; controlsHtml: string };
  strings?: Partial<Record<Lang, Readonly<Record<string, string>>>>;
  jarvis?: {
    layout?(size: HudTextSize, idle: boolean, perspective: TextPerspective): MsgJarvisLayout;
    palette?(night: boolean, design?: HudDesign): JarvisPalette;
    draw?(ctx: HudContext, state: HudJarvisState, opts: HudJarvisOptions, ink: (level: number) => string): void;
    rect?: Rect;
    replaceAt?: (x: number, y: number) => boolean;
    hideWhenIdle?: boolean;
    frameMs?: number;
    idleFrameMs?: number;
    closeSteps?: readonly number[];
  };
};

// Only entry modules are loaded. Helpers can use any filename that does not end in .style.ts or .extra.ts.
const modules = import.meta.glob<PrivateHudStyle>('./private/*.style.ts', { eager: true, import: 'default' });
export const privateHudStyles = Object.values(modules);
export const privateHudStyle = (id: string) => privateHudStyles.find(style => style.id === id);

// Phone extras (app/src/phone-extras.ts): private phone-side features, one top-level *.extra.ts entry each.
const extraModules = import.meta.glob<PhoneExtra>('./private/*.extra.ts', { eager: true, import: 'default' });
export const privatePhoneExtras: readonly PhoneExtra[] = Object.values(extraModules);

export function privateHudText(lang: Lang, key: string, ...args: (string | number)[]): string {
  for (const { strings } of privateHudStyles) {
    const value = strings?.[lang]?.[key] ?? strings?.en?.[key];
    if (value !== undefined) return value.replace(/\{(\d)\}/g, (_, i) => String(args[Number(i)] ?? ''));
  }
  return '';
}


export function mountPrivateHudMotionControls(doc: Document) {
  const html = privateHudStyles.find(style => style.motion)?.motion?.controlsHtml;
  const probe = doc.getElementById('imu-test');
  const slot = doc.getElementById('hud-motion-slot');
  if (!html || !probe || !slot) return;
  slot.append(probe);
  probe.insertAdjacentHTML('afterbegin', html);
  // Keep the existing calibration button next to the style's toggle.
  const row = probe.querySelector('#hud-motion-row');
  const button = probe.querySelector('#imu-run');
  if (row && button) row.append(button);
}
