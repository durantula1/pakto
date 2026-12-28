import { SettingsNav } from "@/components/settings/settings-nav";
import { SettingsPanes } from "@/components/settings/settings-panes";
import { PageHeader } from "@/components/workspace/page/page-header";
import { PageShell } from "@/components/workspace/page/page-shell";
import { requireTenantContext } from "@/lib/authz/tenant-context";

export default async function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const context = await requireTenantContext();
  return (
    <PageShell>
      <PageHeader page="settings" />
      <div className="grid gap-6 lg:grid-cols-[13.75rem_minmax(0,1fr)] lg:gap-10">
        <SettingsNav
          owner={context.role === "owner"}
          companyLabel={
            context.features.vertical === "legal" ? "Кантора" : "Фирма"
          }
        />
        <SettingsPanes
          owner={context.role === "owner"}
          legal={context.features.vertical === "legal"}
          offers={context.features.vertical !== "legal"}
        >
          {children}
        </SettingsPanes>
      </div>
    </PageShell>
  );
}
