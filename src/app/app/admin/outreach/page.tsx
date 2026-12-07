import type { Metadata } from "next";

import { AdminTabs } from "@/components/admin/admin-tabs";
import { OutreachPanel } from "@/components/admin/outreach-panel";
import { PageHeader } from "@/components/workspace/page/page-header";
import { PageShell } from "@/components/workspace/page/page-shell";
import { adminStatusCounts } from "@/modules/feature-requests/queries";
import { listOutreachCampaigns } from "@/modules/outreach/queries";
import {
  isPlatformAdmin,
  requirePlatformAdmin,
} from "@/modules/platform-admin/access";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: (await isPlatformAdmin()) ? "Кампания" : "Страницата не е намерена",
  };
}

export default async function AdminOutreachPage() {
  await requirePlatformAdmin();
  const [campaigns, { counts }] = await Promise.all([
    listOutreachCampaigns(),
    adminStatusCounts(),
  ]);
  return (
    <PageShell className="gap-5">
      <AdminTabs active="outreach" newRequests={counts.received} />
      <PageHeader page="adminOutreach" />
      {campaigns.map((overview) => (
        <OutreachPanel key={overview.campaign.id} overview={overview} />
      ))}
    </PageShell>
  );
}
