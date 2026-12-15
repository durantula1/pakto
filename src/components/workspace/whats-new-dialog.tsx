"use client";

import { useState, useTransition } from "react";
import {
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Building2,
  FileText,
  Lightbulb,
  ListChecks,
  MessageCircleQuestion,
  Percent,
  Scale,
  Sparkles,
  SlidersHorizontal,
  Stamp,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { dismissWhatsNewAction } from "@/modules/account/actions";
import type { ReleaseSlide } from "@/modules/feature-requests/queries";

type Features = {
  portalMode: "full" | "view_only" | "off";
  tasks: boolean;
  finance: boolean;
  vertical?: "general" | "legal";
};

/** Each slide says what is new and where to find it; slides for a module that is off are left out. */
const slides = [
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
    text: "Натисни „Заяви функция“ и опиши какво ти трябва. Отговаряме до 3 работни дни, одобрените идеи пускаме до месец, а в „Заявки за функции“ следиш докъде е стигнала твоята. Когато е готова, ти пишем.",
    show: () => true,
    // The one release note that is not about offers or stages, so a law firm sees it too.
    legal: true,
    since: "2026-11-28",
  },
  {
    icon: Scale,
    title: "Досието в табове",
    text: "Всяко дело има свои табове: Преглед, Срокове, Производства, Страни, Документи, Хонорари и Бележки. В „Преглед“ виждаш на едно място следващото заседание или срок и какво е станало по делото.",
    show: () => true,
    legal: "only",
    since: "2026-12-14",
  },
  {
    icon: Percent,
    title: "„Изчисли лихва“ и държавна такса",
    text: "В досието, до „Изчисли срок“, натисни „Изчисли лихва“. Pakto смята законната лихва по полугодия и държавната такса за иска.",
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
    text: "В делото, раздел „Файлове“, натисни „Създай документ“ и избери образец. Получаваш Word файл с клиента, страните, съда и номера на делото, а липсващото остава с точки за попълване.",
    show: () => true,
    legal: "only",
    since: "2026-12-14",
  },
  {
    icon: ListChecks,
    title: "Надеждни напомняния и екран „Днес“",
    text: "Напомнянията за срокове вече се пазят със статус: ако не са изпратени, Pakto опитва пак и ти показва проблема. На началния екран, в „Днес“, виждаш изтекли срокове, документи за преглед, чакани от клиента и делата с проблем в ЕПЕП.",
    show: () => true,
    legal: "only",
    since: "2026-12-15",
  },
  {
    icon: FileText,
    title: "„Поискай документ“ от клиента",
    text: "В делото, раздел „Документи“, натисни „Поискай документ“. Клиентът го качва в портала, а ти го приемаш или го връщаш с причина.",
    show: () => true,
    legal: "only",
    since: "2026-12-15",
  },
  {
    icon: Building2,
    title: "Дела от Excel и ЕПЕП по входящ номер",
    text: "В „Дела“ натисни „Внеси от Excel“ и качи .xlsx или .csv: Pakto разпознава колоните и ти показва всеки ред преди запис. Ако искът още няма номер, избери „Още няма номер“ в ЕПЕП, въведи входящия му номер и делото се свързва, щом бъде образувано.",
    show: () => true,
    legal: "only",
    since: "2026-12-15",
  },
  {
    icon: Sparkles,
    title: "Търсене по номер, съд и ЕИК",
    text: "В „Дела“ и в търсенето горе (⌘K) намираш дело по номер, дори само „512/2025“, по съд, съдия, страна или ЕИК.",
    show: () => true,
    legal: "only",
    since: "2026-12-15",
  },
];

type Slide = {
  key: string;
  icon: typeof Sparkles;
  title: string;
  text: string;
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
}: {
  owner: boolean;
  features: Features;
  /** The version in src/lib/whats-new.ts the user saw last; null = none. */
  seenVersion: string | null;
  releases: ReleaseSlide[];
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
          (!seenVersion || slide.since > seenVersion),
      )
      .map((slide) => ({
        key: slide.title,
        icon: slide.icon,
        title: slide.title,
        text: slide.text,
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

  if (!slide) return null;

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
      </DialogHeader>
      <div className="flex items-center justify-between gap-3">
        <div className="flex gap-1.5" aria-hidden>
          {visible.map((item, position) => (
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
