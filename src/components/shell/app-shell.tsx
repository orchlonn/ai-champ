import { BotMessageSquare, ListChecks, Percent } from "lucide-react";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { CHAIN } from "@/lib/domain/chain";
import { cn } from "@/lib/utils";

import { ActiveMarker } from "./active-marker";
import { QueueBadge } from "./queue-badge";
import { UserMenu } from "./user-menu";

const NAV = [
  { href: "/requests", label: "Хүсэлтүүд", icon: ListChecks, badge: true },
  { href: "/assistant", label: "Туслах", icon: BotMessageSquare, badge: false },
] as const;

/** Static frame. Everything that reads the cookie or the store streams in under its own <Suspense>. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col bg-sidebar text-sidebar-foreground md:flex">
        <Link href="/requests" className="flex h-14 items-center gap-2.5 border-b border-sidebar-border px-5">
          <Logo />
          <span className="leading-tight">
            <span className="block text-sm font-semibold text-white">Хүүгийн хүсэлт</span>
            <span className="block text-xs text-sidebar-muted">Бэк офис</span>
          </span>
        </Link>

        <nav aria-label="Үндсэн цэс" className="flex flex-col gap-1 p-3">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "relative flex h-10 items-center gap-3 rounded-md px-3 text-sm font-medium text-sidebar-muted transition-colors",
                "hover:bg-sidebar-accent/60 hover:text-white",
                "has-[[data-active]]:bg-sidebar-accent has-[[data-active]]:text-white",
              )}
            >
              <item.icon className="size-4" />
              {item.label}
              {item.badge ? (
                <Suspense fallback={null}>
                  <QueueBadge />
                </Suspense>
              ) : null}
              <Suspense fallback={null}>
                <ActiveMarker href={item.href} className="absolute inset-y-2 left-0 w-1 rounded-r bg-lime-300" />
              </Suspense>
            </Link>
          ))}
        </nav>

        <div className="mt-auto p-3">
          <div className="rounded-lg border border-sidebar-border p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-sidebar-muted">Батлах шат</p>
            <ol className="mt-2 space-y-1.5">
              {CHAIN.map((level) => (
                <li key={level.level} className="flex items-center gap-2 text-xs">
                  <span className="grid size-5 shrink-0 place-items-center rounded-full bg-sidebar-accent text-[10px] font-semibold text-white tabular-nums">
                    {level.level}
                  </span>
                  <span className="text-sidebar-foreground">{level.title}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/90 px-3 backdrop-blur supports-[backdrop-filter]:bg-background/75 md:px-8">
          <Link href="/requests" className="md:hidden" aria-label="Хүүгийн хүсэлт">
            <Logo />
          </Link>
          <nav aria-label="Үндсэн цэс" className="flex items-center gap-1 md:hidden">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="relative flex h-9 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium text-muted-foreground has-[[data-active]]:bg-accent has-[[data-active]]:text-foreground"
              >
                <item.icon className="size-4" />
                {item.label}
                {item.badge ? (
                  <Suspense fallback={null}>
                    <QueueBadge className="ml-0.5" />
                  </Suspense>
                ) : null}
                <Suspense fallback={null}>
                  <ActiveMarker href={item.href} />
                </Suspense>
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <Badge variant="outline" className="hidden border-dashed text-muted-foreground lg:inline-flex">
              Демо орчин · жинхэнэ өгөгдөл биш
            </Badge>
            <Suspense fallback={<Skeleton className="h-9 w-44 rounded-md" />}>
              <UserMenu />
            </Suspense>
          </div>
        </header>
        <main className="flex-1">{children}</main>
      </div>
    </div>
  );
}

function Logo() {
  return (
    <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground shadow-sm">
      <Percent className="size-4" strokeWidth={2.5} />
    </span>
  );
}
