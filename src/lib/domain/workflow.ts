import { CHAIN, levelOf, userAtLevel, userFor } from "./chain";
import { MAX_SPREAD, MIN_BALANCE, TERMS, maxRateFor, roundRate, standardRateFor } from "./rates";
import type {
  CustomerType,
  DecisionAction,
  DraftField,
  DraftInput,
  HistoryAction,
  HistoryEvent,
  InterestRequest,
  Level,
  RoleId,
} from "./types";

/** A step is overdue when it has waited longer than this at the current level. */
export const OVERDUE_MS = 24 * 60 * 60 * 1000;

export function isDecisionAction(value: unknown): value is DecisionAction {
  return value === "approve" || value === "return" || value === "reject";
}

export function spreadOf(req: Pick<InterestRequest, "requestedRate" | "standardRate">): number {
  return roundRate(req.requestedRate - req.standardRate);
}

/** Extra interest the bank pays per year compared with the standard rate. */
export function annualExtraCost(balance: number, requestedRate: number, standardRate: number): number {
  return Math.round((balance * (requestedRate - standardRate)) / 100);
}

/** True while the request is waiting on someone (a reviewer, or L1 after a return). */
export function isOpen(req: InterestRequest): boolean {
  return req.status === "pending" || req.status === "returned";
}

/** Whether `role` is the one who must act on `req` right now. */
export function canAct(req: InterestRequest, role: RoleId): boolean {
  const level = levelOf(role);
  if (req.status === "pending") return level >= 2 && level === req.currentLevel;
  if (req.status === "returned") return level === 1;
  return false;
}

/** When the current step started (the last event in the history). */
export function waitingSince(req: InterestRequest): string {
  return req.history[req.history.length - 1]?.at ?? req.createdAt;
}

export function waitingMs(req: InterestRequest, now: number): number {
  return Math.max(0, now - Date.parse(waitingSince(req)));
}

export function isOverdue(req: InterestRequest, now: number): boolean {
  return isOpen(req) && waitingMs(req, now) > OVERDUE_MS;
}

// ---------------------------------------------------------------------------
// Stepper
// ---------------------------------------------------------------------------

export type StepState = "done" | "current" | "upcoming" | "rejected" | "returned";

export interface Step {
  level: Level;
  title: string;
  person: string;
  state: StepState;
  action?: HistoryAction;
  at?: string;
  comment?: string;
  /** Only for the current step. */
  waitingMs?: number;
}

/**
 * The four chain steps for the *current cycle* (since the last submission).
 * After a return + resubmission the chain restarts at L2, so earlier decisions
 * stay in the history but no longer count as steps.
 */
export function deriveSteps(req: InterestRequest, now: number): Step[] {
  const cycleStart = findLastIndex(req.history, (e) => e.action === "submitted" || e.action === "resubmitted");
  const cycle = cycleStart >= 0 ? req.history.slice(cycleStart) : req.history;
  const submission = cycle[0];

  return CHAIN.map((chainLevel): Step => {
    const base = {
      level: chainLevel.level,
      title: chainLevel.title,
      person: userAtLevel(chainLevel.level).name,
    };

    if (chainLevel.level === 1) {
      if (req.status === "returned") {
        return { ...base, state: "current", waitingMs: waitingMs(req, now) };
      }
      return {
        ...base,
        state: "done",
        person: submission?.actor ?? req.createdBy,
        action: submission?.action,
        at: submission?.at,
        comment: submission?.comment,
      };
    }

    const decision = findLast(
      cycle,
      (e) => e.level === chainLevel.level && (e.action === "approved" || e.action === "returned" || e.action === "rejected"),
    );
    if (decision) {
      return {
        ...base,
        person: decision.actor,
        state: decision.action === "approved" ? "done" : decision.action === "rejected" ? "rejected" : "returned",
        action: decision.action,
        at: decision.at,
        comment: decision.comment,
      };
    }

    if (req.status === "pending" && req.currentLevel === chainLevel.level) {
      return { ...base, state: "current", waitingMs: waitingMs(req, now) };
    }
    return { ...base, state: "upcoming" };
  });
}

