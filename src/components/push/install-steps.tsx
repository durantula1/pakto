/** An iPhone allows notifications only for a site added to the home screen (iOS 16.4 and later). */
export function InstallSteps() {
  return (
    <ol className="grid gap-2 text-sm">
      {[
        "Отвори Pakto в Safari и натисни бутона за споделяне (квадратче със стрелка нагоре).",
        "Избери „Към началния екран“ и натисни „Добави“.",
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
  );
}
