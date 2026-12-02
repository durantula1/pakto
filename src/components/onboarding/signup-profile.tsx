"use client";

import { useSyncExternalStore } from "react";
import { Building2, Check, Scale } from "lucide-react";

/**
 * Which kind of firm the visitor is signing up as. /advokati stores "legal" before sign-up
 * (`LegalSignupLink`) and the onboarding form updates it when another type is picked, so the
 * sign-up pitch and the onboarding side panel speak to a law firm only when that is the choice.
 * "pending" is the server render: nothing is shown until the browser value is known.
 */
const KEY = "pakto:profile";
const EVENT = "pakto:profile";

function read() {
  try {
    return localStorage.getItem(KEY) === "legal" ? "legal" : "general";
  } catch {
    return "general";
  }
}

function subscribe(onChange: () => void) {
  addEventListener("storage", onChange);
  addEventListener(EVENT, onChange);
  return () => {
    removeEventListener("storage", onChange);
    removeEventListener(EVENT, onChange);
  };
}

export function useSignupProfile() {
  return useSyncExternalStore(subscribe, read, () => "pending" as const);
}

export function setSignupProfile(value: string) {
  try {
    if (value === "legal") localStorage.setItem(KEY, "legal");
    else localStorage.removeItem(KEY);
  } catch {
    /* no storage: the pitch stays general */
  }
  dispatchEvent(new Event(EVENT));
}

/** The big line beside the sign-in and sign-up forms. */
export function AuthPitch() {
  const profile = useSignupProfile();
  const legal = profile === "legal";
  return (
    <div className={profile === "pending" ? "invisible" : undefined}>
      <p className="text-6xl font-black leading-[0.92] tracking-[-0.06em] xl:text-[4rem]">
        {legal ? (
          <>
            Пропуснат срок
            <br />
            не се поправя.
            <br />
            <span className="text-primary">Pakto напомня.</span>
          </>
        ) : (
          <>
            Договореното
            <br />с клиента –
            <br />
            <span className="text-primary">записано.</span>
          </>
        )}
      </p>
      <p className="mt-6 max-w-md text-lg text-muted-foreground">
        {legal
          ? "Дела, заседания и срокове с напомняне по имейл. Клиентът следи делото от личен линк."
          : "Оферти и промени, одобрени преди работата."}
      </p>
    </div>
  );
}

const GENERAL_FEATURES = [
  "Оферти с редове, ДДС, отстъпка, срок, график и условия за плащане",
  "Каталог с услуги и материали и шаблони за бързо попълване",
  "Промени след одобрение: допълнителна работа, намаление или само срок",
  "Личен линк за всеки клиент, без регистрация и парола",
  "Одобрение с код от имейла, разписка с PDF и право на оспорване",
  "Въпроси на клиента по офертата на едно място",
  "Версии и история, PDF с логото на фирмата",
  "Вноски, „Платих“ от клиента и потвърждение от теб",
  "Етапи на работата и приемане в края",
  "Клиенти с няколко проекта",
  "Екип с роли и права по проекти",
  "Известия и автоматични напомняния към клиента",
  "Изтегляне на данните по всяко време",
];

const LEGAL_FEATURES = [
  "Дела с производства, съд и номер на всяка инстанция",
  "Календар със заседания и срокове и „Изчисли срок“ от връчване",
  "Напомняне по имейл до отговорника, екипа или клиента",
  "Сутрешен имейл в 7:30 с деня на всеки колега",
  "Файлове по дело: папки, версии, снимка от телефона, ZIP",
  "Хонорари, потвърдени от клиента с едно натискане",
  "Личен линк за клиента, без регистрация и парола",
  "Адвокати и сътрудници с достъп до своите дела",
  "Изтегляне на данните по всяко време",
];

/** The intro line and the dark side panel of /onboarding. */
export function OnboardingIntro() {
  const profile = useSignupProfile();
  return (
    <p
      className={`mt-3 text-muted-foreground ${profile === "pending" ? "invisible" : ""}`}
    >
      {profile === "legal"
        ? "Тук ще са делата, клиентите, сроковете и хонорарите на кантората."
        : "Тук ще са клиентите, проектите, офертите и историята на всяко решение."}
    </p>
  );
}

export function OnboardingAside() {
  const profile = useSignupProfile();
  const legal = profile === "legal";
  const Icon = legal ? Scale : Building2;
  return (
    <aside
      className={`bg-ink p-8 text-paper sm:p-10 ${profile === "pending" ? "[&>*]:invisible" : ""}`}
    >
      <Icon className="size-10 text-blue" />
      <h2 className="mt-8 text-2xl font-semibold">
        {legal ? "Какво получава кантората" : "Какво получаваш веднага"}
      </h2>
      <ul className="mt-6 space-y-3 text-sm text-paper/70">
        {(legal ? LEGAL_FEATURES : GENERAL_FEATURES).map((item) => (
          <li key={item} className="flex gap-3">
            <Check className="mt-0.5 size-4 shrink-0 text-blue" />
            {item}
          </li>
        ))}
      </ul>
    </aside>
  );
}
