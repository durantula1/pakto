"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileText, Paperclip, Pencil, Plus, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { FormSelect } from "@/components/ui/form-select";
import { Input } from "@/components/ui/input";
import { ActionForm, ActionSubmit } from "@/components/workspace/action-form";
import { ConfirmDialog } from "@/components/workspace/confirm-dialog";
import type { CaseCostKind } from "@/db/schema";
import { formatAmount } from "@/lib/money";
import { uploadWithTicket } from "@/lib/storage/upload-client";
import {
  addFeeAsCostAction,
  createCostsListAction,
  deleteCostAction,
  requestCostDocumentAction,
  saveCostAction,
} from "@/modules/cases/cost-actions";
import { costKinds, type CaseCost } from "@/modules/cases/costs";
import { acceptAttribute } from "@/modules/documents/config";

const money = (cents: number) => `${formatAmount(cents / 100)} €`;
const day = (value: string) => value.split("-").reverse().join(".");

const examples: Record<CaseCostKind, string> = {
  fee: "напр. I инстанция",
  state_fee: "напр. по исковата молба",
  expert: "напр. счетоводна експертиза",
  other: "напр. препис от акт",
};

type StoreDocument = { id: string; name: string };

/**
 * "Разноски": what the client paid for the case, each with its document, and one button that makes the
 * Word list under чл. 80 ГПК from them.
 */
