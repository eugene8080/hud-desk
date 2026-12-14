// Types for hud-pure.mjs: the HUD home editor's renderer (docs/hud-home/hud-home-editor.html, block HUD-PURE),
// lifted unchanged by scripts/build-hud-home-app.mjs. Only what the app uses is typed; the rest stays loose.

// A pixel font in the editor's table format: glyphs as 'hex:adv,w,h,xoff,yoff,rows;...' (BDF offsets from the pen
// on the baseline; rows 2 hex digits per started 8 px, high bit = leftmost).
export type HudPixelFont = { id: string; name: string; mono: boolean; height: number; ascent: number; glyphs: string };
// An outline font: metrics and advances in font units; the family the canvas draws it with.
export type HudVectorFont = { id: string; name: string; family: string; upm: number; cap: number; asc: number; desc: number;
  axes: Record<string, number[]>; adv: Record<string, number> };

export type HudGlobal = { ink: string; render: 'smooth' | 'pixel'; line: number; font: string; fontSize: number; weight: number;
  labelFont: string; labelSize: number; labelWeight: number; glow: boolean; glowSize: number; safe: number;
  keepClear: { w: number; h: number } };
export type HudSlot = { id: string; kind: string; field: string; params: Record<string, string>; x: number; y: number;
  scale: number; line: number; font: string; labelFont: string; weight: number; mirror: string; brightness: number;
  style: string; show: boolean; [extra: string]: unknown };
export type HudDesign = { version: number; name: string; canvas: { w: number; h: number }; global: HudGlobal; slots: HudSlot[] };

export type HudTextBox = { slot: string; text: string; x0: number; y0: number; x1: number; y1: number; clipped: boolean };
export type HudReport = { slots: { id: string; kind: string; box: [number, number, number, number] }[]; texts: HudTextBox[]; warnings: string[] };

// What a field's get(data, params) returns: a number, null (no data), or a special case.
export type HudFieldValue = number | string | null | { value: number | null; text?: string; short?: string };
export type HudField = { id: string; group: string; label: string; short: string | ((p: Record<string, string>) => string); type: string;
  get?: (data: HudData, params: Record<string, string>) => HudFieldValue };

// The data object drawHud reads (the editor's sample data shape); every key optional.
export type HudData = Record<string, unknown>;

// The 2D context calls the renderer makes (a real canvas context satisfies it).
export type HudContext = {
  fillStyle: unknown; strokeStyle: unknown; lineWidth: number; font: string; textBaseline: string; textAlign: string;
  fontKerning?: string; lineCap?: string; lineJoin?: string;
  save(): void; restore(): void; fillRect(x: number, y: number, w: number, h: number): void;
  fillText(text: string, x: number, y: number): void; beginPath(): void; moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void; arc(x: number, y: number, r: number, a0: number, a1: number): void;
  closePath(): void; stroke(): void; fill(): void;
};

export type HudRenderer = {
  W: number; H: number; VERSION: number;
  drawHud(ctx: HudContext, data: HudData, design: HudDesign, opts?: { mode?: 'smooth' | 'pixel' }): HudReport;
  applyGlow(px: Uint8ClampedArray, w: number, h: number, design: HudDesign): void;
  validateDesign(o: unknown, notes?: string[]): HudDesign;
  resolveField(id: string, params: Record<string, string>, data: HudData): { id: string; type: string; short: string; value: number | null; text: string; full: string };
  inkAt(design: HudDesign, level: number): string;
  textW(text: string, font: unknown): number;
  fitText(text: string, font: unknown, maxW: number): { s: string; clipped: boolean };
  fitWeatherSummary(text: string, maxW: number, measure: (text: string) => number, ellipsis?: string): { s: string; clipped: boolean; scale: number } | null;
  FIELD: Record<string, HudField>;
  FIELDS: HudField[];
  KINDS: Record<string, unknown>;
  FONTS: Record<string, HudPixelFont>;
  VFONTS: Record<string, HudVectorFont>;
  isVector(id: string): boolean;
};

export function createHud(fonts: HudPixelFont[], vectorFonts: HudVectorFont[]): HudRenderer;
