import { isLawFirm } from "@/lib/authz/vertical";
import { OrganizationSettingsSkeleton } from "../settings-skeleton";

export default async function Loading() {
  return <OrganizationSettingsSkeleton legal={await isLawFirm()} />;
}
