// Types for app/src/design/tokens.mjs (the HUD Desk Design System colour tokens; docs/design-system.md).
export type Theme = 'dark' | 'light';
export type BaseToken =
  | 'ground' | 'surface' | 'surface2' | 'rule' | 'ruleStrong' | 'text' | 'muted' | 'accent' | 'accentInk'
  | 'positive' | 'positiveText' | 'negative' | 'negativeText' | 'neutral' | 'warn' | 'warnText'
  | 'series1' | 'series2' | 'series3' | 'series4' | 'series5' | 'series6';
/** The app's colour themes (Settings > Appearance > Colour theme). */
export type AppThemeId = 'hud-desk-classic' | 'bloomberg-terminal' | 'bloomberg-launchpad' | 'tokyo-night' | 'nord' | 'night-owl' | 'blade-runner-tyrell' | 'cyberpunk-netrunner' | 'vscode-dark-modern';
export type PaletteId = 'current' | 'terminal-amber' | 'neon-rain' | 'phosphor-mint' | AppThemeId;
export interface Palette {
  readonly name: string;
  readonly legacy?: boolean;
  readonly app?: boolean;
  readonly dark: Readonly<Record<BaseToken, string>>;
  readonly light: Readonly<Record<BaseToken, string>>;
}
export type FixedToken =
  | 'g2Black' | 'g2Green' | 'g2GreenDim' | 'g2Mint' | 'chipLightBg' | 'chipLightInk' | 'chipLightLine'
  | 'blackout' | 'blackoutHint' | 'sceneGround' | 'sceneHigh' | 'sceneLow' | 'sceneInk'
  | 'recording' | 'recordingInk' | 'markInk' | 'shade' | 'light'
  | 'keyboardRed' | 'keyboardRedEdge' | 'keyboardGreenDark' | 'keyboardGreenLight'
  | 'bbgBuy' | 'bbgHold' | 'bbgSell' | 'bbgTarget' | 'bbgPrice' | 'bbgSpread';
export const BASE_TOKENS: readonly BaseToken[];
export const PALETTES: Readonly<Record<PaletteId, Palette>>;
export const APP_THEMES: readonly AppThemeId[];
export const DEFAULT_THEME: AppThemeId;
export const ACTIVE_PALETTE: AppThemeId;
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
export function paletteDeclarations(theme: Theme, palette: { legacy?: boolean; dark: Record<BaseToken, string>; light: Record<BaseToken, string> }): string[];
export const REGION_START: string;
export const REGION_END: string;
export type FontId = 'hd-mono' | 'plex-mono' | 'roboto-mono' | 'chivo-mono' | 'departure-mono' | 'system-mono' | 'system-sans';
export interface FontInfo { readonly label: string; readonly family?: string; readonly weight?: string; readonly kind: 'mono' | 'sans'; readonly stack: string; readonly file: string | null; readonly licence: string }
export const FONTS: Readonly<Record<FontId, FontInfo>>;
export interface SystemTokens {
  type: { uiFont: FontId; valueFont: FontId; s1: number; s2: number; s3: number; s4: number; weightBody: number; weightStrong: number; weightHead: number };
  button: { style: 'filled' | 'tonal' | 'outline' | 'ghost'; radius: number; height: number; padX: number; gap: number; weight: number };
  card: { style: 'flat' | 'hairline' | 'raised'; radius: number; padY: number; padX: number; gap: number };
  spacing: { side: number; row: number; control: number; gap: number; ctlRadius: number };
  chart: { barRadius: number; barWidth: number; gridWeight: number; labels: 'above' | 'none'; anr: 'grey' | 'series' | 'bloomberg'; estLine: number };
  chip: { style: 'g2' | 'theme' };
  share: { theme: 'light' | 'dark' };
}
export type SchemaRule = { label: string; choices?: readonly (string | number)[]; min?: number; max?: number; step?: number; big?: number; unit?: string };
export const SYSTEM_SCHEMA: Readonly<Record<keyof SystemTokens, Readonly<Record<string, SchemaRule>>>>;
export const SYSTEM: Readonly<SystemTokens>;
export const LEGACY_SYSTEM: Readonly<SystemTokens>;
export const ANR_STYLES: Readonly<Record<'grey' | 'series' | 'bloomberg', Readonly<Record<string, string>>>>;
export function normalizeSystem(system: unknown): SystemTokens;
export function validateSystem(system: unknown): string[];
export function validateTokenSet(set: unknown): string[];
export function systemDeclarations(system?: SystemTokens): string[];
export function rootDeclarations(id?: PaletteId, system?: SystemTokens): string[];
export function shareDeclarations(palette?: { legacy?: boolean; dark: Record<BaseToken, string>; light: Record<BaseToken, string> }, system?: SystemTokens): string[];
