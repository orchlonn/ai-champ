import { getCurrentRole } from "@/lib/data";

import { RoleSwitcher } from "./role-switcher";

/** Reads the demo role cookie. Render inside <Suspense>. */
export async function UserMenu() {
  const role = await getCurrentRole();
  return <RoleSwitcher role={role} />;
}
