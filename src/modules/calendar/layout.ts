/** Where things go in the calendar's views. Plain functions, used in the browser and on the server. */

export function toMinutes(time: string) {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
}

export function toTime(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** Days with nothing in them that follow each other, keyed by the first day of each run. `today` is never in one. */
export function emptyDayRuns(
  days: string[],
  hasEvents: (day: string) => boolean,
  today: string,
) {
  const runs = new Map<string, string[]>();
  let run: string[] | null = null;
  for (const day of days) {
    if (hasEvents(day) || day === today) run = null;
    else if (run) run.push(day);
    else runs.set(day, (run = [day]));
  }
  return runs;
}

type Timed = { id: string; time: string | null; endTime: string | null };

/** An event without an end is drawn an hour long; a very short one stays tall enough to read and press. */
export function drawnSpan(event: Timed) {
  const start = toMinutes(event.time ?? "00:00");
  const end = event.endTime ? toMinutes(event.endTime) : start + 60;
  return { start, end: Math.min(Math.max(end, start + 30), 24 * 60) };
}

/** Side-by-side columns for events of one day that overlap: `column` of `columns`. */
export function overlapColumns(events: Timed[]) {
  const places = new Map<string, { column: number; columns: number }>();
  const spans = events
    .map((event) => ({ id: event.id, ...drawnSpan(event) }))
    .sort((a, b) => a.start - b.start || b.end - a.end);
  let group: { id: string; column: number }[] = [];
  let columnEnds: number[] = [];
  const closeGroup = () => {
    for (const item of group)
      places.set(item.id, { column: item.column, columns: columnEnds.length });
    group = [];
    columnEnds = [];
  };
  for (const span of spans) {
    if (columnEnds.every((end) => end <= span.start)) closeGroup();
    const free = columnEnds.findIndex((end) => end <= span.start);
    const column = free === -1 ? columnEnds.length : free;
    columnEnds[column] = span.end;
    group.push({ id: span.id, column });
  }
  closeGroup();
  return places;
}

/** The hours the week shows: the working day, longer when something is earlier or later. */
export function shownHours(events: Timed[]) {
  let from = 8;
  let to = 19;
  for (const event of events) {
    if (!event.time) continue;
    const { start, end } = drawnSpan(event);
    from = Math.min(from, Math.floor(start / 60));
    to = Math.max(to, Math.ceil(end / 60));
  }
  return { from, to };
}
