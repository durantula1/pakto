"use client";

import { FormSelect } from "@/components/ui/form-select";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Plus } from "lucide-react";

import { CaseKindField } from "@/components/cases/case-kind-field";
import { listCustomKindsAction } from "@/modules/cases/actions";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { ActionForm, PanelSubmit } from "@/components/workspace/action-form";
import {
  segmentClassName,
  segmentGroupClassName,
} from "@/components/workspace/segmented";
import {
  EpepFinder,
  EpepFoundCard,
  type EpepFound,
} from "@/components/cases/epep-finder";
import { outsideCourtKinds } from "@/modules/cases/labels";
import { caseKindFor } from "@/modules/epep/kinds";
import { ClientCombobox } from "@/components/clients/client-combobox";
import { ConflictNotice } from "@/components/cases/conflict-notice";
import { EikField } from "@/components/registry/eik-field";
import type { ClientOption } from "@/modules/clients/queries";
import { createProjectAction } from "@/modules/projects/actions";
import { linkRoleOptions } from "@/components/cases/case-links";
import { loadLinkableCasesAction } from "@/modules/cases/link-actions";
import {
  SearchSelect,
  type SearchSelectOption,
} from "@/components/ui/search-select";
import { useTerms, useVertical } from "@/components/workspace/terms-provider";

/**
 * One column, so it reads the same in the side panel and on the fallback page. The client is picked
 * from existing ones or entered as new; `defaultClient` comes from a client's card.
 */
