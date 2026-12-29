"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import {
  BellRing,
  CalendarRange,
  Camera,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CirclePlus,
  Eye,
  Building2,
  CalendarClock,
  FileSpreadsheet,
  Inbox,
  LayoutList,
  Search,
  FileText,
  Lightbulb,
  ListChecks,
  MessageCircleQuestion,
  Percent,
  Scale,
  Send,
  ShieldAlert,
  Sparkles,
  SlidersHorizontal,
  Smartphone,
  Stamp,
  TrendingDown,
  Wallet,
} from "lucide-react";

import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { dismissWhatsNewAction } from "@/modules/account/actions";
import type { ReleaseSlide } from "@/modules/feature-requests/queries";

type Features = {
  portalMode: "full" | "view_only" | "off";
  tasks: boolean;
  finance: boolean;
  catalog?: boolean;
  /** The person sees finances, so purchase prices and profit. */
  costs?: boolean;
  /** The person may send offers to clients. */
  sends?: boolean;
  offers?: boolean;
  calendar?: boolean;
  approvalMode?: string;
  vertical?: "general" | "legal";
};

/** Each slide says what is new and where to find it; slides for a module that is off are left out. */
const slides = [
  {
    icon: Smartphone,
    title: "Pakto на телефона ти, като приложение",
    text: "Слагаш иконата на началния екран и Pakto се отваря на цял екран. Включваш и известията: за наближаващ срок, нов акт, промяна в заседание и документ от клиент. С кратко видео показваме как става на iPhone и на Android.",
    link: { href: "/app/guide#telefon", label: "Виж стъпките" },
    show: () => true,
    legal: "only",
    since: "2026-12-30",
  },
  {
    icon: Smartphone,
    title: "Pakto на телефона ти, като приложение",
    text: "Слагаш иконата на началния екран и Pakto се отваря на цял екран, без да търсиш страницата в браузъра. С кратко видео показваме как става на iPhone и на Android.",
    link: { href: "/app/guide#telefon", label: "Виж стъпките" },
    show: () => true,
    since: "2026-12-30",
  },
  {
    icon: FileSpreadsheet,
    title: "Всички дела с едно зареждане",
    text: "Поставяш списък с номерата или качваш Excel и Pakto намира делата в ЕПЕП. Преглеждаш резултата и записваш. Намира се в „Дела“, „Зареди много дела“.",
    show: () => true,
    legal: "only",
    since: "2026-12-29",
  },
  {
    icon: Stamp,
    title: "От нов акт до срок в календара",
    text: "Нов акт от ЕПЕП се появява в „Днес“. Въвеждаш кога ти е връчен и потвърждаваш вида на срока, а Pakto изчислява последния ден и го записва в календара с напомняния.",
    show: (features: Features) => !!features.calendar,
    legal: "only",
    since: "2026-12-29",
  },
  {
    icon: FileText,
    title: "Публикуваните актове са в делото",
    text: "Когато съдът публикува акт в ЕПЕП, Pakto го записва като PDF в „Документи“ на делото. Търсачката намира делото и по думи от текста на акта.",
    show: () => true,
    legal: "only",
    since: "2026-12-29",
  },
  {
    icon: CalendarClock,
    title: "Клиентът научава за промените в заседанията",
    text: "При ново, преместено или отменено заседание клиентът получава имейл. Включва се за всяко дело поотделно от „Производства“, „Клиентът вижда заседанията от съда“.",
    show: (features: Features) =>
      features.portalMode !== "off" && !!features.calendar,
    legal: "only",
    since: "2026-12-29",
  },
  {
    icon: Wallet,
    title: "Списък на разноските по чл. 80 ГПК",
    text: "Записваш платените такси, депозити и хонорари заедно с документите за тях. Pakto подготвя списъка в Word за преглед и подаване. Намира се в „Хонорари“ на делото.",
    show: (features: Features) => features.finance && !!features.costs,
    legal: "only",
    since: "2026-12-29",
  },
  {
    icon: BellRing,
    title: "Известия на телефона и компютъра",
    text: "За наближаващ срок, нов акт, промяна в заседание и документ от клиент. На заключен екран не се показва име на клиент. Включват се от „Настройки“, „Известия“.",
    show: () => true,
    legal: "only",
    since: "2026-12-29",
  },
  {
    icon: ShieldAlert,
    title: "Втори код при вход",
    text: "След паролата въвеждаш и код от приложение на телефона си. Така паролата сама не е достатъчна за достъп до делата. Включва се от „Настройки“, „Профил и вход“.",
    show: () => true,
    legal: "only",
    since: "2026-12-29",
  },
  {
    icon: Eye,
    title: "Кой е отварял делото",
    text: "Виждаш кой и кога е отварял делото и файловете му, от екипа или от страна на клиента. Намира се в менюто с трите точки горе вдясно в делото.",
    show: () => true,
    legal: "only",
    ownerOnly: true,
    since: "2026-12-29",
  },
  {
    icon: ListChecks,
    title: "„Днес“ ти показва какво да свършиш",
    text: "Кой чака отговор от теб и какво е за днес, на едно място. Отговаряш и напомняш направо оттам.",
    show: () => true,
    since: "2026-12-28",
  },
  {
    icon: ListChecks,
    title: "„Днес“ ти показва какво да свършиш",
    text: "Изтеклите срокове, днешните заседания и следващата седмица са на едно място. Свършения срок отмяташ направо оттам.",
    show: () => true,
    legal: "only",
    since: "2026-12-28",
  },
  {
    icon: CirclePlus,
    title: "По-лесно от телефона",
    text: "Най-нужното ти е винаги подръка. С „+“ добавяш ново, на който и екран да си.",
    show: () => true,
    legal: true,
    since: "2026-12-28",
  },
  {
    icon: CircleCheck,
    title: "Виждаш веднага какво е спешно",
    text: "Просрочените задачи са най-отгоре, после тези за днес. Свършиш ли нещо, отмяташ го с едно докосване.",
    show: (features: Features) => features.tasks,
    since: "2026-12-28",
  },
  {
    icon: LayoutList,
    title: "Виждаш докъде е проектът",
    text: "От телефона под всеки раздел пише какво става. Не отваряш всичко, за да разбереш.",
    show: () => true,
    since: "2026-12-28",
  },
  {
    icon: LayoutList,
    title: "Виждаш какво става по делото",
    text: "Следващото заседание и срок са най-отгоре. От телефона под всеки раздел пише какво има в него.",
    show: () => true,
    legal: "only",
    since: "2026-12-28",
  },
  {
    icon: Wallet,
    title: "Кой ти дължи",
    text: "В „Плащания“ → „Кой ти дължи“ са просрочените и предстоящите вноски от всички проекти. С „Напомни“ клиентът получава имейл. Собственикът може да включи и автоматично напомняне от Настройки.",
    show: (features: Features) =>
      features.finance && !!features.costs && features.portalMode !== "off",
    since: "2026-12-22",
  },
  {
    icon: Camera,
    title: "Покажи на клиента как върви работата",
    text: "В проекта, раздел „Работа“, снимай с телефона или добави готови снимки. Клиентът ги вижда в портала и получава най-много едно писмо на ден.",
    show: (features: Features) => features.portalMode !== "off",
    since: "2026-12-22",
  },
  {
    icon: Send,
    title: "Създай и изпрати офертата наведнъж",
    text: "В прегледа на новата оферта натисни „Създай и изпрати“ и клиентът я получава веднага по имейл. Ако още не си готов, избери „Запази като чернова“.",
    show: (features: Features) =>
      !!features.offers &&
      !!features.sends &&
      features.portalMode === "full" &&
      features.approvalMode === "client",
    since: "2026-12-22",
  },
  {
    icon: ShieldAlert,
    title: "Проверка за конфликт на интереси",
    text: "Когато добавяш клиент, дело или страна, Pakto проверява дали името вече е от другата страна по друго твое дело и те предупреждава. Записът не се спира, решаваш ти.",
    show: () => true,
    legal: "only",
    since: "2026-12-22",
  },
  {
    icon: CalendarClock,
    title: "Заседание или срок направо от „+“",
    text: "На телефона „+“ вече предлага ново дело, ново заседание и нов срок. Ако си в дело, то е избрано вместо теб. На компютъра е бутонът „Ново“ горе вляво.",
    show: (features: Features) => !!features.calendar,
    legal: "only",
    since: "2026-12-22",
  },
  {
    icon: Wallet,
    title: "Напомни за неплатен хонорар",
    text: "В „Хонорари“ и в самото дело натисни „Напомни за плащане“ и клиентът получава имейл. Собственикът може да включи и автоматично напомняне от Настройки.",
    show: (features: Features) =>
      features.finance && !!features.costs && features.portalMode !== "off",
    legal: "only",
    since: "2026-12-22",
  },
  {
    icon: TrendingDown,
    title: "Поскъпнал материал? Виж колко по-малко ще спечелиш",
    text: "В Каталога запиши на каква цена купуваш материалите или натисни „Нови цени от доставчика“ и качи файла му. Ако нещо поскъпне, в „Днес“ и в самата оферта виждаш с колко по-малко ще спечелиш. С „Подготви оферта с новите цени“ пращаш на клиента нова версия. Цените на покупка виждаш само ти и хората с достъп до Финанси.",
    show: (features: Features) => !!features.catalog && !!features.costs,
    since: "2026-12-17",
  },
  {
    icon: CircleCheck,
    title: "„Отбележи като договорено“",
    text: "Клиентът се е съгласил по телефона, на място или с договор на хартия? Отвори офертата и натисни „Отбележи като договорено“. Pakto записва кога и как е станало, а етапите и плащанията тръгват както при одобрение от клиента.",
    show: () => true,
    since: "2026-11-23",
  },
  {
    icon: CalendarRange,
    title: "Етапи и плащания без оферта",
    text: "За работа по договор или абонамент вече не ти трябва оферта. В проекта, раздел „Работа“, добави етапи, а в „Плащания“ добави вноски. Една вноска може да се повтаря всеки месец.",
    show: () => true,
    since: "2026-11-23",
  },
  {
    icon: ListChecks,
    title: "Задачи по етапи и изглед „Днес“",
    text: "Свържи задача с етап от проекта. Когато и последната задача е готова, Pakto ти предлага да отбележиш етапа като завършен. В „Задачи“ → „Днес“ виждаш кой върху какво работи днес.",
    show: (features: Features) => features.tasks,
    since: "2026-11-23",
  },
  {
    icon: Stamp,
    title: "Приемане по етапи",
    text: "Не чакай края на целия проект. Когато завършиш етап, натисни „Поискай приемане“ и клиентът го приема в портала или ти пише забележки. Ако има вноска за този етап, тя става дължима, щом етапът е приет.",
    show: (features: Features) => features.portalMode === "full",
    since: "2026-11-23",
  },
  {
    icon: MessageCircleQuestion,
    title: "„Попитай клиента“",
    text: "Плочка, цвят, модел: задай въпрос с 2 до 6 варианта, и със снимки, ако искаш. Клиентът избира в портала, а изборът остава в историята на проекта. Бутонът е в проекта, раздел „Въпроси“.",
    show: (features: Features) => features.portalMode === "full",
    since: "2026-11-23",
  },
  {
    icon: SlidersHorizontal,
    title: "Pakto по твоя начин",
    text: "В Настройки → Фирма избираш как клиентите потвърждават офертите, какво виждат в портала и кои модули ползваш: Задачи, Каталог, Финанси, Клиентски портал. Изключеният модул изчезва от менюто, а данните му остават.",
    show: () => true,
    ownerOnly: true,
    since: "2026-11-23",
  },
  {
    icon: Lightbulb,
    title: "Липсва ти нещо? Заяви функция",
    text: "Натисни „Заяви функция“ и опиши какво ти трябва. Отговаряме до 3 работни дни, одобрените идеи пускаме до месец, а там следиш и докъде е стигнала твоята. Когато е готова, ти пишем.",
    show: () => true,
    // The one release note that is not about offers or stages, so a law firm sees it too.
    legal: true,
    since: "2026-11-28",
  },
  {
    icon: Scale,
    title: "Страни по делото",
    text: "В делото, таб „Страни“, добавяш насрещната страна и трети лица, с ЕИК когато са фирми.",
    show: () => true,
    legal: "only",
    since: "2026-12-14",
  },
  {
    icon: Percent,
    title: "„Изчисли лихва“ и държавна такса",
    text: "В делото отвори менюто ⋮ горе вдясно и избери „Изчисли лихва и такса“. Pakto смята законната лихва по полугодия и държавната такса за иска.",
    show: () => true,
    legal: "only",
    since: "2026-12-14",
  },
  {
    icon: Building2,
    title: "Фирми по ЕИК от Търговския регистър",
    text: "Въведи ЕИК на клиент или страна и „Попълни от регистъра“ нанася името и адреса. За фирмите с ЕИК по делата ти получаваш известие при несъстоятелност, ликвидация или смяна на управителя.",
    show: () => true,
    legal: "only",
    since: "2026-12-14",
  },
  {
    icon: FileText,
    title: "„Създай документ“ от делото",
    text: "В делото, таб „Документи“, натисни „Създай документ“ и избери образец. Получаваш Word файл с клиента, страните, съда и номера на делото, а липсващото остава с точки за попълване.",
    show: () => true,
    legal: "only",
    since: "2026-12-14",
  },
  {
    icon: LayoutList,
    title: "Делото е разделено на табове",
    text: "Преглед, Срокове, Производства, Страни и Документи. В „Преглед“ най-отгоре е следващото заседание и срок, а под тях по дати е какво предстои и какво е станало по делото.",
    show: () => true,
    legal: "only",
    since: "2026-12-15",
    until: "2026-12-16",
  },
  {
    icon: CalendarClock,
    title: "Един бутон за срокове и заседания",
    text: "„+ Срок или заседание“ предлага срок от връчване (Pakto смята датата по основанието и деня на връчване), срок с известна дата или заседание. Ако имейлът за напомняне не тръгне, Pakto опитва отново.",
    show: () => true,
    legal: "only",
    since: "2026-12-15",
    until: "2026-12-16",
  },
  {
    icon: Search,
    title: "Търсене по номер на дело, страна или ЕИК",
    text: "Напиши „512/2025“, името на насрещната страна, ЕИК или съда в търсачката горе или в списъка с дела.",
    show: () => true,
    legal: "only",
    since: "2026-12-15",
    until: "2026-12-16",
  },
  {
    icon: Inbox,
    title: "Поискай документ от клиента",
    text: "В таб „Документи“ натисни „Поискай документ“. Клиентът го качва от своя линк, а ти го приемаш или връщаш с причина.",
    show: (features: Features) => features.portalMode !== "off",
    legal: "only",
    since: "2026-12-15",
    until: "2026-12-16",
  },
  {
    icon: Stamp,
    title: "ЕПЕП още преди номера на делото",
    text: "Подаде иск и имаш само входящ номер? При „Импорт от ЕПЕП“ избери „Още няма номер“. Pakto проверява всеки ден и свързва делото, щом бъде образувано.",
    show: () => true,
    legal: "only",
    since: "2026-12-15",
    until: "2026-12-16",
  },
  {
    icon: FileSpreadsheet,
    title: "Качи делата си от Excel",
    text: "В „Ново дело“ избери „Качи много дела наведнъж от Excel“ и качи таблица с клиент, съд и номер. Pakto показва какво ще създаде, преди да го запише.",
    show: () => true,
    legal: "only",
    since: "2026-12-15",
    until: "2026-12-16",
  },
  {
    icon: ListChecks,
    title: "„Днес“ показва какво чака теб",
    text: "На началната страница най-отгоре са изтеклите срокове, документите за преглед, делата с проблем в ЕПЕП и неизпратените напомняния.",
    show: () => true,
    legal: "only",
    since: "2026-12-15",
    until: "2026-12-16",
  },
];

function sofiaToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Sofia" }).format(
    new Date(),
  );
}

type Slide = {
  key: string;
  icon: typeof Sparkles;
  title: string;
  text: string;
  link?: { href: string; label: string };
  requested?: boolean;
};

/**
 * Opens once for people who already used Pakto before this release, with only the slides newer than the
 * version they saw, then any feature released since they last closed it (for everyone; the companies that
 * asked for it see "Ти поиска това"). Closing it in any way marks all of it as seen.
 */
export function WhatsNewDialog({
  owner,
  features,
  seenVersion,
  releases,
  next = null,
}: {
  owner: boolean;
  features: Features;
  /** The version in src/lib/whats-new.ts the user saw last; null = none. */
  seenVersion: string | null;
  releases: ReleaseSlide[];
  /** What to show instead when there is nothing new for this person, so two dialogs never open together. */
  next?: React.ReactNode;
}) {
  const visible: Slide[] = [
    ...slides
      .filter(
        (slide) =>
          slide.show(features) &&
          (features.vertical === "legal"
            ? "legal" in slide
            : !("legal" in slide && slide.legal === "only")) &&
          (owner || !slide.ownerOnly) &&
          (!seenVersion || slide.since > seenVersion) &&
          // Announcements meant for a few days only (Sofia date, as the slides are written in it).
          (!("until" in slide) || !slide.until || sofiaToday() <= slide.until),
      )
      .map((slide) => ({
        key: slide.title,
        icon: slide.icon,
        title: slide.title,
        text: slide.text,
        link: "link" in slide ? slide.link : undefined,
      })),
    ...releases.map((release) => ({
      key: release.id,
      icon: Sparkles,
      title: release.title,
      text: release.where ? `Намираш я в ${release.where}.` : "Вече е в Pakto.",
      requested: release.requested,
    })),
  ];
  const [open, setOpen] = useState(true);
  const [index, setIndex] = useState(0);
  const [, startTransition] = useTransition();
  const slide = visible[Math.min(index, visible.length - 1)];
  const last = index === visible.length - 1;

  function close() {
    setOpen(false);
    startTransition(() => void dismissWhatsNewAction());
  }

  if (!slide) return next;

  return (
    <Dialog
      isOpen={open}
      onOpenChange={(next) => (next ? setOpen(true) : close())}
      className="sm:max-w-md"
    >
      <DialogHeader className="items-start gap-3">
        <span className="flex size-12 items-center justify-center bg-blue-tint text-blue">
          <slide.icon className="size-6" aria-hidden />
        </span>
        <p className="flex flex-wrap items-center gap-2 font-mono text-xs text-muted-foreground">
          Новото в Pakto · {index + 1} от {visible.length}
          {slide.requested ? (
            <span className="bg-ok px-1.5 py-0.5 text-2xs tracking-[0.06em] text-white uppercase">
              Ти поиска това
            </span>
          ) : null}
        </p>
        <DialogTitle className="text-lg leading-tight">
          {slide.title}
        </DialogTitle>
        <DialogDescription className="text-sm leading-relaxed">
          {slide.text}
        </DialogDescription>
        {slide.link ? (
          <Link
            href={slide.link.href}
            onClick={close}
            className={cn(
              buttonVariants({ variant: "outline" }),
              "mt-1 h-11 px-4",
            )}
          >
            {slide.link.label} <ChevronRight aria-hidden />
          </Link>
        ) : null}
      </DialogHeader>
      <div className="flex items-center justify-between gap-3">
        {/* With many slides the bars would push the buttons out; "3 от 11" above already says it. */}
        <div className="flex gap-1.5" aria-hidden>
          {(visible.length > 6 ? [] : visible).map((item, position) => (
            <span
              key={item.key}
              className={
                position === index
                  ? "h-1.5 w-5 bg-primary"
                  : "h-1.5 w-5 bg-foreground/20"
              }
            />
          ))}
        </div>
        <div className="flex gap-2">
          {index > 0 ? (
            <Button
              type="button"
              variant="outline"
              onPress={() => setIndex(index - 1)}
            >
              <ChevronLeft aria-hidden /> Назад
            </Button>
          ) : (
            <Button type="button" variant="ghost" onPress={close}>
              Пропусни
            </Button>
          )}
          {last ? (
            <Button type="button" onPress={close}>
              Разбрах
            </Button>
          ) : (
            <Button type="button" onPress={() => setIndex(index + 1)}>
              Напред <ChevronRight aria-hidden />
            </Button>
          )}
        </div>
      </div>
    </Dialog>
  );
}
