/**
 * Mongolian text parsing for the scripted assistant. Pure functions.
 * Note: JS `\b` does not work next to Cyrillic letters, so word edges use
 * explicit look-arounds.
 */
import type { DraftField, DraftInput } from "@/lib/domain/types";
import { standardRateFor } from "@/lib/domain/rates";

const LETTER = "a-zа-яөүё";

/** Lowercase, unify ё, strip quotes/brackets/punctuation that never carries meaning. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[“”"«»!?()[\]{}:;]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * `normalize` plus ө→о and ү→у, for keyword matching only: people often type
 * Mongolian on a Russian keyboard layout, which has no ө/ү.
 */
export function fold(text: string): string {
  return normalize(text).replace(/ө/g, "о").replace(/ү/g, "у");
}

/** True when the folded `text` contains any of `needles` (folded the same way). */
export function includesAny(text: string, needles: readonly string[]): boolean {
  return needles.some((needle) => text.includes(fold(needle)));
}

/** "1,2" → 1.2 */
function toNumber(raw: string): number {
  return Number(raw.replace(",", "."));
}

// ---------------------------------------------------------------------------
// Request ids
// ---------------------------------------------------------------------------

const UNIT_WORDS = /(сая|тэрбум|сар|жил|%|₮|хувь)/i;

function seqOf(id: string): number {
  return Number(id.split("-").pop());
}

/**
 * Finds request ids in free text: "IR-2026-0142", "ir 2026 142", "#142",
 * "№0142", "0142", and a bare "142" when the text has no amount/term/rate
 * units. Returns known ids first; unknown full ids are kept so the caller
 * can say "not found".
 */
