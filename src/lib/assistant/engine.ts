/**
 * Scripted (rule-based) assistant. Pure: given the text, the acting role, the
 * current requests, the time and the conversation state, it returns reply
 * blocks. It never changes data: decisions and submissions are proposed as
 * cards that a person confirms with a button, which calls a Server Action.
 *
 * Swap point: an LLM-backed engine can replace `respond` with the same
 * inputs/outputs (and the same confirm-by-button rule).
 */
import { CHAIN, levelOf, levelTitle, userAtLevel, userFor } from "@/lib/domain/chain";
import { MAX_SPREAD, TERMS, maxRateFor, roundRate, standardRateFor } from "@/lib/domain/rates";
import type { DecisionAction, DraftField, DraftInput, InterestRequest, Level, RoleId } from "@/lib/domain/types";
import {
  DRAFT_FIELDS,
  annualExtraCost,
  companyLike,
  isOverdue,
  missingFields,
  permissionError,
  productFor,
  queueFor,
  validateField,
  waitingMs,
} from "@/lib/domain/workflow";
import { formatMNT, formatMNTShort, formatRate, formatSpread, formatTerm } from "@/lib/format";
import { chainView, ratesView, summaryView, toRequestView } from "@/lib/view";
import { extractRequestIds, extractSlots, fold, includesAny } from "./parse";
import type { BotReply, ChatBlock, ChatState, DraftPreview, TextTone } from "./types";

export interface EngineContext {
  role: RoleId;
  requests: readonly InterestRequest[];
  now: number;
}

const LIST_LIMIT = 6;

// ---------------------------------------------------------------------------
// Vocabulary (Mongolian stems; matched on folded text, see parse.fold)
// ---------------------------------------------------------------------------

const CREATE = ["шинэ хүсэлт", "хүсэлт үүсгэ", "хүсэлт гарга", "хүсэлт бүртгэ", "шинээр үүсгэ", "new request"];
const CANCEL = ["цуцла", "болих", "больё", "болъё", "болий", "зогсоо", "cancel"];
const SEND = ["илгээ", "submit", "send"];
const QUEUE = ["надаас", "надад", "миний", "хүлээгдэж", "хүлээж буй", "шийдвэрлэх", "ирсэн", "queue", "inbox"];
const MY_SUBMITTED = ["илгээсэн", "үүсгэсэн"];
const OVERDUE = ["хэтэрсэн", "хэтрэ", "хоцор", "хоцро", "удаж", "удсан", "саатал", "overdue", "24 цаг"];
const SUMMARY = ["тойм", "статистик", "тайлан", "нийт", "ерөнхий", "summary", "dashboard"];
const RATES = ["стандарт", "хүснэгт", "үндсэн хүү", "хязгаар", "дээд хүү", "хүүгийн нөхцөл", "rate"];
const CHAIN_WORDS = [
  "шат дамжлага",
  "шатлал",
  "дараалал",
  "хэн батал",
  "хэн батла",
  "хэн шийд",
  "процесс",
  "урсгал",
  "хэдэн шат",
  "яаж батлагд",
  "chain",
  "workflow",
];
const STATUS_WORDS = ["төлөв", "статус", "status", "хаана явж", "хаана байна", "ямар байна", "явц", "хүсэлтүүд"];
const THANKS = ["баярлалаа", "баярлаа", "гайхалтай", "thanks", "thank you"];
const GREETING = ["сайн байна", "сайн уу", "сайн бай", "мэнд", "тусла", "юу хийж чад", "юу чад", "чадвар", "заавар", "hello", "help"];
const QUESTION_WORDS = ["хэн ", "хэзээ"];

const DECISION_PATTERNS: [DecisionAction, RegExp][] = [
  // Passive/past forms ("батлагдсан", "буцаагдсан", "татгалзсан") are status words, not commands.
  ["approve", /батла(?!гд)|зовшоор(?!сон|огд)|approve/],
  ["return", /буцаа(?!гд|сан)/],
  ["reject", /татгалз(?!сан|агд)|reject/],
];

const VERB: Record<DecisionAction, string> = { approve: "батлах", return: "буцаах", reject: "татгалзах" };

type ListFilter = "approved" | "rejected" | "returned" | "pending";
const FILTER_PATTERNS: [ListFilter, string[]][] = [
  ["approved", ["батлагдсан"]],
  ["rejected", ["татгалзсан", "татгалзагдсан"]],
  ["returned", ["буцаагдсан", "буцаасан", "засварт"]],
  ["pending", ["хянагдаж буй", "шийдвэрлэгдэж"]],
];

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

export function respond(input: string, ctx: EngineContext, state: ChatState = {}): BotReply {
  const raw = input.trim().slice(0, 2000);
  if (!raw) return fallback(ctx);
  if (state.draft) return continueDraft(raw, ctx, state);
  return route(raw, ctx, state) ?? fallback(ctx);
}

export function defaultSuggestions(role: RoleId): string[] {
  return role === "l1"
    ? ["Шинэ хүсэлт үүсгэх", "Буцаагдсан хүсэлтүүд", "IR-2026-0142 хаана явж байна?", "Стандарт хүүгийн хүснэгт"]
    : ["Надаас хүлээгдэж буй хүсэлтүүд", "Хугацаа хэтэрсэн хүсэлтүүд", "Ерөнхий тойм", "Батлах шат дамжлага"];
}

