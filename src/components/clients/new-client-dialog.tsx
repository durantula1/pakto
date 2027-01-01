"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ConflictNotice } from "@/components/cases/conflict-notice";
import { ClientKindField } from "@/components/clients/client-kind-field";
import { EikField } from "@/components/registry/eik-field";
import { ActionForm, ActionSubmit } from "@/components/workspace/action-form";
import { useVertical } from "@/components/workspace/terms-provider";
import { createClientAction } from "@/modules/clients/actions";

/** „Нов клиент“ on the clients list: the same fields as editing a client; saving opens the new card. */
export function NewClientDialog({
  defaultOpen = false,
}: {
  /** Opened by "Ново" with `?new=1`; closing removes it from the address. */
  defaultOpen?: boolean;
}) {
  const legal = useVertical() === "legal";
  const [open, setOpen] = useState(defaultOpen);
  const router = useRouter();
  function onOpenChange(value: boolean) {
    setOpen(value);
    if (!value && defaultOpen) router.replace("/app/clients");
  }
  return (
    <DialogTrigger isOpen={open} onOpenChange={onOpenChange}>
      <Button
        type="button"
        className="min-h-10 gap-2 rounded-xl px-4 font-semibold"
      >
        <Plus className="size-4" /> Нов клиент
      </Button>
      <Dialog className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Нов клиент</DialogTitle>
          <DialogDescription>
            {legal
              ? "После от картата му можеш да добавиш дело."
              : "После от картата му можеш да добавиш проект и да изпратиш оферта."}
          </DialogDescription>
        </DialogHeader>
        <ActionForm
          action={createClientAction}
          success="Клиентът е добавен"
          redirects
          className="grid gap-4 sm:grid-cols-2"
        >
          {legal ? (
            <EikField
              id="new-client-eik"
              fills={{ name: "name", address: "address" }}
              className="sm:col-span-2"
            />
          ) : null}
          <Field className="sm:col-span-2">
            <FieldLabel htmlFor="new-client-name">Име</FieldLabel>
            <Input
              id="new-client-name"
              name="name"
              required
              minLength={2}
              maxLength={160}
              autoFocus
              className="h-11"
            />
          </Field>
          {legal ? (
            <ConflictNotice
              as="client"
              nameField="name"
              eikField="eik"
              className="empty:hidden sm:col-span-2"
            />
          ) : null}
          {legal ? (
            <ClientKindField id="new-client-kind" className="sm:col-span-2" />
          ) : null}
          <Field>
            <FieldLabel htmlFor="new-client-phone">Телефон</FieldLabel>
            <Input
              id="new-client-phone"
              name="phone"
              type="tel"
              maxLength={40}
              className="h-11"
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="new-client-email">Имейл</FieldLabel>
            <Input
              id="new-client-email"
              name="email"
              type="email"
              className="h-11"
            />
          </Field>
          <Field className="sm:col-span-2">
            <FieldLabel htmlFor="new-client-address">
              Адрес за кореспонденция
            </FieldLabel>
            <Input
              id="new-client-address"
              name="address"
              maxLength={300}
              className="h-11"
            />
            <FieldDescription>
              {legal
                ? "По желание."
                : "По желание. Адресите на проектите са в самите проекти."}
            </FieldDescription>
          </Field>
          <Field className="sm:col-span-2">
            <FieldLabel htmlFor="new-client-notes">Бележка</FieldLabel>
            <Textarea
              id="new-client-notes"
              name="notes"
              maxLength={2000}
              rows={3}
              placeholder="Вижда се само от екипа"
            />
          </Field>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <DialogClose>Отказ</DialogClose>
            <ActionSubmit>Добави клиента</ActionSubmit>
          </div>
        </ActionForm>
      </Dialog>
    </DialogTrigger>
  );
}
