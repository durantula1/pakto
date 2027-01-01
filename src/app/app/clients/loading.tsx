import { ListFiltersSkeleton } from "@/components/workspace/list-filters";
import { PageHeader } from "@/components/workspace/page/page-header";
import { PageShell } from "@/components/workspace/page/page-shell";
import { isLawFirm } from "@/lib/authz/vertical";
import { ClientRegisterSkeleton } from "./client-register";
import { ClientsTableSkeleton } from "./clients-table";

export default async function Loading() {
  return (
    <PageShell>
      <PageHeader page="clients" />
      <ListFiltersSkeleton />
      {(await isLawFirm()) ? (
        <ClientRegisterSkeleton />
      ) : (
        <ClientsTableSkeleton />
      )}
    </PageShell>
  );
}
