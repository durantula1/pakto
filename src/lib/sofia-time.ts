const parts = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Sofia",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** The Sofia wall-clock date and time of an instant: `{ date: "2026-12-08", time: "14:00" }`. */
export function sofiaParts(instant: Date) {
  const map = Object.fromEntries(
    parts.formatToParts(instant).map((part) => [part.type, part.value]),
  );
  return {
    date: `${map.year}-${map.month}-${map.day}`,
    time: `${map.hour}:${map.minute}`,
  };
}

/** The instant of a Sofia wall-clock time, across summer and winter time. */
export function sofiaToUtc(date: string, time = "00:00") {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const wall = Date.UTC(year!, month! - 1, day!, hour!, minute!);
  let guess = wall;
  // Two passes settle the offset even on the night the clocks change.
  for (let pass = 0; pass < 2; pass++) {
    const shown = sofiaParts(new Date(guess));
    const [y, m, d] = shown.date.split("-").map(Number);
    const [h, min] = shown.time.split(":").map(Number);
    guess += wall - Date.UTC(y!, m! - 1, d!, h!, min!);
  }
  return new Date(guess);
}

/** `YYYY-MM-DD` plus `days`, by the calendar (no time zone involved). */
export function addDays(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

/** 0 = Monday … 6 = Sunday. */
export function weekday(date: string) {
  return (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
}