export function extractRequestIds(text: string, knownIds: readonly string[]): string[] {
  const found: string[] = [];
  const add = (id: string) => {
    if (!found.includes(id)) found.push(id);
  };
  const addSeq = (raw: string) => {
    const seq = Number(raw);
    const known = knownIds.filter((id) => seqOf(id) === seq);
    if (known.length > 0) known.forEach(add);
    else if (seq > 0) add(`IR-2026-${String(seq).padStart(4, "0")}`);
  };

  for (const m of text.matchAll(/(?<![a-zа-яөүё])(?:ir|ир)[\s-]?(\d{4})[\s-]?(\d{1,4})(?!\d)/gi)) {
    add(`IR-${m[1]}-${m[2].padStart(4, "0")}`);
  }
  for (const m of text.matchAll(/[#№]\s?(\d{1,4})(?!\d)/g)) addSeq(m[1]);

  const withoutFullIds = text.replace(/(?<![a-zа-яөүё])(?:ir|ир)[\s-]?\d{4}[\s-]?\d{1,4}/gi, " ");
  for (const m of withoutFullIds.matchAll(/(?<!\d|\d[.,])0\d{3}(?![\d%]|[.,]\d)/g)) addSeq(m[0]);

  if (found.length === 0 && !UNIT_WORDS.test(withoutFullIds)) {
    for (const m of withoutFullIds.matchAll(/(?<!\d|\d[.,])(\d{3,4})(?![\d%]|[.,]\d)/g)) {
      const seq = Number(m[1]);
      if (knownIds.some((id) => seqOf(id) === seq)) addSeq(m[1]);
    }
  }
  return found;
}

// ---------------------------------------------------------------------------
// Slot parsers (each returns the value and the matched text, or undefined)
// ---------------------------------------------------------------------------

interface Parsed<T> {
  value: T;
  match: string;
}

/** "850 сая", "1.2 тэрбум", "2,4 тэрбум", "850,000,000", "850 000 000₮", "500000000". */
export function parseAmount(text: string, allowBare: boolean): Parsed<number> | undefined {
  const units: [RegExp, number][] = [
    [new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*(?:тэрбум|тэр\\.?(?![${LETTER}])|bn|billion)`, "i"), 1e9],
    [new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*(?:сая|million|mln)(?![${LETTER}])`, "i"), 1e6],
  ];
  for (const [regex, multiplier] of units) {
    const m = text.match(regex);
    if (m) return { value: Math.round(toNumber(m[1]) * multiplier), match: m[0] };
  }

  const grouped = text.match(/(?<!\d|\d[.,])\d{1,3}(?:[ ,]\d{3}){2,}(?![\d,])\s*(?:₮|төг\S*|mnt)?/i);
  if (grouped) return { value: Number(grouped[0].replace(/[^\d]/g, "")), match: grouped[0] };

  const withCurrency = text.match(/(?<!\d|\d[.,])(\d{6,})\s*(?:₮|төг\S*|mnt)/i);
  if (withCurrency) return { value: Number(withCurrency[1]), match: withCurrency[0] };

  if (allowBare) {
    const bare = text.match(/(?<!\d|\d[.,])(\d{6,})(?![\d%]|[.,]\d)/);
    if (bare) return { value: Number(bare[1]), match: bare[0] };
  }
  return undefined;
}

/** "12 сар", "12 сараар", "1 жил", "1.5 жил", "хагас жил"; bare "12" when allowed. */
export function parseTerm(text: string, allowBare: boolean): Parsed<number> | undefined {
  const months = text.match(/(?<!\d|\d[.,])(\d{1,2})\s*(?:сар\S*|month\S*|mo(?![a-z]))/i);
  if (months) return { value: Number(months[1]), match: months[0] };

  const years = text.match(/(?<!\d|\d[.,])(\d(?:[.,]5)?)\s*жил\S*/i);
  if (years) return { value: Math.round(toNumber(years[1]) * 12), match: years[0] };

  const half = text.match(/хагас жил\S*/i);
  if (half) return { value: 6, match: half[0] };

  if (allowBare) {
    const bare = text.trim().match(/^(\d{1,2})$/);
    if (bare) return { value: Number(bare[1]), match: bare[0] };
  }
  return undefined;
}

/**
 * "14.5%", "14,5 хувь"; bare "14.5" when allowed; "+1" / "+1.5" relative to
 * the standard rate when the term is known.
 */
export function parseRate(text: string, allowBare: boolean, termMonths?: number): Parsed<number> | undefined {
  const explicit = text.match(/(?<!\d|\d[.,])(\d{1,2}(?:[.,]\d{1,2})?)\s*(?:%|хувь\S*)/i);
  if (explicit) return { value: toNumber(explicit[1]), match: explicit[0] };

  const standard = termMonths !== undefined ? standardRateFor(termMonths) : undefined;
  if (standard !== undefined) {
    const relative = text.match(/\+\s?(\d(?:[.,]\d{1,2})?)/);
    if (relative) return { value: Math.round((standard + toNumber(relative[1])) * 100) / 100, match: relative[0] };
  }

  if (allowBare) {
    const bare = text.trim().match(/^(\d{1,2}(?:[.,]\d{1,2})?)$/);
    if (bare) return { value: toNumber(bare[1]), match: bare[0] };
  }
  return undefined;
}

/** 10-digit account, optionally grouped "5003 418 275" / "5003-418-275". */
export function parseAccount(text: string): Parsed<string> | undefined {
  const m = text.match(/(?<!\d|\d[.,])(\d{4})[\s-]?(\d{3})[\s-]?(\d{3})(?![\d%]|[.,]\d)/);
  return m ? { value: `${m[1]}${m[2]}${m[3]}`, match: m[0] } : undefined;
}

/** "Д.Сарангэрэл" or "… ХХК". */
export function parseCustomerName(text: string): Parsed<string> | undefined {
  const person = text.match(/([А-ЯӨҮЁ])\.\s?([А-ЯӨҮЁ][а-яөүё]+(?:-[А-ЯӨҮЁа-яөүё][а-яөүё]+)?)/u);
  if (person) return { value: `${person[1]}.${person[2]}`, match: person[0] };
  const company = text.match(/([А-ЯӨҮЁA-Z][^,;:\n\d%]*?\s(?:ХХК|ХК|ТББ|LLC))(?![А-Яа-яӨөҮүЁё])/u);
  if (company) return { value: company[1].trim(), match: company[0] };
  return undefined;
}

// ---------------------------------------------------------------------------
// Multi-slot extraction
// ---------------------------------------------------------------------------

/** Field labels and command words that must not be read as part of a customer name. */
const LABELS =
  /(?<![а-яөүёa-z])(?:шинэ хүсэлт|хүсэлт (?:үүсгэ|гарга|бүртгэ)[а-яөүё]*|харилцагч(?:ийн)?(?: нэр)?|данс(?:ны)?(?: дугаар)?|үлдэгдэл|дүн|хугацаа|хүү|үндэслэл)(?![а-яөүёa-z])/giu;

/**
 * Pulls every draft slot it can recognise out of one message. `awaiting`
 * relaxes the parser for the field the assistant just asked about (bare
 * numbers, free text). Free-text answers to the justification question are
 * taken verbatim so numbers inside them are not misread as other slots.
 */
export function extractSlots(
  text: string,
  awaiting: DraftField | undefined,
  draft: Partial<DraftInput>,
): Partial<DraftInput> {
  const trimmed = text.trim();
  if (awaiting === "justification") return trimmed ? { justification: trimmed } : {};

  const slots: Partial<DraftInput> = {};
  let rest = trimmed;
  const take = (match: string) => {
    rest = rest.replace(match, " ");
  };

  // "үндэслэл: …" marker – everything after it is the justification.
  const marker = rest.match(/үндэслэл\s*[:-]\s*([\s\S]+)$/iu);
  if (marker) {
    slots.justification = marker[1].trim();
    rest = rest.slice(0, marker.index);
  }

  const term = parseTerm(rest, awaiting === "termMonths");
  if (term) {
    slots.termMonths = term.value;
    take(term.match);
  }

  const rate = parseRate(rest, awaiting === "requestedRate", slots.termMonths ?? draft.termMonths);
  if (rate) {
    slots.requestedRate = rate.value;
    take(rate.match);
  }

  const amount = parseAmount(rest, awaiting === "balance");
  if (amount) {
    slots.balance = amount.value;
    take(amount.match);
  }

  const account = parseAccount(rest);
  if (account) {
    slots.accountNumber = account.value;
    take(account.match);
  } else if (awaiting === "accountNumber") {
    const digits = rest.replace(/\D/g, "");
    if (digits.length > 0) slots.accountNumber = digits;
  }

  const forName = rest.replace(LABELS, " ");
  const name = parseCustomerName(forName);
  if (name) {
    slots.customerName = name.value;
  } else if (awaiting === "customerName") {
    const leftover = forName
      .replace(/[,;:]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (/[А-ЯӨҮЁа-яөүёA-Za-z]/u.test(leftover) && leftover.length <= 80) slots.customerName = leftover;
  }

  return slots;
}