/** Reply appended after a decision was confirmed on a chat card. */
export function afterDecisionReply(req: InterestRequest, action: DecisionAction, ctx: EngineContext): BotReply {
  let message: string;
  let tone: TextTone = "success";
  if (action === "approve" && req.status === "approved") {
    message = `${req.id} эцэслэн батлагдлаа. Харилцагчтай ${formatRate(req.requestedRate)} хүүтэй гэрээ байгуулах боломжтой.`;
  } else if (action === "approve") {
    const next = userAtLevel(req.currentLevel);
    message = `${req.id} батлагдаж, ${req.currentLevel}-р шат руу шилжлээ. Дараагийн шийдвэр: ${next.title} ${next.name}.`;
  } else if (action === "return") {
    message = `${req.id} засварт буцлаа. Бэк офисын менежер ${userFor("l1").name} засварлаж дахин илгээнэ.`;
    tone = "warning";
  } else {
    message = `${req.id} татгалзсан төлөвт орлоо. Энэ нь эцсийн шийдвэр.`;
    tone = "error";
  }
  const remaining = queueFor(ctx.requests, ctx.role).length;
  return {
    blocks: [
      text(message, tone),
      request(req, ctx),
      text(remaining > 0 ? `Танаас шийдвэр хүлээгдэж буй ${remaining} хүсэлт үлдлээ.` : "Танаас шийдвэр хүлээгдэж буй хүсэлт үлдсэнгүй."),
    ],
    suggestions: remaining > 0 ? ["Надаас хүлээгдэж буй хүсэлтүүд", "Ерөнхий тойм"] : defaultSuggestions(ctx.role),
    state: { focusId: req.id },
  };
}

/** Reply appended after L1 submitted a draft from a chat card. */
export function afterSubmitReply(req: InterestRequest, ctx: EngineContext): BotReply {
  const reviewer = userAtLevel(2);
  return {
    blocks: [
      text(`${req.id} илгээгдлээ. Одоо 2-р шат — ${reviewer.title} ${reviewer.name} хянана.`, "success"),
      request(req, ctx),
    ],
    suggestions: ["Миний илгээсэн хүсэлтүүд", "Шинэ хүсэлт үүсгэх", "Батлах шат дамжлага"],
    state: { focusId: req.id },
  };
}

// ---------------------------------------------------------------------------
// Intent routing (outside the draft flow). Returns null when nothing matched.
// ---------------------------------------------------------------------------

function route(raw: string, ctx: EngineContext, state: ChatState): BotReply | null {
  const f = fold(raw);
  const ids = extractRequestIds(raw, ctx.requests.map((r) => r.id));
  const byCustomer = ids.length === 0 ? findByCustomer(f, ctx.requests) : [];
  const decision = detectDecision(f);
  const isQuestion = includesAny(` ${f} `, QUESTION_WORDS);

  // 1. Decision command: verb + a specific request.
  if (decision && !isQuestion) {
    const target = ids[0] ?? (byCustomer.length === 1 ? byCustomer[0].id : undefined);
    if (target) return decide(target, decision, raw, ctx);
  }

  // 2. Create (before id lookup so numbers in a one-line request are not read as ids).
  if (includesAny(f, CREATE)) return startDraft(raw, ctx);

  // 3. Status by id, or by customer name.
  if (ids.length > 0) return statusByIds(ids, ctx);
  if (byCustomer.length === 1) return statusByIds([byCustomer[0].id], ctx);
  if (byCustomer.length > 1) {
    return {
      blocks: [text(`${byCustomer.length} хүсэлт олдлоо:`), list(ctx, "Олдсон хүсэлтүүд", byCustomer, "")],
      suggestions: defaultSuggestions(ctx.role),
      state: {},
    };
  }

  // 4. Lists.
  const filter = FILTER_PATTERNS.find(([, stems]) => includesAny(f, stems))?.[0];
  if (filter) return filteredList(filter, ctx);

  const level = detectLevel(f);
  if (level) return levelList(level, ctx);

  if (ctx.role === "l1" && includesAny(f, [...MY_SUBMITTED, "миний хүсэлт"])) return mySubmitted(ctx);
  if (includesAny(f, QUEUE)) return myQueue(ctx);
  if (includesAny(f, OVERDUE)) return overdueList(ctx);

  // 5. Reference information.
  if (includesAny(f, SUMMARY)) return summaryReply(ctx);
  if (includesAny(f, RATES)) return ratesReply(ctx);
  if (includesAny(f, CHAIN_WORDS)) return chainReply(ctx);

  // 6. A bare verb ("батлах") – use the request in focus or the user's queue.
  if (decision) return decideWithoutTarget(decision, raw, ctx, state);

  if (includesAny(f, STATUS_WORDS)) return openOverview(ctx);
  if (includesAny(f, THANKS)) {
    return { blocks: [text("Зүгээр ээ! Өөр асуух зүйл байвал бичээрэй.")], suggestions: defaultSuggestions(ctx.role), state: {} };
  }
  if (includesAny(f, GREETING) || /^(hi|hey)$/.test(f)) return helpReply(ctx);
  return null;
}

function detectDecision(f: string): DecisionAction | undefined {
  return DECISION_PATTERNS.find(([, pattern]) => pattern.test(f))?.[0];
}

/** "3-р шат", "3 р шат", or a level title with "дээр"/"хүлээгдэж" ("захирал дээр"). */
function detectLevel(f: string): Level | undefined {
  const numbered = f.match(/(?<!\d)([1-4])\s*-?\s*р\s*шат/);
  if (numbered) return Number(numbered[1]) as Level;
  const located = ["дээр", "хүлээгд", "байгаа", "шатанд"];
  if (!includesAny(f, located)) return undefined;
  // Full titles first ("ахлах менежер"), then the unambiguous last words ("дарга", "захирал").
  const byTitle =
    CHAIN.find((c) => f.includes(fold(c.title))) ??
    CHAIN.find((c) => c.level >= 3 && f.includes(fold(c.title.split(" ").pop() ?? c.title)));
  return byTitle && byTitle.level > 1 ? byTitle.level : undefined;
}

