// HUD styles (2026-12-11): the contract every HUD home style implements. Track 1 is Vector Ledger and Capital Maven;
// track 2 styles (Archival Index [id 'rain-archive'], Smoked Optics, Phosphor Strata, Veil Meridian, Prism Chassis)
// are procedural renderers in app/src/hud-home/styles/<id>.ts.
//
// What the app does for every style (app/src/hud-home/hud-home.ts, hud-render.ts):
// - keeps the style's default layout (`design`, the editor's design-v2 shape), applies this phone's overrides per style
//   (Settings > HUD home: each slot's field and params; position and look never change), maps market slots to Demo
//   securities in Demo mode, and dims slots whose data is missing (lower `brightness`);
// - reads the data the slots need (hud-feed.ts) and resolves it into `frame.data` (hud-data.ts hudData);
// - calls `draw(ctx, frame)` on a black 576x288 canvas, then `post(rgba)` if the style has one (glow, bloom, fog: work
//   on the finished pixels), then snaps normal Day images to the G2's 16 levels. Night and deep dimming draw
//   directly into a geometry mask using outline-only panels and solid glyphs. The app assigns panel ink and
//   sends the four tiles that changed.
//
// What a style must do:
// - draw ONLY from `frame` (no clock, network, DOM or storage reads; the same frame draws the same picture);
// - draw every slot of `frame.design.slots` with `show` true, each showing `frame.resolve(slot)` (the field's value,
//   text, label: the standard catalogue's formatting) at the slot's `brightness` level; the rail slot (kind 'modules')
//   shows `frame.rail`;
// - keep its slots' `kind` to the catalogue kinds ('dial' | 'readout' | 'bar' | 'list' | 'arc' | 'modules'): the phone
//   offers each slot the fields its kind can draw (hud-catalog.ts fieldsForKind). A style may add its own keys to a
//   slot (role, row, align, size...) and draw a kind its own way (a 'bar' as a dot matrix, a 'readout' as a text cell);
// - colour with `frame.ink(level)` (level 0-15; level 0 is clear glass), and draw text with the bundled fonts:
//   pixel fonts through `frame.hud` (drawHud / textW / fitText) or the outline fonts `HUDF-robotomono` (Roboto Mono,
//   100-700) and `HUDF-blexmono` (IBM Plex Mono subset 'Blex Mono', 400) with ctx.fillText, measured with
//   `frame.measure()` (the same advance tables in Node and the WebView);
// - drop text it cannot draw rather than draw a box (frame.data text is already filtered: CJK kept, emoji dropped);
// - keep the centre clear: nothing inside `frame.design.global.keepClear` (centred), and nothing past the screen edge;
// - return a report (slot boxes, text boxes, warnings) so tests can check edges, overlap and the clear centre.
import type { HudContext, HudData, HudDesign, HudRenderer, HudReport, HudSlot } from '../hud-pure.mjs';
import type { HudBandOrder, HudJarvisLook, HudNightMode, HudTextSize, TextPerspective } from '../hud-catalog';

export type { HudBandOrder, HudJarvisLook, HudNightMode, HudTextSize, TextPerspective };
export type HudStyleId = string;

// A slot's field resolved through the standard catalogue (the renderer's resolveField).
export type ResolvedSlot = {
  id: string; type: string; short: string; value: number | null; text: string; full: string; label: string;
  min: number; max: number; warn: boolean; cond: string | null;
};

export type HudRail = {
  modules: string[];   // short codes in the bar's order: CODE MAIL CHAT READ AI MKTS
  module: number;      // the module open last (an index into modules)
  ball: number;        // where the selection ball is (a swipe moves it; a click opens that module)
};

// An outline-font spec for measure(): cap = capital height in px, wt = weight.
export type HudFontSpec = { id: 'robotomono' | 'blexmono'; cap: number; wt?: number };

export type HudStyleFrame = {
  motion?: import('../../imu').MotionOffset;
  design: HudDesign;                       // the slots as drawn now (overrides, Demo mapping, dimming applied)
  data: HudData;                           // hudData(): the editor's sample-data shape, live
  resolve(slot: HudSlot): ResolvedSlot;    // a slot's field through the catalogue
  rail: HudRail;
  now: number;                             // ms; the phone's clock is in data.time / data.date
  demo: boolean;
  bridge: boolean;                         // the PC answers (bridge-only slots are already dimmed when it does not)
  perspective?: TextPerspective;           // per-style text perspective ('off' | 'subtle' | 'full', default 'full')
  bandOrder?: HudBandOrder;                // two-band HUD placement ('fast-top' | 'slow-top', default 'fast-top')
  jarvisLook?: HudJarvisLook;              // two-band HUD Jarvis presence ('iris' | 'gyro' | 'wave', default 'iris')
  textSize?: HudTextSize;                  // phone-wide HUD small-text size ('normal' | 'large' | 'larger', default 'normal')
  textScale?: number;                      // scale factor for small text (1 | 1.15 | 1.3, default 1)
  night?: boolean;                         // true when Night mode is active (L0 panel interiors, thin outlines, no glow/haze)
  hud: HudRenderer;                        // the editor's renderer: field catalogue, pixel fonts, drawHud
  ink(level: number): string;              // the CSS colour of a G2 level 0-15
  measure(text: string, font: HudFontSpec): number;   // width in px of an outline-font text
  fit(text: string, font: HudFontSpec, maxW: number): { s: string; clipped: boolean };  // shortened with '…' to maxW
  css(font: HudFontSpec): string;          // the ctx.font string for that spec
};

export type HudStyle = {
  id: HudStyleId;          // 'vector-ledger', 'rain-archive', ...
  name: string;            // a proper name, never translated: 'Vector Ledger'
  track: 1 | 2;
  design: HudDesign;       // the default layout: global (ink, keepClear, safe) and slots (design-v2 slot shape)
  // The design's default label for 'Reset to ...' (Vector Ledger: 'v1.2'; a track-2 style: its name).
  resetLabel: string;
  // True when the style offers 'Text perspective: Off / Subtle / Full' in Settings > HUD home.
  perspective?: boolean;
  // True when the style mounts two dedicated Slow + Fast image containers (Smoked Twin).
  twoBand?: boolean;
  draw(ctx: HudContext, frame: HudStyleFrame): HudReport;
  // Optional pass on the finished RGBA pixels before the 16-level snap (glow, bloom pillows, fog).
  post?(rgba: Uint8ClampedArray, width: number, height: number, frame: HudStyleFrame): void;
};
