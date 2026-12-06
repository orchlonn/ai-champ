import { Plus } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { getCurrentRole } from "@/lib/data";

/** Only the first-level manager creates requests (through the assistant). Render inside <Suspense>. */
export async function NewRequestButton() {
  const role = await getCurrentRole();
  if (role !== "l1") return null;
  return (
    <Button asChild>
      <Link href="/assistant?start=new">
        <Plus />
        Шинэ хүсэлт
      </Link>
    </Button>
  );
}
