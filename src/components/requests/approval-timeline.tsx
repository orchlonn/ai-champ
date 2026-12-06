import { Circle, CircleCheck, CircleX, Clock3, PencilLine, Send, Undo2, type LucideIcon } from "lucide-react";

import type { StepState } from "@/lib/domain/workflow";
import { cn } from "@/lib/utils";
import type { StepView } from "@/lib/view";

const ICON: Record<StepState, LucideIcon> = {
  done: CircleCheck,
  current: Clock3,
  upcoming: Circle,
  rejected: CircleX,
  returned: Undo2,
};

const ICON_STYLE: Record<StepState, string> = {
  done: "bg-emerald-50 text-emerald-600 ring-emerald-200",
  current: "bg-amber-50 text-amber-600 ring-amber-300",
  upcoming: "bg-muted text-muted-foreground ring-border",
  rejected: "bg-rose-50 text-rose-600 ring-rose-200",
  returned: "bg-violet-50 text-violet-600 ring-violet-200",
};

const LABEL_STYLE: Record<StepState, string> = {
  done: "text-emerald-700",
  current: "text-amber-700",
  upcoming: "text-muted-foreground",
  rejected: "text-rose-700",
  returned: "text-violet-700",
};

/** Vertical approval chain: who decided what, when, and who is next. */
export function ApprovalTimeline({ steps, compact = false }: { steps: StepView[]; compact?: boolean }) {
  return (
    <ol className="relative">
      {steps.map((step, index) => {
        const isLast = index === steps.length - 1;
        const Icon =
          step.level === 1 ? (step.state === "current" ? PencilLine : Send) : ICON[step.state];
        const state: StepState = step.level === 1 && step.state === "current" ? "returned" : step.state;
        return (
          <li key={step.level} className={cn("relative flex gap-3", isLast ? "" : compact ? "pb-3" : "pb-5")}>
            {!isLast ? (
              <span
                aria-hidden
                className={cn(
                  "absolute top-8 bottom-0 left-[15px] w-px",
                  steps[index + 1].state === "upcoming" ? "bg-border" : "bg-emerald-300",
                )}
              />
            ) : null}
            <span
              className={cn(
                "relative z-10 grid size-8 shrink-0 place-items-center rounded-full ring-1",
                ICON_STYLE[state],
                step.state === "current" && "ring-2",
              )}
            >
              <Icon className="size-4" aria-hidden />
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                <p className="text-sm font-medium">
                  <span className="text-muted-foreground tabular-nums">{step.level}.</span> {step.title}
                </p>
                {step.atText ? <time className="text-xs text-muted-foreground tabular-nums">{step.atText}</time> : null}
              </div>
              <p className="text-sm">
                <span className="text-muted-foreground">{step.person}</span>
                <span className="text-muted-foreground"> · </span>
                <span className={cn("font-medium", LABEL_STYLE[state])}>{step.label}</span>
                {step.waitingText ? <span className="text-muted-foreground"> · {step.waitingText}</span> : null}
              </p>
              {step.comment && !compact ? (
                <p className="mt-1.5 rounded-md border-l-2 border-border bg-muted/50 px-2.5 py-1.5 text-sm text-foreground/90">
                  {step.comment}
                </p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
