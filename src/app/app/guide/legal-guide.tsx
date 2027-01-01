import Link from "next/link";
import {
  BellRing,
  Calculator,
  CalendarCheck2,
  CalendarDays,
  Euro,
  EyeOff,
  Eye,
  FolderOpen,
  Users,
} from "lucide-react";

import { InstallSection } from "@/components/install/install-section";
import type { OrganizationFeatures } from "@/lib/authz/tenant-context";

/**
 * "Как работи Pakto" for a law firm: how one case is kept, from the first entry to closing it.
 * Only what a law firm has: no offers, stages, change requests or tasks.
 */
export function LegalGuide({ features }: { features: OrganizationFeatures }) {
  const portal = features.portalMode !== "off";
  const promises = [
    {
      icon: FolderOpen,
      title: "Всичко по делото на едно място",
      text: "Срокове, производства, страни, документи, хонорари и бележки са раздели на делото. На телефона са един под друг в списък.",
    },
    ...(features.calendar
      ? [
          {
            icon: BellRing,
            title: "Не изпускаш срок",
            text: "Pakto изчислява срока, а календарът напомня по имейл ден и седмица преди него.",
          },
        ]
      : []),
    ...(portal
      ? [
          {
            icon: Eye,
            title: "Клиентът знае какво става",
            text: "От личен линк вижда делото и това, което споделиш, без да ти звъни.",
          },
        ]
      : []),
  ];
  // The case page is split into sections; the search box at the top finds a case by number, party or ЕИК.
  const steps = [
    {
      title: "Ново дело",
      text: "„Ново“ горе вляво или „+“ на телефона → „Ново дело“: клиент, вид на делото, съд и номер. Съдът и номерът са по желание, ако делото още не е заведено. Ако е заведено, „Импорт от ЕПЕП“ взема съда, вида, номера и годината и зарежда заседанията и актовете. Много дела наведнъж: „Дела“, „Зареди много дела“, постави списъка с номерата или качи Excel. За община, нотариус, преговори или договор избери „Ново“ → „Казус извън съда“: вместо съд и номер на дело има институция и входящ номер. Ако казусът стигне до съд, добавяш производство и той става дело.",
    },
    {
      title: "Производства",
      text: "В „Производства“ всяка инстанция или изпълнително дело е отделно производство със свой номер. Новата инстанция е „+ Ново производство“. Статусът може да е „Спряно“ или „Прекратено“. Когато делото е обявено за решаване, отбележи го в „Състояние“ или при „Проведено“ на заседанието, а „Днес“ показва от колко дни чакаш решението и кога Pakto е проверил делото в ЕПЕП за последно. При дела от ЕПЕП това става само, ако съдът е вписал резултата. Делото с ЕПЕП се обновява само, няколко пъти на работен ден, а публикуваните актове влизат в „Документи“. Отметнеш ли „Клиентът вижда заседанията от съда“, той получава имейл при всяка промяна.",
    },
    {
      title: "Страни и свързани дела",
      text: "В „Страни“ добавяш насрещната страна с ЕИК: името се попълва, а Pakto следи Търговския регистър и те известява при промяна. Ако името вече е от другата страна по твое дело, виждаш предупреждение за конфликт на интереси, също и при нов клиент и ново дело. „Свързани дела“ в „Производства“ връзва обжалването или частната жалба с делото, от което идват. Клиентът не ги вижда.",
    },
    ...(features.calendar
      ? [
          {
            title: "Заседания и срокове",
            text: "„+ Срок или заседание“ в делото, а отвсякъде другаде „Ново“ или „+“ на телефона. „Изчисли срок“ пита за датата на връчване и основанието, пресмята последния ден и го записва с едно натискане. До него са калкулаторите за лихва и държавна такса. При нов акт „Днес“ те пита връчен ли ти е и смята срока. „Ново“, „Съобщение от съда“ пресмята кога се смята за връчено електронно съобщение.",
          },
        ]
      : []),
    {
      title: "Документи",
      text: "„Документи“: папки за искове, доказателства, протоколи и решения. Качваш от компютъра или снимаш с телефона. „Създай документ“ попълва Word шаблон от данните на делото, а „Поискай документ“ праща на клиента молба да го качи през линка му.",
    },
    ...(features.finance
      ? [
          {
            title: "Хонорари",
            text: `Разделът „Хонорари“: за какво е и сумата, после „Добави“. Падежът е по желание. „Изпрати за потвърждение“ го праща на клиента, „Платен“ записва цялата сума, а „Частично плащане“ само платеното досега. Грешно записано плащане се маха с „Отмени“ до него. „Хонорари“ в менюто показва кой колко дължи и кое е просрочено, с филтри и Excel. Приходите по месеци и години са в „Плащания“.${portal ? " „Напомни за плащане“ праща имейл на клиента, а от Настройки включваш и автоматично напомняне." : ""}`,
          },
          {
            title: "Разноски",
            text: "Под хонорарите са разноските: такси, депозити и платени хонорари, всяка с документа за плащането. „Създай списък за съда“ прави списъка по чл. 80 ГПК в Word. Ако има разноски без списък, Pakto напомня в деня преди заседание.",
          },
        ]
      : []),
    {
      title: "Търсене и „Днес“",
      text: "Търсенето намира дело по номер, страна, ЕИК или думи от текста на акт. „Днес“ е началната страница: най-горе просрочените срокове и задачи, после заседанията за деня, следващите 7 дни и какво очакваш от клиента. Срок или задача отмяташ направо оттам, а с „Напомни“ клиентът получава имейл. Среща или задача без дело можеш да отбележиш като „Лично“ и я виждаш само ти. „Клиенти“ е регистърът ти: физически и юридически лица, активни дела, неплатени хонорари и кога за последно има движение. Натискаш телефона или имейла, за да се свържеш направо.",
    },
    {
      title: "Известия и сигурност",
      text: "Настройки, „Известия“: включваш ги на този телефон или компютър и избираш за какво. За срок, заседание и среща идват по напомнянията, избрани в събитието, а в 7:30 едно известие казва какво имаш днес. Настройки, „Профил и вход“: втори код при вход. Собственикът вижда кой е отварял делото от менюто „…“ горе вдясно в него.",
    },
    {
      title: "Приключване",
      text: "Менюто „…“ горе вдясно в делото → „Приключи делото“. Всичко остава за справка и може да се отвори отново.",
    },
  ];
  const visibility = [
    {
      who: "Клиентът вижда",
      icon: Eye,
      items: [
        "Делото и производствата му",
        ...(features.calendar
          ? [
              "Заседанията и сроковете, при които си отметнал „Клиентът го вижда в портала“",
            ]
          : []),
        "Документите, които споделиш, и тези, които сам е качил",
        ...(features.finance
          ? ["Хонорарите, които му изпратиш за потвърждение"]
          : []),
      ],
    },
    {
      who: "Клиентът не вижда",
      icon: EyeOff,
      items: [
        "Вътрешните бележки",
        "Несподелените документи и събития",
        ...(features.finance ? ["Хонорарите, докато не ги изпратиш"] : []),
      ],
    },
    {
      who: "Екипът",
      icon: Users,
      items: [
        "Всеки вижда делата, до които има достъп",
        "Собственикът вижда всичко и дава правата",
        "Напомнянията отиват при отговорника на събитието",
      ],
    },
  ];

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3">
        {promises.map(({ icon: Icon, title, text }) => (
          <div key={title} className="border border-ink bg-card p-4">
            <Icon className="size-5 text-blue" />
            <p className="mt-3 font-semibold">{title}</p>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              {text}
            </p>
          </div>
        ))}
      </div>

      <InstallSection legal />

      <section className="border border-ink bg-card p-4 sm:p-6">
        <h2 className="text-lg font-semibold">Как се води едно дело</h2>
        <ol className="mt-4 grid gap-3 sm:grid-cols-2">
          {steps.map(({ title, text }, index) => (
            <li key={title} className="flex items-start gap-3 bg-muted/50 p-3">
              <span className="font-mono text-sm text-blue tabular-nums">
                {String(index + 1).padStart(2, "0")}
              </span>
              <div>
                <p className="font-medium">{title}</p>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">
                  {text}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {features.calendar ? (
        <section className="border border-ink bg-card p-4 sm:p-6">
          <h2 className="text-lg font-semibold">Календарът и напомнянията</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {[
              {
                icon: CalendarDays,
                title: "Седмицата по часове",
                text: "На компютър хващаш събитие с мишката и го пускаш в друг ден или час. Заседанията от ЕПЕП стоят на датата от съда.",
              },
              {
                icon: CalendarCheck2,
                title: "В телефона ти",
                text: "„Календар“ → „Свържи с календар“ → Google, Apple или Outlook. Заседанията се появяват там и се обновяват на около час.",
              },
              {
                icon: BellRing,
                title: "Напомняне по имейл",
                text: "Всяко събитие има напомняне: до отговорника, до целия екип или до клиента. Избираш го в самото събитие, също и в свое време, например 45 минути преди.",
              },
              ...(features.morningDigest
                ? [
                    {
                      icon: Calculator,
                      title: "Сутрин в 7:30",
                      text: "Имейл „Днес и утре“ с твоите заседания и срещи и сроковете до 7 дни.",
                    },
                  ]
                : []),
            ].map(({ icon: Icon, title, text }) => (
              <div
                key={title}
                className="flex items-start gap-3 bg-muted/50 p-3"
              >
                <Icon className="mt-0.5 size-5 shrink-0 text-blue" />
                <div>
                  <p className="font-medium">{title}</p>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">
                    {text}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {features.finance ? (
        <section className="border border-ink bg-card p-4 sm:p-6">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Euro className="size-5 text-blue" />
            Хонорарът на клиента
          </h2>
          <dl className="mt-4 grid gap-3 sm:grid-cols-3">
            {[
              {
                label: "Не е изпратен на клиента",
                text: "Записан е само при теб. Можеш да го изтриеш.",
              },
              {
                label: "Чака потвърждение от клиента",
                text: "Клиентът е получил имейл. „Напомни“ праща писмото отново.",
              },
              {
                label: "Потвърден от клиента",
                text: "Клиентът натисна „Потвърждавам хонорара“. Датата и часът са записани.",
              },
            ].map(({ label, text }) => (
              <div key={label} className="bg-muted/50 p-3">
                <dt className="text-sm font-medium">{label}</dt>
                <dd className="mt-1 text-sm leading-6 text-muted-foreground">
                  {text}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      {portal ? (
        <section className="grid gap-3 lg:grid-cols-3">
          {visibility.map(({ who, icon: Icon, items }) => (
            <div key={who} className="border border-ink bg-card p-4 sm:p-5">
              <p className="flex items-center gap-2 font-semibold">
                <Icon className="size-4 text-blue" />
                {who}
              </p>
              <ul className="mt-3 space-y-2 text-sm leading-6 text-muted-foreground">
                {items.map((item) => (
                  <li key={item} className="flex gap-2">
                    <span
                      aria-hidden="true"
                      className="mt-2.5 size-1.5 shrink-0 bg-primary"
                    />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      ) : null}

      <p className="text-sm text-muted-foreground">
        Липсва ти нещо или не е ясно?{" "}
        <Link
          href="/app/requests"
          className="font-medium text-blue underline-offset-4 hover:underline"
        >
          Заяви функция
        </Link>{" "}
        или{" "}
        <Link
          href="/contact?from=/app/guide"
          className="font-medium text-blue underline-offset-4 hover:underline"
        >
          пиши ни
        </Link>
        .
      </p>
    </>
  );
}
