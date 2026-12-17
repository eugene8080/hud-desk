// Types for app/src/markets-cache-policy.mjs (shared by the PC bridge and the phone).
export const CACHE_HISTORY_YEARS: number;
export const CACHE_VOLATILE_TTL_MS: number;
export const EARNINGS_SETTLE_MS: number;
export function cacheYears(value: unknown): number;
export function historyCutoff(nowMs: number, years?: number): string;
export function pruneRows<T>(data: T, cutoff: string): T;
export function afterEarnings(fetchedAt: number, nowMs: number, earningsDate?: string): boolean;
export function volatileFresh(fetchedAt: number, nowMs: number, earningsDate?: string, ttlMs?: number): boolean;
export function closedFresh(fetchedAt: number, nowMs: number, earningsDate?: string): boolean;
