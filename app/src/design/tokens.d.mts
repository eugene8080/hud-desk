// Types for app/src/design/tokens.mjs (the HUD Desk Design System colour tokens; docs/design-system.md).
export type Theme = 'dark' | 'light';
export type BaseToken =
  | 'ground' | 'surface' | 'surface2' | 'rule' | 'ruleStrong' | 'text' | 'muted' | 'accent' | 'accentInk'
  | 'positive' | 'positiveText' | 'negative' | 'negativeText' | 'neutral' | 'warn' | 'warnText'
  | 'series1' | 'series2' | 'series3' | 'series4' | 'series5' | 'series6';
export type PaletteId = 'current' | 'terminal-amber' | 'neon-rain' | 'phosphor-mint';
export interface Palette {
  readonly name: string;
  readonly legacy?: boolean;
  readonly dark: Readonly<Record<BaseToken, string>>;
  readonly light: Readonly<Record<BaseToken, string>>;
}
export type FixedToken =
  | 'g2Black' | 'g2Green' | 'g2GreenDim' | 'g2Mint' | 'chipLightBg' | 'chipLightInk' | 'chipLightLine'
  | 'blackout' | 'blackoutHint' | 'sceneGround' | 'sceneHigh' | 'sceneLow' | 'sceneInk'
  | 'recording' | 'recordingInk' | 'markInk' | 'shade' | 'light';
export const BASE_TOKENS: readonly BaseToken[];
export const PALETTES: Readonly<Record<PaletteId, Palette>>;
export const ACTIVE_PALETTE: PaletteId;
export const BAND_STRENGTH: Readonly<Record<Theme, number>>;
export function roleMap(theme: Theme): Record<string, string>;
export const LEGACY_ROLES: Readonly<Record<Theme, Readonly<Record<string, string>>>>;
export const FIXED: Readonly<Record<FixedToken, string>>;
export const CSS_VARS: Readonly<Record<BaseToken, readonly string[]>>;
export const FIXED_VARS: Readonly<Record<FixedToken, string>>;
export function hexToRgb(hex: string): [number, number, number];
export function rgba(hex: string, alpha: number): string;
export function palette(id?: PaletteId): Palette;
export function themeDeclarations(theme: Theme, id?: PaletteId): string[];
export const REGION_START: string;
export const REGION_END: string;
