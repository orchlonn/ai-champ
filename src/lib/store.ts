import "server-only";

import type { InterestRequest } from "./domain/types";
import { NEXT_SEQ, buildSeed, requestId } from "./seed";

/**
 * In-memory demo store. Lives on `globalThis` so it survives hot reloads and
 * is shared by every route; it resets when the server restarts.
 *
 * Reads must happen after `await io()` (see data.ts) or inside a Server
 * Action, because seeding reads the clock.
 */
interface Store {
  version: number;
  requests: Map<string, InterestRequest>;
  nextSeq: number;
}

/** Bump to reseed running dev servers after changing seed.ts. */
const SEED_VERSION = 1;

const globalStore = globalThis as typeof globalThis & { __rateStore?: Store };

function store(): Store {
  if (!globalStore.__rateStore || globalStore.__rateStore.version !== SEED_VERSION) {
    globalStore.__rateStore = createStore();
  }
  return globalStore.__rateStore;
}

function createStore(): Store {
  return {
    version: SEED_VERSION,
    requests: new Map(buildSeed(Date.now()).map((r) => [r.id, r])),
    nextSeq: NEXT_SEQ,
  };
}

/** Newest activity first. Requests are immutable values; never mutate them. */
export function allRequests(): InterestRequest[] {
  return [...store().requests.values()].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

export function findRequest(id: string): InterestRequest | undefined {
  return store().requests.get(id);
}

/** Allocates the next id (IR-2026-0143, …) and stores the request built for it. */
export function insertRequest(build: (id: string) => InterestRequest): InterestRequest {
  const s = store();
  const request = build(requestId(s.nextSeq));
  s.nextSeq += 1;
  s.requests.set(request.id, request);
  return request;
}

export function saveRequest(request: InterestRequest): void {
  store().requests.set(request.id, request);
}

export function resetStore(): void {
  globalStore.__rateStore = createStore();
}
