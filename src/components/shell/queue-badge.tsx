import { getCurrentRole, getSnapshot } from "@/lib/data";
import { queueFor } from "@/lib/domain/workflow";
import { cn } from "@/lib/utils";

/** Number of requests waiting on the acting role. Render inside <Suspense>. */
export async function QueueBadge({ className }: { className?: string }) {
  const [role, { requests }] = await Promise.all([getCurrentRole(), getSnapshot()]);
  const count = queueFor(requests, role).length;
  if (count === 0) return null;
  return (
    <span
      title={`Танаас хүлээгдэж буй: ${count}`}
      className={cn(
        "ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-400 px-1.5 text-[11px] font-semibold tabular-nums text-amber-950",
        className,
      )}
    >
      {count}
      <span className="sr-only"> хүсэлт танаас хүлээгдэж байна</span>
    </span>
  );
}
