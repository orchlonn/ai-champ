import type { RoleId } from "@/lib/domain/types";

export interface Starter {
  title: string;
  description: string;
  prompt: string;
  icon: "plus" | "undo" | "search" | "chain" | "inbox" | "alarm" | "chart" | "table";
}

/** Suggestion cards on the empty chat screen, per role. */
export function startersFor(role: RoleId): Starter[] {
  if (role === "l1") {
    return [
      { title: "Шинэ хүсэлт үүсгэх", description: "Алхам алхмаар эсвэл нэг мөрөөр бөглөнө", prompt: "Шинэ хүсэлт үүсгэх", icon: "plus" },
      { title: "Буцаагдсан хүсэлтүүд", description: "Засварлах шаардлагатай хүсэлт, шалтгаан", prompt: "Буцаагдсан хүсэлтүүд", icon: "undo" },
      { title: "Хүсэлтийн төлөв", description: "IR-2026-0141 аль шатанд байна?", prompt: "IR-2026-0141 хаана явж байна?", icon: "search" },
      { title: "Батлах шат дамжлага", description: "Хэн, ямар дарааллаар батлах вэ", prompt: "Батлах шат дамжлага", icon: "chain" },
    ];
  }
  return [
    { title: "Надаас хүлээгдэж буй", description: "Таны шийдвэрийг хүлээж буй хүсэлтүүд", prompt: "Надаас хүлээгдэж буй хүсэлтүүд", icon: "inbox" },
    { title: "Хугацаа хэтэрсэн", description: "Нэг шатанд 24 цагаас удаж буй хүсэлтүүд", prompt: "Хугацаа хэтэрсэн хүсэлтүүд", icon: "alarm" },
    { title: "Ерөнхий тойм", description: "Төлөв, дүн, дундаж шийдвэрийн хугацаа", prompt: "Ерөнхий тойм", icon: "chart" },
    { title: "Стандарт хүүгийн хүснэгт", description: "Хугацаа тус бүрийн стандарт ба дээд хүү", prompt: "Стандарт хүүгийн хүснэгт", icon: "table" },
  ];
}
