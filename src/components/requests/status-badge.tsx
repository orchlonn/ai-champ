import { AlarmClock } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import type { RequestStatus } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import { STATUS_LABEL } from "@/lib/view";

// Literal class strings so Tailwind can see them.
const BADGE: Record<RequestStatus, string> = {
  pending: "border-amber-200 bg-amber-50 text-amber-800",
  approved: "border-emerald-200 bg-emerald-50 text-emerald-800",
  rejected: "border-rose-200 bg-rose-50 text-rose-800",
  returned: "border-violet-200 bg-violet-50 text-violet-800",
};

const DOT: Record<RequestStatus, string> = {
  pending: "bg-amber-500",
  approved: "bg-emerald-500",
  rejected: "bg-rose-500",
  returned: "bg-violet-500",
};

export function StatusBadge({ status, className }: { status: RequestStatus; className?: string }) {
  return (
    <Badge variant="outline" className={cn("gap-1.5 font-medium", BADGE[status], className)}>
      <span aria-hidden className={cn("size-1.5 rounded-full", DOT[status])} />
      {STATUS_LABEL[status]}
    </Badge>
  );
}

export function OverdueMark({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span
      className={cn("inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap text-rose-600", className)}
      title="Нэг шатанд 24 цагаас удаж байна"
    >
      <AlarmClock className="size-3.5" aria-hidden />
      {compact ? <span className="sr-only">Хугацаа хэтэрсэн</span> : "Хугацаа хэтэрсэн"}
    </span>
  );
}
