"use client";

import { usePathname } from "next/navigation";

/**
 * Tiny client leaf that marks its parent nav link as active. Links stay server
 * rendered; the parent styles itself with `has-[[data-active]]:`. Must be
 * rendered inside <Suspense>: usePathname suspends on dynamic routes.
 */
export function ActiveMarker({ href, className }: { href: string; className?: string }) {
  const pathname = usePathname();
  const active = pathname === href || pathname.startsWith(`${href}/`);
  if (!active) return null;
  return (
    <span data-active="" aria-hidden className={className}>
      <span className="sr-only">(одоогийн хуудас)</span>
    </span>
  );
}
