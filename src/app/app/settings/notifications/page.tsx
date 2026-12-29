import type { Metadata } from "next";

import {
  AutoSaveForm,
  AutoSaveStatus,
  SettingsSwitch,
} from "@/components/settings/auto-save-form";
import { SettingsGroup } from "@/components/settings/settings-group";
import { SwitchGroupToggle } from "@/components/settings/switch-group-toggle";
import { PushSettings } from "@/components/push/push-settings";
import { can } from "@/lib/authz/permissions";
import { requireTenantContext } from "@/lib/authz/tenant-context";
import {
  emailEventGroups,
  legalEmailEvents,
  legalGroupDescriptions,
} from "@/modules/notifications/events";
import { updateNotificationPreferencesAction } from "@/modules/notifications/preference-actions";
import { vapidKeys } from "@/modules/push/keys";
import { getEmailPreferences } from "@/modules/notifications/preferences";

export const metadata: Metadata = { title: "Известия · Настройки" };

export default async function NotificationSettingsPage() {
  const context = await requireTenantContext();
  const seesPayments =
    can(context, "payments.record") || can(context, "finance.view");
  // Someone who cannot see payments is not offered emails about them.
  const legal = context.features.vertical === "legal";
  const preferences = (
    await getEmailPreferences(context.userId, context.organizationId)
  )
    .filter(
      (preference) =>
        seesPayments || !preference.eventType.startsWith("payment_"),
    )
    .filter((preference) =>
      legal
        ? legalEmailEvents.includes(preference.eventType)
        : preference.eventType !== "registry_change" &&
          preference.eventType !== "costs_reminder" &&
          (!legalEmailEvents.includes(preference.eventType) ||
            !preference.eventType.startsWith("client_")),
    )
    .filter(
      (preference) =>
        seesPayments ||
        (preference.eventType !== "client_fees_confirmed" &&
          preference.eventType !== "costs_reminder"),
    );
  const groups = (
    Object.keys(emailEventGroups) as (keyof typeof emailEventGroups)[]
  )
    .map((key) => ({
      key,
      ...emailEventGroups[key],
      ...(legal && legalGroupDescriptions[key]
        ? { description: legalGroupDescriptions[key] }
        : {}),
      items: preferences.filter((preference) => preference.group === key),
    }))
    .filter((group) => group.items.length);

  // One form: the action saves every event at once, and an unchecked switch means "only in the app".
  const email = (
    <AutoSaveForm
      action={updateNotificationPreferencesAction}
      className="flex flex-col gap-6"
    >
      <div className="relative rounded-xl bg-muted/60 px-4 py-3 text-sm text-muted-foreground">
        <p>
          В приложението получаваш всичко. Тук избираш кои известия да получаваш
          и по имейл, за да не пропуснеш нещо, докато работиш.
        </p>
        {/* Outside the box, so "Запазено" never moves the switches below. */}
        <AutoSaveStatus className="absolute right-0 bottom-full mb-1" />
      </div>
      {groups.map((group) => (
        <SettingsGroup
          key={group.key}
          title={group.title}
          description={group.description}
          action={
            <SwitchGroupToggle
              names={group.items.map((item) => item.eventType)}
            />
          }
        >
          {group.items.map((preference) => (
            <label
              key={preference.eventType}
              className="flex min-h-12 cursor-pointer items-center justify-between gap-4 px-4 py-2.5 transition-colors hover:bg-muted/40 sm:px-5"
            >
              <span>
                {legal && preference.eventType === "feature_request_released"
                  ? "Функция, която кантората заяви, е пусната"
                  : preference.label}
              </span>
              <SettingsSwitch
                name={preference.eventType}
                defaultChecked={preference.email}
              />
            </label>
          ))}
        </SettingsGroup>
      ))}
    </AutoSaveForm>
  );
  if (!legal) return email;
  return (
    <div className="flex flex-col gap-8">
      <PushSettings userId={context.userId} publicKey={vapidKeys().publicKey} />
      {email}
    </div>
  );
}
