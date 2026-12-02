import { isLawFirm } from "@/lib/authz/vertical";
import { CasePageSkeleton, ProjectPageSkeleton } from "./project-skeleton";

export default async function ProjectLoading() {
  return (await isLawFirm()) ? <CasePageSkeleton /> : <ProjectPageSkeleton />;
}
