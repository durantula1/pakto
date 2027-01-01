import type { Metadata } from "next";

import { VatRateField } from "@/components/change-orders/vat-rate-field";
import { ExportDataLink } from "@/components/settings/account-dialogs";
import {
  AutoSaveForm,
  AutoSaveStatus,
} from "@/components/settings/auto-save-form";
import { AutoSaveSelect } from "@/components/settings/auto-save-select";
import { LogoUploader } from "@/components/settings/logo-uploader";
import {
  SettingsGroup,
  SettingsRow,
} from "@/components/settings/settings-group";
import { Input } from "@/components/ui/input";
import { TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DetailTabs } from "@/components/workspace/detail-tabs";
import { requireOwner } from "@/lib/authz/project-access";
import { requireTenantContext } from "@/lib/authz/tenant-context";
import {
  updateDefaultTaxRateAction,
  updateClientRemindersAction,
  updateOfferValidityAction,
  updateOrganizationAction,
  updateOrganizationPhoneAction,
  updateStageWarningAction,
  updateWorkModesAction,
} from "@/modules/organizations/actions";
import { updatePaymentReminderAction } from "@/modules/finance/actions";
import { stageWarningChoices } from "@/modules/work/labels";
import { getOrganizationSettings } from "@/modules/organizations/queries";
import { orForbidden } from "@/lib/authz/page-access";
import { termsFor } from "@/lib/terms";

const tabs = ["company", "modules", "offers", "deadlines", "data"] as const;

export const metadata: Metadata = { title: "Фирма · Настройки" };

