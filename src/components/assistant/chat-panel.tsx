"use client";

import {
  AlarmClock,
  ArrowUp,
  BotMessageSquare,
  ChartColumn,
  CircleCheck,
  CircleX,
  Inbox,
  Network,
  Plus,
  RotateCcw,
  Search,
  Table2,
  TriangleExclamationPoint,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useEffectEvent, useId, useRef, useState, useTransition, type CSSProperties } from "react";

import { askAssistant } from "@/app/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { startersFor, type Starter } from "@/lib/assistant/starters";
import type { BotReply, ChatBlock, ChatMessage, ChatState, TextTone } from "@/lib/assistant/types";
import { userFor } from "@/lib/domain/chain";
import type { RoleId } from "@/lib/domain/types";
import { cn } from "@/lib/utils";

import { DecisionCard, DraftCard } from "./action-cards";
import { ChainCard, RatesCard, RequestCard, RequestListCard, SummaryCard } from "./chat-blocks";

/** Small pause so the reply feels typed; runs alongside the server round trip. */
const TYPING_MS = 550;
const WORD_STAGGER_MS = 18;
const MAX_WORD_DELAY_MS = 900;
const BLOCK_STAGGER_MS = 140;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function ChatPanel({
  role,
  initialMessages,
  initialState,
}: {
  role: RoleId;
  initialMessages: ChatMessage[];
  initialState: ChatState;
}) {
  const user = userFor(role);
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [chatState, setChatState] = useState<ChatState>(initialState);
  /** Bot messages whose entrance animation has finished (so it never replays). */
  const [played, setPlayed] = useState<ReadonlySet<string>>(() => new Set());
  const [input, setInput] = useState("");
  const [isPending, startTransition] = useTransition();
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTo({ top: log.scrollHeight, behavior: "smooth" });
  }, [messages.length, isPending]);

  function appendReply(reply: BotReply) {
    setMessages((prev) => [...prev, { id: crypto.randomUUID(), from: "bot", reply }]);
    setChatState(reply.state);
  }

  function send(raw: string) {
    const text = raw.trim();
    if (!text || isPending) return;
    setMessages((prev) => [...prev, { id: crypto.randomUUID(), from: "user", text }]);
    setInput("");
    const stateAtSend = chatState;
    startTransition(async () => {
      let reply: BotReply;
      try {
        [reply] = await Promise.all([askAssistant(text, stateAtSend), wait(TYPING_MS)]);
      } catch {
        reply = {
          blocks: [{ kind: "text", text: "Уучлаарай, холболтод алдаа гарлаа. Дахин оролдоно уу.", tone: "error" }],
          suggestions: [],
          state: stateAtSend,
        };
      }
      startTransition(() => appendReply(reply));
    });
  }

  function reset() {
    setMessages([]);
    setChatState({});
    setPlayed(new Set());
    setInput("");
  }

  function markPlayed(id: string) {
    setPlayed((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
  }

  const last = messages[messages.length - 1];
  const suggestions = !isPending && last?.from === "bot" ? last.reply.suggestions : [];
  const activeDraftId = chatState.draft
    ? [...messages].reverse().find((m) => m.from === "bot" && m.reply.blocks.some((b) => b.kind === "draft"))?.id
    : undefined;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-center justify-between gap-3 border-b py-3">
        <div className="flex min-w-0 items-center gap-3">
          <BotAvatar className="size-9" />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-semibold">Туслах</h1>
              <Badge variant="outline" className="border-dashed text-muted-foreground">
                Демо · скрипттэй
              </Badge>
            </div>
            <p className="truncate text-xs text-muted-foreground">
              Хүсэлтийн төлөв, шийдвэр, шинэ хүсэлт — {user.name}, {user.title}
            </p>
          </div>
        </div>
        <Button variant="ghost" size="sm" onClick={reset} disabled={messages.length === 0 || isPending}>
          <RotateCcw />
          <span className="hidden sm:inline">Шинэ яриа</span>
        </Button>
      </header>

      <div
        ref={logRef}
        role="log"
        aria-live="polite"
        aria-label="Туслахтай харилцсан түүх"
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
      >
        {messages.length === 0 ? (
          <EmptyState role={role} onPick={send} />
        ) : (
          <div className="space-y-5 py-6">
            {messages.map((message) =>
              message.from === "user" ? (
                <UserBubble key={message.id} text={message.text} initials={user.initials} />
              ) : (
                <BotMessage
                  key={message.id}
                  reply={message.reply}
                  animate={!played.has(message.id)}
                  onPlayed={() => markPlayed(message.id)}
                  draftActive={message.id === activeDraftId}
                  onSend={send}
                  onReply={appendReply}
                />
              ),
            )}
            {isPending ? <TypingIndicator /> : null}
            {suggestions.length > 0 ? (
              <div className="flex flex-wrap gap-2 pl-11">
                {suggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => send(suggestion)}
                    className="max-w-full truncate rounded-full border bg-background px-3 py-1.5 text-left text-sm text-foreground/90 shadow-xs transition-colors hover:border-primary/40 hover:bg-primary/5 hover:text-primary"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        )}
      </div>

      <Composer value={input} onChange={setInput} onSend={() => send(input)} busy={isPending} />
    </div>
  );
}

// ---------------------------------------------------------------------------

function BotMessage({
  reply,
  animate,
  onPlayed,
  draftActive,
  onSend,
  onReply,
}: {
  reply: BotReply;
  animate: boolean;
  onPlayed: () => void;
  draftActive: boolean;
  onSend: (text: string) => void;
  onReply: (reply: BotReply) => void;
}) {
  // Mark the entrance animation as played once it has had time to finish.
  // (Pages kept by <Activity> re-run effects when shown again; that only
  // restarts this timer, it never replays a finished animation.)
  const total = reply.blocks.length * BLOCK_STAGGER_MS + MAX_WORD_DELAY_MS + 400;
  const finish = useEffectEvent(onPlayed);
  useEffect(() => {
    if (!animate) return;
    const timer = setTimeout(() => finish(), total);
    return () => clearTimeout(timer);
  }, [animate, total]);

  return (
    <div className="flex gap-3">
      <BotAvatar className="mt-0.5 size-8" />
      <div className="min-w-0 flex-1 space-y-2.5">
        {reply.blocks.map((block, index) => {
          const delay = index * BLOCK_STAGGER_MS;
          if (block.kind === "text") {
            return <TextBubble key={index} text={block.text} tone={block.tone} animate={animate} delay={delay} />;
          }
          return (
            <div
              key={index}
              className={animate ? "animate-rise-in" : undefined}
              style={animate ? { animationDelay: `${delay + 120}ms` } : undefined}
            >
              <BlockCard block={block} draftActive={draftActive} onSend={onSend} onReply={onReply} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

function BlockCard({
  block,
  draftActive,
  onSend,
  onReply,
}: {
  block: Exclude<ChatBlock, { kind: "text" }>;
  draftActive: boolean;
  onSend: (text: string) => void;
  onReply: (reply: BotReply) => void;
}) {
  switch (block.kind) {
    case "request":
      return <RequestCard request={block.request} />;
    case "requestList":
      return (
        <RequestListCard
          title={block.title}
          items={block.items}
          total={block.total}
          emptyText={block.emptyText}
          moreHref={block.moreHref}
          decideButton={block.decideButton}
          onSend={onSend}
        />
      );
    case "draft":
      return (
        <DraftCard draft={block.draft} preview={block.preview} active={draftActive} onSend={onSend} onReply={onReply} />
      );
    case "decision":
      return <DecisionCard action={block.action} request={block.request} comment={block.comment} onReply={onReply} />;
    case "chain":
      return <ChainCard levels={block.levels} />;
    case "rates":
      return <RatesCard rates={block.rates} />;
    case "summary":
      return <SummaryCard summary={block.summary} />;
  }
}

const TONE: Record<Exclude<TextTone, "default">, { icon: LucideIcon; className: string }> = {
  success: { icon: CircleCheck, className: "border-emerald-200 bg-emerald-50 text-emerald-950 [&>svg]:text-emerald-600" },
  warning: { icon: TriangleExclamationPoint, className: "border-amber-200 bg-amber-50 text-amber-950 [&>svg]:text-amber-600" },
  error: { icon: CircleX, className: "border-rose-200 bg-rose-50 text-rose-950 [&>svg]:text-rose-600" },
};

function TextBubble({ text, tone, animate, delay }: { text: string; tone?: TextTone; animate: boolean; delay: number }) {
  const toned = tone && tone !== "default" ? TONE[tone] : undefined;
  return (
    <div
      className={cn(
        "w-fit max-w-full rounded-2xl rounded-tl-sm border px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-line",
        toned ? cn("flex items-start gap-2", toned.className) : "border-transparent bg-muted/70",
      )}
    >
      {toned ? <toned.icon className="mt-0.5 size-4 shrink-0" aria-hidden /> : null}
      <p>{animate ? <AnimatedText text={text} startDelay={delay} /> : text}</p>
    </div>
  );
}

/** Word-by-word fade-in in pure CSS: one span per word with a staggered delay. */
function AnimatedText({ text, startDelay }: { text: string; startDelay: number }) {
  let word = 0;
  return text.split(/(\s+)/).map((token, index) => {
    if (token === "" || /^\s+$/.test(token)) return token;
    const style: CSSProperties = {
      animationDelay: `${startDelay + Math.min(word * WORD_STAGGER_MS, MAX_WORD_DELAY_MS)}ms`,
    };
    word += 1;
    return (
      <span key={index} className="animate-word-in inline-block" style={style}>
        {token}
      </span>
    );
  });
}

function UserBubble({ text, initials }: { text: string; initials: string }) {
  return (
    <div className="flex justify-end gap-3">
      <p className="max-w-[85%] rounded-2xl rounded-tr-sm bg-primary px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-line text-primary-foreground">
        {text}
      </p>
      <span
        aria-hidden
        className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary"
      >
        {initials}
      </span>
    </div>
  );
}

function TypingIndicator() {
  return (
    <div className="flex items-center gap-3">
      <BotAvatar className="size-8" />
      <div className="flex items-center gap-1 rounded-2xl rounded-tl-sm bg-muted/70 px-4 py-3" role="status">
        {[0, 150, 300].map((delay) => (
          <span
            key={delay}
            className="size-1.5 animate-bounce rounded-full bg-muted-foreground/60"
            style={{ animationDelay: `${delay}ms` }}
          />
        ))}
        <span className="sr-only">Туслах бичиж байна…</span>
      </div>
    </div>
  );
}

function BotAvatar({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("grid shrink-0 place-items-center rounded-full bg-primary text-primary-foreground shadow-sm", className)}
    >
      <BotMessageSquare className="size-4" />
    </span>
  );
}

const STARTER_ICON: Record<Starter["icon"], LucideIcon> = {
  plus: Plus,
  undo: Undo2,
  search: Search,
  chain: Network,
  inbox: Inbox,
  alarm: AlarmClock,
  chart: ChartColumn,
  table: Table2,
};

function EmptyState({ role, onPick }: { role: RoleId; onPick: (text: string) => void }) {
  const user = userFor(role);
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-6 py-10 text-center">
      <BotAvatar className="size-12 [&>svg]:size-6" />
      <div className="space-y-1.5">
        <h2 className="text-xl font-semibold tracking-tight">Сайн байна уу, {user.name}!</h2>
        <p className="mx-auto max-w-md text-sm text-muted-foreground text-pretty">
          Та {user.title} ({user.level}-р шат) эрхээр ажиллаж байна.{" "}
          {role === "l1"
            ? "Шинэ хүсэлт үүсгэх, хүсэлт аль шатанд явааг шалгахад тусална."
            : "Таны шийдвэр хүлээж буй хүсэлтүүдийг харуулж, шийдвэрийн карт бэлдэнэ."}
        </p>
      </div>
      <div className="grid w-full max-w-2xl gap-3 text-left sm:grid-cols-2">
        {startersFor(role).map((starter) => {
          const Icon = STARTER_ICON[starter.icon];
          return (
            <button
              key={starter.prompt}
              type="button"
              onClick={() => onPick(starter.prompt)}
              className="group flex items-start gap-3 rounded-xl border bg-card p-4 text-left shadow-xs transition-colors hover:border-primary/40 hover:bg-primary/[0.03]"
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                <Icon className="size-4" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium group-hover:text-primary">{starter.title}</span>
                <span className="block text-xs text-muted-foreground">{starter.description}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Composer({
  value,
  onChange,
  onSend,
  busy,
}: {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  busy: boolean;
}) {
  const hintId = useId();
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSend();
      }}
      className="pt-2 pb-3"
    >
      <div className="flex items-end gap-2 rounded-xl border bg-background p-2 shadow-xs transition-shadow focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/25">
        <textarea
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              onSend();
            }
          }}
          rows={1}
          maxLength={2000}
          placeholder="Асуултаа бичнэ үү… (жишээ: IR-2026-0142 хаана явж байна?)"
          aria-label="Туслахад мессеж бичих"
          aria-describedby={hintId}
          className="field-sizing-content max-h-40 min-h-9 flex-1 resize-none bg-transparent px-2 py-1.5 text-sm outline-none placeholder:text-muted-foreground"
        />
        <Button type="submit" size="icon" disabled={busy || value.trim() === ""} aria-label="Илгээх">
          <ArrowUp />
        </Button>
      </div>
      <p id={hintId} className="mt-1.5 px-1 text-[11px] text-muted-foreground">
        Enter — илгээх · Shift+Enter — шинэ мөр. Туслах өгөгдлийг өөрөө өөрчлөхгүй: шийдвэр, илгээлт бүрийг та товчоор баталгаажуулна.
      </p>
    </form>
  );
}
