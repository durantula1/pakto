"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, ImagePlus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { prepareFile } from "@/components/change-orders/attachment-upload";
import { PhotoGrid, type WorkPhoto } from "@/components/documents/photo-grid";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/workspace/confirm-dialog";
import { uploadWithTicket } from "@/lib/storage/upload-client";
import {
  confirmDocumentUploadAction,
  deleteDocumentAction,
  requestDocumentUploadAction,
} from "@/modules/documents/actions";
import { PHOTO_FOLDER, photoFileName } from "@/modules/documents/config";

/** "Снимки от работата": taken on site or picked from the phone; the client sees them in the portal. */
export function WorkPhotos({
  projectId,
  photos,
  canEdit,
  portal,
}: {
  projectId: string;
  photos: WorkPhoto[];
  canEdit: boolean;
  /** The client has a portal, so the photos are shown there. */
  portal: boolean;
}) {
  const router = useRouter();
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const [caption, setCaption] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [busy, start] = useTransition();

  function upload(list: FileList | null) {
    const files = [...(list ?? [])];
    if (!files.length) return;
    const taken = new Date();
    start(async () => {
      let done = 0;
      // One at a time keeps a weak site connection from failing every photo at once.
      for (const [index, file] of files.entries()) {
        setStatus(`Качва се ${index + 1} от ${files.length}…`);
        try {
          if (!file.type.startsWith("image/"))
            throw new Error(`„${file.name}“ не е снимка.`);
          const { blob, mimeType } = await prepareFile(file);
          const name = photoFileName(caption, taken, index);
          const { ticket, error } = await requestDocumentUploadAction({
            projectId,
            name,
            size: blob.size,
          });
          if (!ticket) throw new Error(error ?? "Качването не започна.");
          if (!(await uploadWithTicket(ticket, blob, mimeType)))
            throw new Error(
              `„${file.name}“ не беше качена. Провери връзката и опитай пак.`,
            );
          const saved = await confirmDocumentUploadAction({
            projectId,
            ticket,
            folder: PHOTO_FOLDER,
            name,
            clientVisible: true,
          });
          if (saved.error) throw new Error(saved.error);
          done++;
        } catch (cause) {
          toast.error(
            cause instanceof Error ? cause.message : "Снимката не беше качена.",
          );
        }
      }
      setStatus(null);
      if (done) {
        toast.success(
          done === 1 ? "Снимката е качена" : `${done} снимки са качени`,
        );
        setCaption("");
        router.refresh();
      }
    });
  }

  if (!canEdit && !photos.length) return null;
  return (
    <section className="flex flex-col gap-4">
      <div>
        <h2 className="text-base font-semibold">Снимки от работата</h2>
        <p className="text-sm text-muted-foreground">
          {portal
            ? "Клиентът ги вижда в портала. За новите получава най-много едно писмо на ден."
            : "Вижда ги само екипът, защото клиентският портал е изключен."}
        </p>
      </div>
      {canEdit ? (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            aria-label="Какво се вижда на снимките"
            placeholder="По желание: какво се вижда, напр. Плочките в банята"
            value={caption}
            onChange={(event) => setCaption(event.target.value)}
            maxLength={100}
            className="h-11 flex-1"
            disabled={busy}
          />
          <Button
            type="button"
            className="h-11 gap-2 pointer-fine:hidden"
            isDisabled={busy}
            onPress={() => camera.current?.click()}
          >
            <Camera className="size-4" /> Снимай
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-11 gap-2"
            isDisabled={busy}
            onPress={() => gallery.current?.click()}
          >
            <ImagePlus className="size-4" /> {status ?? "Добави снимки"}
          </Button>
          {[
            { ref: camera, capture: "environment" as const },
            { ref: gallery, capture: undefined },
          ].map(({ ref, capture }) => (
            <input
              key={capture ?? "gallery"}
              ref={ref}
              type="file"
              accept="image/*"
              capture={capture}
              multiple={!capture}
              className="hidden"
              onChange={(event) => {
                upload(event.target.files);
                event.target.value = "";
              }}
            />
          ))}
        </div>
      ) : null}
      <PhotoGrid
        photos={photos}
        action={
          canEdit
            ? (photo) => (
                <ConfirmDialog
                  trigger={
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="secondary"
                      aria-label={`Изтрий снимката „${photo.caption}“`}
                      className="absolute top-2 right-2"
                    >
                      <Trash2 />
                    </Button>
                  }
                  title="Да изтрия ли снимката?"
                  description="Изчезва и от портала на клиента. Това не може да се върне."
                  confirmLabel="Изтрий"
                  action={deleteDocumentAction}
                  fields={{ documentId: photo.id }}
                  success="Снимката е изтрита"
                />
              )
            : undefined
        }
      />
    </section>
  );
}
