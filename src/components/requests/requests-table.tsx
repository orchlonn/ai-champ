import { Building, ChevronRight, UserRound } from "lucide-react";
import Link from "next/link";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type { RequestView } from "@/lib/view";

import { StageDots } from "./stage-dots";
import { OverdueMark, StatusBadge } from "./status-badge";

/** Desktop table (md and up). */
export function RequestsTable({ rows }: { rows: RequestView[] }) {
  return (
    <div className="hidden md:block">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="pl-4">Дугаар</TableHead>
            <TableHead>Харилцагч</TableHead>
            <TableHead className="text-right">Дүн</TableHead>
            <TableHead className="hidden lg:table-cell">Хугацаа</TableHead>
            <TableHead>Хүү</TableHead>
            <TableHead>Шат</TableHead>
            <TableHead>Төлөв</TableHead>
            <TableHead className="hidden pr-4 2xl:table-cell">Шинэчилсэн</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.id} className="group">
              <TableCell className="pl-4">
                <Link
                  href={`/requests/${row.id}`}
                  className="font-mono text-[13px] font-medium whitespace-nowrap text-primary underline-offset-4 hover:underline"
                >
                  {row.id}
                </Link>
              </TableCell>
              <TableCell className="max-w-64">
                <Link href={`/requests/${row.id}`} className="flex items-center gap-2">
                  <CustomerIcon type={row.customerType} />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{row.customerName}</span>
                    <span className="block font-mono text-xs text-muted-foreground">{row.accountNumber}</span>
                  </span>
                </Link>
              </TableCell>
              <TableCell className="text-right font-medium whitespace-nowrap tabular-nums">{row.balanceShort}</TableCell>
              <TableCell className="hidden text-muted-foreground lg:table-cell">{row.termText}</TableCell>
              <TableCell className="whitespace-nowrap tabular-nums">
                <span className="text-muted-foreground">{row.standardRateText} → </span>
                <span className="font-semibold">{row.requestedRateText}</span>
                <span className="ml-1.5 rounded bg-primary/10 px-1 py-0.5 text-[11px] font-medium text-primary">
                  {row.spreadShort}
                </span>
              </TableCell>
              <TableCell>
                <div className="flex flex-col gap-1">
                  <StageDots steps={row.steps} />
                  <span className="text-xs whitespace-nowrap text-muted-foreground">{row.stageText}</span>
                </div>
              </TableCell>
              <TableCell>
                <div className="flex flex-col items-start gap-1">
                  <StatusBadge status={row.status} />
                  {row.overdue ? <OverdueMark /> : null}
                </div>
              </TableCell>
              <TableCell className="hidden pr-4 text-xs whitespace-nowrap text-muted-foreground 2xl:table-cell">
                {row.updatedRelative}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/** Mobile list (below md). */
export function RequestCards({ rows }: { rows: RequestView[] }) {
  return (
    <ul className="divide-y md:hidden">
      {rows.map((row) => (
        <li key={row.id}>
          <Link href={`/requests/${row.id}`} className="flex items-start gap-3 px-4 py-3.5 active:bg-muted/60">
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs text-muted-foreground">{row.id}</span>
                <StatusBadge status={row.status} />
              </div>
              <p className="truncate font-medium">{row.customerName}</p>
              <p className="text-sm tabular-nums">
                {row.balanceShort} · {row.termText} ·{" "}
                <span className="text-muted-foreground">{row.standardRateText} → </span>
                <span className="font-semibold">{row.requestedRateText}</span>
              </p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <StageDots steps={row.steps} />
                <span className="text-xs text-muted-foreground">{row.stageText}</span>
                {row.overdue ? <OverdueMark /> : null}
              </div>
            </div>
            <ChevronRight className="mt-6 size-4 shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function CustomerIcon({ type, className }: { type: RequestView["customerType"]; className?: string }) {
  const Icon = type === "company" ? Building : UserRound;
  return (
    <span
      className={cn("grid size-8 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground", className)}
      title={type === "company" ? "Байгууллага" : "Иргэн"}
    >
      <Icon className="size-4" aria-hidden />
    </span>
  );
}
