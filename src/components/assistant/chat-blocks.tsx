import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { ApprovalTimeline } from "@/components/requests/approval-timeline";
import { StageDots } from "@/components/requests/stage-dots";
import { OverdueMark, StatusBadge } from "@/components/requests/status-badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ChainLevelView, RatesView, RequestView, SummaryView } from "@/lib/view";

/** Read-only chat cards. Plain components: rendered inside the client chat panel. */

export function CardShell({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("overflow-hidden rounded-xl border bg-card text-sm shadow-xs", className)}>{children}</div>;
}

function CardTitleRow({ title, aside }: { title: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b bg-muted/30 px-4 py-2.5">
      <p className="font-semibold">{title}</p>
      {aside ? <div className="text-xs text-muted-foreground">{aside}</div> : null}
    </div>
  );
}

export function RequestCard({ request: r }: { request: RequestView }) {
  const showNote = r.latestNote && (r.status === "returned" || r.status === "rejected");
  return (
    <CardShell>
      <div className="flex items-start justify-between gap-3 px-4 pt-3.5">
        <div className="min-w-0">
          <p className="font-mono text-xs text-muted-foreground">{r.id}</p>
          <p className="truncate font-semibold">{r.customerName}</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <StatusBadge status={r.status} />
          {r.overdue ? <OverdueMark /> : null}
        </div>
      </div>
      <dl className="grid grid-cols-3 gap-2 px-4 pt-3">
        <Fact label="Дүн">{r.balanceShort}</Fact>
        <Fact label="Хугацаа">{r.termText}</Fact>
        <Fact label="Хүү">
          {r.requestedRateText} <span className="font-normal text-muted-foreground">({r.spreadShort})</span>
        </Fact>
      </dl>
      <div className="mx-4 mt-3 rounded-lg bg-muted/40 p-3">
        <ApprovalTimeline steps={r.steps} compact />
      </div>
      {showNote && r.latestNote ? (
        <p className="mx-4 mt-3 border-l-2 border-border pl-3 text-foreground/85">
          «{r.latestNote.text}»
          <span className="block text-xs text-muted-foreground">
            — {r.latestNote.levelTitle} {r.latestNote.actor}
          </span>
        </p>
      ) : null}
      <div className="flex justify-end px-4 py-3">
        <Link
          href={`/requests/${r.id}`}
          className="inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
        >
          Дэлгэрэнгүй харах <ArrowRight className="size-3.5" />
        </Link>
      </div>
    </CardShell>
  );
}

export function RequestListCard({
  title,
  items,
  total,
  emptyText,
  moreHref,
  decideButton,
  onSend,
}: {
  title: string;
  items: RequestView[];
  total: number;
  emptyText: string;
  moreHref?: string;
  decideButton?: boolean;
  onSend: (text: string) => void;
}) {
  return (
    <CardShell>
      <CardTitleRow title={title} aside={<span className="tabular-nums">{total} хүсэлт</span>} />
      {items.length === 0 ? (
        <p className="px-4 py-6 text-center text-muted-foreground">{emptyText || "Хүсэлт алга."}</p>
      ) : (
        <ul className="divide-y">
          {items.map((r) => (
            <li key={r.id} className="flex items-center gap-3 px-4 py-2.5">
              <Link href={`/requests/${r.id}`} className="group min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="font-mono text-xs text-muted-foreground">{r.id}</span>
                  {r.overdue ? <OverdueMark compact /> : null}
                </span>
                <span className="block truncate font-medium group-hover:text-primary">{r.customerName}</span>
                <span className="block text-xs text-muted-foreground tabular-nums">
                  {r.balanceShort} · {r.termText} · {r.requestedRateText} ({r.spreadShort})
                </span>
              </Link>
              <div className="hidden shrink-0 flex-col items-end gap-1 sm:flex">
                <StageDots steps={r.steps} />
                <span className="text-xs text-muted-foreground">
                  {r.waitingText && (r.status === "pending" || r.status === "returned")
                    ? `${r.waitingText} хүлээж байна`
                    : r.stageText}
                </span>
              </div>
              {decideButton ? (
                <Button size="sm" variant="outline" className="shrink-0" onClick={() => onSend(`${r.id} төлөв`)}>
                  Шийдвэрлэх
                </Button>
              ) : (
                <StatusBadge status={r.status} className="shrink-0" />
              )}
            </li>
          ))}
        </ul>
      )}
      {moreHref ? (
        <Link
          href={moreHref}
          className="block border-t px-4 py-2 text-center font-medium text-primary transition-colors hover:bg-muted/50"
        >
          Бүгдийг жагсаалтаас харах ({total})
        </Link>
      ) : null}
    </CardShell>
  );
}

