const steps = [
  {
    label: "01 · Пишеш",
    title: "Какво ти липсва и защо",
    text: "Отговаряме до 3 работни дни.",
  },
  {
    label: "02 · Планираме",
    title: "Одобрените са готови до месец",
    text: "Виждаш точната дата, до която ще е готова.",
  },
  {
    label: "03 · Пускаме",
    title: "Пишем ти, когато е готово",
    text: "Имейл, известие и „Какво ново“.",
  },
];

/** The three-step promise on top of the requests page. */
export function RequestPromise() {
  return (
    <ol className="grid border border-ink sm:grid-cols-3">
      {steps.map((step) => (
        <li
          key={step.label}
          className="border-ink px-4 py-3.5 not-last:border-b sm:not-last:border-r sm:not-last:border-b-0"
        >
          <span className="font-mono text-2xs tracking-[0.06em] text-muted-foreground uppercase">
            {step.label}
          </span>
          <p className="mt-1 font-semibold">{step.title}</p>
          <p className="text-sm text-muted-foreground">{step.text}</p>
        </li>
      ))}
    </ol>
  );
}
