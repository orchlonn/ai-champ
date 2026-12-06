"use client";

import { Check, CircleCheck, CircleX, LoaderCircle, Send, Undo2 } from "lucide-react";
import { useId, useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";

import { decide, submitDraft } from "@/app/actions";
import { StageDots } from "@/components/requests/stage-dots";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { BotReply, DraftPreview } from "@/lib/assistant/types";
import type { DecisionAction, DraftInput } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import type { RequestView } from "@/lib/view";

import { CardShell } from "./chat-blocks";

/**
 * Cards that change data. The assistant only proposes; a person confirms with
 * a button, which calls the same Server Actions as the detail page.
 */

export function DraftCard({
  draft,
  preview,
  active,
  onSend,
  onReply,
}: {
  draft: DraftInput;
  preview: DraftPreview;
  /** Only the newest draft card of an unfinished draft can be sent. */
  active: boolean;
  onSend: (text: string) => void;
  onReply: (reply: BotReply) => void;
}) {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function send() {
    setError(null);
    startTransition(async () => {
      const result = await submitDraft(draft);
      if (result.ok && result.reply) {
        setSent(true);
        toast.success(result.message);
        onReply(result.reply);
      } else {
        setError(result.message);
      }
    });
  }

  return (
    <CardShell className={cn(active && !sent && "border-primary/40 ring-1 ring-primary/10")}>
      <div className="flex items-center justify-between gap-3 border-b bg-muted/30 px-4 py-2.5">
        <p className="font-semibold">Хүсэлтийн ноорог</p>
        {sent ? (
          <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-800">
            Илгээгдсэн
          </Badge>
        ) : active ? (
          <Badge variant="outline" className="border-dashed">
            Илгээгдээгүй
          </Badge>
        ) : (
          <Badge variant="outline" className="text-muted-foreground">
            Хуучин хувилбар
          </Badge>
        )}
      </div>
      <dl className="grid gap-x-6 gap-y-3 p-4 sm:grid-cols-2">
        <Field label="Харилцагч">
          {preview.customerName} <span className="font-normal text-muted-foreground">· {preview.customerTypeLabel}</span>
        </Field>
        <Field label="Данс">
          <span className="font-mono">{preview.accountNumber}</span>
        </Field>
        <Field label="Хадгаламжийн дүн">{preview.balanceText}</Field>
        <Field label="Хугацаа">
          {preview.termText} <span className="font-normal text-muted-foreground">· {preview.product}</span>
        </Field>
        <Field label="Хүү">
          <span className="text-muted-foreground">{preview.standardRateText} → </span>
          {preview.requestedRateText}{" "}
          <span className="font-normal text-muted-foreground">({preview.spreadText})</span>
        </Field>
        <Field label="Жилийн нэмэлт зардал">{preview.annualExtraCostText}</Field>
        <div className="sm:col-span-2">
          <Field label="Үндэслэл">
            <span className="font-normal">{preview.justification}</span>
          </Field>
        </div>
      </dl>
      <p className="border-t px-4 py-2.5 text-xs text-muted-foreground">Батлах дараалал: {preview.routeText}</p>
      {error ? (
        <p role="alert" className="px-4 pb-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {active && !sent ? (
        <div className="flex flex-wrap gap-2 border-t px-4 py-3">
          <Button onClick={send} disabled={isPending}>
            {isPending ? <LoaderCircle className="animate-spin" /> : <Send />}
            Илгээх
          </Button>
          <Button variant="ghost" onClick={() => onSend("Цуцлах")} disabled={isPending}>
            Цуцлах
          </Button>
        </div>
      ) : null}
    </CardShell>
  );
}

const DECISION_UI: Record<
  DecisionAction,
  { title: string; confirm: string; icon: typeof Check; border: string; button: "success" | "outline" | "destructive" }
> = {
  approve: { title: "Батлах", confirm: "Батлахыг баталгаажуулах", icon: Check, border: "border-emerald-300", button: "success" },
  return: { title: "Засварт буцаах", confirm: "Буцаахыг баталгаажуулах", icon: Undo2, border: "border-violet-300", button: "outline" },
  reject: { title: "Татгалзах", confirm: "Татгалзахыг баталгаажуулах", icon: CircleX, border: "border-rose-300", button: "destructive" },
};

export function DecisionCard({
  action,
  request: r,
  comment: initialComment,
  onReply,
}: {
  action: DecisionAction;
  request: RequestView;
  comment?: string;
  onReply: (reply: BotReply) => void;
}) {
  const [comment, setComment] = useState(initialComment ?? "");
  const [outcome, setOutcome] = useState<"open" | "done" | "dismissed">("open");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const commentId = useId();
  const ui = DECISION_UI[action];
  const required = action !== "approve";

  function confirm() {
    if (required && comment.trim().length < 5) {
      setError("Шалтгааныг тайлбарт заавал бичнэ үү (дор хаяж 5 тэмдэгт).");
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await decide({ id: r.id, action, comment });
      if (result.ok && result.reply) {
        setOutcome("done");
        toast.success(result.message);
        onReply(result.reply);
      } else {
        setError(result.message);
      }
    });
  }

  return (
    <CardShell className={cn(outcome === "open" && cn("border-2", ui.border))}>
      <div className="flex items-center justify-between gap-3 border-b bg-muted/30 px-4 py-2.5">
        <p className="flex items-center gap-2 font-semibold">
          <ui.icon className="size-4" aria-hidden />
          Шийдвэр: {ui.title}
        </p>
        {outcome === "done" ? (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
            <CircleCheck className="size-3.5" /> Бүртгэгдсэн
          </span>
        ) : outcome === "dismissed" ? (
          <span className="text-xs text-muted-foreground">Болиулсан</span>
        ) : (
          <span className="text-xs text-muted-foreground">Баталгаажуулалт хүлээж байна</span>
        )}
      </div>
      <div className="space-y-3 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-mono text-xs text-muted-foreground">{r.id}</p>
            <p className="font-semibold">{r.customerName}</p>
            <p className="text-muted-foreground tabular-nums">
              {r.balanceShort} · {r.termText} · {r.standardRateText} → <span className="text-foreground">{r.requestedRateText}</span>{" "}
              ({r.spreadShort}) · жилд +{r.annualExtraCostText}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1">
            <StageDots steps={r.steps} />
            <span className="text-xs text-muted-foreground">{r.stageText}</span>
          </div>
        </div>

        {outcome === "open" ? (
          <>
            <div className="space-y-1.5">
              <Label htmlFor={commentId}>Тайлбар {required ? "(заавал)" : "(заавал биш)"}</Label>
              <Textarea
                id={commentId}
                value={comment}
                onChange={(e) => {
                  setComment(e.target.value);
                  if (error) setError(null);
                }}
                rows={2}
                maxLength={1000}
                placeholder={required ? "Шалтгаанаа бичнэ үү" : "Жишээ: Бүрдүүлбэр бүрэн."}
                aria-invalid={error ? true : undefined}
              />
              {error ? (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant={ui.button}
                onClick={confirm}
                disabled={isPending}
                className={cn(action === "return" && "border-violet-300 text-violet-800 hover:bg-violet-50")}
              >
                {isPending ? <LoaderCircle className="animate-spin" /> : <ui.icon />}
                {ui.confirm}
              </Button>
              <Button variant="ghost" onClick={() => setOutcome("dismissed")} disabled={isPending}>
                Болих
              </Button>
            </div>
          </>
        ) : comment.trim() && outcome === "done" ? (
          <p className="border-l-2 border-border pl-3 text-foreground/85">«{comment.trim()}»</p>
        ) : null}
      </div>
    </CardShell>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums">{children}</dd>
    </div>
  );
}