/** Matches a customer's given name (or a company's first word) at a word start, tolerating case suffixes. */
function findByCustomer(f: string, requests: readonly InterestRequest[]): InterestRequest[] {
  return requests.filter((r) => {
    const name = fold(r.customer.name);
    const token = r.customer.type === "company" ? name.split(" ")[0] : (name.split(".").pop() ?? name).trim();
    if (token.length < 4) return false;
    const stem = token.slice(0, Math.max(4, token.length - 2));
    return new RegExp(`(?:^|\\s)${escapeRegExp(stem)}`).test(f);
  });
}

// ---------------------------------------------------------------------------
// Status replies
// ---------------------------------------------------------------------------

function statusByIds(ids: string[], ctx: EngineContext): BotReply {
  const found = ids.map((id) => ctx.requests.find((r) => r.id === id));
  const missing = ids.filter((_, i) => !found[i]);
  const known = found.filter((r): r is InterestRequest => r !== undefined);

  const blocks: ChatBlock[] = [];
  if (missing.length > 0) {
    blocks.push(text(`${missing.join(", ")} дугаартай хүсэлт олдсонгүй. Дугаар «IR-2026-0142» хэлбэртэй байна.`, "warning"));
  }
  if (known.length === 0) return { blocks, suggestions: defaultSuggestions(ctx.role), state: {} };

  if (known.length === 1) {
    const req = known[0];
    blocks.push(text(describeStatus(req, ctx)), request(req, ctx));
    return { blocks, suggestions: suggestionsFor(req, ctx), state: { focusId: req.id } };
  }

  blocks.push(text(`${known.length} хүсэлтийн төлөв:`));
  for (const req of known.slice(0, 3)) blocks.push(request(req, ctx));
  return { blocks, suggestions: defaultSuggestions(ctx.role), state: {} };
}

function describeStatus(req: InterestRequest, ctx: EngineContext): string {
  const view = toRequestView(req, ctx.now);
  const head = `${req.id} · ${view.customerName} · ${view.balanceShort}, ${view.termText}, ${view.standardRateText} → ${view.requestedRateText}`;
  const note = view.latestNote;
  switch (req.status) {
    case "pending": {
      const lines = [
        head,
        `Төлөв: хянагдаж байна, ${req.currentLevel}/4 шат.`,
        `Шийдвэр гаргах: ${view.waitingOn} (${view.waitingText} хүлээж байна).`,
      ];
      if (view.overdue) lines.push("Хариу өгөх 24 цагийн хугацаа хэтэрсэн.");
      if (canDecide(req, ctx)) lines.push("Энэ хүсэлт таны шийдвэрийг хүлээж байна.");
      return lines.join("\n");
    }
    case "returned": {
      const lines = [head, "Төлөв: засварт буцаагдсан — Бэк офисын менежер засварлаж дахин илгээнэ."];
      if (note) lines.push(`Шалтгаан (${note.levelTitle} ${note.actor}): ${note.text}`);
      if (ctx.role === "l1") lines.push("Хүсэлтийг нээж «Засаад дахин илгээх» хэсэгт хүүг тохируулан дахин илгээнэ үү.");
      return lines.join("\n");
    }
    case "approved":
      return [head, "Төлөв: бүх 4 шатыг давж эцэслэн батлагдсан."].join("\n");
    case "rejected": {
      const lines = [head, `Төлөв: ${view.stageText}.`];
      if (note) lines.push(`Шалтгаан (${note.levelTitle} ${note.actor}): ${note.text}`);
      return lines.join("\n");
    }
  }
}

function suggestionsFor(req: InterestRequest, ctx: EngineContext): string[] {
  if (canDecide(req, ctx)) return [`${req.id} батлах`, `${req.id} буцаах`, `${req.id} татгалзах`];
  if (ctx.role === "l1" && req.status === "returned") return ["Буцаагдсан хүсэлтүүд", "Стандарт хүүгийн хүснэгт"];
  return defaultSuggestions(ctx.role);
}

function canDecide(req: InterestRequest, ctx: EngineContext): boolean {
  return ctx.role !== "l1" && permissionError(req, ctx.role) === null;
}

// ---------------------------------------------------------------------------
// Decisions (proposed as a confirm card; never applied here)
// ---------------------------------------------------------------------------

