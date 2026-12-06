/**
 * Serializable, preformatted view models shared by the status screens and the
 * chatbot cards. Built on the server (where `now` is known) so client
 * components never read the clock.
 */
import { CHAIN, levelTitle, userAtLevel } from "./domain/chain";
import { MAX_SPREAD, MIN_BALANCE, STANDARD_RATES, maxRateFor } from "./domain/rates";
import type { CustomerType, HistoryAction, InterestRequest, Level, RequestStatus } from "./domain/types";
import {
  annualExtraCost,
  deriveSteps,
  isOverdue,
  spreadOf,
  waitingMs,
  type StepState,
} from "./domain/workflow";
import {
  formatDateTime,
  formatDuration,
  formatMNT,
  formatMNTShort,
  formatRate,
  formatRelative,
  formatSpread,
  formatSpreadShort,
  formatTerm,
} from "./format";

export const STATUS_LABEL: Record<RequestStatus, string> = {
  pending: "Хянагдаж буй",
  approved: "Батлагдсан",
  rejected: "Татгалзсан",
  returned: "Буцаагдсан",
};

export const ACTION_LABEL: Record<HistoryAction, string> = {
  submitted: "Илгээсэн",
  resubmitted: "Засварлаж дахин илгээсэн",
  approved: "Баталсан",
  returned: "Буцаасан",
  rejected: "Татгалзсан",
};

const STEP_LABEL: Record<StepState, string> = {
  done: "Баталсан",
  current: "Хүлээгдэж байна",
  upcoming: "Дараагийн шат",
  rejected: "Татгалзсан",
  returned: "Буцаасан",
};

export interface StepView {
  level: Level;
  title: string;
  person: string;
  state: StepState;
  label: string;
  atText?: string;
  comment?: string;
  waitingText?: string;
}

export interface HistoryView {
  key: string;
  level: Level;
  levelTitle: string;
  actor: string;
  action: HistoryAction;
  actionLabel: string;
  comment?: string;
  rateText?: string;
  atText: string;
  relativeText: string;
}

export interface RequestView {
  id: string;
  customerName: string;
  customerType: CustomerType;
  accountNumber: string;
  product: string;
  balance: number;
  balanceText: string;
  balanceShort: string;
  termText: string;
  standardRateText: string;
  requestedRateText: string;
  spread: number;
  spreadText: string;
  spreadShort: string;
  annualExtraCostText: string;
  status: RequestStatus;
  statusLabel: string;
  currentLevel: Level;
  /** "2/4 · Ахлах менежер", "Засварлах (1-р шат)", "Батлагдсан" … */
  stageText: string;
  /** Who must act now (open requests only). */
  waitingOn?: string;
  waitingText?: string;
  overdue: boolean;
  createdBy: string;
  createdAtText: string;
  updatedRelative: string;
  justification: string;
  /** Latest reviewer comment (why it was returned/rejected, or an approval note). */
  latestNote?: { actor: string; levelTitle: string; actionLabel: string; text: string };
  steps: StepView[];
}

export function toRequestView(req: InterestRequest, now: number): RequestView {
  const spread = spreadOf(req);
  const open = req.status === "pending" || req.status === "returned";
  const steps = deriveSteps(req, now).map(
    (step): StepView => ({
      level: step.level,
      title: step.title,
      person: step.person,
      state: step.state,
      label:
        step.level === 1 && step.state === "done"
          ? ACTION_LABEL[step.action ?? "submitted"]
          : step.level === 1 && step.state === "current"
            ? "Засварлах шаардлагатай"
            : STEP_LABEL[step.state],
      atText: step.at ? formatDateTime(step.at) : undefined,
      comment: step.comment,
      waitingText: step.waitingMs !== undefined ? formatDuration(step.waitingMs) : undefined,
    }),
  );

  let stageText: string;
  if (req.status === "pending") stageText = `${req.currentLevel}/4 · ${levelTitle(req.currentLevel)}`;
  else if (req.status === "returned") stageText = "1/4 · Засварт буцсан";
  else if (req.status === "approved") stageText = "4/4 · Эцэслэн батлагдсан";
  else {
    const rejectedAt = steps.find((s) => s.state === "rejected");
    stageText = rejectedAt ? `${rejectedAt.level}/4 дээр татгалзсан` : "Татгалзсан";
  }

  const waitingUser = open ? userAtLevel(req.currentLevel) : undefined;
  const noted = [...req.history].reverse().find((e) => e.level > 1 && e.comment);

  return {
    id: req.id,
    customerName: req.customer.name,
    customerType: req.customer.type,
    accountNumber: req.accountNumber,
    product: req.product,
    balance: req.balance,
    balanceText: formatMNT(req.balance),
    balanceShort: formatMNTShort(req.balance),
    termText: formatTerm(req.termMonths),
    standardRateText: formatRate(req.standardRate),
    requestedRateText: formatRate(req.requestedRate),
    spread,
    spreadText: formatSpread(spread),
    spreadShort: formatSpreadShort(spread),
    annualExtraCostText: formatMNT(annualExtraCost(req.balance, req.requestedRate, req.standardRate)),
    status: req.status,
    statusLabel: STATUS_LABEL[req.status],
    currentLevel: req.currentLevel,
    stageText,
    waitingOn: waitingUser ? `${waitingUser.title} ${waitingUser.name}` : undefined,
    waitingText: open ? formatDuration(waitingMs(req, now)) : undefined,
    overdue: isOverdue(req, now),
    createdBy: req.createdBy,
    createdAtText: formatDateTime(req.createdAt),
    updatedRelative: formatRelative(req.updatedAt, now),
    justification: req.justification,
    latestNote:
      noted && noted.comment
        ? {
            actor: noted.actor,
            levelTitle: levelTitle(noted.level),
            actionLabel: ACTION_LABEL[noted.action],
            text: noted.comment,
          }
        : undefined,
    steps,
  };
}

