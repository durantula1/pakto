import Link from "next/link";

/** An iPhone allows notifications only for a site added to the home screen (iOS 16.4 and later). */
export function InstallSteps({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <>
      <ol className="grid gap-2 text-sm">
        {[
          "Отвори pakto.net в Safari или Chrome и натисни „Сподели“. В Safari е в менюто до адреса, в Chrome е квадратчето със стрелка вдясно от адреса.",
          "Избери „Добави към Начален екран“ и натисни „Добави“.",
          "Отвори Pakto от новата икона, влез в профила си и включи известията от Настройки, Известия.",
        ].map((step, index) => (
          <li key={step} className="flex gap-3">
            <span className="inline-flex size-6 shrink-0 items-center justify-center border border-ink font-mono text-xs">
              {index + 1}
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
      <Link
        href="/app/guide#telefon"
        onClick={onNavigate}
        className="inline-flex min-h-9 items-center justify-self-start text-sm font-medium text-blue underline-offset-4 hover:underline"
      >
        Виж стъпките на видео
      </Link>
    </>
  );
}
