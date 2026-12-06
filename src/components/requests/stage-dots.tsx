import { Fragment } from "react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { StepState } from "@/lib/domain/workflow";
import { cn } from "@/lib/utils";
import type { StepView } from "@/lib/view";

const DOT: Record<StepState, string> = {
  done: "border-emerald-500 bg-emerald-500",
  current: "border-amber-500 bg-amber-400 ring-4 ring-amber-400/25",
  upcoming: "border-slate-300 bg-background",
  rejected: "border-rose-500 bg-rose-500",
  returned: "border-violet-500 bg-violet-500",
};

/** Four-dot progress through the approval chain, with a tooltip per level. */
export function StageDots({ steps, className }: { steps: StepView[]; className?: string }) {
  return (
    <div className={cn("flex items-center", className)} aria-hidden>
      {steps.map((step, index) => (
        <Fragment key={step.level}>
          {index > 0 ? (
            <span className={cn("h-0.5 w-3", step.state === "upcoming" ? "bg-slate-200" : "bg-emerald-400")} />
          ) : null}
          <Tooltip>
            <TooltipTrigger asChild>
              <span
                className={cn(
                  "size-2.5 shrink-0 rounded-full border-2",
                  DOT[step.state],
                  step.level === 1 && step.state === "current" && "border-violet-500 bg-violet-400 ring-violet-400/25",
                )}
              />
            </TooltipTrigger>
            <TooltipContent side="top" className="max-w-64">
              <p className="font-medium">
                {step.level}-р шат · {step.title}
              </p>
              <p className="opacity-80">
                {step.person} — {step.label}
                {step.atText ? ` · ${step.atText}` : ""}
                {step.waitingText ? ` · ${step.waitingText}` : ""}
              </p>
            </TooltipContent>
          </Tooltip>
        </Fragment>
      ))}
    </div>
  );
}