function decide(id: string, action: DecisionAction, raw: string, ctx: EngineContext): BotReply {
  const req = ctx.requests.find((r) => r.id === id);
  if (!req) {
    return {
      blocks: [text(`${id} дугаартай хүсэлт олдсонгүй.`, "warning")],
      suggestions: defaultSuggestions(ctx.role),
      state: {},
    };
  }

  if (ctx.role === "l1") {
    const lines = ["Батлах, буцаах, татгалзах шийдвэрийг 2–4-р шатны удирдлага гаргана."];
    const reason = permissionError(req, ctx.role);
    if (req.status === "pending" && reason) lines.push(reason);
    if (req.status === "returned") lines.push("Буцаагдсан хүсэлтийг та засварлаж дахин илгээх боломжтой.");
    return { blocks: [text(lines.join("\n")), request(req, ctx)], suggestions: defaultSuggestions(ctx.role), state: { focusId: id } };
  }

  const reason = permissionError(req, ctx.role);
  if (reason) {
    return {
      blocks: [text(reason, "warning"), request(req, ctx)],
      suggestions: ["Надаас хүлээгдэж буй хүсэлтүүд", "Батлах шат дамжлага"],
      state: { focusId: id },
    };
  }

  const level = levelOf(ctx.role);
  let prompt: string;
  if (action === "approve") {
    prompt =
      level === 4
        ? "Доорх хүсэлтийг эцэслэн батлах уу? Батласнаар хүсэлт «Батлагдсан» төлөвт орно."
        : `Доорх хүсэлтийг батлах уу? Батлахад хүсэлт дараагийн шат руу шилжинэ: ${levelTitle((level + 1) as Level)} ${userAtLevel((level + 1) as Level).name}.`;
  } else if (action === "return") {
    prompt = "Доорх хүсэлтийг Бэк офисын менежерт засварт буцаах уу? Юуг засах шаардлагатайг тайлбарт заавал бичнэ үү.";
  } else {
    prompt = "Доорх хүсэлтийг татгалзах уу? Татгалзсан шийдвэр эцсийнх тул шалтгааныг тайлбарт заавал бичнэ үү.";
  }

  const comment = inlineComment(raw);
  return {
    blocks: [
      text(prompt),
      { kind: "decision", action, request: toRequestView(req, ctx.now), ...(comment ? { comment } : {}) },
    ],
    suggestions: [],
    state: { focusId: id },
  };
}

function decideWithoutTarget(action: DecisionAction, raw: string, ctx: EngineContext, state: ChatState): BotReply {
  if (ctx.role === "l1") {
    return {
      blocks: [
        text(
          "Батлах, буцаах, татгалзах шийдвэрийг 2–4-р шатны удирдлага гаргана. Та шинэ хүсэлт үүсгэж, буцаагдсан хүсэлтийг засварлан дахин илгээх боломжтой.",
        ),
      ],
      suggestions: defaultSuggestions(ctx.role),
      state: {},
    };
  }

  const focused = state.focusId ? ctx.requests.find((r) => r.id === state.focusId) : undefined;
  if (focused && canDecide(focused, ctx)) return decide(focused.id, action, raw, ctx);

  const queue = sortByWaiting(queueFor(ctx.requests, ctx.role), ctx.now);
  if (queue.length === 1) return decide(queue[0].id, action, raw, ctx);
  if (queue.length === 0) {
    return {
      blocks: [text("Танаас шийдвэр хүлээгдэж буй хүсэлт одоогоор алга.")],
      suggestions: ["Ерөнхий тойм", "Хугацаа хэтэрсэн хүсэлтүүд"],
      state: {},
    };
  }
  return {
    blocks: [
      text(`Аль хүсэлтийг ${VERB[action]} вэ? Дугаарыг нь бичнэ үү (жишээ: «${queue[0].id} ${VERB[action]}»).`),
      list(ctx, "Танаас шийдвэр хүлээгдэж буй", queue, "", { decideButton: true, moreHref: "/requests?status=mine" }),
    ],
    suggestions: queue.slice(0, 3).map((r) => `${r.id} ${VERB[action]}`),
    state: {},
  };
}

/** "0141 буцаах: баримт дутуу" → "баримт дутуу" */
function inlineComment(raw: string): string | undefined {
  const index = raw.search(/[:：]/);
  if (index < 0) return undefined;
  const comment = raw.slice(index + 1).trim();
  return comment.length >= 3 ? comment.slice(0, 500) : undefined;
}

// ---------------------------------------------------------------------------
// Lists
// ---------------------------------------------------------------------------

function filteredList(filter: ListFilter, ctx: EngineContext): BotReply {
  const items = ctx.requests.filter((r) => r.status === filter);
  const blocks: ChatBlock[] = [];
  switch (filter) {
    case "approved": {
      const volume = items.reduce((sum, r) => sum + r.balance, 0);
      blocks.push(
        text(items.length > 0 ? `${items.length} хүсэлт эцэслэн батлагдсан, нийт ${formatMNTShort(volume)}.` : "Батлагдсан хүсэлт алга."),
        list(ctx, "Батлагдсан хүсэлтүүд", items, "Батлагдсан хүсэлт алга.", { moreHref: "/requests?status=approved" }),
      );
      break;
    }
    case "rejected":
      blocks.push(
        text(items.length > 0 ? `${items.length} хүсэлт татгалзсан. Шалтгааныг карт бүр дээр харуулав.` : "Татгалзсан хүсэлт алга."),
        list(ctx, "Татгалзсан хүсэлтүүд", items, "Татгалзсан хүсэлт алга.", { moreHref: "/requests?status=rejected" }),
      );
      break;
    case "returned":
      blocks.push(
        text(
          items.length === 0
            ? "Засварт буцаагдсан хүсэлт алга."
            : ctx.role === "l1"
              ? `${items.length} хүсэлт засварт буцаагдсан. Хүсэлтийг нээж «Засаад дахин илгээх» хэсгээр дахин илгээнэ.`
              : `${items.length} хүсэлт засварт буцаагдаж, Бэк офисын менежерийн засварыг хүлээж байна.`,
        ),
        list(ctx, "Засварт буцаагдсан", items, "Засварт буцаагдсан хүсэлт алга.", { moreHref: "/requests?status=returned" }),
      );
      break;
    case "pending":
      blocks.push(
        text(`${items.length} хүсэлт 2–4-р шатанд хянагдаж байна.`),
        list(ctx, "Хянагдаж буй хүсэлтүүд", sortByWaiting(items, ctx.now), "Хянагдаж буй хүсэлт алга.", {
          moreHref: "/requests?status=active",
        }),
      );
      break;
  }
  return { blocks, suggestions: defaultSuggestions(ctx.role), state: {} };
}

