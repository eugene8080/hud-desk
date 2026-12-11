import type { AnalystHistoryPoint } from './markets-contract';

export const DAY_MS: number;
export function seededMarketRandom(seed: string): () => number;
export function syntheticIntraday(seed: string, previousClose: number, last: number, count: number, annualVol: number): number[];
export function syntheticDailyCloses(seed: string, last: number, count: number, annualVol: number): number[];
export function syntheticAnalystHistory(symbol: string, end: number, data: {
  price: number; target: number; buy: number; hold: number; sell: number; consensus: number; growth?: number;
}): { history: AnalystHistoryPoint[]; historyMonthly: AnalystHistoryPoint[] };
