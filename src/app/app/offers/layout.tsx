import { notFound } from "next/navigation";

import { requireTenantContext } from "@/lib/authz/tenant-context";

/** A company that switched offers off (Settings → Модули) has no offer pages; the data stays. */
export default async function OffersLayout({ children }: LayoutProps<"/app/offers">) {
  const context = await requireTenantContext();
  if (!context.features.offers) notFound();
  return children;
}
