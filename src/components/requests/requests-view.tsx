import { Search, SearchX } from "lucide-react";
import Form from "next/form";
import Link from "next/link";

import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentRole, getSnapshot } from "@/lib/data";
import { STATUS_TABS, defaultTab, filterRequests, matchesTab, parseStatusTab, type StatusTab } from "@/lib/request-filters";
import { cn } from "@/lib/utils";
import { toRequestView } from "@/lib/view";

import { RequestCards, RequestsTable } from "./requests-table";

type SearchParams = Record<string, string | string[] | undefined>;

/** Tabs + search + table. Awaits the URL params, so render inside <Suspense>. */
export async function RequestsView({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [params, role, { now, requests }] = await Promise.all([searchParams, getCurrentRole(), getSnapshot()]);
  const tab = parseStatusTab(params.status) ?? defaultTab(role);
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 80) : "";

  const counts = Object.fromEntries(
    STATUS_TABS.map((t) => [t.id, requests.filter((r) => matchesTab(r, t.id, role)).length]),
  ) as Record<StatusTab, number>;
  const rows = filterRequests(requests, tab, query, role, now).map((r) => toRequestView(r, now));

  return (
    <section aria-label="Хүсэлтийн жагсаалт" className="overflow-hidden rounded-xl border bg-card shadow-xs">
      <div className="flex flex-col gap-3 border-b p-3 2xl:flex-row 2xl:items-center 2xl:justify-between">
        <nav aria-label="Төлөвөөр шүүх" className="-mx-1 flex gap-1 overflow-x-auto px-1">
          {STATUS_TABS.map((t) => {
            const active = t.id === tab;
            const href = `/requests?status=${t.id}${query ? `&q=${encodeURIComponent(query)}` : ""}`;
            return (
              <Link
                key={t.id}
                href={href}
                scroll={false}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors",
                  active ? "bg-primary text-primary-foreground shadow-xs" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {t.label}
                <span
                  className={cn(
                    "rounded px-1.5 text-xs tabular-nums",
                    active ? "bg-white/20" : t.id === "mine" && counts.mine > 0 ? "bg-amber-100 text-amber-800" : "bg-muted",
                  )}
                >
                  {counts[t.id]}
                </span>
              </Link>
            );
          })}
        </nav>
        <Form action="/requests" replace scroll={false} role="search" className="relative w-full md:max-w-sm 2xl:w-72">
          <input type="hidden" name="status" value={tab} />
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            key={query}
            name="q"
            type="search"
            defaultValue={query}
            placeholder="Дугаар, харилцагч, данс…"
            aria-label="Хүсэлт хайх"
            className="h-8 pl-8"
          />
        </Form>
      </div>

      {rows.length === 0 ? (
        <div className="flex flex-col items-center gap-2 px-6 py-16 text-center">
          <span className="grid size-10 place-items-center rounded-full bg-muted text-muted-foreground">
            <SearchX className="size-5" aria-hidden />
          </span>
          <p className="font-medium">{query ? `«${query}» илэрц олдсонгүй` : "Энэ хэсэгт хүсэлт алга"}</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            {tab === "mine"
              ? "Танаас шийдвэр хүлээгдэж буй хүсэлт одоогоор алга. Бусад хүсэлтийг «Бүгд» табаас харна уу."
              : "Өөр төлөв сонгох эсвэл хайлтаа өөрчилнө үү."}
          </p>
          {query ? (
            <Link href={`/requests?status=${tab}`} scroll={false} className="mt-1 text-sm font-medium text-primary hover:underline">
              Хайлтыг цэвэрлэх
            </Link>
          ) : null}
        </div>
      ) : (
        <>
          <RequestsTable rows={rows} />
          <RequestCards rows={rows} />
        </>
      )}
    </section>
  );
}

export function RequestsViewSkeleton() {
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <div className="flex gap-2 border-b p-3">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-8 w-28" />
        ))}
      </div>
      <div className="divide-y">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex items-center gap-4 px-4 py-4">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-40" />
            <Skeleton className="ml-auto h-4 w-20" />
            <Skeleton className="h-5 w-24 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
