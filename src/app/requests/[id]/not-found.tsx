import { SearchX } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function RequestNotFound() {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border bg-card px-6 py-16 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-muted text-muted-foreground">
        <SearchX className="size-6" aria-hidden />
      </span>
      <h1 className="text-lg font-semibold">Хүсэлт олдсонгүй</h1>
      <p className="max-w-sm text-sm text-muted-foreground">
        Ийм дугаартай хүсэлт бүртгэлд алга. Дугаар «IR-2026-0142» хэлбэртэй байна.
      </p>
      <Button asChild variant="outline">
        <Link href="/requests">Жагсаалт руу буцах</Link>
      </Button>
    </div>
  );
}
