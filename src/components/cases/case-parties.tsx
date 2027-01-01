"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { FormSelect } from "@/components/ui/form-select";
import { Input } from "@/components/ui/input";
import { ConflictNotice } from "@/components/cases/conflict-notice";
import { EikField } from "@/components/registry/eik-field";
import { ActionForm, ActionSubmit } from "@/components/workspace/action-form";
import { ConfirmDialog } from "@/components/workspace/confirm-dialog";
import type { CasePartyRole, RegistryStatus } from "@/db/schema";
import {
  deleteCasePartyAction,
  saveCasePartyAction,
} from "@/modules/cases/party-actions";
import type {
  CaseCompanyAlert,
  CasePartyView,
} from "@/modules/cases/party-queries";
import {
  registryAlertLabels,
  registryStatusLabels,
} from "@/modules/registry/labels";

export const partyRoleLabels: Record<CasePartyRole, string> = {
  opponent: "Насрещна страна",
  third_party: "Трето лице",
  other: "Друго",
};

const roleOptions = (Object.keys(partyRoleLabels) as CasePartyRole[]).map(
  (value) => ({ value, label: partyRoleLabels[value] }),
);

const shortDate = (date: string) => date.split("-").reverse().join(".");

function StatusTag({ status }: { status: RegistryStatus }) {
  if (status === "active" || status === "unknown") return null;
  return (
    <span className="border border-late px-1.5 font-mono text-3xs text-late uppercase">
      {registryStatusLabels[status]}
    </span>
  );
}

/**
 * "Страни": the opposing side and third parties of the case. A party with an ЕИК is followed in the
 * Commercial Register; its state and the register's changes show here. Staff only.
 */