// ---------------------------------------------------------------------------
// Transitions (pure: they return a new request)
// ---------------------------------------------------------------------------

/** Why `role` may not decide on `req` right now, or null if it may. */
export function permissionError(req: InterestRequest, role: RoleId): string | null {
  if (levelOf(role) !== 1 && canAct(req, role)) return null;
  if (req.status === "approved") return `${req.id} аль хэдийн батлагдсан байна.`;
  if (req.status === "rejected") return `${req.id} аль хэдийн татгалзсан төлөвтэй байна.`;
  if (req.status === "returned") {
    return `${req.id} засварын шатанд (1-р шат) байгаа тул одоогоор шийдвэр гаргах боломжгүй.`;
  }
  const waiting = userAtLevel(req.currentLevel);
  return `${req.id} одоогоор ${req.currentLevel}-р шатанд байна. Шийдвэр гаргах: ${waiting.title} ${waiting.name}.`;
}

export function decisionError(
  req: InterestRequest,
  role: RoleId,
  action: DecisionAction,
  comment: string | undefined,
): string | null {
  const permission = permissionError(req, role);
  if (permission) return permission;
  if ((action === "return" || action === "reject") && (comment ?? "").trim().length < 5) {
    return "Буцаах эсвэл татгалзах үед шалтгааныг тайлбарт заавал бичнэ үү.";
  }
  return null;
}

export function applyDecision(
  req: InterestRequest,
  role: RoleId,
  action: DecisionAction,
  comment: string | undefined,
  at: string,
): InterestRequest {
  const user = userFor(role);
  const level = user.level;
  const event: HistoryEvent = {
    level,
    role,
    actor: user.name,
    action: action === "approve" ? "approved" : action === "return" ? "returned" : "rejected",
    comment: comment?.trim() || undefined,
    at,
  };

  let { status, currentLevel } = req;
  if (action === "approve") {
    if (level === 4) status = "approved";
    else currentLevel = (level + 1) as Level;
  } else if (action === "return") {
    status = "returned";
    currentLevel = 1;
  } else {
    status = "rejected";
  }

  return { ...req, status, currentLevel, updatedAt: at, history: [...req.history, event] };
}

export function resubmitError(
  req: InterestRequest,
  role: RoleId,
  requestedRate: number,
  comment: string | undefined,
): string | null {
  if (role !== "l1" || req.status !== "returned") {
    return "Зөвхөн буцаагдсан хүсэлтийг Бэк офисын менежер дахин илгээнэ.";
  }
  const rateError = validateField("requestedRate", requestedRate, { termMonths: req.termMonths });
  if (rateError) return rateError;
  if ((comment ?? "").trim().length < 5) return "Юуг засварласнаа тайлбарт бичнэ үү.";
  return null;
}

export function applyResubmit(
  req: InterestRequest,
  requestedRate: number,
  comment: string | undefined,
  at: string,
): InterestRequest {
  const user = userFor("l1");
  const event: HistoryEvent = {
    level: 1,
    role: "l1",
    actor: user.name,
    action: "resubmitted",
    comment: comment?.trim() || undefined,
    rate: roundRate(requestedRate),
    at,
  };
  return {
    ...req,
    requestedRate: roundRate(requestedRate),
    status: "pending",
    currentLevel: 2,
    updatedAt: at,
    history: [...req.history, event],
  };
}

/** Requests that `role` must act on now (reviewers: their level; L1: returned ones). */
export function queueFor(requests: readonly InterestRequest[], role: RoleId): InterestRequest[] {
  return requests.filter((r) => canAct(r, role));
}

export function productFor(type: CustomerType): string {
  return type === "company" ? "Байгууллагын хугацаатай хадгаламж" : "Хугацаатай хадгаламж";
}

export function companyLike(name: string): boolean {
  // No `\b`: it only knows ASCII word characters, not Cyrillic.
  return /(?:^|[\s"«])(?:ХХК|ХК|ТББ|ХЗХ|LLC)(?=$|[\s,.;"»])/u.test(name.toUpperCase());
}

