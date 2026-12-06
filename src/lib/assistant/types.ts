/**
 * Serializable chat protocol between the scripted assistant (server) and the
 * chat UI (client). Every block is plain data; cards are rendered client-side.
 */
import type { DecisionAction, DraftField, DraftInput } from "@/lib/domain/types";
import type { ChainLevelView, RatesView, RequestView, SummaryView } from "@/lib/view";

/** Conversation memory the client sends back with every message. */
export interface ChatState {
  /** Present while L1 is filling in a new request. */
  draft?: Partial<DraftInput>;
  /** The draft field the assistant just asked about (undefined once complete). */
  awaiting?: DraftField;
  /** The request the conversation is about, so "батлах" works without an id. */
  focusId?: string;
}

export interface DraftPreview {
  customerName: string;
  customerTypeLabel: string;
  accountNumber: string;
  product: string;
  balanceText: string;
  termText: string;
  standardRateText: string;
  requestedRateText: string;
  spreadText: string;
  annualExtraCostText: string;
  justification: string;
  /** "Ахлах менежер → Хэлтсийн дарга → Захирал" */
  routeText: string;
}

export type TextTone = "default" | "success" | "warning" | "error";

export type ChatBlock =
  | { kind: "text"; text: string; tone?: TextTone }
  | { kind: "request"; request: RequestView }
  | {
      kind: "requestList";
      title: string;
      items: RequestView[];
      total: number;
      emptyText: string;
      /** Link to the full list on /requests when items were truncated. */
      moreHref?: string;
      /** Show a quick "Шийдвэр гаргах" button per item (reviewer queues). */
      decideButton?: boolean;
    }
  | { kind: "draft"; draft: DraftInput; preview: DraftPreview }
  | { kind: "decision"; action: DecisionAction; request: RequestView; comment?: string }
  | { kind: "chain"; levels: ChainLevelView[] }
  | { kind: "rates"; rates: RatesView }
  | { kind: "summary"; summary: SummaryView };

export interface BotReply {
  blocks: ChatBlock[];
  suggestions: string[];
  state: ChatState;
}

/** One entry in the chat transcript (client state; ids are created in event handlers). */
export type ChatMessage = { id: string; from: "user"; text: string } | { id: string; from: "bot"; reply: BotReply };
