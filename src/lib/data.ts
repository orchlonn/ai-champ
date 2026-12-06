import "server-only";

import { io } from "next/cache";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { cache } from "react";

import { isRoleId } from "./domain/chain";
import type { InterestRequest, RoleId } from "./domain/types";
import { allRequests } from "./store";

export const ROLE_COOKIE = "demo-role";

/** The demo "acting as" role, from a cookie (defaults to L1). */
export const getCurrentRole = cache(async (): Promise<RoleId> => {
  const value = (await cookies()).get(ROLE_COOKIE)?.value;
  return isRoleId(value) ? value : "l1";
});

/**
 * One consistent view of the store and the clock per request. `io()` first:
 * the store is uncached in-memory data and seeding reads `Date.now()`, so
 * neither may end up in a prerendered shell.
 */
export const getSnapshot = cache(async (): Promise<{ now: number; requests: InterestRequest[] }> => {
  await io();
  return { now: Date.now(), requests: allRequests() };
});

export async function getRequestOrNotFound(id: string): Promise<{ now: number; request: InterestRequest }> {
  const { now, requests } = await getSnapshot();
  const wanted = decodeURIComponent(id).toUpperCase();
  const request = requests.find((r) => r.id === wanted);
  if (!request) notFound();
  return { now, request };
}
