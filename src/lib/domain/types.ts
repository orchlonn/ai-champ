/** Demo role = approval level. L1 submits; L2–L4 approve in order. */
export type RoleId = "l1" | "l2" | "l3" | "l4";
export type Level = 1 | 2 | 3 | 4;

/**
 * pending  – waiting for a decision at `currentLevel` (2–4)
 * returned – sent back to L1 for revision (`currentLevel` = 1)
 * approved – approved by L4 (final)
 * rejected – rejected at some level (final)
 */
export type RequestStatus = "pending" | "approved" | "rejected" | "returned";

export type HistoryAction = "submitted" | "approved" | "returned" | "rejected" | "resubmitted";

/** What a reviewer (L2–L4) can decide. */
export type DecisionAction = "approve" | "return" | "reject";

export type CustomerType = "individual" | "company";

export interface DemoUser {
  role: RoleId;
  level: Level;
  name: string;
  title: string;
  initials: string;
}

export interface HistoryEvent {
  level: Level;
  role: RoleId;
  actor: string;
  action: HistoryAction;
  comment?: string;
  /** Requested rate at the time of a (re)submission. */
  rate?: number;
  at: string;
}

export interface InterestRequest {
  id: string;
  customer: { name: string; type: CustomerType };
  accountNumber: string;
  product: string;
  balance: number;
  termMonths: number;
  standardRate: number;
  requestedRate: number;
  justification: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  status: RequestStatus;
  currentLevel: Level;
  history: HistoryEvent[];
}

/** What L1 fills in to create a request (via the chatbot). */
export interface DraftInput {
  customerName: string;
  accountNumber: string;
  balance: number;
  termMonths: number;
  requestedRate: number;
  justification: string;
}

export type DraftField = keyof DraftInput;