export function toHistoryView(req: InterestRequest, now: number): HistoryView[] {
  return [...req.history].reverse().map((event, index) => ({
    key: `${event.at}-${index}`,
    level: event.level,
    levelTitle: levelTitle(event.level),
    actor: event.actor,
    action: event.action,
    actionLabel: ACTION_LABEL[event.action],
    comment: event.comment,
    rateText: event.rate !== undefined ? formatRate(event.rate) : undefined,
    atText: formatDateTime(event.at),
    relativeText: formatRelative(event.at, now),
  }));
}

// ---------------------------------------------------------------------------
// Reference data views (chain, rates)
// ---------------------------------------------------------------------------

export interface ChainLevelView {
  level: Level;
  title: string;
  person: string;
  duty: string;
}

export function chainView(): ChainLevelView[] {
  return CHAIN.map((c) => ({ level: c.level, title: c.title, person: userAtLevel(c.level).name, duty: c.duty }));
}

export interface RateRowView {
  termText: string;
  standardText: string;
  maxText: string;
}

export interface RatesView {
  rows: RateRowView[];
  minBalanceText: string;
  maxSpreadText: string;
}

export function ratesView(): RatesView {
  return {
    rows: STANDARD_RATES.map((r) => ({
      termText: formatTerm(r.termMonths),
      standardText: formatRate(r.rate),
      maxText: formatRate(maxRateFor(r.termMonths) ?? r.rate),
    })),
    minBalanceText: formatMNTShort(MIN_BALANCE),
    maxSpreadText: formatSpread(MAX_SPREAD),
  };
}

// ---------------------------------------------------------------------------
// Summary statistics
// ---------------------------------------------------------------------------

export interface SummaryView {
  total: number;
  pending: number;
  returned: number;
  approved: number;
  rejected: number;
  overdue: number;
  byLevel: { level: Level; title: string; count: number }[];
  avgDecisionText: string;
  approvedVolumeText: string;
  approvedExtraCostText: string;
  longestWaiting?: { id: string; customerName: string; waitingText: string; stageText: string };
}

export function summaryView(requests: InterestRequest[], now: number): SummaryView {
  const count = (status: RequestStatus) => requests.filter((r) => r.status === status).length;

  const finished = requests.filter((r) => r.status === "approved" || r.status === "rejected");
  const avgMs =
    finished.length > 0
      ? finished.reduce((sum, r) => sum + (Date.parse(r.updatedAt) - Date.parse(r.createdAt)), 0) / finished.length
      : 0;

  const approved = requests.filter((r) => r.status === "approved");
  const open = requests
    .filter((r) => r.status === "pending" || r.status === "returned")
    .sort((a, b) => waitingMs(b, now) - waitingMs(a, now));
  const longest = open[0] ? toRequestView(open[0], now) : undefined;

  return {
    total: requests.length,
    pending: count("pending"),
    returned: count("returned"),
    approved: approved.length,
    rejected: count("rejected"),
    overdue: requests.filter((r) => isOverdue(r, now)).length,
    byLevel: CHAIN.slice(1).map((c) => ({
      level: c.level,
      title: c.title,
      count: requests.filter((r) => r.status === "pending" && r.currentLevel === c.level).length,
    })),
    avgDecisionText: finished.length > 0 ? formatDuration(avgMs) : "—",
    approvedVolumeText: formatMNTShort(approved.reduce((sum, r) => sum + r.balance, 0)),
    approvedExtraCostText: formatMNTShort(
      approved.reduce((sum, r) => sum + annualExtraCost(r.balance, r.requestedRate, r.standardRate), 0),
    ),
    longestWaiting: longest
      ? {
          id: longest.id,
          customerName: longest.customerName,
          waitingText: longest.waitingText ?? "",
          stageText: longest.stageText,
        }
      : undefined,
  };
}
