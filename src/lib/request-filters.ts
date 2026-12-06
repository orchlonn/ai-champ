import type { InterestRequest, RoleId } from "./domain/types";
import { canAct, waitingMs } from "./domain/workflow";
import { fold } from "./assistant/parse";

export type StatusTab = "all" | "mine" | "active" | "returned" | "approved" | "rejected";

export const STATUS_TABS: readonly { id: StatusTab; label: string }[] = [
  { id: "mine", label: "Надаас хүлээгдэж буй" },
  { id: "all", label: "Бүгд" },
  { id: "active", label: "Хянагдаж буй" },
  { id: "returned", label: "Буцаагдсан" },
  { id: "approved", label: "Батлагдсан" },
  { id: "rejected", label: "Татгалзсан" },
];

export function parseStatusTab(value: unknown): StatusTab | undefined {
  return STATUS_TABS.find((tab) => tab.id === value)?.id;
}

/** Reviewers land on their own queue; L1 on everything. */
export function defaultTab(role: RoleId): StatusTab {
  return role === "l1" ? "all" : "mine";
}

export function matchesTab(req: InterestRequest, tab: StatusTab, role: RoleId): boolean {
  switch (tab) {
    case "all":
      return true;
    case "mine":
      return canAct(req, role);
    case "active":
      return req.status === "pending";
    default:
      return req.status === tab;
  }
}

/** Matches id ("0142", "IR-2026-0142"), customer name, or account number. */
export function matchesQuery(req: InterestRequest, query: string): boolean {
  const q = fold(query);
  if (!q) return true;
  const digits = query.replace(/\D/g, "");
  return (
    fold(req.id).includes(q) ||
    fold(req.customer.name).includes(q) ||
    (digits.length >= 3 && (req.accountNumber.includes(digits) || req.id.replace(/\D/g, "").endsWith(digits)))
  );
}

export function filterRequests(
  requests: readonly InterestRequest[],
  tab: StatusTab,
  query: string,
  role: RoleId,
  now: number,
): InterestRequest[] {
  const rows = requests.filter((r) => matchesTab(r, tab, role) && matchesQuery(r, query));
  // Queues are worked oldest-waiting first; history lists show latest activity first.
  if (tab === "mine" || tab === "active") rows.sort((a, b) => waitingMs(b, now) - waitingMs(a, now));
  return rows;
}