export function NewProjectForm({
  defaultClient = null,
  defaultManual = false,
  defaultOutside = false,
  onOutsideChange,
}: {
  onOutsideChange?: (outside: boolean) => void;
  defaultClient?: ClientOption | null;
  /** Opens on "Извън съда". */
  defaultOutside?: boolean;
  /** A law firm that already chose to type the case in, without ЕПЕП. */
  defaultManual?: boolean;
}) {
  const [mode, setMode] = useState<"new" | "existing">(
    defaultClient ? "existing" : "new",
  );
  const [client, setClient] = useState<ClientOption | null>(defaultClient);
  const legal = useVertical() === "legal";
  // A law firm starts from ЕПЕП: the case found there fills court, number and kind and is linked on creation.
  const [manual, setManual] = useState(defaultManual);
  const [found, setFound] = useState<EpepFound | null>(null);
  // "Извън съда": an institution, a notary, negotiations. ЕПЕП and the court fields do not apply.
  const [outside, setOutside] = useState(defaultOutside);
  const [name, setName] = useState("");
  const [caseKind, setCaseKind] = useState("civil");
  const [customKinds, setCustomKinds] = useState<string[]>([]);
  useEffect(() => {
    if (legal) listCustomKindsAction().then(setCustomKinds, () => {});
  }, [legal]);
  function use(next: EpepFound | null) {
    setFound(next);
    if (!next) return;
    setCaseKind(caseKindFor(next.preview.kind));
    setName(
      (current) => current || `${next.preview.kind} № ${next.preview.number}`,
    );
  }
  const epepBlock =
    legal && !outside ? (
      <section className="grid gap-3 border border-ink p-4">
        <div>
          <p className="font-semibold">Импорт от ЕПЕП</p>
          <p className="text-sm text-muted-foreground">
            Намери делото по съд и номер: Pakto попълва данните, а заседанията и
            актовете влизат в календара.
          </p>
          <p className="mt-1 text-sm">
            <Link
              href="/app/projects/import"
              className="font-medium text-blue underline-offset-4 hover:underline"
            >
              Зареди много дела наведнъж
            </Link>
          </p>
        </div>
        {found ? (
          <>
            <EpepFoundCard found={found} />
            <Button
              type="button"
              variant="outline"
              className="h-9 w-fit"
              onPress={() => setFound(null)}
            >
              Търси друго дело
            </Button>
          </>
        ) : manual ? (
          <Button
            type="button"
            variant="outline"
            className="h-9 w-fit"
            onPress={() => setManual(false)}
          >
            Търси в ЕПЕП
          </Button>
        ) : (
          <>
            <EpepFinder onFound={use} submitLabel="Намери делото" />
            <button
              type="button"
              className="w-fit text-sm underline underline-offset-2"
              onClick={() => setManual(true)}
            >
              Въвеждам ръчно, без ЕПЕП
            </button>
          </>
        )}
      </section>
    ) : null;
  return (
    <div className="grid gap-5">
      {legal ? (
        <div
          role="group"
          aria-label="Къде се води"
          className={segmentGroupClassName}
        >
          <button
            type="button"
            aria-pressed={!outside}
            className={segmentClassName}
            onClick={() => {
              setOutside(false);
              onOutsideChange?.(false);
              setCaseKind("civil");
            }}
          >
            В съда
          </button>
          <button
            type="button"
            aria-pressed={outside}
            className={segmentClassName}
            onClick={() => {
              setOutside(true);
              onOutsideChange?.(true);
              setFound(null);
            }}
          >
            Извън съда
          </button>
        </div>
      ) : null}
      {epepBlock}
      <ActionForm
        action={createProjectAction}
        success={
          legal
            ? outside
              ? "Казусът е създаден"
              : "Делото е създадено"
            : "Проектът е създаден"
        }
        redirects
        className="grid gap-5"
      >
        <Field>
          <FieldLabel htmlFor="project-name">
            {legal
              ? outside
                ? "Име на казуса"
                : "Име на делото"
              : "Име на проекта"}
          </FieldLabel>
          <Input
            id="project-name"
            name="name"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="h-11"
            placeholder={
              legal
                ? outside
                  ? "Петрова / общинско жилище"
                  : "Колева / развод"
                : "Апартамент Иванови"
            }
          />
        </Field>
        {found ? (
          <>
            <input
              type="hidden"
              name="epepCourtId"
              value={found.query.courtId}
            />
            <input
              type="hidden"
              name="epepCaseKindId"
              value={found.query.caseKindId}
            />
            <input
              type="hidden"
              name="epepRegNumber"
              value={found.query.regNumber}
            />
            <input
              type="hidden"
              name="epepRegYear"
              value={found.query.regYear}
            />
            <input type="hidden" name="caseKind" value={caseKind} />
          </>
        ) : null}
        {legal && !found ? (
          <>
            <input
              type="hidden"
              name="setting"
              value={outside ? "outside" : "court"}
            />
            <div className="grid gap-5 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="case-court">
                  {outside ? "Институция или нотариус" : "Съд или орган"}
                </FieldLabel>
                <Input
                  id="case-court"
                  name="court"
                  className="h-11"
                  placeholder={outside ? "Столична община" : "СРС"}
                  maxLength={120}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="case-number">
                  {outside ? "Входящ номер" : "Номер на делото"}
                </FieldLabel>
                <Input
                  id="case-number"
                  name="caseNumber"
                  className="h-11"
                  placeholder={outside ? "94-1207/2026" : "гр.д. 2210/2026"}
                  maxLength={60}
                />
              </Field>
            </div>
            <FieldDescription className="-mt-3">
              {outside
                ? "По желание."
                : "По желание. Ако делото още не е заведено, ги добавяш по-късно."}
            </FieldDescription>
            <Field>
              <FieldLabel htmlFor="case-kind">Вид</FieldLabel>
              <CaseKindField
                key={outside ? "outside" : "court"}
                id="case-kind"
                caseKind={outside ? "other" : "civil"}
                customKind={outside ? outsideCourtKinds[0] : null}
                outside={outside}
                customKinds={customKinds}
                onChange={setCaseKind}
                className="h-11"
              />
            </Field>
          </>
        ) : legal ? null : (
          <Field>
            <FieldLabel htmlFor="project-address">Адрес</FieldLabel>
            <Input
              id="project-address"
              name="siteAddress"
              required
              className="h-11"
              placeholder="гр. София, ул. …"
            />
          </Field>
        )}
        {legal ? <LinkCaseFields /> : null}
        <Field>
          <FieldLabel htmlFor="project-reference">Вътрешен номер</FieldLabel>
          <Input
            id="project-reference"
            name="reference"
            className="h-11"
            placeholder={legal ? "К-2026-014" : "2026-04"}
          />
          <FieldDescription>
            По желание. Твой вътрешен номер или код.
          </FieldDescription>
        </Field>

        <div className="border-t pt-5">
          <p className="font-medium">{legal ? "Клиент" : "Одобряващ"}</p>
          <p className="text-sm text-muted-foreground">
            {legal
              ? `Получава личен линк към ${outside ? "казуса" : "делото"}, без да създава профил.`
              : "Получава защитен линк към офертите, без да създава профил."}
          </p>
        </div>
        <div
          role="radiogroup"
          aria-label="Клиент"
          className={segmentGroupClassName}
        >
          <label className={segmentClassName}>
            <input
              type="radio"
              name="clientMode"
              value="new"
              checked={mode === "new"}
              onChange={() => setMode("new")}
              aria-label="Нов клиент"
              className="sr-only"
            />
            Нов клиент
          </label>
          <label className={segmentClassName}>
            <input
              type="radio"
              name="clientMode"
              value="existing"
              checked={mode === "existing"}
              onChange={() => setMode("existing")}
              aria-label="Съществуващ клиент"
              className="sr-only"
            />
            Съществуващ клиент
          </label>
        </div>
        {mode === "existing" ? (
          <Field>
            <FieldLabel htmlFor="client-id">Клиент</FieldLabel>
            <ClientCombobox
              name="clientId"
              id="client-id"
              defaultValue={defaultClient}
              isRequired
              onChange={setClient}
            />
            <FieldDescription>
              Данните му се попълват от картата на клиента.
            </FieldDescription>
            {legal && client ? (
              <ConflictNotice
                as="client"
                client={client}
                className="empty:hidden"
              />
            ) : null}
          </Field>
        ) : (
          <>
            {legal ? (
              <EikField
                id="contact-eik"
                name="contactEik"
                fills={{ name: "contactName" }}
                description="По желание, ако клиентът е фирма. Попълва името и следим фирмата в Търговския регистър."
              />
            ) : null}
            <Field>
              <FieldLabel htmlFor="contact-name">Име</FieldLabel>
              <Input
                id="contact-name"
                name="contactName"
                required
                autoComplete="off"
                className="h-11"
              />
            </Field>
            {legal ? (
              <ConflictNotice
                as="client"
                nameField="contactName"
                eikField="contactEik"
                className="empty:hidden"
              />
            ) : null}
            <div className="grid gap-5 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="contact-email">Имейл</FieldLabel>
                <Input
                  id="contact-email"
                  name="contactEmail"
                  type="email"
                  autoComplete="off"
                  className="h-11"
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="contact-phone">Телефон</FieldLabel>
                <Input
                  id="contact-phone"
                  name="contactPhone"
                  type="tel"
                  autoComplete="off"
                  className="h-11"
                />
              </Field>
            </div>
          </>
        )}
        <PanelSubmit>
          {legal
            ? outside
              ? "Създай казуса"
              : "Създай делото"
            : "Създай проекта"}
        </PanelSubmit>
      </ActionForm>
    </div>
  );
}

