import { CircleCheck, Clock3, Inbox, Undo2, type LucideIcon } from "lucide-react";
import Link from "next/link";

import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentRole, getSnapshot } from "@/lib/data";
import { isOverdue, queueFor } from "@/lib/domain/workflow";
import { formatMNTShort } from "@/lib/format";
import { cn } from "@/lib/utils";

interface Tile {
  href: string;
  label: string;
  value: number | string;
  note: string;
  icon: LucideIcon;
  tone: string;
  highlight?: boolean;
}

export async function StatTiles() {
  const [role, { now, requests }] = await Promise.all([getCurrentRole(), getSnapshot()]);
  const mine = queueFor(requests, role);
  const mineOverdue = mine.filter((r) => isOverdue(r, now)).length;
  const pending = requests.filter((r) => r.status === "pending");
  const approved = requests.filter((r) => r.status === "approved");
  const returned = requests.filter((r) => r.status === "returned").length;
  const rejected = requests.filter((r) => r.status === "rejected").length;

  const tiles: Tile[] = [
    {
      href: "/requests?status=mine",
      label: "Надаас хүлээгдэж буй",
      value: mine.length,
      note:
        mine.length === 0
          ? "Шийдвэрлэх хүсэлт алга"
          : mineOverdue > 0
            ? `${mineOverdue} нь 24 цагаас удсан`
            : "Бүгд хугацаандаа",
      icon: Inbox,
      tone: "text-primary bg-primary/10",
      highlight: mine.length > 0,
    },
    {
      href: "/requests?status=active",
      label: "Хянагдаж буй",
      value: pending.length,
      note: `Нийт ${formatMNTShort(pending.reduce((sum, r) => sum + r.balance, 0))}`,
      icon: Clock3,
      tone: "text-amber-700 bg-amber-100",
    },
    {
      href: "/requests?status=approved",
      label: "Батлагдсан",
      value: approved.length,
      note: `Нийт ${formatMNTShort(approved.reduce((sum, r) => sum + r.balance, 0))}`,
      icon: CircleCheck,
      tone: "text-emerald-700 bg-emerald-100",
    },
    {
      href: "/requests?status=returned",
      label: "Буцаагдсан · Татгалзсан",
      value: `${returned} · ${rejected}`,
      note: "Засвар хүлээж буй · эцсийн",
      icon: Undo2,
      tone: "text-violet-700 bg-violet-100",
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {tiles.map((tile) => (
        <Link
          key={tile.href}
          href={tile.href}
          scroll={false}
          className={cn(
            "group rounded-xl border bg-card p-4 shadow-xs transition-colors hover:border-primary/40",
            tile.highlight && "border-primary/30 ring-1 ring-primary/15",
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">{tile.label}</p>
            <span className={cn("grid size-7 place-items-center rounded-md", tile.tone)}>
              <tile.icon className="size-4" aria-hidden />
            </span>
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums">{tile.value}</p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{tile.note}</p>
        </Link>
      ))}
    </div>
  );
}

export function StatTilesSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="rounded-xl border bg-card p-4">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="mt-3 h-7 w-12" />
          <Skeleton className="mt-2 h-3 w-24" />
        </div>
      ))}
    </div>
  );
}
