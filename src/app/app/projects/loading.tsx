import { ListFiltersSkeleton } from "@/components/workspace/list-filters";
import { PageHeader } from "@/components/workspace/page/page-header";
import { PageShell } from "@/components/workspace/page/page-shell";
import { isLawFirm } from "@/lib/authz/vertical";
import { ProjectsTableSkeleton } from "./projects-table";

export default async function ProjectsLoading() {
  return (
    <PageShell loading>
      <PageHeader page="projects" />
      <ListFiltersSkeleton />
      <ProjectsTableSkeleton legal={await isLawFirm()} />
    </PageShell>
  );
}
