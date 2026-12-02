import { isLawFirm } from "@/lib/authz/vertical";
import { TeamPageSkeleton } from "./team-sections";

export default async function TeamLoading() {
  return <TeamPageSkeleton legal={await isLawFirm()} />;
}