export function CaseCosts({
  projectId,
  costs,
  listedOn,
  stale,
  paidFees,
  documents,
  canManage,
}: {
  projectId: string;
  costs: CaseCost[];
  /** When the list was last made. */
  listedOn: string | null;
  /** A cost was added or changed after that. */
  stale: boolean;
  paidFees: { id: string; title: string; paidCents: number }[];
  documents: StoreDocument[];
  canManage: boolean;
}) {
  const [creating, startCreating] = useTransition();
  const router = useRouter();
  const total = costs.reduce((sum, cost) => sum + cost.amountCents, 0);
  const missing = costs.filter((cost) => !cost.documentId).length;
  // A paid fee is offered once: it counts as added when a cost carries its name and amount.
  const offered = paidFees.filter(
    (fee) =>
      !costs.some(
        (cost) =>
          cost.kind === "fee" &&
          cost.title === fee.title &&
          cost.amountCents === fee.paidCents,
      ),
  );
  if (!canManage && !costs.length) return null;

  function createList() {
    startCreating(async () => {
      const result = await createCostsListAction({ projectId });
      if (!result.documentId) {
        toast.error(result.error ?? "Списъкът не беше създаден.");
        return;
      }
      toast.success("Списъкът е в папка „Разноски“");
      const link = document.createElement("a");
      link.href = `/api/documents/${result.documentId}?download=1`;
      document.body.append(link);
      link.click();
      link.remove();
      router.refresh();
    });
  }

  return (
    <section
      aria-label="Разноски"
      className="flex flex-col gap-4 border-t border-ink pt-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">
            Разноски{costs.length ? ` · ${money(total)}` : ""}
          </h2>
          <p className="text-sm text-muted-foreground">
            Платеното от клиента по делото, за списъка по чл. 80 ГПК.
          </p>
        </div>
        {canManage ? (
          <CostDialog projectId={projectId} documents={documents} />
        ) : null}
      </div>

      {costs.length ? (
        <ul className="border-t border-ink">
          {costs.map((cost) => (
            <li
              key={cost.id}
              className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b py-3"
            >
              <div className="min-w-0 flex-1 basis-36">
                <p className="font-medium break-words">
                  {cost.kind === "other" ? cost.title : costKinds[cost.kind]}
                </p>
                <p className="text-xs text-muted-foreground">
                  {[
                    cost.title === costKinds[cost.kind] || cost.kind === "other"
                      ? null
                      : cost.title,
                    cost.paidOn ? `платена на ${day(cost.paidOn)}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {cost.documentId ? (
                  <a
                    href={`/api/documents/${cost.documentId}`}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-0.5 inline-flex max-w-full items-center gap-1 text-xs text-blue underline-offset-2 hover:underline"
                  >
                    <Paperclip className="size-3 shrink-0" />
                    <span className="truncate">{cost.documentName}</span>
                  </a>
                ) : (
                  <p className="mt-0.5 text-xs text-warn">Няма документ</p>
                )}
              </div>
              <div className="ml-auto flex items-center gap-1">
                <span className="mr-1 text-lg font-semibold whitespace-nowrap tabular-nums">
                  {money(cost.amountCents)}
                </span>
                {canManage ? (
                  <>
                    <CostDialog
                      projectId={projectId}
                      documents={documents}
                      cost={cost}
                    />
                    <ConfirmDialog
                      trigger={
                        <Button
                          type="button"
                          variant="ghost"
                          aria-label={`Изтрий „${cost.title}“`}
                          className="size-9 text-muted-foreground"
                        >
                          <X className="size-4" />
                        </Button>
                      }
                      title="Да изтрия ли разноската?"
                      description={`„${cost.title}“ за ${money(cost.amountCents)} ще изчезне от разноските по делото.`}
                      confirmLabel="Изтрий"
                      action={deleteCostAction}
                      fields={{ projectId, costId: cost.id }}
                      success="Разноската е изтрита"
                    />
                  </>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {canManage && offered.length ? (
        <ul className="grid gap-2">
          {offered.map((fee) => (
            <li
              key={fee.id}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 bg-muted px-4 py-3 text-sm"
            >
              <span className="min-w-0 flex-1 basis-48">
                Платен хонорар „{fee.title}“, {money(fee.paidCents)}
              </span>
              <ActionForm
                action={addFeeAsCostAction}
                success="Хонорарът е в разноските"
              >
                <input type="hidden" name="projectId" value={projectId} />
                <input type="hidden" name="installmentId" value={fee.id} />
                <ActionSubmit variant="outline" className="h-9">
                  Добави в разноските
                </ActionSubmit>
              </ActionForm>
            </li>
          ))}
        </ul>
      ) : null}

      {canManage && costs.length ? (
        <div className="flex flex-wrap items-center gap-3 border border-ink bg-card p-4">
          <p className="min-w-0 flex-1 basis-56 text-sm">
            {missing ? (
              <span className="text-warn">
                {missing === 1
                  ? "Една разноска е без документ. "
                  : `${missing} разноски са без документ. `}
              </span>
            ) : null}
            {listedOn
              ? stale
                ? `Последният списък е от ${listedOn}, преди последната промяна. Създай го отново.`
                : `Последният списък е от ${listedOn}`
              : "Списъкът се подава най-късно до края на последното заседание."}
          </p>
          <Button
            isDisabled={creating}
            onPress={createList}
            className="h-10 gap-2"
          >
            <FileText className="size-4" />
            {creating ? "Създава се…" : "Създай списък за съда"}
          </Button>
        </div>
      ) : null}
    </section>
  );
}

function CostDialog({
  projectId,
  documents,
  cost,
}: {
  projectId: string;
  documents: StoreDocument[];
  cost?: CaseCost;
}) {
  const [kind, setKind] = useState<CaseCostKind>(cost?.kind ?? "state_fee");
  const [documentId, setDocumentId] = useState(cost?.documentId ?? "");
  const [file, setFile] = useState<File | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  function reset() {
    setKind(cost?.kind ?? "state_fee");
    setDocumentId(cost?.documentId ?? "");
    setFile(null);
  }

  // The file goes up first; the cost is then saved together with it.
  async function save(form: FormData) {
    if (file) {
      const asked = await requestCostDocumentAction({
        projectId,
        name: file.name,
        size: file.size,
      });
      if (!asked.ticket)
        return { error: asked.error ?? "Качването не започна." };
      const sent = await uploadWithTicket(
        asked.ticket,
        file,
        file.type || "application/octet-stream",
      );
      if (!sent) return { error: "Документът не беше качен. Опитай отново." };
      form.set("ticket", asked.ticket);
      form.set("fileName", file.name);
      form.set("documentId", "");
    }
    return saveCostAction(form);
  }

  return (
    <DialogTrigger onOpenChange={(open) => open && reset()}>
      {cost ? (
        <Button
          variant="ghost"
          aria-label={`Промени „${cost.title}“`}
          className="size-9 p-0 text-muted-foreground"
        >
          <Pencil className="size-4" />
        </Button>
      ) : (
        <Button variant="outline" className="h-10 gap-2">
          <Plus className="size-4" /> Разноска
        </Button>
      )}
      <Dialog>
        <DialogHeader>
          <DialogTitle>
            {cost ? "Промени разноската" : "Нова разноска"}
          </DialogTitle>
          <DialogDescription>
            Приложи и документа за плащането, за да може съдът да я признае.
          </DialogDescription>
        </DialogHeader>
        <ActionForm
          action={save}
          success="Разноската е записана"
          className="grid gap-4 text-sm"
        >
          <input type="hidden" name="projectId" value={projectId} />
          <input type="hidden" name="costId" value={cost?.id ?? ""} />
          <div className="grid gap-1.5 font-medium">
            <span>Вид</span>
            <FormSelect
              name="kind"
              aria-label="Вид"
              value={kind}
              onChange={(value) => setKind(value as CaseCostKind)}
              className="h-11"
              options={Object.entries(costKinds).map(([value, label]) => ({
                value,
                label,
              }))}
            />
          </div>
          <label className="grid gap-1.5 font-medium">
            <span>
              За какво
              {kind === "other" ? null : (
                <span className="font-normal text-muted-foreground">
                  {" "}
                  · по желание
                </span>
              )}
            </span>
            <Input
              name="title"
              required={kind === "other"}
              minLength={kind === "other" ? 2 : undefined}
              maxLength={180}
              defaultValue={
                cost && cost.title !== costKinds[cost.kind] ? cost.title : ""
              }
              placeholder={examples[kind]}
              className="h-11"
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid content-start gap-1.5 font-medium">
              <span>Сума в евро</span>
              <Input
                name="amount"
                required
                inputMode="decimal"
                defaultValue={
                  cost
                    ? (cost.amountCents / 100).toFixed(2).replace(".", ",")
                    : ""
                }
                className="h-11 tabular-nums"
              />
            </label>
            <div className="grid content-start gap-1.5 font-medium">
              <span>
                Платена на{" "}
                <span className="font-normal text-muted-foreground">
                  · по желание
                </span>
              </span>
              <DatePicker
                name="paidOn"
                max="today"
                defaultValue={cost?.paidOn ?? ""}
                aria-label="Платена на"
                className="h-11"
              />
            </div>
          </div>
          <div className="grid gap-1.5 font-medium">
            <span>Документ за плащането</span>
            <input type="hidden" name="documentId" value={documentId} />
            {file ? (
              <p className="flex min-h-11 items-center gap-2 border border-ink px-3 font-normal">
                <Paperclip className="size-4 shrink-0" />
                <span className="min-w-0 flex-1 truncate">{file.name}</span>
                <button
                  type="button"
                  aria-label="Махни файла"
                  onClick={() => setFile(null)}
                  className="-mr-2 inline-flex size-9 items-center justify-center text-muted-foreground hover:text-foreground"
                >
                  <X className="size-4" />
                </button>
              </p>
            ) : (
              <>
                {documents.length ? (
                  <FormSelect
                    aria-label="Документ от делото"
                    value={documentId}
                    onChange={setDocumentId}
                    className="h-11"
                    options={[
                      { value: "", label: "Без документ" },
                      ...documents.map((item) => ({
                        value: item.id,
                        label: item.name,
                      })),
                    ]}
                  />
                ) : null}
                <Button
                  type="button"
                  variant="outline"
                  onPress={() => picker.current?.click()}
                  className="h-11 justify-self-start gap-2"
                >
                  <Paperclip className="size-4" /> Качи или снимай
                </Button>
              </>
            )}
            <input
              ref={picker}
              type="file"
              tabIndex={-1}
              aria-label="Документ за плащането"
              accept={acceptAttribute}
              className="sr-only"
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null);
                event.target.value = "";
              }}
            />
          </div>
          <ActionSubmit className="h-11">Запиши</ActionSubmit>
        </ActionForm>
      </Dialog>
    </DialogTrigger>
  );
}
