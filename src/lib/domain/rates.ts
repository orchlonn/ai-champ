/** Example standard annual rates (MNT term deposits) by term. Demo values, not a real tariff. */
export const STANDARD_RATES: ReadonlyArray<{ termMonths: number; rate: number }> = [
  { termMonths: 3, rate: 10.8 },
  { termMonths: 6, rate: 12.0 },
  { termMonths: 12, rate: 13.2 },
  { termMonths: 18, rate: 13.6 },
  { termMonths: 24, rate: 14.0 },
];

export const TERMS: readonly number[] = STANDARD_RATES.map((r) => r.termMonths);

/** Maximum special-rate increase over the standard rate, in percentage points (нэгж хувь). */
export const MAX_SPREAD = 3.0;

/** Minimum deposit balance eligible for a special rate. */
export const MIN_BALANCE = 100_000_000;

export function roundRate(rate: number): number {
  return Math.round(rate * 100) / 100;
}

export function standardRateFor(termMonths: number): number | undefined {
  return STANDARD_RATES.find((r) => r.termMonths === termMonths)?.rate;
}

export function maxRateFor(termMonths: number): number | undefined {
  const standard = standardRateFor(termMonths);
  return standard === undefined ? undefined : roundRate(standard + MAX_SPREAD);
}
