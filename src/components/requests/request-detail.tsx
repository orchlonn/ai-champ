import { BotMessageSquare, CircleCheck, CircleX, Clock3, Undo2 } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentRole, getRequestOrNotFound } from "@/lib/data";
import { userAtLevel, userFor } from "@/lib/domain/chain";
import { maxRateFor } from "@/lib/domain/rates";
import type { Level } from "@/lib/domain/types";
import { permissionError } from "@/lib/domain/workflow";
import { toHistoryView, toRequestView, type RequestView } from "@/lib/view";

import { ActivityLog } from "./activity-log";
import { ApprovalTimeline } from "./approval-timeline";
import { DecisionPanel } from "./decision-panel";
import { CustomerIcon } from "./requests-table";
import { ResubmitPanel } from "./resubmit-panel";
import { OverdueMark, StatusBadge } from "./status-badge";

/** Awaits the route params and the store. Render inside <Suspense>. */
export async function RequestDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [{ now, request }, role] = await Promise.all([getRequestOrNotFound(id), getCurrentRole()]);
  const view = toRequestView(request, now);
  const history = toHistoryView(request, now);
  const user = userFor(role);
  const canDecide = role !== "l1" && permissionError(request, role) === null;
  const canResubmit = role === "l1" && request.status === "returned";

  const nextLevel = (user.level + 1) as Level;
  const approveHint =
    user.level === 4
      ? "хүсэлт эцэслэн батлагдана."
      : `хүсэлт дараагийн шат руу шилжинэ: ${userAtLevel(nextLevel).title} ${userAtLevel(nextLevel).name}.`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <CustomerIcon type={view.customerType} className="mt-1 size-11" />
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm text-muted-foreground">{view.id}</span>
              <StatusBadge status={view.status} />
              {view.overdue ? <OverdueMark /> : null}
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-balance">{view.customerName}</h1>
            <p className="text-sm text-muted-foreground">
              Үүсгэсэн: {view.createdBy} · {view.createdAtText} · Шинэчилсэн: {view.updatedRelative}
            </p>
          </div>
        </div>
        <Button variant="outline" asChild>
          <Link href={`/assistant?q=${view.id}`}>
            <BotMessageSquare />
            Туслахаас асуух
          </Link>
        </Button>
      </div>

      <StatusBanner view={view} mine={canDecide || canResubmit} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-6">
          {canDecide ? (
            <DecisionPanel
              key={request.updatedAt}
              requestId={view.id}
              roleText={`${user.title} (${user.level}-р шат)`}
              approveHint={approveHint}
            />
          ) : null}
          {canResubmit ? (
            <ResubmitPanel
              key={request.updatedAt}
              requestId={view.id}
              termMonths={request.termMonths}
              standardRate={request.standardRate}
              maxRate={maxRateFor(request.termMonths) ?? request.requestedRate}
              currentRate={request.requestedRate}
            />
          ) : null}

          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Харилцагч ба данс</CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="space-y-3 text-sm">
                  <Row label="Харилцагч">{view.customerName}</Row>
                  <Row label="Төрөл">{view.customerType === "company" ? "Байгууллага" : "Иргэн"}</Row>
                  <Row label="Дансны дугаар">
                    <span className="font-mono">{view.accountNumber}</span>
                  </Row>
                  <Row label="Бүтээгдэхүүн">{view.product}</Row>
                  <Row label="Хадгаламжийн дүн">
                    <span className="font-medium tabular-nums">{view.balanceText}</span>
                  </Row>
                  <Row label="Хугацаа">{view.termText}</Row>
                </dl>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Хүүгийн мэдээлэл</CardTitle>
                <CardDescription>Жилийн хүү, стандарттай харьцуулсан</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-baseline gap-2 tabular-nums">
                  <span className="text-lg text-muted-foreground line-through decoration-1">{view.standardRateText}</span>
                  <span className="text-muted-foreground">→</span>
                  <span className="text-3xl font-semibold tracking-tight">{view.requestedRateText}</span>
                  <span className="rounded bg-primary/10 px-1.5 py-0.5 text-xs font-medium text-primary">
                    {view.spreadShort}
                  </span>
                </div>
                <Separator />
                <dl className="space-y-3 text-sm">
                  <Row label="Стандарт хүү">{view.standardRateText}</Row>
                  <Row label="Хүссэн хүү">{view.requestedRateText}</Row>
                  <Row label="Зөрүү">{view.spreadText}</Row>
                  <Row label="Жилийн нэмэлт зардал" hint="Дүн × зөрүү, 1 жилээр">
                    <span className="font-medium tabular-nums">{view.annualExtraCostText}</span>
                  </Row>
                </dl>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Үндэслэл</CardTitle>
              <CardDescription>Бэк офисын менежерийн тайлбар</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm leading-relaxed text-pretty">{view.justification}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Үйл явдлын түүх</CardTitle>
              <CardDescription>Хүсэлтэд хийгдсэн бүх үйлдэл, сүүлийнх нь эхэндээ</CardDescription>
            </CardHeader>
            <CardContent>
              <ActivityLog items={history} />
            </CardContent>
          </Card>
        </div>

        <div className="lg:sticky lg:top-20 lg:self-start">
          <Card>
            <CardHeader>
              <CardTitle>Батлах шат дамжлага</CardTitle>
              <CardDescription>{view.stageText}</CardDescription>
            </CardHeader>
            <CardContent>
              <ApprovalTimeline steps={view.steps} />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function StatusBanner({ view, mine }: { view: RequestView; mine: boolean }) {
  const note = view.latestNote;
  switch (view.status) {
    case "pending":
      return mine ? (
        <Alert variant="warning">
          <Clock3 />
          <AlertTitle>Таны шийдвэрийг хүлээж байна</AlertTitle>
          <AlertDescription>
            {view.stageText} · {view.waitingText} хүлээсэн{view.overdue ? " — 24 цагийн хугацаа хэтэрсэн." : "."}
          </AlertDescription>
        </Alert>
      ) : (
        <Alert variant="info">
          <Clock3 />
          <AlertTitle>Хянагдаж байна · {view.stageText}</AlertTitle>
          <AlertDescription>
            Шийдвэр гаргах: {view.waitingOn} · {view.waitingText} хүлээж байна.
          </AlertDescription>
        </Alert>
      );
    case "returned":
      return (
        <Alert variant="warning" className="border-violet-200 bg-violet-50 text-violet-900 [&>svg]:text-violet-600">
          <Undo2 />
          <AlertTitle>Засварт буцаагдсан{mine ? " — таны засварыг хүлээж байна" : ""}</AlertTitle>
          {note ? (
            <AlertDescription className="text-violet-900/80">
              {note.levelTitle} {note.actor}: «{note.text}»
            </AlertDescription>
          ) : null}
        </Alert>
      );
    case "approved":
      return (
        <Alert variant="success">
          <CircleCheck />
          <AlertTitle>Эцэслэн батлагдсан</AlertTitle>
          <AlertDescription>
            Бүх 4 шатыг давсан. Харилцагчтай {view.requestedRateText} хүүтэй гэрээ байгуулах боломжтой.
          </AlertDescription>
        </Alert>
      );
    case "rejected":
      return (
        <Alert variant="destructive">
          <CircleX />
          <AlertTitle>{view.stageText}</AlertTitle>
          {note ? (
            <AlertDescription>
              {note.levelTitle} {note.actor}: «{note.text}»
            </AlertDescription>
          ) : null}
        </Alert>
      );
  }
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="shrink-0 text-muted-foreground">
        {label}
        {hint ? <span className="block text-xs text-muted-foreground/80">{hint}</span> : null}
      </dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}

export function RequestDetailSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3">
        <Skeleton className="size-11 rounded-full" />
        <div className="space-y-2">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-7 w-64" />
          <Skeleton className="h-4 w-80" />
        </div>
      </div>
      <Skeleton className="h-16 w-full rounded-lg" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="grid gap-6 md:grid-cols-2">
          <Skeleton className="h-64 rounded-xl" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
        <Skeleton className="h-80 rounded-xl" />
      </div>
    </div>
  );
}
