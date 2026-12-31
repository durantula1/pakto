"use client";

import Link from "next/link";
import { useState } from "react";

import {
  EpepFinder,
  EpepFoundCard,
  type EpepFound,
} from "@/components/cases/epep-finder";
import { ConflictNotice } from "@/components/cases/conflict-notice";
import { NewProjectSheetControlled } from "@/components/projects/new-project-form";
import { Card } from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ActionForm, ActionSubmit } from "@/components/workspace/action-form";
import { caseKindFor } from "@/modules/epep/kinds";
import { createProjectAction } from "@/modules/projects/actions";

const linkClassName = "w-fit text-left underline underline-offset-2";

/**
 * A law firm with no cases yet: the ЕПЕП search is on the page itself. Once the case is found, only the
 * client's name is left to type; manual entry and the list of many cases are the two ways around it.
 */
export function FirstCase() {
  const [found, setFound] = useState<EpepFound | null>(null);
  const [manual, setManual] = useState(false);
  const [outside, setOutside] = useState(false);
  return (
    <Card className="px-4 py-8 sm:px-6 sm:py-12">
      <div className="mx-auto grid w-full max-w-2xl gap-5">
        <div className="grid gap-2">
          <h2 className="text-2xl font-bold">
            {found ? "Намерихме делото" : "Зареди първото си дело от ЕПЕП"}
          </h2>
          {found ? null : (
            <p className="text-muted-foreground">
              Въведи съда и номера на делото. Pakto взема данните, заседанията и
              актовете и ги слага в календара ти.
            </p>
          )}
        </div>
        {found ? (
          <>
            <EpepFoundCard found={found} />
            <ActionForm
              action={createProjectAction}
              success="Делото е създадено"
              redirects
              className="grid gap-4"
            >
              <input
                type="hidden"
                name="name"
                value={`${found.preview.kind} № ${found.preview.number}`.slice(
                  0,
                  160,
                )}
              />
              <input
                type="hidden"
                name="caseKind"
                value={caseKindFor(found.preview.kind)}
              />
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
              <input type="hidden" name="clientMode" value="new" />
              <Field>
                <FieldLabel htmlFor="first-case-client">
                  Клиент по делото
                </FieldLabel>
                <Input
                  id="first-case-client"
                  name="contactName"
                  required
                  autoComplete="off"
                  placeholder="Име на клиента или фирмата"
                  className="h-11"
                />
                <FieldDescription>
                  Заседанията и актовете се зареждат веднага след създаването.
                  Имейл и телефон на клиента добавяш после в делото.
                </FieldDescription>
              </Field>
              <ConflictNotice
                as="client"
                nameField="contactName"
                className="empty:hidden"
              />
              <div className="flex flex-wrap items-center gap-4">
                <ActionSubmit className="h-11 px-5">Създай делото</ActionSubmit>
                <button
                  type="button"
                  className={`${linkClassName} text-sm`}
                  onClick={() => setFound(null)}
                >
                  Търси друго дело
                </button>
              </div>
            </ActionForm>
          </>
        ) : (
          <EpepFinder onFound={setFound} />
        )}
        <div className="grid gap-2 border-t pt-4 text-sm">
          <button
            type="button"
            className={linkClassName}
            onClick={() => {
              setOutside(false);
              setManual(true);
            }}
          >
            Делото няма номер или не е в ЕПЕП? Добави го ръчно
          </button>
          <button
            type="button"
            className={linkClassName}
            onClick={() => {
              setOutside(true);
              setManual(true);
            }}
          >
            Казусът е извън съда: институция, нотариус, преговори
          </button>
          <Link href="/app/projects/import" className={linkClassName}>
            Имаш много дела? Зареди ги наведнъж от списък или Excel
          </Link>
        </div>
      </div>
      <NewProjectSheetControlled
        open={manual}
        onOpenChange={setManual}
        defaultManual
        defaultOutside={outside}
      />
    </Card>
  );
}
