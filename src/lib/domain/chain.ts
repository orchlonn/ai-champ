import type { DemoUser, Level, RoleId } from "./types";

export interface ChainLevel {
  level: Level;
  role: RoleId;
  title: string;
  duty: string;
}

/** The fixed approval chain: every request passes every level in order. */
export const CHAIN: readonly ChainLevel[] = [
  { level: 1, role: "l1", title: "Бэк офисын менежер", duty: "Хүсэлт үүсгэж илгээнэ, буцаагдсан хүсэлтийг засварлана" },
  { level: 2, role: "l2", title: "Ахлах менежер", duty: "Бүрдүүлбэр, үндэслэлийн бүрэн байдлыг хянана" },
  { level: 3, role: "l3", title: "Хэлтсийн дарга", duty: "Хүүгийн зөрүү, зардлын нөлөөг үнэлнэ" },
  { level: 4, role: "l4", title: "Захирал", duty: "Эцсийн шийдвэр гаргана" },
];

export const ROLES: readonly RoleId[] = ["l1", "l2", "l3", "l4"];

export const DEMO_USERS: Readonly<Record<RoleId, DemoUser>> = {
  l1: { role: "l1", level: 1, name: "Б.Анужин", title: "Бэк офисын менежер", initials: "БА" },
  l2: { role: "l2", level: 2, name: "Т.Мөнхбат", title: "Ахлах менежер", initials: "ТМ" },
  l3: { role: "l3", level: 3, name: "Г.Энхтуяа", title: "Хэлтсийн дарга", initials: "ГЭ" },
  l4: { role: "l4", level: 4, name: "Ж.Батсүх", title: "Захирал", initials: "ЖБ" },
};

export function isRoleId(value: unknown): value is RoleId {
  return value === "l1" || value === "l2" || value === "l3" || value === "l4";
}

export function userFor(role: RoleId): DemoUser {
  return DEMO_USERS[role];
}

export function levelOf(role: RoleId): Level {
  return DEMO_USERS[role].level;
}

export function roleAt(level: Level): RoleId {
  return CHAIN[level - 1].role;
}

export function userAtLevel(level: Level): DemoUser {
  return DEMO_USERS[roleAt(level)];
}

export function levelTitle(level: Level): string {
  return CHAIN[level - 1].title;
}
