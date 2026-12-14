"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileText } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { createDocumentFromTemplateAction } from "@/modules/documents/template-actions";

export type TemplateOption = {
  id: string;
  label: string;
  description: string;
  folder: string;
};

/**
 * "Създай документ": a Word draft filled from the case (client, parties, court and number, the lawyer),
 * saved straight into the case's folder; the gaps stay as dots to fill in Word.
 */
export function TemplateButton({
  projectId,
  templates,
}: {
  projectId: string;
  templates: TemplateOption[];
}) {
  const [open, setOpen] = useState(false);
  const [working, setWorking] = useState<string | null>(null);
  const [, startWork] = useTransition();
  const router = useRouter();

  function create(template: TemplateOption) {
    setWorking(template.id);
    startWork(async () => {
      const result = await createDocumentFromTemplateAction({
        projectId,
        template: template.id,
      });
      setWorking(null);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(`„${template.label}“ е в папка „${result.folder}“`);
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <DialogTrigger isOpen={open} onOpenChange={setOpen}>
      <Button type="button" variant="outline" className="h-10 gap-2">
        <FileText className="size-4" /> Създай документ
      </Button>
      <Dialog className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Създай документ</DialogTitle>
          <DialogDescription>
            Word файл с данните от делото: клиент, страни, съд и номер. Каквото
            липсва, остава с точки за попълване.
          </DialogDescription>
        </DialogHeader>
        <ul className="grid border-t border-ink">
          {templates.map((template) => (
            <li key={template.id} className="border-b">
              <button
                type="button"
                disabled={working !== null}
                onClick={() => create(template)}
                className="grid w-full gap-0.5 py-3 text-left hover:bg-muted/60 disabled:opacity-60"
              >
                <span className="font-semibold">
                  {working === template.id ? "Създавам…" : template.label}
                </span>
                <span className="text-sm text-muted-foreground">
                  {template.description} Папка „{template.folder}“.
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Dialog>
    </DialogTrigger>
  );
}
