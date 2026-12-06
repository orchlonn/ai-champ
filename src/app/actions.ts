"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";

import { afterDecisionReply, afterSubmitReply, respond } from "@/lib/assistant/engine";
import type { BotReply, ChatState } from "@/lib/assistant/types";
import { isRoleId } from "@/lib/domain/chain";
import type { DraftField, DraftInput } from "@/lib/domain/types";
import {
  DRAFT_FIELDS,
  applyDecision,
  applyResubmit,
  createRequest,
  decisionError,
  isDecisionAction,
  resubmitError,
  validateDraft,
} from "@/lib/domain/workflow";
import { ROLE_COOKIE, getCurrentRole } from "@/lib/data";
import { allRequests, findRequest, insertRequest, resetStore, saveRequest } from "@/lib/store";

/**
 * Every action is a public POST endpoint: each one re-reads the acting role
 * from the cookie and re-validates its input. Mutations call `refresh()` so
 * the current screen re-renders with fresh data in the same round trip (the
 * store is uncached dynamic data, so there are no cache tags to invalidate).
 */

export interface ActionResult {
  ok: boolean;
  message: string;
  /** Follow-up chat message, for actions confirmed from a chat card. */
  reply?: BotReply;
}

export async function setRole(role: string): Promise<void> {
  if (!isRoleId(role)) return;
  (await cookies()).set(ROLE_COOKIE, role, {
    path: "/",
    sameSite: "lax",
    httpOnly: true,
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function resetDemo(): Promise<void> {
  resetStore();
  refresh();
}

export async function decide(input: { id: string; action: string; comment?: string }): Promise<ActionResult> {
  const role = await getCurrentRole();
  const id = typeof input?.id === "string" ? input.id : "";
  const action = input?.action;
  const comment = cleanText(input?.comment, 1000);
  if (!isDecisionAction(action)) return { ok: false, message: "Шийдвэрийн төрөл буруу байна." };

  const request = findRequest(id);
  if (!request) return { ok: false, message: "Хүсэлт олдсонгүй." };

  const error = decisionError(request, role, action, comment);
  if (error) return { ok: false, message: error };

  const updated = applyDecision(request, role, action, comment, new Date().toISOString());
  saveRequest(updated);
  refresh();

  const reply = afterDecisionReply(updated, action, { role, requests: allRequests(), now: Date.now() });
  return { ok: true, message: firstText(reply), reply };
}

export async function resubmit(input: { id: string; rate: string | number; comment: string }): Promise<ActionResult> {
  const role = await getCurrentRole();
  const request = findRequest(typeof input?.id === "string" ? input.id : "");
  if (!request) return { ok: false, message: "Хүсэлт олдсонгүй." };

  const rate = toNumber(input?.rate);
  const comment = cleanText(input?.comment, 1000);
  const error = resubmitError(request, role, rate ?? Number.NaN, comment);
  if (error) return { ok: false, message: error };

  const updated = applyResubmit(request, rate ?? 0, comment, new Date().toISOString());
  saveRequest(updated);
  refresh();
  return { ok: true, message: `${updated.id} засварлагдаж, 2-р шатанд дахин илгээгдлээ.` };
}

export async function submitDraft(input: DraftInput): Promise<ActionResult> {
  const role = await getCurrentRole();
  if (role !== "l1") return { ok: false, message: "Шинэ хүсэлтийг зөвхөн Бэк офисын менежер илгээнэ." };

  const draft = sanitizeDraft(input);
  const error = validateDraft(draft);
  if (error) return { ok: false, message: error };

  const created = insertRequest((id) => createRequest(id, draft as DraftInput, new Date().toISOString()));
  refresh();

  const reply = afterSubmitReply(created, { role, requests: allRequests(), now: Date.now() });
  return { ok: true, message: firstText(reply), reply };
}

/** Read-only: answers a chat message. Never changes data. */
export async function askAssistant(text: string, state: ChatState): Promise<BotReply> {
  const role = await getCurrentRole();
  return respond(cleanText(text, 2000) ?? "", { role, requests: allRequests(), now: Date.now() }, sanitizeState(state));
}

// ---------------------------------------------------------------------------
// Input sanitizing (inputs come from the browser)
// ---------------------------------------------------------------------------

function cleanText(value: unknown, max: number): string | undefined {
  return typeof value === "string" ? value.trim().slice(0, max) : undefined;
}

function toNumber(value: unknown): number | undefined {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value.replace(",", ".")) : Number.NaN;
  return Number.isFinite(n) ? n : undefined;
}

function sanitizeDraft(value: unknown): Partial<DraftInput> {
  const input = (value ?? {}) as Record<string, unknown>;
  const draft: Partial<DraftInput> = {};
  const name = cleanText(input.customerName, 120);
  if (name) draft.customerName = name;
  const account = cleanText(input.accountNumber, 20);
  if (account) draft.accountNumber = account.replace(/[\s-]/g, "");
  const justification = cleanText(input.justification, 2000);
  if (justification) draft.justification = justification;
  const balance = toNumber(input.balance);
  if (balance !== undefined) draft.balance = Math.round(balance);
  const term = toNumber(input.termMonths);
  if (term !== undefined) draft.termMonths = term;
  const rate = toNumber(input.requestedRate);
  if (rate !== undefined) draft.requestedRate = rate;
  return draft;
}

function sanitizeState(value: unknown): ChatState {
  const input = (value ?? {}) as Record<string, unknown>;
  const state: ChatState = {};
  if (input.draft && typeof input.draft === "object") state.draft = sanitizeDraft(input.draft);
  if (state.draft && DRAFT_FIELDS.includes(input.awaiting as DraftField)) state.awaiting = input.awaiting as DraftField;
  if (typeof input.focusId === "string" && /^IR-\d{4}-\d{4}$/.test(input.focusId)) state.focusId = input.focusId;
  return state;
}

function firstText(reply: BotReply): string {
  const block = reply.blocks.find((b) => b.kind === "text");
  return block?.kind === "text" ? block.text : "Амжилттай.";
}