function levelList(level: Level, ctx: EngineContext): BotReply {
  if (level === 1) return filteredList("returned", ctx);
  const items = sortByWaiting(
    ctx.requests.filter((r) => r.status === "pending" && r.currentLevel === level),
    ctx.now,
  );
  const user = userAtLevel(level);
  const mine = levelOf(ctx.role) === level;
  return {
    blocks: [
      text(
        items.length > 0
          ? `${level}-р шат (${user.title} ${user.name}) дээр ${items.length} хүсэлт шийдвэр хүлээж байна.`
          : `${level}-р шат (${user.title} ${user.name}) дээр хүлээгдэж буй хүсэлт алга.`,
      ),
      list(ctx, `${level}-р шат · ${user.title}`, items, "Хүлээгдэж буй хүсэлт алга.", { decideButton: mine }),
    ],
    suggestions: mine && items.length > 0 ? [`${items[0].id} батлах`, "Ерөнхий тойм"] : defaultSuggestions(ctx.role),
    state: {},
  };
}

function myQueue(ctx: EngineContext): BotReply {
  const queue = sortByWaiting(queueFor(ctx.requests, ctx.role), ctx.now);
  if (ctx.role === "l1") {
    const inReview = ctx.requests.filter((r) => r.status === "pending").length;
    return {
      blocks: [
        text(
          queue.length > 0
            ? `${queue.length} хүсэлт засварт буцаагдаж таныг хүлээж байна. Мөн ${inReview} хүсэлт тань 2–4-р шатанд хянагдаж байна.`
            : `Танаас хүлээгдэж буй хүсэлт алга. Таны илгээсэн ${inReview} хүсэлт хянагдаж байна.`,
        ),
        list(ctx, "Засварлах шаардлагатай", queue, "Засварлах хүсэлт алга.", { moreHref: "/requests?status=mine" }),
      ],
      suggestions: ["Миний илгээсэн хүсэлтүүд", "Шинэ хүсэлт үүсгэх", "Стандарт хүүгийн хүснэгт"],
      state: {},
    };
  }

  const overdue = queue.filter((r) => isOverdue(r, ctx.now)).length;
  const lines =
    queue.length === 0
      ? ["Танаас шийдвэр хүлээгдэж буй хүсэлт алга."]
      : [
          `Танаас ${queue.length} хүсэлт шийдвэр хүлээж байна${overdue > 0 ? `, үүнээс ${overdue} нь 24 цагаас удсан` : ""}.`,
          "Хамгийн удаан хүлээсэн нь эхэндээ. Шийдвэр гаргахын тулд «Шийдвэр гаргах» товч эсвэл «IR-… батлах» гэж бичнэ үү.",
        ];
  return {
    blocks: [
      text(lines.join("\n")),
      list(ctx, "Танаас шийдвэр хүлээгдэж буй", queue, "Хүлээгдэж буй хүсэлт алга.", {
        decideButton: true,
        moreHref: "/requests?status=mine",
      }),
    ],
    suggestions: queue.length > 0 ? [`${queue[0].id} батлах`, "Хугацаа хэтэрсэн хүсэлтүүд", "Ерөнхий тойм"] : ["Ерөнхий тойм"],
    state: queue.length === 1 ? { focusId: queue[0].id } : {},
  };
}

function mySubmitted(ctx: EngineContext): BotReply {
  const open = sortByWaiting(
    ctx.requests.filter((r) => r.status === "pending" || r.status === "returned"),
    ctx.now,
  );
  return {
    blocks: [
      text(`Таны илгээсэн ${open.length} хүсэлт шийдвэрлэгдэж байна (буцаагдсан болон хянагдаж буй).`),
      list(ctx, "Миний илгээсэн, нээлттэй", open, "Нээлттэй хүсэлт алга.", { moreHref: "/requests?status=active" }),
    ],
    suggestions: ["Буцаагдсан хүсэлтүүд", "Батлагдсан хүсэлтүүд", "Шинэ хүсэлт үүсгэх"],
    state: {},
  };
}

function overdueList(ctx: EngineContext): BotReply {
  const items = sortByWaiting(
    ctx.requests.filter((r) => isOverdue(r, ctx.now)),
    ctx.now,
  );
  return {
    blocks: [
      text(
        items.length > 0
          ? `${items.length} хүсэлт нэг шатанд 24 цагаас удаж байна. Карт бүр дээр хэнээс хүлээгдэж буйг харуулав.`
          : "24 цагаас удаж буй хүсэлт алга. Бүх шат хугацаандаа шийдвэрлэж байна.",
      ),
      list(ctx, "Хугацаа хэтэрсэн", items, "Хугацаа хэтэрсэн хүсэлт алга."),
    ],
    suggestions: defaultSuggestions(ctx.role),
    state: {},
  };
}

function openOverview(ctx: EngineContext): BotReply {
  const open = sortByWaiting(
    ctx.requests.filter((r) => r.status === "pending" || r.status === "returned"),
    ctx.now,
  );
  return {
    blocks: [
      text(
        `Тодорхой хүсэлтийн төлөвийг харах бол дугаарыг нь бичнэ үү (жишээ: IR-2026-0142). Одоогоор ${open.length} хүсэлт шийдвэрлэгдэж байна:`,
      ),
      list(ctx, "Шийдвэрлэгдэж буй", open, "Шийдвэрлэгдэж буй хүсэлт алга.", { moreHref: "/requests?status=active" }),
    ],
    suggestions: defaultSuggestions(ctx.role),
    state: {},
  };
}

