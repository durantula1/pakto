import { notFound } from "next/navigation";

import { requireTenantContext } from "@/lib/authz/tenant-context";

/** The calendar is a module (Settings → Фирма → Модули); switched off, the page is gone and its data stays. */
export default async function CalendarLayout({ children }: LayoutProps<"/app/calendar">) {
  const context = await requireTenantContext();
  if (!context.features.calendar) notFound();
  return children;
}
