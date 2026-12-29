"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import {
  DeadlineKindField,
  DeadlineResultBox,
  daysUntil,
  longDay,
  useDeadline,
} from "@/components/cases/deadline-fields";
import { offerPush } from "@/components/push/offer";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { FormSelect } from "@/components/ui/form-select";
import { SearchSelect } from "@/components/ui/search-select";
import { electronicService } from "@/lib/legal-deadlines";
import { saveEventAction } from "@/modules/calendar/actions";

const day = (value: string) => value.split("-").reverse().join(".");

/** "Получих съобщение от съда": two dates and what has to be done; the served day and the last day follow from them. */
export function CourtMessage({
  projects,
  proceedings,
  initialProject,
  today,
}: {
  projects: { id: string; name: string }[];
  proceedings: { id: string; projectId: string; label: string }[];
  initialProject: string;
  today: string;
}) {
  const [projectId, setProjectId] = useState(initialProject);
  const [proceedingId, setProceedingId] = useState("");
  const [sent, setSent] = useState("");
  const [opened, setOpened] = useState("");
  const state = useDeadline();
  const [saving, startSaving] = useTransition();
  const router = useRouter();

  const own = proceedings.filter((item) => item.projectId === projectId);
  const proceeding =
    own.find((item) => item.id === proceedingId)?.id ?? own.at(-1)?.id ?? "";
  const service = sent ? electronicService(sent, opened || null) : null;
  const result = service ? state.count(service.served) : null;
  const wrongOrder = Boolean(sent && opened && opened < sent);

  function save() {
    if (!result || !service) return;
    const form = new FormData();
    form.set("kind", "deadline");
    form.set("title", state.title);
    form.set("date", result.due);
    form.set("time", "17:00");
    form.set("projectId", projectId);
    if (proceeding) form.set("proceedingId", proceeding);
    form.set(
      "notes",
      `${state.template ? `${state.template.basis}. ` : ""}Електронно съобщение от съда, изпратено на ${day(sent)}${opened ? `, отворено на ${day(opened)}` : ""}. Връчено на ${day(service.served)} (чл. 41а ГПК).${result.moved.length ? ` Изтичаше на ${day(result.nominal)} (${result.moved.map((item) => item.reason).join(", ")}), пренесено на следващия работен ден.` : ""}`,
    );
    form.append("reminder", "10080");
    form.append("reminder", "1440");
    startSaving(async () => {
      const saved = await saveEventAction(form);
      if (saved.error) toast.error(saved.error);
      else {
        toast.success("Срокът е в календара");
        offerPush();
        router.push(`/app/projects/${projectId}?tab=deadlines`);
      }
    });
  }

  return (
    <div className="grid max-w-xl gap-4 text-sm">
      <div className="grid gap-1.5 font-medium">
        <span>Дело</span>
        <SearchSelect
          aria-label="Дело"
          value={projectId}
          onChange={(value) => {
            setProjectId(value);
            setProceedingId("");
          }}
          placeholder="Започни да пишеш името на делото"
          options={projects.map((item) => ({
            value: item.id,
            label: item.name,
          }))}
        />
      </div>
      {own.length > 1 ? (
        <div className="grid gap-1.5 font-medium">
          <span>Производство</span>
          <FormSelect
            aria-label="Производство"
            value={proceeding}
            onChange={setProceedingId}
            className="h-auto min-h-11 py-2 whitespace-normal *:data-[slot=select-value]:line-clamp-3"
            options={own.map((item) => ({ value: item.id, label: item.label }))}
          />
        </div>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid content-start gap-1.5 font-medium">
          <span>Изпратено на</span>
          <DatePicker
            value={sent}
            max="today"
            onChange={setSent}
            aria-label="Изпратено на"
            className="h-11"
          />
        </div>
        <div className="grid content-start gap-1.5 font-medium">
          <span>
            Отворено на{" "}
            <span className="font-normal text-muted-foreground">
              · ако вече си го отворил
            </span>
          </span>
          <DatePicker
            value={opened}
            max="today"
            onChange={setOpened}
            aria-label="Отворено на"
            className="h-11"
          />
        </div>
      </div>
      {wrongOrder ? (
        <p role="alert" className="text-late">
          Отварянето е преди изпращането. Провери датите.
        </p>
      ) : service ? (
        <div className="grid gap-1 border-l-2 border-blue pl-3">
          <p>
            Смята се за връчено на <b>{longDay(service.served)}</b>.
          </p>
          <p className="text-muted-foreground">
            {service.how === "opened"
              ? "Денят, в който си го отворил (чл. 41а, ал. 1 ГПК)."
              : opened
                ? "Отворено е след седмия ден, затова се брои първият ден след него (чл. 41а, ал. 1 ГПК)."
                : service.served >= today
                  ? "Това е първият ден след 7-те дни от изпращането (чл. 41а, ал. 1 ГПК). Отвориш ли го по-рано, срокът тече от онзи ден и трябва да се сметне пак."
                  : "Първият ден след 7-те дни от изпращането (чл. 41а, ал. 1 ГПК)."}
          </p>
          {service.unsure ? (
            <p className="text-warn">
              Седмият ден, {day(service.unsure.date)}, е почивен (
              {service.unsure.reason}). Някои съдилища броят връчването от
              по-късен ден. Показваме по-ранната дата, за да не изпуснеш срока.
            </p>
          ) : null}
        </div>
      ) : null}
      <DeadlineKindField state={state} only={(item) => !item.start} />
      {result && !wrongOrder ? (
        <DeadlineResultBox result={result} today={today} />
      ) : null}
      <Button
        type="button"
        isDisabled={
          !result ||
          !projectId ||
          wrongOrder ||
          saving ||
          daysUntil(result.due, today) < 0
        }
        onPress={save}
        className="h-11 sm:justify-self-start sm:px-6"
      >
        {saving ? "Моля, изчакай…" : "Запиши срока"}
      </Button>
    </div>
  );
}
