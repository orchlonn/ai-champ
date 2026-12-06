"use client";

import { Check, CircleX, LoaderCircle, Undo2 } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";

import { decide } from "@/app/actions";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { DecisionAction } from "@/lib/domain/types";

const MIN_COMMENT = 5;

/** Approve / return / reject for the reviewer whose level the request is at. */
export function DecisionPanel({
  requestId,
  roleText,
  approveHint,
}: {
  requestId: string;
  /** "Хэлтсийн дарга (3-р шат)" */
  roleText: string;
  /** What approving does next, e.g. "Захирал руу шилжинэ". */
  approveHint: string;
}) {
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState<DecisionAction | null>(null);
  const [confirmReject, setConfirmReject] = useState(false);
  const [isPending, startTransition] = useTransition();
  const commentId = useId();
  const errorId = useId();

  function hasReason(): boolean {
    if (comment.trim().length >= MIN_COMMENT) return true;
    setError("Буцаах эсвэл татгалзах үед шалтгааныг тайлбарт заавал бичнэ үү.");
    return false;
  }

  function run(action: DecisionAction) {
    setError(null);
    setRunning(action);
    startTransition(async () => {
      const result = await decide({ id: requestId, action, comment });
      if (result.ok) {
        toast.success(result.message);
      } else {
        setError(result.message);
        toast.error(result.message);
      }
      setRunning(null);
    });
  }

  const spinner = <LoaderCircle className="animate-spin" />;

  return (
    <Card className="border-primary/30 ring-1 ring-primary/10">
      <CardHeader>
        <CardTitle>Таны шийдвэр</CardTitle>
        <CardDescription>
          Та {roleText} эрхээр энэ хүсэлтийг шийдвэрлэнэ. Батлахад {approveHint}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        <Label htmlFor={commentId}>Тайлбар</Label>
        <Textarea
          id={commentId}
          value={comment}
          onChange={(e) => {
            setComment(e.target.value);
            if (error) setError(null);
          }}
          placeholder="Батлахад заавал биш. Буцаах, татгалзах үед шалтгаанаа бичнэ үү."
          rows={3}
          maxLength={1000}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
        />
        {error ? (
          <p id={errorId} role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </CardContent>
      <CardFooter className="flex-wrap gap-2">
        <Button variant="success" disabled={isPending} onClick={() => run("approve")}>
          {running === "approve" ? spinner : <Check />}
          Батлах
        </Button>
        <Button variant="outline" disabled={isPending} onClick={() => hasReason() && run("return")}>
          {running === "return" ? spinner : <Undo2 />}
          Засварт буцаах
        </Button>
        <Button
          variant="outline"
          className="border-rose-200 text-rose-700 hover:bg-rose-50 hover:text-rose-800"
          disabled={isPending}
          onClick={() => hasReason() && setConfirmReject(true)}
        >
          {running === "reject" ? spinner : <CircleX />}
          Татгалзах
        </Button>
      </CardFooter>

      <AlertDialog open={confirmReject} onOpenChange={setConfirmReject}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{requestId} хүсэлтийг татгалзах уу?</AlertDialogTitle>
            <AlertDialogDescription>
              Татгалзсан шийдвэр эцсийнх бөгөөд хүсэлт дараагийн шат руу шилжихгүй. Шалтгаан: «{comment.trim()}»
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Болих</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => run("reject")}
            >
              Татгалзах
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
