// Types for text-match.mjs (Find and Search matching; shared by the bridge and the app).
export const MAX_QUERY_CHARS: number;
export function foldText(text: unknown): string;
export function queryWords(query: unknown): string[];
export function matchesWords(text: unknown, words: readonly string[]): boolean;
export function matchRanges(text: unknown, words: readonly string[]): [number, number][];
export function markMatches(text: unknown, words: readonly string[], open: string, close: string): string;
export function matchSnippet(text: unknown, words: readonly string[], options?: { width?: number; before?: number }): string;
export function leadSnippet(text: unknown, width?: number): string;
