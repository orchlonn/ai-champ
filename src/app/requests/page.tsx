import type { Metadata } from "next";
import { Suspense } from "react";

import { NewRequestButton } from "@/components/requests/new-request-button";
import { RequestsView, RequestsViewSkeleton } from "@/components/requests/requests-view";
import { StatTiles, StatTilesSkeleton } from "@/components/requests/stat-tiles";
import { PageHeader } from "@/components/shell/page-header";

export const metadata: Metadata = { title: "Хүсэлтүүд" };

export default function RequestsPage(props: PageProps<"/requests">) {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 p-4 md:p-8">
      <PageHeader
        title="Хүсэлтийн төлөв"
        description="Хадгаламжийн тусгай хүүгийн хүсэлт бүр Бэк офисын менежерээс эхэлж Ахлах менежер, Хэлтсийн дарга, Захирлаар дарааллаар батлагдана."
      >
        <Suspense fallback={null}>
          <NewRequestButton />
        </Suspense>
      </PageHeader>
      <Suspense fallback={<StatTilesSkeleton />}>
        <StatTiles />
      </Suspense>
      <Suspense fallback={<RequestsViewSkeleton />}>
        <RequestsView searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