export function createRequest(id: string, draft: DraftInput, at: string): InterestRequest {
  const user = userFor("l1");
  const standardRate = standardRateFor(draft.termMonths) ?? 0;
  const type = companyLike(draft.customerName) ? "company" : "individual";
  return {
    id,
    customer: { name: draft.customerName.trim(), type },
    accountNumber: draft.accountNumber,
    product: productFor(type),
    balance: draft.balance,
    termMonths: draft.termMonths,
    standardRate,
    requestedRate: roundRate(draft.requestedRate),
    justification: draft.justification.trim(),
    createdBy: user.name,
    createdAt: at,
    updatedAt: at,
    status: "pending",
    currentLevel: 2,
    history: [{ level: 1, role: "l1", actor: user.name, action: "submitted", rate: roundRate(draft.requestedRate), at }],
  };
}

// ---------------------------------------------------------------------------
// Validation (shared by the chatbot slot flow and the server actions)
// ---------------------------------------------------------------------------

export const DRAFT_FIELDS: readonly DraftField[] = [
  "customerName",
  "accountNumber",
  "balance",
  "termMonths",
  "requestedRate",
  "justification",
];

export function validateField(
  field: DraftField,
  value: unknown,
  draft: Partial<DraftInput> = {},
): string | null {
  switch (field) {
    case "customerName":
      return typeof value === "string" && value.trim().length >= 3
        ? null
        : "Харилцагчийн нэрийг бүтнээр нь бичнэ үү (жишээ: Д.Сарангэрэл).";
    case "accountNumber":
      return typeof value === "string" && /^\d{10}$/.test(value) ? null : "Дансны дугаар 10 оронтой тоо байх ёстой.";
    case "balance":
      return typeof value === "number" && Number.isFinite(value) && value >= MIN_BALANCE
        ? null
        : "Тусгай хүү хүсэх хадгаламжийн доод дүн 100 сая ₮.";
    case "termMonths":
      return typeof value === "number" && TERMS.includes(value)
        ? null
        : `Хугацаа ${TERMS.join(", ")} сарын аль нэг байна.`;
    case "requestedRate": {
      if (typeof value !== "number" || !Number.isFinite(value)) return "Хүүг тоогоор бичнэ үү (жишээ: 14.5%).";
      const standard = draft.termMonths !== undefined ? standardRateFor(draft.termMonths) : undefined;
      const max = draft.termMonths !== undefined ? maxRateFor(draft.termMonths) : undefined;
      if (standard === undefined || max === undefined) return null;
      if (value <= standard) return `Хүссэн хүү стандарт хүү ${standard.toFixed(1)}%-иас их байх ёстой.`;
      if (value > max) {
        return `Хүссэн хүү ${max.toFixed(1)}%-иас хэтрэхгүй (стандарт + ${MAX_SPREAD.toFixed(1)} нэгж хувь).`;
      }
      return null;
    }
    case "justification":
      return typeof value === "string" && value.trim().length >= 10
        ? null
        : "Үндэслэлийг арай дэлгэрэнгүй бичнэ үү (дор хаяж 10 тэмдэгт).";
  }
}

/** First validation error of a complete draft, or null. */
export function validateDraft(draft: Partial<DraftInput>): string | null {
  for (const field of DRAFT_FIELDS) {
    const error = validateField(field, draft[field], draft);
    if (error) return error;
  }
  return null;
}

export function missingFields(draft: Partial<DraftInput>): DraftField[] {
  return DRAFT_FIELDS.filter((field) => draft[field] === undefined || draft[field] === "");
}

// ---------------------------------------------------------------------------

function findLastIndex<T>(items: readonly T[], predicate: (item: T) => boolean): number {
  for (let i = items.length - 1; i >= 0; i--) if (predicate(items[i])) return i;
  return -1;
}

function findLast<T>(items: readonly T[], predicate: (item: T) => boolean): T | undefined {
  const index = findLastIndex(items, predicate);
  return index >= 0 ? items[index] : undefined;
}
