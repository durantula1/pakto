import type { Metadata } from "next";
import Link from "next/link";

import { AdminTabs } from "@/components/admin/admin-tabs";
import { PageHeader } from "@/components/workspace/page/page-header";
import { PageShell } from "@/components/workspace/page/page-shell";
import {
  segmentClassName,
  segmentGroupClassName,
} from "@/components/workspace/segmented";
import { dateWithTime } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { adminStatusCounts } from "@/modules/feature-requests/queries";
import {
  isPlatformAdmin,
  requirePlatformAdmin,
} from "@/modules/platform-admin/access";
import { areasFor, ratingLabels, surveyIsOpen } from "@/modules/survey/config";
import { adminSurveyResults } from "@/modules/survey/queries";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: (await isPlatformAdmin())
      ? "Празнична анкета"
      : "Страницата не е намерена",
  };
}

const decimal = new Intl.NumberFormat("bg-BG", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const percent = new Intl.NumberFormat("bg-BG", {
  style: "percent",
  maximumFractionDigits: 0,
});

const views = [
  { key: "all", label: "Всички" },
  { key: "general", label: "Фирми" },
  { key: "legal", label: "Кантори" },
] as const;

/** One horizontal bar with its label and count, the same in both lists. */
function Bar({
  label,
  value,
  max,
}: {
  label: string;
  value: number;
  max: number;
}) {
  return (
    <li className="grid grid-cols-[8.5rem_minmax(0,1fr)_2rem] items-center gap-3 text-sm">
      <span>{label}</span>
      <span className="h-5 bg-muted">
        <span
          className="block h-full bg-blue"
          style={{ width: `${max ? (value / max) * 100 : 0}%` }}
        />
      </span>
      <span className="text-right font-semibold tabular-nums">{value}</span>
    </li>
  );
}

export default async function AdminSurveyPage({
  searchParams,
}: PageProps<"/app/admin/survey">) {
  await requirePlatformAdmin();
  const params = await searchParams;
  const view = views.find((option) => option.key === params.view)?.key ?? "all";
  const [{ answers, invited }, { counts }] = await Promise.all([
    adminSurveyResults(),
    adminStatusCounts(),
  ]);
  const shown = answers.filter(
    (row) => view === "all" || row.legal === (view === "legal"),
  );
  const answered = shown.filter((row) => row.rating !== null);
  const closedRows = shown.filter((row) => row.rating === null);
  const closed = closedRows.length;
  const people =
    view === "all" ? invited.general + invited.legal : invited[view];
  const total = answered.reduce((sum, row) => sum + row.rating!, 0);
  const happy = answered.filter((row) => row.rating! >= 4).length;

  const byRating = ratingLabels
    .map((label, index) => ({
      label,
      value: answered.filter((row) => row.rating === index + 1).length,
    }))
    .reverse();
  // The same words in both lists of areas ("Работа от телефон") count together under "Всички".
  const tally = new Map<string, number>();
  for (const row of answered) {
    const labels = areasFor(row.legal);
    for (const area of row.areas) {
      const label = labels[area] ?? area;
      tally.set(label, (tally.get(label) ?? 0) + 1);
    }
  }
  const byArea = [...tally].sort((a, b) => b[1] - a[1]);

  const stats = [
    {
      label: "Отговорили",
      value: String(answered.length),
      hint: `от ${people} поканени`,
    },
    {
      label: "Доволни",
      value: answered.length ? percent.format(happy / answered.length) : "—",
      hint: "дали „Добре“ или „Отлично“",
    },
    {
      label: "Средна оценка",
      value: answered.length ? decimal.format(total / answered.length) : "—",
      hint: "от 5",
    },
    {
      label: "Затворили",
      value: String(closed),
      hint: "без да отговорят",
    },
  ];

  const closedList = closedRows.length ? (
    <section className="flex flex-col gap-3">
      <h2 className="text-base font-semibold">Затворили без отговор</h2>
      <ul className="border border-ink bg-card">
        {closedRows.map((row) => (
          <li
            key={row.userId}
            className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-hairline px-4 py-3 text-sm not-last:border-b sm:px-5"
          >
            <span className="min-w-0 break-words">
              <span className="font-semibold">{row.organizationName}</span>
              {" · "}
              {row.name}
              {row.email ? ` · ${row.email}` : ""}
            </span>
            <span className="text-xs text-muted-foreground">
              {dateWithTime.format(row.createdAt)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  ) : null;

  return (
    <PageShell className="gap-5">
      <AdminTabs active="survey" newRequests={counts.received} />
      <PageHeader page="adminSurvey" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Кого показваме" className={segmentGroupClassName}>
          {views.map((option) => (
            <Link
              key={option.key}
              href={
                option.key === "all"
                  ? "/app/admin/survey"
                  : `/app/admin/survey?view=${option.key}`
              }
              aria-pressed={view === option.key}
              className={segmentClassName}
              scroll={false}
            >
              {option.label}
            </Link>
          ))}
        </nav>
        <p className="text-sm text-muted-foreground">
          {surveyIsOpen()
            ? "Активна до 2 януари включително"
            : "Приключи на 2 януари"}
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-px border border-ink bg-ink xl:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="flex flex-col bg-card px-4 py-3.5">
            <dt className="text-sm font-medium">{stat.label}</dt>
            <dd className="mt-1 text-4xl leading-none font-extrabold tracking-[-0.03em] tabular-nums">
              {stat.value}
            </dd>
            <dd className="mt-2 text-xs text-muted-foreground">{stat.hint}</dd>
          </div>
        ))}
      </dl>

      {answered.length ? (
        <>
          <div className="grid gap-5 xl:grid-cols-2">
            <section className="flex flex-col gap-4 border border-ink bg-card p-4 sm:p-5">
              <h2 className="text-base font-semibold">
                Колко добре им върши работа Pakto
              </h2>
              <ul className="flex flex-col gap-2.5">
                {byRating.map((row) => (
                  <Bar key={row.label} {...row} max={answered.length} />
                ))}
              </ul>
            </section>
            <section className="flex flex-col gap-4 border border-ink bg-card p-4 sm:p-5">
              <h2 className="text-base font-semibold">Какво да подобрим</h2>
              {byArea.length ? (
                <ul className="flex flex-col gap-2.5">
                  {byArea.map(([label, value]) => (
                    <Bar
                      key={label}
                      label={label}
                      value={value}
                      max={answered.length}
                    />
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Никой още не е избрал тема.
                </p>
              )}
            </section>
          </div>

          <section className="flex flex-col gap-3">
            <h2 className="text-base font-semibold">Отговорите един по един</h2>
            <ul className="border border-ink bg-card">
              {answered.map((row) => {
                const labels = areasFor(row.legal);
                return (
                  <li
                    key={row.userId}
                    className="grid gap-x-6 gap-y-2.5 border-hairline px-4 py-4 not-last:border-b md:grid-cols-[14rem_minmax(0,1fr)] sm:px-5"
                  >
                    <div className="min-w-0 text-sm">
                      <p className="font-semibold break-words">
                        {row.organizationName}
                      </p>
                      <p className="break-words">{row.name}</p>
                      {row.email ? (
                        <a
                          href={`mailto:${row.email}`}
                          className="break-all text-blue underline-offset-4 hover:underline"
                        >
                          {row.email}
                        </a>
                      ) : null}
                      <p className="mt-1 text-xs text-muted-foreground">
                        {dateWithTime.format(row.createdAt)}
                      </p>
                    </div>
                    <div className="flex min-w-0 flex-col gap-2">
                      <p className="flex items-center gap-2.5">
                        <span className="flex gap-0.5" aria-hidden>
                          {ratingLabels.map((label, index) => (
                            <span
                              key={label}
                              className={cn(
                                "size-3 border border-blue",
                                index < row.rating! && "bg-blue",
                              )}
                            />
                          ))}
                        </span>
                        <span className="text-sm font-semibold">
                          {ratingLabels[row.rating! - 1]}
                        </span>
                      </p>
                      {row.comment ? (
                        <p className="max-w-[70ch] text-base leading-relaxed break-words whitespace-pre-line">
                          {row.comment}
                        </p>
                      ) : null}
                      {row.areas.length ? (
                        <p className="text-sm text-muted-foreground">
                          Да подобрим:{" "}
                          {row.areas
                            .map((area) => labels[area] ?? area)
                            .join(", ")}
                        </p>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
          {closedList}
        </>
      ) : (
        <p className="border border-dashed border-ink px-4 py-10 text-center text-sm text-muted-foreground">
          Още няма отговори. Анкетата се показва на всеки при следващото му
          влизане.
        </p>
      )}
      {answered.length ? null : closedList}
    </PageShell>
  );
}