// ---------------------------------------------------------------------------
// Reference replies
// ---------------------------------------------------------------------------

function summaryReply(ctx: EngineContext): BotReply {
  const summary = summaryView([...ctx.requests], ctx.now);
  return {
    blocks: [text("Хүсэлтүүдийн ерөнхий тойм:"), { kind: "summary", summary }],
    suggestions: ["Хугацаа хэтэрсэн хүсэлтүүд", "Батлагдсан хүсэлтүүд", "Татгалзсан хүсэлтүүд"],
    state: {},
  };
}

function ratesReply(ctx: EngineContext): BotReply {
  const rates = ratesView();
  return {
    blocks: [
      text(
        `Тусгай хүүг стандарт хүүнээс дээш, хамгийн ихдээ ${MAX_SPREAD.toFixed(1)} нэгж хувиар өндөр хүсэх боломжтой. Хадгаламжийн доод дүн ${rates.minBalanceText}.`,
      ),
      { kind: "rates", rates },
    ],
    suggestions: ctx.role === "l1" ? ["Шинэ хүсэлт үүсгэх", "Батлах шат дамжлага"] : defaultSuggestions(ctx.role),
    state: {},
  };
}

function chainReply(ctx: EngineContext): BotReply {
  return {
    blocks: [
      text(
        "Хүсэлт бүр 4 шатыг дарааллаар нь дамжина. Аль нэг шат буцаавал хүсэлт Бэк офисын менежерт очиж, засварласны дараа 2-р шатнаас дахин эхэлнэ. Татгалзвал эцсийн шийдвэр болно.",
      ),
      { kind: "chain", levels: chainView() },
    ],
    suggestions: defaultSuggestions(ctx.role),
    state: {},
  };
}

function helpReply(ctx: EngineContext): BotReply {
  const user = userFor(ctx.role);
  const abilities =
    ctx.role === "l1"
      ? [
          "• шинэ хүсэлтийг алхам алхмаар (эсвэл нэг мөрөөр) үүсгэх,",
          "• хүсэлт аль шатанд, хэнээс хүлээгдэж байгааг хэлэх,",
          "• буцаагдсан хүсэлтүүд, буцаасан шалтгааныг харуулах,",
          "• стандарт хүү, батлах дарааллыг тайлбарлах.",
        ]
      : [
          "• танаас шийдвэр хүлээгдэж буй хүсэлтүүдийг жагсаах,",
          "• хүсэлт бүрийн төлөв, хүүгийн зөрүү, нэмэлт зардлыг харуулах,",
          "• «IR-2026-0141 батлах» гэхэд шийдвэрийн карт бэлдэх (баталгаажуулалтыг та товчоор хийнэ),",
          "• хугацаа хэтэрсэн хүсэлт, ерөнхий тоймыг гаргах.",
        ];
  return {
    blocks: [
      text(
        [`Сайн байна уу, ${user.name}! Би хадгаламжийн тусгай хүүгийн хүсэлтийн туслах (скрипттэй демо). Би:`, ...abilities].join("\n"),
      ),
    ],
    suggestions: defaultSuggestions(ctx.role),
    state: {},
  };
}

function fallback(ctx: EngineContext): BotReply {
  return {
    blocks: [
      text(
        "Уучлаарай, асуултыг ойлгосонгүй. Хүсэлтийн дугаар (жишээ: IR-2026-0142), харилцагчийн нэр, эсвэл доорх сонголтуудаас асууна уу.",
      ),
    ],
    suggestions: defaultSuggestions(ctx.role),
    state: {},
  };
}

// ---------------------------------------------------------------------------
// Draft flow (L1 creates a request step by step)
// ---------------------------------------------------------------------------

const FIELD_LABEL: Record<DraftField, string> = {
  customerName: "харилцагч",
  accountNumber: "данс",
  balance: "дүн",
  termMonths: "хугацаа",
  requestedRate: "хүү",
  justification: "үндэслэл",
};

const FIELD_HINT: Record<DraftField, string> = {
  customerName: "Харилцагчийн нэрийг бичнэ үү.",
  accountNumber: "Дансны дугаарыг 10 оронтой тоогоор бичнэ үү.",
  balance: "Дүнг «850 сая» эсвэл «1.2 тэрбум» хэлбэрээр бичнэ үү.",
  termMonths: `Хугацааг сараар бичнэ үү (${TERMS.join(", ")}).`,
  requestedRate: "Хүүг хувиар бичнэ үү (жишээ: 14.5%).",
  justification: "Үндэслэлээ бичнэ үү.",
};

function startDraft(raw: string, ctx: EngineContext): BotReply {
  if (ctx.role !== "l1") {
    const level = levelOf(ctx.role);
    return {
      blocks: [
        text(
          `Шинэ хүсэлтийг зөвхөн Бэк офисын менежер (1-р шат) үүсгэнэ. Таны үүрэг (${level}-р шат): ${CHAIN[level - 1].duty.toLowerCase()}.`,
        ),
      ],
      suggestions: defaultSuggestions(ctx.role),
      state: {},
    };
  }
  return fillDraft(raw, ctx, {}, undefined, true);
}

