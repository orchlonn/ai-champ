"use client";

import { ChevronsUpDown, RotateCcw } from "lucide-react";
import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";

import { resetDemo, setRole } from "@/app/actions";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ROLES, isRoleId, userFor } from "@/lib/domain/chain";
import type { RoleId } from "@/lib/domain/types";

/** Demo stand-in for login: act as any of the four approval levels. */
export function RoleSwitcher({ role }: { role: RoleId }) {
  const [current, setCurrent] = useOptimistic(role);
  const [isPending, startTransition] = useTransition();
  const user = userFor(current);

  function switchTo(value: string) {
    if (!isRoleId(value) || value === current) return;
    startTransition(async () => {
      setCurrent(value);
      await setRole(value);
      const next = userFor(value);
      toast.success(`${next.name} болж нэвтэрлээ`, { description: `${next.title} · ${next.level}-р шат` });
    });
  }

  function reset() {
    startTransition(async () => {
      await resetDemo();
      toast.success("Демо өгөгдлийг анхны төлөвт нь орууллаа.");
    });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="h-10 gap-2.5 px-2" aria-busy={isPending}>
          <Avatar className="size-8">
            <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">{user.initials}</AvatarFallback>
          </Avatar>
          <span className="hidden text-left leading-tight sm:block">
            <span className="block text-sm font-medium">{user.name}</span>
            <span className="block text-xs font-normal text-muted-foreground">
              {user.title} · {user.level}-р шат
            </span>
          </span>
          <ChevronsUpDown className="text-muted-foreground" />
          <span className="sr-only">Хэрэглэгч солих</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
          Хэрэглэгч солих (демо) — нэвтрэлтийн оронд
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup value={current} onValueChange={switchTo}>
          {ROLES.map((id) => {
            const u = userFor(id);
            return (
              <DropdownMenuRadioItem key={id} value={id} className="py-2">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-muted text-[11px] font-semibold tabular-nums">
                  {u.level}
                </span>
                <span className="leading-tight">
                  <span className="block font-medium">{u.name}</span>
                  <span className="block text-xs text-muted-foreground">{u.title}</span>
                </span>
              </DropdownMenuRadioItem>
            );
          })}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={reset}>
          <RotateCcw />
          Демо өгөгдлийг сэргээх
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
