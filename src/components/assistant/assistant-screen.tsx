import { Skeleton } from "@/components/ui/skeleton";
import { respond } from "@/lib/assistant/engine";
import type { ChatMessage, ChatState } from "@/lib/assistant/types";
import { getCurrentRole, getSnapshot } from "@/lib/data";

import { ChatPanel } from "./chat-panel";

type SearchParams = Record<string, string | string[] | undefined>;

/**
 * Deep links (`?q=IR-2026-0141`, `?start=new`) are answered here on the server
 * and handed to the chat as its first exchange, so the client never auto-sends
 * from an effect. The panel is keyed by role + deep link: a new link or a role
 * switch starts a fresh conversation, while plain navigation keeps it.
 */
export async function AssistantScreen({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [params, role] = await Promise.all([searchParams, getCurrentRole()]);
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 300) : "";
  const prompt = params.start === "new" ? "Шинэ хүсэлт үүсгэх" : /^IR-\d{4}-\d{4}$/i.test(q) ? `${q.toUpperCase()} хаана явж байна?` : q;

  let initialMessages: ChatMessage[] = [];
  let initialState: ChatState = {};
  if (prompt) {
    const { now, requests } = await getSnapshot();
    const reply = respond(prompt, { role, requests, now });
    initialMessages = [
      { id: "deep-link-question", from: "user", text: prompt },
      { id: "deep-link-answer", from: "bot", reply },
    ];
    initialState = reply.state;
  }

  return (
    <ChatPanel key={`${role}|${prompt}`} role={role} initialMessages={initialMessages} initialState={initialState} />
  );
}

export function ChatSkeleton() {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-3 border-b py-3">
        <Skeleton className="size-9 rounded-full" />
        <div className="space-y-1.5">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-3 w-48" />
        </div>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-4">
        <Skeleton className="size-12 rounded-full" />
        <Skeleton className="h-5 w-56" />
        <div className="grid w-full max-w-2xl gap-3 sm:grid-cols-2">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-20 rounded-xl" />
          ))}
        </div>
      </div>
      <Skeleton className="mb-4 h-14 rounded-xl" />
    </div>
  );
}
