"use client";

import { LoaderCircle, Send } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";

import { resubmit } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { roundRate } from "@/lib/domain/rates";
import { validateField } from "@/lib/domain/workflow";
import { formatRate, formatSpread } from "@/lib/format";

/** L1 fixes a returned request (rate + note) and sends it back to level 2. */
export function ResubmitPanel({
  requestId,
  termMonths,
  standardRate,
  maxRate,
  currentRate,
}: {
  requestId: string;
  termMonths: number;
  standardRate: number;
  maxRate: number;
  currentRate: number;
}) {
  const [rate, setRate] = useState(String(currentRate));
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const rateId = useId();
  const commentId = useId();

  const parsed = Number(rate.replace(",", "."));
  const rateError = rate.trim() === "" ? "Хүүг оруулна уу." : validateField("requestedRate", parsed, { termMonths });

  function submit() {
    if (rateError) return setError(rateError);
    if (comment.trim().length < 5) return setError("Юуг засварласнаа тайлбарт бичнэ үү.");
    setError(null);
    startTransition(async () => {
      const result = await resubmit({ id: requestId, rate: parsed, comment });
      if (result.ok) toast.success(result.message);
      else {
        setError(result.message);
        toast.error(result.message);
      }
    });
  }

  return (
    <Card className="border-violet-200 ring-1 ring-violet-100">
      <CardHeader>
        <CardTitle>Засаад дахин илгээх</CardTitle>
        <CardDescription>
          Засварласны дараа хүсэлт 2-р шатнаас (Ахлах менежер) дахин хянагдаж эхэлнэ.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-[180px_minmax(0,1fr)]">
        <div className="space-y-2">
          <Label htmlFor={rateId}>Хүссэн хүү (%)</Label>
          <Input
            id={rateId}
            inputMode="decimal"
            value={rate}
            onChange={(e) => setRate(e.target.value)}
            aria-invalid={rateError ? true : undefined}
            className="tabular-nums"
          />
          <p className={rateError ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
            {rateError ??
              `Стандарт ${formatRate(standardRate)} · зөрүү ${formatSpread(roundRate(parsed - standardRate))}`}
          </p>
          <p className="text-xs text-muted-foreground">Дээд хязгаар {formatRate(maxRate)}</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor={commentId}>Юуг засварласан бэ?</Label>
          <Textarea
            id={commentId}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            rows={4}
            maxLength={1000}
            placeholder="Жишээ: Өрсөлдөгч банкны саналын хуулбарыг хавсаргав."
          />
        </div>
        {error ? (
          <p role="alert" className="text-sm text-destructive sm:col-span-2">
            {error}
          </p>
        ) : null}
      </CardContent>
      <CardFooter>
        <Button onClick={submit} disabled={isPending}>
          {isPending ? <LoaderCircle className="animate-spin" /> : <Send />}
          Дахин илгээх
        </Button>
      </CardFooter>
    </Card>
  );
}