function continueDraft(raw: string, ctx: EngineContext, state: ChatState): BotReply {
  const draft = state.draft ?? {};
  const awaiting = state.awaiting;
  const f = fold(raw);

  const shortMessage = f.split(" ").length <= 3;
  if (includesAny(f, CANCEL) && (awaiting !== "justification" || shortMessage)) {
    return {
      blocks: [text("Хүсэлт үүсгэхийг цуцаллаа. Ноорог хадгалагдаагүй.")],
      suggestions: defaultSuggestions(ctx.role),
      state: {},
    };
  }
  if (ctx.role !== "l1") {
    return {
      blocks: [text("Хүсэлтийг зөвхөн Бэк офисын менежер үүсгэнэ. Ноорог цуцлагдлаа.")],
      suggestions: defaultSuggestions(ctx.role),
      state: {},
    };
  }

  if (awaiting === undefined && includesAny(f, SEND) && missingFields(draft).length === 0) {
    const complete = draft as DraftInput;
    return {
      blocks: [
        text("Илгээхийн өмнө мэдээллээ шалгаад доорх картын «Илгээх» товчийг дарна уу."),
        { kind: "draft", draft: complete, preview: draftPreview(complete) },
      ],
      suggestions: ["Цуцлах"],
      state,
    };
  }

  // Questions asked mid-flow (rates, chain, status …) are answered, then the
  // pending question is repeated. A justification answer is always taken as text.
  if (awaiting !== "justification") {
    const mentionsFullId = /(?<![a-zа-яөүё])(?:ir|ир)[\s-]?\d{4}/i.test(raw);
    const asksReference =
      mentionsFullId || includesAny(f, RATES) || includesAny(f, CHAIN_WORDS) || includesAny(f, GREETING);
    const slots = asksReference ? {} : extractSlots(raw, awaiting, draft);
    if (Object.keys(slots).length === 0 && !includesAny(f, CREATE)) {
      const side = route(raw, ctx, {});
      if (side) {
        return {
          blocks: [...side.blocks, ...reaskBlocks(awaiting, draft)],
          suggestions: awaiting ? fieldSuggestions(awaiting, draft) : ["Цуцлах"],
          state: { draft, awaiting },
        };
      }
    }
    if (includesAny(f, CREATE) && Object.keys(slots).length === 0) return fillDraft(raw, ctx, {}, undefined, true);
  }

  return fillDraft(raw, ctx, draft, awaiting, false);
}

function fillDraft(
  raw: string,
  ctx: EngineContext,
  previous: Partial<DraftInput>,
  awaiting: DraftField | undefined,
  starting: boolean,
): BotReply {
  const slots = extractSlots(raw, awaiting, previous);
  const next: Partial<DraftInput> = { ...previous };
  const accepted: string[] = [];
  const errors: string[] = [];

  for (const field of DRAFT_FIELDS) {
    const value = slots[field];
    if (value === undefined) continue;
    const error = validateField(field, value, next);
    if (error) {
      errors.push(error);
    } else {
      Object.assign(next, { [field]: value });
      accepted.push(describeSlot(field, value));
    }
  }

  // A new term can make an earlier rate invalid.
  if (slots.termMonths !== undefined && slots.requestedRate === undefined && next.requestedRate !== undefined) {
    const error = validateField("requestedRate", next.requestedRate, next);
    if (error) {
      delete next.requestedRate;
      errors.push(`${error} Хүүг дахин оруулна уу.`);
    }
  }

  const blocks: ChatBlock[] = [];
  if (starting) {
    blocks.push(
      text(
        accepted.length > 0
          ? `Шинэ хүсэлт үүсгэе. Мессежээс авсан: ${accepted.join(", ")}.`
          : "Шинэ хүсэлт үүсгэе. 6 асуулт асууна. Бүгдийг нэг мөрөнд бичиж болно, жишээ нь: «Д.Болд, 5012345678, 750 сая, 12 сар, 14.5%, үндэслэл: …».",
      ),
    );
  } else if (accepted.length >= 2) {
    blocks.push(text(`Тэмдэглэлээ: ${accepted.join(", ")}.`));
  }
  if (errors.length > 0) {
    blocks.push(text(errors.join("\n"), "warning"));
  } else if (!starting && accepted.length === 0) {
    blocks.push(
      text(
        awaiting
          ? `Ойлгосонгүй. ${FIELD_HINT[awaiting]}`
          : "Ноорогт өөрчлөлт оруулах бол жишээ нь «хүү 14.5%» эсвэл «хугацаа 18 сар» гэж бичнэ үү.",
        "warning",
      ),
    );
  }

  const missing = missingFields(next);
  if (missing.length > 0) {
    const field = missing[0];
    blocks.push(text(question(field, next)));
    return { blocks, suggestions: fieldSuggestions(field, next), state: { draft: next, awaiting: field } };
  }

  const complete = next as DraftInput;
  const reviewer = userAtLevel(2);
  blocks.push(
    text(
      awaiting === undefined && !starting
        ? "Ноорог шинэчлэгдлээ. Шалгаад «Илгээх» товчийг дарна уу."
        : `Бүх мэдээлэл бүрдлээ. Шалгаад «Илгээх» товчийг дарна уу. Илгээсний дараа 2-р шат — ${reviewer.title} ${reviewer.name} хянана.`,
    ),
    { kind: "draft", draft: complete, preview: draftPreview(complete) },
  );
  return { blocks, suggestions: completedSuggestions(complete), state: { draft: complete } };
}