export function ChainCard({ levels }: { levels: ChainLevelView[] }) {
  return (
    <CardShell>
      <CardTitleRow title="Батлах шат дамжлага" aside="Дарааллаар, алгасахгүй" />
      <ol className="space-y-0 p-4">
        {levels.map((level, index) => (
          <li key={level.level} className="relative flex gap-3 pb-4 last:pb-0">
            {index < levels.length - 1 ? (
              <span aria-hidden className="absolute top-7 bottom-0 left-[13px] w-px bg-border" />
            ) : null}
            <span className="relative z-10 grid size-7 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-semibold text-primary tabular-nums">
              {level.level}
            </span>
            <div className="min-w-0 pt-0.5">
              <p className="font-medium">
                {level.title} <span className="font-normal text-muted-foreground">· {level.person}</span>
              </p>
              <p className="text-muted-foreground">{level.duty}</p>
            </div>
          </li>
        ))}
      </ol>
    </CardShell>
  );
}

export function RatesCard({ rates }: { rates: RatesView }) {
  return (
    <CardShell>
      <CardTitleRow title="Стандарт хүүгийн хүснэгт" aside="Жилийн хүү, ₮" />
      <table className="w-full">
        <thead>
          <tr className="border-b text-xs text-muted-foreground">
            <th className="px-4 py-2 text-left font-medium">Хугацаа</th>
            <th className="px-4 py-2 text-right font-medium">Стандарт</th>
            <th className="px-4 py-2 text-right font-medium">Дээд хязгаар</th>
          </tr>
        </thead>
        <tbody className="divide-y tabular-nums">
          {rates.rows.map((row) => (
            <tr key={row.termText}>
              <td className="px-4 py-2">{row.termText}</td>
              <td className="px-4 py-2 text-right font-medium">{row.standardText}</td>
              <td className="px-4 py-2 text-right text-muted-foreground">{row.maxText}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="border-t bg-muted/30 px-4 py-2.5 text-xs text-muted-foreground">
        Доод дүн {rates.minBalanceText} · Хамгийн их зөрүү {rates.maxSpreadText} · Демо утгууд
      </p>
    </CardShell>
  );
}

export function SummaryCard({ summary: s }: { summary: SummaryView }) {
  const maxLevel = Math.max(1, ...s.byLevel.map((l) => l.count));
  return (
    <CardShell>
      <CardTitleRow title="Ерөнхий тойм" aside={`Нийт ${s.total} хүсэлт`} />
      <div className="grid grid-cols-2 gap-px bg-border sm:grid-cols-4">
        <Stat label="Хянагдаж буй" value={s.pending} tone="text-amber-700" />
        <Stat label="Батлагдсан" value={s.approved} tone="text-emerald-700" />
        <Stat label="Буцаагдсан" value={s.returned} tone="text-violet-700" />
        <Stat label="Татгалзсан" value={s.rejected} tone="text-rose-700" />
      </div>
      <div className="grid gap-4 p-4 sm:grid-cols-2">
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground">Шат бүрт хүлээгдэж буй</p>
          {s.byLevel.map((level) => (
            <div key={level.level} className="flex items-center gap-2">
              <span className="w-28 shrink-0 truncate text-xs">
                {level.level}. {level.title}
              </span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                <span
                  className="block h-full rounded-full bg-amber-400"
                  style={{ width: `${(level.count / maxLevel) * 100}%` }}
                />
              </span>
              <span className="w-4 text-right text-xs font-medium tabular-nums">{level.count}</span>
            </div>
          ))}
        </div>
        <dl className="space-y-1.5 text-xs">
          <SummaryRow label="Хугацаа хэтэрсэн">
            <span className={s.overdue > 0 ? "font-medium text-rose-600" : undefined}>{s.overdue}</span>
          </SummaryRow>
          <SummaryRow label="Дундаж шийдвэрийн хугацаа">{s.avgDecisionText}</SummaryRow>
          <SummaryRow label="Батлагдсан нийт дүн">{s.approvedVolumeText}</SummaryRow>
          <SummaryRow label="Жилийн нэмэлт хүүгийн зардал">{s.approvedExtraCostText}</SummaryRow>
        </dl>
      </div>
      {s.longestWaiting ? (
        <Link
          href={`/requests/${s.longestWaiting.id}`}
          className="flex items-center justify-between gap-3 border-t px-4 py-2.5 transition-colors hover:bg-muted/50"
        >
          <span className="min-w-0">
            <span className="block text-xs text-muted-foreground">Хамгийн удаан хүлээж буй</span>
            <span className="block truncate font-medium">
              {s.longestWaiting.id} · {s.longestWaiting.customerName}
            </span>
          </span>
          <span className="shrink-0 text-right text-xs text-muted-foreground">
            {s.longestWaiting.waitingText}
            <span className="block">{s.longestWaiting.stageText}</span>
          </span>
        </Link>
      ) : null}
    </CardShell>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="truncate font-medium tabular-nums">{children}</dd>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="bg-card px-4 py-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("text-xl font-semibold tabular-nums", tone)}>{value}</p>
    </div>
  );
}

function SummaryRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium tabular-nums">{children}</dd>
    </div>
  );
}