const projectSheetClassName =
  "w-full overflow-y-auto sm:max-w-md data-[side=right]:sm:max-w-md";

function NewProjectPanel({
  defaultClient = null,
  defaultManual = false,
  defaultOutside = false,
}: {
  defaultOutside?: boolean;
  defaultClient?: ClientOption | null;
  defaultManual?: boolean;
}) {
  const terms = useTerms();
  const [outside, setOutside] = useState(defaultOutside);
  return (
    <>
      <SheetHeader className="px-6 pt-6">
        <SheetTitle className="text-lg font-semibold">
          {outside ? "Нов казус" : terms.newProject}
        </SheetTitle>
      </SheetHeader>
      <div className="px-6 pb-8">
        <NewProjectForm
          defaultClient={defaultClient}
          defaultManual={defaultManual}
          defaultOutside={defaultOutside}
          onOutsideChange={setOutside}
        />
      </div>
    </>
  );
}

/**
 * "Нов проект" opens a panel over the list instead of a separate page. `defaultOpen` comes from
 * `/app/projects?new=1`, where every other "create a project" link points; closing drops the parameter.
 */
export function NewProjectSheet({
  defaultClient = null,
  label,
  variant = "default",
  defaultOpen = false,
  defaultOutside = false,
}: {
  defaultOutside?: boolean;
  defaultClient?: ClientOption | null;
  label?: string;
  variant?: "default" | "outline";
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const router = useRouter();
  const terms = useTerms();
  function onOpenChange(value: boolean) {
    setOpen(value);
    if (!value && defaultOpen) {
      const next = new URLSearchParams(window.location.search);
      next.delete("new");
      // Through the router, so the same "Ново" link works again right after closing.
      router.replace(`?${next}`, { scroll: false });
    }
  }
  return (
    <SheetTrigger isOpen={open} onOpenChange={onOpenChange}>
      <Button
        type="button"
        variant={variant}
        className="min-h-10 gap-2 rounded-xl px-4 font-semibold"
      >
        <Plus className="size-4" /> {label ?? terms.newProject}
      </Button>
      <SheetContent side="right" className={projectSheetClassName}>
        <NewProjectPanel
          defaultClient={defaultClient}
          defaultOutside={defaultOutside}
        />
      </SheetContent>
    </SheetTrigger>
  );
}

/** The same panel, opened from somewhere that is not a button (the command palette). */
export function NewProjectSheetControlled({
  open,
  onOpenChange,
  defaultClient = null,
  defaultManual = false,
  defaultOutside = false,
}: {
  defaultOutside?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultClient?: ClientOption | null;
  defaultManual?: boolean;
}) {
  return (
    <SheetContent
      side="right"
      isOpen={open}
      onOpenChange={onOpenChange}
      className={projectSheetClassName}
    >
      <NewProjectPanel
        defaultClient={defaultClient}
        defaultManual={defaultManual}
        defaultOutside={defaultOutside}
      />
    </SheetContent>
  );
}

/** Optional on a new case: link it to one the firm already has (an appeal is often a separate case). */
function LinkCaseFields() {
  const [options, setOptions] = useState<SearchSelectOption[] | null>(null);
  const [open, setOpen] = useState(false);
  const [other, setOther] = useState("");
  const [role, setRole] = useState("lower");
  if (!open)
    return (
      <button
        type="button"
        className="w-fit text-sm underline underline-offset-2"
        onClick={async () => {
          setOpen(true);
          if (!options) setOptions(await loadLinkableCasesAction());
        }}
      >
        Свържи с дело, което вече имаш (по желание)
      </button>
    );
  return (
    <section className="grid gap-3 border border-ink p-4">
      <div>
        <p className="font-semibold">Свързано дело</p>
        <p className="text-sm text-muted-foreground">
          Например въззивното дело или частна жалба към основното дело.
        </p>
      </div>
      <Field>
        <FieldLabel>Дело</FieldLabel>
        {options ? (
          <SearchSelect
            name="linkProjectId"
            aria-label="Дело"
            options={options}
            value={other}
            onChange={setOther}
            placeholder="Пиши име или номер"
            className="h-11"
          />
        ) : (
          <p className="text-sm text-muted-foreground">Зареждам делата…</p>
        )}
      </Field>
      <Field>
        <FieldLabel>Избраното дело е</FieldLabel>
        <FormSelect
          name="linkRole"
          aria-label="Избраното дело е"
          value={role}
          onChange={setRole}
          className="h-11"
          options={linkRoleOptions.map((option) =>
            option.value === "lower"
              ? {
                  ...option,
                  label: "По-долна инстанция (новото дело я обжалва)",
                }
              : option.value === "higher"
                ? {
                    ...option,
                    label: "По-горна инстанция (обжалва новото дело)",
                  }
                : option.value === "main"
                  ? {
                      ...option,
                      label: "Основно дело (новото е частна жалба по него)",
                    }
                  : option.value === "private_appeal"
                    ? { ...option, label: "Частна жалба по новото дело" }
                    : option,
          )}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="link-act">Обжалван акт (по желание)</FieldLabel>
        <Input
          id="link-act"
          name="linkAct"
          maxLength={200}
          placeholder="Определение № 123 от 10.11.2025"
          className="h-11"
        />
      </Field>
      <Button
        type="button"
        variant="outline"
        className="h-9 w-fit"
        onPress={() => {
          setOpen(false);
          setOther("");
        }}
      >
        Без свързване
      </Button>
    </section>
  );
}
