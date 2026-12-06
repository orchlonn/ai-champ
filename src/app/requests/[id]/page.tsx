import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { RequestDetail, RequestDetailSkeleton } from "@/components/requests/request-detail";

export const metadata: Metadata = { title: "Хүсэлтийн дэлгэрэнгүй" };

export default function RequestPage(props: PageProps<"/requests/[id]">) {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 p-4 md:p-8">
      <Link
        href="/requests"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Хүсэлтүүд
      </Link>
      <Suspense fallback={<RequestDetailSkeleton />}>
        <RequestDetail params={props.params} />
      </Suspense>
    </div>
  );
}
