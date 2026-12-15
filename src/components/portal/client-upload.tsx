"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, Upload } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { uploadWithTicket } from "@/lib/storage/upload-client";
import { acceptAttribute } from "@/modules/documents/config";
import {
  confirmClientUploadAction,
  requestClientUploadAction,
} from "@/modules/documents/portal-actions";

/** "Изпратете документ": from the computer or straight from the phone's camera. */
export function ClientUpload({
  projectPublicId,
  requestId,
  label = "Изпратете документ",
  compact = false,
}: {
  projectPublicId: string;
  requestId?: string;
  label?: string;
  compact?: boolean;
}) {
  const files = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const [busy, start] = useTransition();
  const [status, setStatus] = useState<string | null>(null);
  const router = useRouter();
  function send(list: FileList | null) {
    if (!list?.length) return;
    const items = [...list];
    start(async () => {
      let sent = 0;
      for (const file of items) {
        setStatus(`Изпраща се ${file.name}…`);
        const name = /^image\.(jpe?g|heic|png)$/i.test(file.name)
          ? `Снимка ${new Date().toLocaleString("bg-BG").replace(/[/:]/g, ".")}.${file.name.split(".").pop()}`
          : file.name;
        const ticket = await requestClientUploadAction({
          projectPublicId,
          name,
          size: file.size,
        });
        if (!ticket.ticket) {
          toast.error(ticket.error ?? "Не беше изпратен.");
          continue;
        }
        if (
          !(await uploadWithTicket(
            ticket.ticket,
            file,
            file.type || "application/octet-stream",
          ))
        ) {
          toast.error(`${file.name} не беше изпратен.`);
          continue;
        }
        const saved = await confirmClientUploadAction({
          projectPublicId,
          ticket: ticket.ticket,
          name,
          requestId,
        });
        if (saved.error) {
          toast.error(saved.error);
          continue;
        }
        sent++;
      }
      setStatus(null);
      if (sent)
        toast.success(
          sent === 1
            ? "Документът е изпратен"
            : `${sent} документа са изпратени`,
        );
      router.refresh();
    });
  }
  return (
    <div className="grid gap-2">
      <input
        ref={files}
        type="file"
        multiple
        accept={acceptAttribute}
        className="sr-only"
        onChange={(event) => {
          send(event.target.files);
          event.target.value = "";
        }}
      />
      <input
        ref={camera}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        onChange={(event) => {
          send(event.target.files);
          event.target.value = "";
        }}
      />
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant={compact ? "outline" : "default"}
          isDisabled={busy}
          onPress={() => files.current?.click()}
          className={compact ? "h-10 gap-2" : "h-11 gap-2"}
        >
          <Upload className="size-4" /> {label}
        </Button>
        <Button
          type="button"
          variant="outline"
          isDisabled={busy}
          onPress={() => camera.current?.click()}
          className={`${compact ? "h-10" : "h-11"} gap-2 sm:hidden`}
        >
          <Camera className="size-4" /> Снимайте
        </Button>
      </div>
      {status ? (
        <p role="status" className="text-sm text-blue">
          {status}
        </p>
      ) : null}
    </div>
  );
}
