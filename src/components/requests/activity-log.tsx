import { CircleCheck, CircleX, RotateCcw, Send, Undo2, type LucideIcon } from "lucide-react";

import type { HistoryAction } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import type { HistoryView } from "@/lib/view";

const ICON: Record<HistoryAction, LucideIcon> = {
  submitted: Send,
  resubmitted: RotateCcw,
  approved: CircleCheck,
  returned: Undo2,
  rejected: CircleX,
};

const TONE: Record<HistoryAction, string> = {
  submitted: "text-primary",
  resubmitted: "text-primary",
  approved: "text-emerald-600",
  returned: "text-violet-600",
  rejected: "text-rose-600",
};

/** Every event in the request's life, newest first (includes earlier cycles after a return). */
export function ActivityLog({ items }: { items: HistoryView[] }) {
  return (
    <ol className="space-y-4">
      {items.map((item) => {
        const Icon = ICON[item.action];
        return (
          <li key={item.key} className="flex gap-3">
            <Icon className={cn("mt-0.5 size-4 shrink-0", TONE[item.action])} aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-sm">
                <span className="font-medium">{item.actor}</span>{" "}
                <span className="text-muted-foreground">({item.levelTitle})</span> —{" "}
                <span className={cn("font-medium", TONE[item.action])}>{item.actionLabel}</span>
                {item.rateText ? <span className="text-muted-foreground"> · хүсэлт {item.rateText}</span> : null}
              </p>
              {item.comment ? <p className="mt-0.5 text-sm text-foreground/80">{item.comment}</p> : null}
              <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                {item.atText} · {item.relativeText}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