export default async function OrganizationSettingsPage({
  searchParams,
}: PageProps<"/app/settings/organization">) {
  const [context, query] = await Promise.all([
    requireTenantContext(),
    searchParams,
  ]);
  const requested = tabs.find((item) => item === query.tab) ?? "company";
  await orForbidden(requireOwner(context));
  const organization = await getOrganizationSettings(context.organizationId);
  if (!organization) return null;
  const terms = termsFor(organization.vertical);
  const legal = organization.vertical === "legal";
  const tab =
    legal && (requested === "offers" || requested === "deadlines")
      ? "modules"
      : requested;
  const onOff = [
    { value: "on", label: "Включен" },
    { value: "off", label: "Изключен" },
  ];

  // Payments are a module; without it, or without a portal, there is nothing to remind of.
  const paymentReminder =
    organization.financeEnabled && organization.portalMode !== "off" ? (
      <SettingsRow
        label={
          legal
            ? "Напомняне за неплатен хонорар"
            : "Напомняне за неплатена вноска"
        }
        description={
          legal
            ? "Клиентът получава едно писмо, ако хонорар, който вече е видял, не е платен до избрания ден след падежа му. Ако няма падеж, дните се броят от добавянето му."
            : "Клиентът получава едно писмо, ако вноската не е платена до избрания ден след срока ѝ. Не се праща, ако клиентът е отбелязал, че е платил."
        }
      >
        <AutoSaveForm
          action={updatePaymentReminderAction}
          className="flex w-full flex-wrap items-center gap-2"
        >
          <AutoSaveSelect
            label="Напомняне за плащане"
            name="days"
            value={String(organization.clientPaymentReminderDays)}
            options={[
              { value: "0", label: "Изключено" },
              { value: "1", label: "След 1 ден" },
              { value: "3", label: "След 3 дни" },
              { value: "7", label: "След 7 дни" },
              { value: "14", label: "След 14 дни" },
            ]}
          />
          <AutoSaveStatus />
        </AutoSaveForm>
      </SettingsRow>
    ) : null;

  // Each row saves on its own, so a typo in one field never blocks another.
  return (
    <>
      <DetailTabs defaultTab={tab}>
        {/* Phones come here from the flat list, each row straight to its part. */}
        <TabsList className="max-lg:hidden">
          <TabsTrigger id="company">
            {legal ? "Профил на кантората" : "Фирмен профил"}
          </TabsTrigger>
          <TabsTrigger id="modules">Модули</TabsTrigger>
          {/* A law firm has no offers, stages or offer reminders: those tabs are the old functionality. */}
          {legal ? null : <TabsTrigger id="offers">{terms.offers}</TabsTrigger>}
          {legal ? null : (
            <TabsTrigger id="deadlines">Срокове и писма</TabsTrigger>
          )}
          <TabsTrigger id="data">Данни</TabsTrigger>
        </TabsList>
        <TabsContent id="company" className="flex flex-col gap-7 pt-4">
          <SettingsGroup
            id="logo"
            title="Как те виждат клиентите"
            description="Промените се запазват автоматично."
          >
            <SettingsRow
              label={legal ? "Име на кантората" : "Име на фирмата"}
              description={
                legal
                  ? "В портала и в имейлите до клиента."
                  : "В портала, в имейлите до клиента и в PDF."
              }
              htmlFor="organization-name"
            >
              <AutoSaveForm
                action={updateOrganizationAction}
                className="flex w-full flex-wrap items-center gap-2"
              >
                <Input
                  id="organization-name"
                  name="name"
                  defaultValue={organization.name}
                  required
                  minLength={2}
                  maxLength={120}
                  className="h-9 @xl:max-w-sm"
                />
                <AutoSaveStatus />
              </AutoSaveForm>
            </SettingsRow>
            <SettingsRow
              label={legal ? "Телефон на кантората" : "Телефон на фирмата"}
              description="По желание. Клиентите ще виждат в портала бутони „Обадете се“ и Viber."
              htmlFor="organization-phone"
            >
              <AutoSaveForm
                action={updateOrganizationPhoneAction}
                className="flex w-full flex-wrap items-center gap-2"
              >
                <Input
                  id="organization-phone"
                  name="phone"
                  type="tel"
                  defaultValue={organization.phone ?? ""}
                  maxLength={30}
                  autoComplete="tel"
                  placeholder="+359 888 123 456"
                  className="h-9 @xl:max-w-sm"
                />
                <AutoSaveStatus />
              </AutoSaveForm>
            </SettingsRow>
            <LogoUploader
              organizationName={organization.name}
              initialUrl={organization.logoUrl}
              initialDimensions={organization.logoDimensions}
              initialSize={organization.logoSize}
              legal={legal}
            />
          </SettingsGroup>
        </TabsContent>
        {legal ? null : (
          <TabsContent id="offers" className="flex flex-col gap-7 pt-4">
            <SettingsGroup
              title={`${terms.offers} по подразбиране`}
              description={
                legal
                  ? "Важат за новите предложения за хонорар. Всяко предложение може да ги смени."
                  : "Важат за новите оферти. Всяка оферта може да ги смени."
              }
            >
              <SettingsRow
                label="ДДС"
                description="„Без ДДС“ е за фирми, които не са регистрирани по ЗДДС, или за необлагаеми услуги."
              >
                <AutoSaveForm
                  action={updateDefaultTaxRateAction}
                  className="flex w-full flex-wrap items-center gap-2"
                >
                  <VatRateField
                    compact
                    defaultValue={organization.defaultTaxRate}
                    className="w-full @xl:max-w-sm"
                  />
                  <AutoSaveStatus />
                </AutoSaveForm>
              </SettingsRow>
              <SettingsRow
                label="Валидност на офертите"
                description="Клиентът вижда до кога важи цената. След края офертата изтича."
                htmlFor="offer-validity"
              >
                <AutoSaveForm
                  action={updateOfferValidityAction}
                  className="flex w-full flex-wrap items-center gap-2"
                >
                  <div className="flex h-9 items-center overflow-hidden rounded-lg border border-input bg-transparent focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
                    <input
                      id="offer-validity"
                      name="offerValidityDays"
                      type="text"
                      inputMode="numeric"
                      maxLength={3}
                      defaultValue={organization.offerValidityDays}
                      required
                      className="h-full w-16 bg-transparent px-2.5 text-right tabular-nums outline-none"
                    />
                    <span className="px-2.5 text-muted-foreground">дни</span>
                  </div>
                  <AutoSaveStatus />
                </AutoSaveForm>
              </SettingsRow>
            </SettingsGroup>
          </TabsContent>
        )}
        <TabsContent id="modules" className="flex flex-col gap-7 pt-4">
          <SettingsGroup
            id="approval"
            title={
              legal ? "Модули на кантората" : "Как се договаряте с клиентите"
            }
            description={
              legal
                ? "Включете само това, което ползвате."
                : "Важи за новите оферти и промени. Всяка оферта може да го смени само за себе си."
            }
          >
            <AutoSaveForm
              action={updateWorkModesAction}
              className="flex w-full flex-col"
            >
              {legal ? (
                <>
                  {/* Not shown to a law firm, but the form saves every module at once. */}
                  <input
                    type="hidden"
                    name="approval"
                    value={organization.approvalMode}
                  />
                  <input
                    type="hidden"
                    name="tasks"
                    value={organization.tasksEnabled ? "on" : "off"}
                  />
                  <input
                    type="hidden"
                    name="catalog"
                    value={organization.catalogEnabled ? "on" : "off"}
                  />
                  <input
                    type="hidden"
                    name="offers"
                    value={organization.offersEnabled ? "on" : "off"}
                  />
                  <SettingsRow
                    label="Клиентски портал"
                    description="Включен: клиентът получава личен линк, вижда делото, споделените заседания и документи, потвърждава хонорара и може да ви изпрати документ. Само за преглед: вижда, без да потвърждава и изпраща. Изключен: без линкове и без писма до клиента."
                  >
                    <AutoSaveSelect
                      label="Клиентски портал"
                      name="portal"
                      value={organization.portalMode}
                      options={[
                        { value: "full", label: "Включен" },
                        { value: "view_only", label: "Само за преглед" },
                        { value: "off", label: "Изключен" },
                      ]}
                    />
                  </SettingsRow>
                  <SettingsRow
                    label="Модул „Хонорари“"
                    description="Хонорарите в делата, изпращането им на клиента за потвърждение и страницата „Хонорари“ с платеното и неплатеното."
                  >
                    <AutoSaveSelect
                      label="Модул „Хонорари“"
                      name="finance"
                      value={organization.financeEnabled ? "on" : "off"}
                      options={onOff}
                    />
                  </SettingsRow>
                  <SettingsRow
                    label="Модул „Календар“"
                    description="Заседания, срокове и срещи с напомняне по имейл. Свързва се с Google, Apple или Outlook календар с едно натискане."
                  >
                    <AutoSaveSelect
                      label="Модул „Календар“"
                      name="calendar"
                      value={organization.calendarEnabled ? "on" : "off"}
                      options={onOff}
                    />
                  </SettingsRow>
                  <SettingsRow
                    label="Сутрешен имейл „Днес и утре“"
                    description="Всеки работен ден в 7:30 всеки от екипа получава своите заседания и срещи за днес и утре и сроковете до 7 дни. Работи с модул „Календар“."
                  >
                    <AutoSaveSelect
                      label="Сутрешен имейл „Днес и утре“"
                      name="digest"
                      value={organization.morningDigestEnabled ? "on" : "off"}
                      options={[
                        { value: "on", label: "Пуснат" },
                        { value: "off", label: "Спрян" },
                      ]}
                    />
                  </SettingsRow>
                  <SettingsRow
                    label="Тип"
                    description="„Адвокатска кантора“: дела, заседания, срокове и хонорари. „Проекти и услуги“ връща офертите, етапите и плащанията по проекти."
                  >
                    <AutoSaveSelect
                      label="Тип"
                      name="vertical"
                      value={organization.vertical}
                      options={[
                        { value: "general", label: "Проекти и услуги" },
                        { value: "legal", label: "Адвокатска кантора" },
                      ]}
                    />
                    <AutoSaveStatus />
                  </SettingsRow>
                </>
              ) : (
                <>
                  <SettingsRow
                    label="Как клиентите потвърждават офертите"
                    description={
                      organization.portalMode === "full"
                        ? "С линк: клиентът одобрява в портала с код от имейла. Отбелязваме го ние: ти записваш, че клиентът се е съгласил устно, с подписан договор или по имейл."
                        : "Без пълен клиентски портал клиентът няма къде да одобри, затова съгласието го отбелязвате вие."
                    }
                  >
                    <AutoSaveSelect
                      label="Как клиентите потвърждават офертите"
                      name="approval"
                      value={organization.approvalMode}
                      options={[
                        { value: "client", label: "Клиентът одобрява с линк" },
                        { value: "staff", label: "Отбелязваме го ние" },
                      ]}
                    />
                  </SettingsRow>
                  <SettingsRow
                    label="Клиентски портал"
                    description="Пълен: клиентът вижда проекта, одобрява, пита и приема работата. Само за преглед: вижда етапите, плащанията и документите, без да решава. Изключен: без линкове и без писма до клиента."
                  >
                    <AutoSaveSelect
                      label="Клиентски портал"
                      name="portal"
                      value={organization.portalMode}
                      options={[
                        { value: "full", label: "Пълен" },
                        { value: "view_only", label: "Само за преглед" },
                        { value: "off", label: "Изключен" },
                      ]}
                    />
                  </SettingsRow>
                  <SettingsRow
                    label="Модул „Задачи“"
                    description="Табло със задачи за екипа, по проекти и по хора."
                  >
                    <AutoSaveSelect
                      label="Модул „Задачи“"
                      name="tasks"
                      value={organization.tasksEnabled ? "on" : "off"}
                      options={[
                        { value: "on", label: "Включен" },
                        { value: "off", label: "Изключен" },
                      ]}
                    />
                  </SettingsRow>
                  <SettingsRow
                    label="Модул „Каталог“"
                    description="Услуги и материали с цени, които се добавят в офертите с едно докосване."
                  >
                    <AutoSaveSelect
                      label="Модул „Каталог“"
                      name="catalog"
                      value={organization.catalogEnabled ? "on" : "off"}
                      options={[
                        { value: "on", label: "Включен" },
                        { value: "off", label: "Изключен" },
                      ]}
                    />
                  </SettingsRow>
                  <SettingsRow
                    label="Модул „Финанси“"
                    description={`Планът за плащане в офертите, плащанията по ${terms.projectsDative} и страницата „${terms.finance}“.`}
                  >
                    <AutoSaveSelect
                      label="Модул „Финанси“"
                      name="finance"
                      value={organization.financeEnabled ? "on" : "off"}
                      options={onOff}
                    />
                  </SettingsRow>
                  <SettingsRow
                    label={`Модул „${terms.offers}“`}
                    description={
                      legal
                        ? "Предложения за хонорар, които клиентът приема с код от имейла. Изключен: Pakto остава досие, календар и хранилище за делата."
                        : "Офертите и промените, които клиентът одобрява. Изключен: Pakto остава проекти, етапи и документи."
                    }
                  >
                    <AutoSaveSelect
                      label={`Модул „${terms.offers}“`}
                      name="offers"
                      value={organization.offersEnabled ? "on" : "off"}
                      options={onOff}
                    />
                  </SettingsRow>
                  <SettingsRow
                    label="Модул „Календар“"
                    description={
                      legal
                        ? "Заседания, срокове и срещи, напомняне по имейл и абонамент от Google или Apple календар."
                        : "Срещи, огледи и срокове, напомняне по имейл и абонамент от Google или Apple календар."
                    }
                  >
                    <AutoSaveSelect
                      label="Модул „Календар“"
                      name="calendar"
                      value={organization.calendarEnabled ? "on" : "off"}
                      options={onOff}
                    />
                  </SettingsRow>
                  <SettingsRow
                    label="Сутрешен имейл „Днес и утре“"
                    description="Всеки работен ден в 7:30 всеки от екипа получава своите събития за днес и утре и сроковете до 7 дни. Работи с модул „Календар“."
                  >
                    <AutoSaveSelect
                      label="Сутрешен имейл „Днес и утре“"
                      name="digest"
                      value={organization.morningDigestEnabled ? "on" : "off"}
                      options={[
                        { value: "on", label: "Пуснат" },
                        { value: "off", label: "Спрян" },
                      ]}
                    />
                  </SettingsRow>
                </>
              )}
            </AutoSaveForm>
            <p className="px-4 py-3 text-sm text-muted-foreground">
              Изключеният модул изчезва от менюто и спира писмата си. Данните
              остават и се връщат, щом го включиш отново.
            </p>
          </SettingsGroup>
          {legal && paymentReminder ? (
            <SettingsGroup
              title="Автоматични писма към клиента"
              description="Пращат се сутрин, само по активни дела."
            >
              {paymentReminder}
            </SettingsGroup>
          ) : null}
        </TabsContent>
        {legal ? null : (
          <TabsContent id="deadlines" className="flex flex-col gap-7 pt-4">
            <SettingsGroup
              title="Срокове и етапи"
              description="Важи за работния преглед и списъка с етапи на целия екип."
            >
              <SettingsRow
                label="Кога един етап „наближава“"
                description="Етапи със срок в този период се показват като наближаващи. Просрочените се показват винаги."
              >
                <AutoSaveForm
                  action={updateStageWarningAction}
                  className="flex w-full flex-wrap items-center gap-2"
                >
                  <AutoSaveSelect
                    label="Кога един етап „наближава“"
                    name="days"
                    value={String(organization.stageWarningDays)}
                    options={stageWarningChoices.map((value) => ({
                      value: String(value),
                      label:
                        value === 1
                          ? "1 ден преди срока"
                          : `${value} дни преди срока`,
                    }))}
                  />
                  <AutoSaveStatus />
                </AutoSaveForm>
              </SettingsRow>
            </SettingsGroup>

            <SettingsGroup
              title="Автоматични писма към клиента"
              description="Пращат се сутрин, само по активни проекти. Ръчното „Напомни на клиента“ винаги е налично."
            >
              <AutoSaveForm
                action={updateClientRemindersAction}
                className="flex w-full flex-col"
              >
                <SettingsRow
                  label="Напомняне, ако няма отговор"
                  description="Клиентът получава едно учтиво писмо, ако не е отговорил на офертата до избрания ден."
                >
                  <AutoSaveSelect
                    label="Напомняне, ако няма отговор"
                    name="nudge"
                    value={String(organization.clientNudgeAfterDays)}
                    options={[
                      [0, "Изключено"],
                      [1, "След 1 ден"],
                      [2, "След 2 дни"],
                      [3, "След 3 дни"],
                      [5, "След 5 дни"],
                      [7, "След 7 дни"],
                      [10, "След 10 дни"],
                      [14, "След 14 дни"],
                    ].map(([value, label]) => ({
                      value: String(value),
                      label: String(label),
                    }))}
                  />
                </SettingsRow>
                <SettingsRow
                  label="Предупреждение преди изтичане"
                  description="Едно писмо преди да изтече срокът на офертата."
                >
                  <AutoSaveSelect
                    label="Предупреждение преди изтичане"
                    name="warning"
                    value={String(organization.clientExpiryWarningDays)}
                    options={[
                      [0, "Изключено"],
                      [1, "1 ден преди"],
                      [2, "2 дни преди"],
                      [3, "3 дни преди"],
                      [5, "5 дни преди"],
                      [7, "7 дни преди"],
                    ].map(([value, label]) => ({
                      value: String(value),
                      label: String(label),
                    }))}
                  />
                </SettingsRow>
                <SettingsRow
                  label="Писмо за графика и снимките"
                  description="Едно писмо на ден, когато етапите се променят или има нови снимки от работата."
                >
                  <AutoSaveSelect
                    label="Писмо за графика и снимките"
                    name="digest"
                    value={
                      organization.clientScheduleDigestEnabled ? "on" : "off"
                    }
                    options={[
                      { value: "on", label: "Включено" },
                      { value: "off", label: "Изключено" },
                    ]}
                  />
                  <AutoSaveStatus />
                </SettingsRow>
              </AutoSaveForm>
              {paymentReminder}
            </SettingsGroup>
          </TabsContent>
        )}
        <TabsContent id="data" className="flex flex-col gap-7 pt-4">
          <SettingsGroup title="Данни">
            <SettingsRow
              label={
                legal
                  ? "Изтегли данните на кантората"
                  : "Изтегли данните на фирмата"
              }
              description={
                legal
                  ? "Дела, клиенти, заседания и срокове, хонорари и плащания в един JSON файл."
                  : "Проекти, контакти, оферти с версиите им, решения, етапи и плащания в един JSON файл."
              }
              align="end"
            >
              <ExportDataLink
                href="/api/organization/export"
                label="Изтегли данните (JSON)"
                fileLabel={
                  legal
                    ? "Данните на кантората · JSON"
                    : "Данните на фирмата · JSON"
                }
              />
            </SettingsRow>
          </SettingsGroup>
        </TabsContent>
      </DetailTabs>
    </>
  );
}
