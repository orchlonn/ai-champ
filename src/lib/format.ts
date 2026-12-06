/**
 * Deterministic formatting (no Intl/ICU, no implicit clock), so server and
 * client always render identical strings. Callers pass `now` explicitly.
 */

/** Ulaanbaatar is UTC+8 all year (no DST). */
const UB_OFFSET_MS = 8 * 60 * 60 * 1000;

export function groupDigits(value: number): string {
  const digits = Math.round(Math.abs(value)).toString();
  return (value < 0 ? "-" : "") + digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** 500000000 → "500,000,000 ₮" */
export function formatMNT(value: number): string {
  return `${groupDigits(value)} ₮`;
}

function trimDecimal(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

/** 850000000 → "850 сая ₮", 2400000000 → "2.4 тэрбум ₮" */
export function formatMNTShort(value: number): string {
  if (Math.abs(value) >= 1e9) return `${trimDecimal(value / 1e9)} тэрбум ₮`;
  if (Math.abs(value) >= 1e6) return `${trimDecimal(value / 1e6)} сая ₮`;
  return formatMNT(value);
}

function rateNumber(rate: number): string {
  const r = Math.round(rate * 100) / 100;
  return Number.isInteger(r * 10) ? r.toFixed(1) : r.toFixed(2);
}

/** 13.2 → "13.2%", 14.25 → "14.25%" */
export function formatRate(rate: number): string {
  return `${rateNumber(rate)}%`;
}

/** 1 → "+1.0 нэгж хувь" */
export function formatSpread(spread: number): string {
  return `${spread >= 0 ? "+" : "−"}${rateNumber(Math.abs(spread))} нэгж хувь`;
}

/** 1 → "+1.0" */
export function formatSpreadShort(spread: number): string {
  return `${spread >= 0 ? "+" : "−"}${rateNumber(Math.abs(spread))}`;
}

export function formatTerm(months: number): string {
  return `${months} сар`;
}

/** ISO → "2026.12.06 14:30" in Ulaanbaatar time. */
export function formatDateTime(iso: string): string {
  const d = new Date(Date.parse(iso) + UB_OFFSET_MS);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}.${p(d.getUTCMonth() + 1)}.${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

/** Elapsed time as a duration: "35 минут", "5 цаг", "1 өдөр 6 цаг". */
export function formatDuration(ms: number): string {
  const minutes = Math.floor(Math.max(0, ms) / 60_000);
  if (minutes < 1) return "1 минут хүрэхгүй";
  if (minutes < 60) return `${minutes} минут`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} цаг`;
  const days = Math.floor(hours / 24);
  const rest = hours % 24;
  return rest > 0 ? `${days} өдөр ${rest} цаг` : `${days} өдөр`;
}

/** "5 минутын өмнө", "3 цагийн өмнө", "2 өдрийн өмнө". */
export function formatRelative(iso: string, now: number): string {
  const minutes = Math.floor(Math.max(0, now - Date.parse(iso)) / 60_000);
  if (minutes < 1) return "Дөнгөж сая";
  if (minutes < 60) return `${minutes} минутын өмнө`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} цагийн өмнө`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} өдрийн өмнө`;
  return formatDateTime(iso).slice(0, 10);
}
