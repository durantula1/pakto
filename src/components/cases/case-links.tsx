"use client";

import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { FormSelect } from "@/components/ui/form-select";
import { Input } from "@/components/ui/input";
import {
  SearchSelect,
  type SearchSelectOption,
} from "@/components/ui/search-select";
import { ActionForm, ActionSubmit } from "@/components/workspace/action-form";
import { ConfirmDialog } from "@/components/workspace/confirm-dialog";
import type { ProceedingInstance, ProceedingStatus } from "@/db/schema";
import {
  caseLinkRoleLabels,
  instanceShort,
  proceedingStateLabel,
  type CaseLinkRole,
} from "@/modules/cases/labels";
import {
  linkCaseAction,
  loadLinkableCasesAction,
  unlinkCaseAction,
} from "@/modules/cases/link-actions";

export type CaseLinkItem = {
  id: string;
  role: CaseLinkRole;
  appealedAct: string | null;
  projectId: string;
  name: string;
  proceeding: {
    instance: ProceedingInstance;
    court: string | null;
    caseNumber: string | null;
    status: ProceedingStatus;
    reservedOn: string | null;
  } | null;
};

/** In the form: what the chosen case is to this one. */
export const linkRoleOptions: { value: CaseLinkRole; label: string }[] = [
  { value: "lower", label: "По-долна инстанция (това дело я обжалва)" },
  { value: "higher", label: "По-горна инстанция (обжалва това дело)" },
  { value: "main", label: "Основно дело (това е частна жалба по него)" },
  { value: "private_appeal", label: "Частна жалба по това дело" },
  { value: "other", label: "Друга връзка" },
];

/** "Свързани дела": separate cases of the same dispute (appeal, private appeal), shown from both sides. */
export function CaseLinks({
  projectId,
  links,
  canManage,
}: {
  projectId: string;
  links: CaseLinkItem[];
  canManage: boolean;
}) {
  const [adding, setAdding] = useState(false);
  const [allLinks, setAllLinks] = useState(false);
  const [options, setOptions] = useState<SearchSelectOption[] | null>(null);
  const [other, setOther] = useState("");
  const [role, setRole] = useState<CaseLinkRole>("lower");

  async function open() {
    setAdding(true);
    if (!options) {
      const cases = await loadLinkableCasesAction();
      setOptions(cases.filter((item) => item.value !== projectId));
    }
  }

  return (
    <section className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold tracking-tight">Свързани дела</h2>
        {canManage && !adding ? (
          <Button
            type="button"
            variant="outline"
            onPress={open}
            className="min-h-10 px-4"
          >
            + Свържи дело
          </Button>
        ) : null}
      </div>
      {links.length ? (
        <>
          <ul className="grid border-t border-ink">
            {(allLinks ? links : links.slice(0, 5)).map((link) => (
              <li
                key={link.id}
                className="grid grid-cols-[1fr_auto] items-baseline gap-2 border-b py-3"
              >
                <div className="min-w-0">
                  <p className="font-mono text-3xs uppercase text-muted-foreground">
                    {caseLinkRoleLabels[link.role]}
                  </p>
                  <Link
                    href={`/app/projects/${link.projectId}?tab=case`}
                    className="font-semibold underline-offset-2 hover:underline"
                  >
                    {link.name}
                  </Link>
                  {link.proceeding ? (
                    <p className="text-sm text-muted-foreground">
                      {[
                        instanceShort[link.proceeding.instance],
                        link.proceeding.caseNumber,
                        link.proceeding.court,
                        proceedingStateLabel(link.proceeding),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  ) : null}
                  {link.appealedAct ? (
                    <p className="text-sm">Обжалван акт: {link.appealedAct}</p>
                  ) : null}
                </div>
                {canManage ? (
                  <ConfirmDialog
                    trigger={
                      <Button
                        type="button"
                        variant="outline"
                        className="h-8 px-2 text-sm"
                      >
                        Махни
                      </Button>
                    }
                    title="Да махна ли връзката?"
                    description={`Двете дела остават, само връзката с „${link.name}“ изчезва.`}
                    confirmLabel="Махни"
                    action={unlinkCaseAction}
                    fields={{ linkId: link.id, projectId }}
                    success="Връзката е махната"
                  />
                ) : null}
              </li>
            ))}
          </ul>
          {links.length > 5 ? (
            <Button
              type="button"
              variant="ghost"
              onPress={() => setAllLinks((value) => !value)}
              className="h-8 justify-self-start px-2 text-sm"
            >
              {allLinks ? "Покажи по-малко" : `Покажи всички (${links.length})`}
            </Button>
          ) : null}
        </>
      ) : (
        <p className="border-y border-t-ink py-4 text-sm text-muted-foreground">
          Няма свързани дела. Свържи въззивното дело или частна жалба, които са
          заведени с отделен номер.
        </p>
      )}
      {canManage ? (
        adding ? (
          <ActionForm
            action={linkCaseAction}
            success="Делата са свързани"
            onSuccess={() => {
              setAdding(false);
              setOther("");
            }}
            className="grid gap-3 border border-ink p-4 sm:grid-cols-2"
          >
            <input type="hidden" name="projectId" value={projectId} />
            <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
              Дело
              {options ? (
                <SearchSelect
                  name="otherProjectId"
                  aria-label="Дело"
                  options={options}
                  value={other}
                  onChange={setOther}
                  placeholder="Пиши име или номер"
                  className="h-11"
                />
              ) : (
                <span className="text-sm font-normal text-muted-foreground">
                  Зареждам делата…
                </span>
              )}
            </label>
            <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
              Избраното дело е
              <FormSelect
                name="role"
                aria-label="Избраното дело е"
                value={role}
                onChange={(value) => setRole(value as CaseLinkRole)}
                className="h-11"
                options={linkRoleOptions}
              />
            </label>
            <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
              Обжалван акт (по желание)
              <Input
                name="appealedAct"
                maxLength={200}
                placeholder="Определение № 123 от 10.11.2025"
                className="h-11"
              />
            </label>
            <div className="flex gap-2 sm:col-span-2">
              <ActionSubmit className="h-10">Свържи</ActionSubmit>
              <Button
                type="button"
                variant="outline"
                onPress={() => setAdding(false)}
                className="h-10"
              >
                Откажи
              </Button>
            </div>
          </ActionForm>
        ) : null
      ) : null}
    </section>
  );
}