export function CaseParties({
  projectId,
  parties,
  client,
  alerts,
  canManage,
}: {
  projectId: string;
  parties: CasePartyView[];
  client: {
    name: string;
    eik: string;
    company: { status: RegistryStatus } | null;
  } | null;
  alerts: CaseCompanyAlert[];
  canManage: boolean;
}) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [allParties, setAllParties] = useState(false);
  const names = new Map<string, string>([
    ...parties
      .filter((party) => party.eik)
      .map((party) => [party.eik!, party.name] as const),
    ...(client ? [[client.eik, client.name] as const] : []),
  ]);

  return (
    <section className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold tracking-tight">Страни</h2>
        {canManage && editing !== "new" ? (
          <Button
            type="button"
            variant="outline"
            onPress={() => setEditing("new")}
            className="min-h-10 px-4"
          >
            + Добави страна
          </Button>
        ) : null}
      </div>
      <ul className="grid border-t border-ink">
        {client ? (
          <li className="grid gap-0.5 border-b py-3">
            <p className="font-mono text-3xs uppercase text-muted-foreground">
              Клиент
            </p>
            <p className="flex flex-wrap items-center gap-2 font-semibold">
              {client.name}
              {client.company ? (
                <StatusTag status={client.company.status} />
              ) : null}
            </p>
            <p className="font-mono text-sm text-muted-foreground">
              ЕИК {client.eik}
            </p>
          </li>
        ) : null}
        {(allParties ? parties : parties.slice(0, 5)).map((party) =>
          editing === party.id ? (
            <li key={party.id} className="border-b py-3">
              <PartyForm
                projectId={projectId}
                party={party}
                onDone={() => setEditing(null)}
              />
            </li>
          ) : (
            <li
              key={party.id}
              className="grid grid-cols-[1fr_auto] items-baseline gap-2 border-b py-3"
            >
              <div className="min-w-0">
                <p className="font-mono text-3xs uppercase text-muted-foreground">
                  {partyRoleLabels[party.role]}
                </p>
                <p className="flex flex-wrap items-center gap-2 font-semibold">
                  {party.name}
                  {party.company ? (
                    <StatusTag status={party.company.status} />
                  ) : null}
                </p>
                {party.eik || party.address ? (
                  <p className="text-sm text-muted-foreground">
                    {[party.eik ? `ЕИК ${party.eik}` : null, party.address]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                ) : null}
                {party.company?.managers.length ? (
                  <p className="text-sm text-muted-foreground">
                    Управление: {party.company.managers.slice(0, 3).join(", ")}
                  </p>
                ) : null}
                {party.notes ? (
                  <p className="text-sm whitespace-pre-line">{party.notes}</p>
                ) : null}
              </div>
              {canManage ? (
                <Button
                  type="button"
                  variant="ghost"
                  onPress={() => setEditing(party.id)}
                  className="h-8 px-2 text-sm"
                >
                  Промени
                </Button>
              ) : null}
            </li>
          ),
        )}
      </ul>
      {parties.length > 5 ? (
        <Button
          type="button"
          variant="ghost"
          onPress={() => setAllParties((value) => !value)}
          className="h-8 justify-self-start px-2 text-sm"
        >
          {allParties ? "Покажи по-малко" : `Покажи всички (${parties.length})`}
        </Button>
      ) : null}
      {!parties.length && !client ? (
        <p className="-mt-3 border-b py-4 text-sm text-muted-foreground">
          Добави насрещната страна. Ако е фирма, с ЕИК ще те известяваме за
          несъстоятелност, ликвидация или смяна на управителя.
        </p>
      ) : null}

      {alerts.length ? (
        <div className="grid gap-2 border border-ink p-4">
          <p className="font-mono text-2xs tracking-[0.06em] text-muted-foreground uppercase">
            Търговски регистър
          </p>
          <ul className="grid gap-2 text-sm">
            {alerts.map((alert) => (
              <li key={alert.id}>
                <span className="font-mono text-muted-foreground">
                  {shortDate(alert.registryDate)}
                </span>{" "}
                <b>{registryAlertLabels[alert.kind]}</b> ·{" "}
                {names.get(alert.eik) ?? `ЕИК ${alert.eik}`}
                <span className="block text-muted-foreground">
                  {alert.summary}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {canManage && editing === "new" ? (
        <PartyForm projectId={projectId} onDone={() => setEditing(null)} />
      ) : null}
    </section>
  );
}

function PartyForm({
  projectId,
  party,
  onDone,
}: {
  projectId: string;
  party?: CasePartyView;
  onDone: () => void;
}) {
  const [role, setRole] = useState<CasePartyRole>(party?.role ?? "opponent");
  const id = party?.id ?? "new";
  return (
    <div className="grid gap-2">
      <ActionForm
        action={saveCasePartyAction}
        success={party ? "Страната е записана" : "Страната е добавена"}
        onSuccess={onDone}
        className="grid gap-3 border border-ink p-4 sm:grid-cols-2"
      >
        <input type="hidden" name="projectId" value={projectId} />
        {party ? <input type="hidden" name="partyId" value={party.id} /> : null}
        <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
          Роля
          <FormSelect
            name="role"
            aria-label="Роля"
            value={role}
            onChange={(value) => setRole(value as CasePartyRole)}
            className="h-11"
            options={roleOptions}
          />
        </label>
        <EikField
          id={`party-eik-${id}`}
          defaultValue={party?.eik ?? ""}
          fills={{ name: "name", address: "address" }}
          description="По желание, ако е фирма. Попълва името и адреса и следим фирмата в Търговския регистър."
          className="sm:col-span-2"
        />
        <Field className="sm:col-span-2">
          <FieldLabel htmlFor={`party-name-${id}`}>Име</FieldLabel>
          <Input
            id={`party-name-${id}`}
            name="name"
            required
            maxLength={300}
            defaultValue={party?.name ?? ""}
            className="h-11"
          />
        </Field>
        <ConflictNotice
          as="party"
          nameField="name"
          eikField="eik"
          projectId={projectId}
          className="empty:hidden sm:col-span-2"
        />
        <Field className="sm:col-span-2">
          <FieldLabel htmlFor={`party-address-${id}`}>Адрес</FieldLabel>
          <Input
            id={`party-address-${id}`}
            name="address"
            maxLength={500}
            defaultValue={party?.address ?? ""}
            className="h-11"
          />
        </Field>
        <Field className="sm:col-span-2">
          <FieldLabel htmlFor={`party-notes-${id}`}>Бележка</FieldLabel>
          <Input
            id={`party-notes-${id}`}
            name="notes"
            maxLength={1000}
            defaultValue={party?.notes ?? ""}
            placeholder="Процесуален представител, телефон…"
            className="h-11"
          />
        </Field>
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <ActionSubmit className="h-10">
            {party ? "Запази" : "Добави"}
          </ActionSubmit>
          <Button
            type="button"
            variant="outline"
            onPress={onDone}
            className="h-10"
          >
            Откажи
          </Button>
        </div>
      </ActionForm>
      {party ? (
        <ConfirmDialog
          trigger={
            <Button
              type="button"
              variant="outline"
              className="justify-self-start text-late"
            >
              Махни страната
            </Button>
          }
          title="Да махна ли страната?"
          description={`„${party.name}“ ще изчезне от страните по делото.`}
          confirmLabel="Махни"
          action={deleteCasePartyAction}
          fields={{ partyId: party.id, projectId }}
          success="Страната е махната"
          onSuccess={onDone}
        />
      ) : null}
    </div>
  );
}
