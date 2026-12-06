import { Compass } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 px-6 py-24 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-muted text-muted-foreground">
        <Compass className="size-6" aria-hidden />
      </span>
      <h1 className="text-lg font-semibold">Хуудас олдсонгүй</h1>
      <p className="text-sm text-muted-foreground">Таны хайсан хуудас байхгүй эсвэл зөөгдсөн байна.</p>
      <Button asChild variant="outline">
        <Link href="/requests">Хүсэлтүүд рүү очих</Link>
      </Button>
    </div>
  );
}
