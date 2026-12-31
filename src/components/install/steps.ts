/**
 * How Pakto gets on a phone: the text beside the clips. /advokati says "Вие", the app says "ти".
 * The menu names are from Apple's and Google's own Bulgarian help (support.apple.com/bg-bg/guide/iphone/iphea86e5236,
 * support.google.com/chrome/answer/9658361, checked 29.12.2026; the iPhone ones again 31.12.2026 against iOS 27, where the first button is the page menu, three lines in the address bar (iOS 26: three dots)); the English ones are for phones set to English.
 */
export type InstallPlatform = "iphone" | "android";

export const installPlatforms: { id: InstallPlatform; label: string }[] = [
  { id: "iphone", label: "iPhone" },
  { id: "android", label: "Android" },
];

/** The second each step starts at in public/video/pakto-install-*.mp4; the same numbers are in video/src/InstallClip.tsx. */
export const STEP_STARTS = [0, 3, 7.5, 11.5, 15, 19.5];

type Voice = { formal: string; informal: string };
type Step = { title: Voice; text?: Voice | string };

const open: Step = {
  title: {
    formal: "Отворете Pakto от новата икона",
    informal: "Отвори Pakto от новата икона",
  },
  text: {
    formal: "Влезте с имейла и паролата си.",
    informal: "Влез с имейла и паролата си.",
  },
};
const notify: Step = {
  title: {
    formal: "Включете известията",
    informal: "Включи известията",
  },
  text: "„Още“, „Настройки“, „Известия“, „Включи известията“. Телефонът пита дали да ги разреши.",
};

const steps: Record<InstallPlatform, Step[]> = {
  iphone: [
    {
      title: {
        formal: "Отворете pakto.net в Safari или Chrome",
        informal: "Отвори pakto.net в Safari или Chrome",
      },
      text: {
        formal:
          "В Chrome натиснете квадратчето със стрелка нагоре, вдясно от адреса, и продължете от стъпка 3.",
        informal:
          "В Chrome натисни квадратчето със стрелка нагоре, вдясно от адреса, и продължи от стъпка 3.",
      },
    },
    {
      title: {
        formal: "Натиснете бутона за меню до адреса, после „Сподели“",
        informal: "Натисни бутона за меню до адреса, после „Сподели“",
      },
      text: {
        formal:
          "При iOS 27 е с три чертички, вляво в адреса. При iOS 26 е с три точки, вдясно. Ако виждате направо квадратче със стрелка нагоре, натиснете него.",
        informal:
          "При iOS 27 е с три чертички, вляво в адреса. При iOS 26 е с три точки, вдясно. Ако виждаш направо квадратче със стрелка нагоре, натисни него.",
      },
    },
    {
      title: {
        formal: "Изберете „Добави към Начален екран“",
        informal: "Избери „Добави към Начален екран“",
      },
      text: {
        formal:
          "На английски е Add to Home Screen. Ако не го виждате, превъртете надолу или натиснете кръглия бутон със стрелка надолу.",
        informal:
          "На английски е Add to Home Screen. Ако не го виждаш, превърти надолу или натисни кръглия бутон със стрелка надолу.",
      },
    },
    {
      title: {
        formal: "Натиснете „Добави“",
        informal: "Натисни „Добави“",
      },
      text: "На английски е Add. „Отвори като уеб приложение“ трябва да е включено.",
    },
    open,
    notify,
  ],
  android: [
    {
      title: {
        formal: "Отворете pakto.net в Chrome",
        informal: "Отвори pakto.net в Chrome",
      },
    },
    {
      title: {
        formal: "Натиснете трите точки горе вдясно",
        informal: "Натисни трите точки горе вдясно",
      },
    },
    {
      title: {
        formal: "Изберете „Инсталиране и създаване на пряк път“",
        informal: "Избери „Инсталиране и създаване на пряк път“",
      },
      text: "На английски е Install and create shortcut. В по-стар Chrome е „Добавяне към началния екран“.",
    },
    {
      title: {
        formal: "Натиснете „Инсталиране“",
        informal: "Натисни „Инсталиране“",
      },
      text: {
        formal: "На английски е Install. Ако телефонът попита, потвърдете.",
        informal: "На английски е Install. Ако телефонът попита, потвърди.",
      },
    },
    open,
    notify,
  ],
};

/** `legal`: only law firms have notifications on the phone, so the others stop at the open app. */
export function installSteps(
  platform: InstallPlatform,
  voice: keyof Voice,
  legal: boolean,
) {
  return steps[platform]
    .filter((step) => legal || step !== notify)
    .map(({ title, text }, index) => ({
      title: title[voice],
      text: typeof text === "object" ? text[voice] : text,
      at: STEP_STARTS[index]!,
    }));
}