function question(field: DraftField, draft: Partial<DraftInput>): string {
  const step = `Алхам ${DRAFT_FIELDS.indexOf(field) + 1}/${DRAFT_FIELDS.length}`;
  switch (field) {
    case "customerName":
      return `${step} · Харилцагчийн нэр? Иргэн бол «Д.Сарангэрэл», байгууллага бол «Цэнхэр Тал Логистик ХХК» гэх мэт.`;
    case "accountNumber":
      return `${step} · Хадгаламжийн дансны дугаар (10 оронтой)?`;
    case "balance":
      return `${step} · Хадгаламжийн дүн хэд вэ? Жишээ нь «850 сая» эсвэл «1.2 тэрбум». Тусгай хүү хүсэх доод дүн 100 сая ₮.`;
    case "termMonths":
      return `${step} · Хадгаламжийн хугацаа хэдэн сар вэ?`;
    case "requestedRate": {
      const term = draft.termMonths ?? 0;
      const standard = standardRateFor(term);
      const max = maxRateFor(term);
      return standard !== undefined && max !== undefined
        ? `${step} · Хүссэн жилийн хүү хэд вэ? ${formatTerm(term)}ын стандарт хүү ${formatRate(standard)}, дээд хязгаар ${formatRate(max)} (стандарт + ${MAX_SPREAD.toFixed(1)} нэгж хувь).`
        : `${step} · Хүссэн жилийн хүү хэд вэ?`;
    }
    case "justification":
      return `${step} · Тусгай хүү олгох үндэслэлийг бичнэ үү: өрсөлдөгч банкны санал, харилцагчийн түүх, банкны бусад үйлчилгээ гэх мэт.`;
  }
}

function fieldSuggestions(field: DraftField, draft: Partial<DraftInput>): string[] {
  switch (field) {
    case "balance":
      return ["300 сая", "850 сая", "1.5 тэрбум", "Цуцлах"];
    case "termMonths":
      return TERMS.map((t) => formatTerm(t));
    case "requestedRate": {
      const standard = draft.termMonths !== undefined ? standardRateFor(draft.termMonths) : undefined;
      return standard !== undefined
        ? [0.5, 1, 1.5].map((step) => formatRate(roundRate(standard + step)))
        : ["Стандарт хүүгийн хүснэгт"];
    }
    case "justification":
      return [
        "Өрсөлдөгч банк илүү өндөр хүүгийн санал тавьсан. 5 жилийн харилцагч, цалингийн данс манайд.",
        "Хадгаламжийн гэрээ дуусч байгаа, сунгах нөхцөлөөр хүүг нэмэгдүүлэхийг хүссэн.",
      ];
    default:
      return ["Цуцлах"];
  }
}

function completedSuggestions(draft: DraftInput): string[] {
  const standard = standardRateFor(draft.termMonths) ?? draft.requestedRate;
  const lower = roundRate(draft.requestedRate - 0.3);
  const alternative = lower > standard ? lower : roundRate(Math.min(draft.requestedRate + 0.2, maxRateFor(draft.termMonths) ?? draft.requestedRate));
  const suggestions = alternative !== draft.requestedRate ? [`Хүүг ${formatRate(alternative)} болгох`] : [];
  return [...suggestions, "Цуцлах"];
}

function reaskBlocks(awaiting: DraftField | undefined, draft: Partial<DraftInput>): ChatBlock[] {
  if (awaiting) return [text(`Хүсэлтээ үргэлжлүүлье. ${question(awaiting, draft)}`)];
  return [text("Хүсэлтийн ноорог хэвээр байна — шалгаад «Илгээх» товчоор илгээнэ үү.")];
}

function describeSlot(field: DraftField, value: string | number): string {
  const label = FIELD_LABEL[field];
  switch (field) {
    case "balance":
      return `${label} ${formatMNTShort(value as number)}`;
    case "termMonths":
      return `${label} ${formatTerm(value as number)}`;
    case "requestedRate":
      return `${label} ${formatRate(value as number)}`;
    case "justification":
      return label;
    default:
      return `${label} ${value}`;
  }
}

export function draftPreview(draft: DraftInput): DraftPreview {
  const standard = standardRateFor(draft.termMonths) ?? 0;
  const type = companyLike(draft.customerName) ? "company" : "individual";
  return {
    customerName: draft.customerName.trim(),
    customerTypeLabel: type === "company" ? "Байгууллага" : "Иргэн",
    accountNumber: draft.accountNumber,
    product: productFor(type),
    balanceText: formatMNT(draft.balance),
    termText: formatTerm(draft.termMonths),
    standardRateText: formatRate(standard),
    requestedRateText: formatRate(draft.requestedRate),
    spreadText: formatSpread(roundRate(draft.requestedRate - standard)),
    annualExtraCostText: formatMNT(annualExtraCost(draft.balance, draft.requestedRate, standard)),
    justification: draft.justification.trim(),
    routeText: CHAIN.slice(1)
      .map((c) => c.title)
      .join(" → "),
  };
}

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function text(value: string, tone?: TextTone): ChatBlock {
  return tone && tone !== "default" ? { kind: "text", text: value, tone } : { kind: "text", text: value };
}

function request(req: InterestRequest, ctx: EngineContext): ChatBlock {
  return { kind: "request", request: toRequestView(req, ctx.now) };
}

function list(
  ctx: EngineContext,
  title: string,
  items: InterestRequest[],
  emptyText: string,
  options: { moreHref?: string; decideButton?: boolean } = {},
): ChatBlock {
  return {
    kind: "requestList",
    title,
    items: items.slice(0, LIST_LIMIT).map((r) => toRequestView(r, ctx.now)),
    total: items.length,
    emptyText,
    ...(options.moreHref && items.length > LIST_LIMIT ? { moreHref: options.moreHref } : {}),
    ...(options.decideButton ? { decideButton: true } : {}),
  };
}

function sortByWaiting(items: InterestRequest[], now: number): InterestRequest[] {
  return [...items].sort((a, b) => waitingMs(b, now) - waitingMs(a, now));
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
