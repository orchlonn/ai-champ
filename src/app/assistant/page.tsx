import type { Metadata } from "next";
import { Suspense } from "react";

import { AssistantScreen, ChatSkeleton } from "@/components/assistant/assistant-screen";

export const metadata: Metadata = { title: "Туслах" };

export default function AssistantPage(props: PageProps<"/assistant">) {
  return (
    <div className="mx-auto flex h-[calc(100dvh-3.5rem)] w-full max-w-4xl flex-col px-3 md:px-6">
      <Suspense fallback={<ChatSkeleton />}>
        <AssistantScreen searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
