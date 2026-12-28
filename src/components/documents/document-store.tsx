"use client";

import { FormSelect } from "@/components/ui/form-select";
import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Camera,
  Download,
  Eye,
  EyeOff,
  FileText,
  Folder,
  FolderPlus,
  History,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/workspace/confirm-dialog";
import { ActionForm, ActionSubmit } from "@/components/workspace/action-form";
import { uploadWithTicket } from "@/lib/storage/upload-client";
import {
  confirmDocumentUploadAction,
  deleteDocumentAction,
  moveDocumentAction,
  requestDocumentUploadAction,
  setDocumentVisibilityAction,
} from "@/modules/documents/actions";
import { acceptAttribute, formatBytes } from "@/modules/documents/config";
import { cn } from "@/lib/utils";
import {
  TemplateButton,
  type TemplateOption,
} from "@/components/documents/template-button";

export type StoreDocument = {
  id: string;
  folder: string;
  name: string;
  sizeBytes: number;
  version: number;
  clientVisible: boolean;
  created: string;
  uploadedBy: string | null;
  fromClient: boolean;
  versions: {
    id: string;
    version: number;
    sizeBytes: number;
    created: string;
  }[];
};

/**
 * The case's file store: folders, versions (same name in the same folder), sharing with the client,
 * upload from the computer or the phone's camera, and everything as one ZIP.
 */
export function DocumentStore({
  projectId,
  documents,
  defaultFolders,
  canEdit,
  portal,
  used,
  quota,
  templates = [],
}: {
  projectId: string;
  documents: StoreDocument[];
  defaultFolders: string[];
  canEdit: boolean;
  portal: boolean;
  used: number;
  quota: number;
  /** A law firm's Word drafts ("Създай документ"). */
  templates?: TemplateOption[];
}) {
  const router = useRouter();
  const [extraFolders, setExtraFolders] = useState<string[]>([]);
  const folders = useMemo(
    () =>
      [
        ...new Set([
          ...defaultFolders,
          ...documents.map((item) => item.folder),
          ...extraFolders,
        ]),
      ].filter((item) => item !== ""),
    [defaultFolders, documents, extraFolders],
  );
  const [folder, setFolder] = useState(folders[0] ?? "");
  const [share, setShare] = useState(false);
  const [busy, startBusy] = useTransition();
  const [progress, setProgress] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const [newFolder, setNewFolder] = useState("");
  // Folders with files come first; the empty ones share one line at the end.
  const full = folders.filter((name) =>
    documents.some((item) => item.folder === name),
  );
  const empty = folders.filter((name) => !full.includes(name));
  const loose = documents.filter((item) => item.folder === "");

  function upload(files: FileList | null) {
    if (!files?.length) return;
    const list = [...files];
    startBusy(async () => {
      let done = 0;
      for (const file of list) {
        setProgress(`Качва се ${done + 1} от ${list.length}: ${file.name}`);
        // Phone cameras name every photo image.jpg; a date keeps them apart.
        const name = /^image\.(jpe?g|heic|png)$/i.test(file.name)
          ? `Снимка ${new Date().toLocaleString("bg-BG").replace(/[/:]/g, ".")}.${file.name.split(".").pop()}`
          : file.name;
        const ticket = await requestDocumentUploadAction({
          projectId,
          name,
          size: file.size,
        });
        if (!ticket.ticket) {
          toast.error(ticket.error ?? "Качването не започна.");
          continue;
        }
        if (
          !(await uploadWithTicket(
            ticket.ticket,
            file,
            file.type || "application/octet-stream",
          ))
        ) {
          toast.error(`${file.name} не беше качен.`);
          continue;
        }
        const saved = await confirmDocumentUploadAction({
          projectId,
          ticket: ticket.ticket,
          folder,
          name,
          clientVisible: share,
        });
        if (saved.error) {
          toast.error(saved.error);
          continue;
        }
        done++;
      }
      setProgress(null);
      if (done)
        toast.success(
          done === 1 ? "Файлът е качен" : `${done} файла са качени`,
        );
      router.refresh();
    });
  }

  return (
    <div className="grid gap-5">
      {canEdit ? (
        <div className="grid gap-3 border border-ink p-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="grid min-w-48 flex-1 gap-1.5 text-sm font-medium">
              Папка
              <FormSelect
                aria-label="Папка"
                value={folder || "__none"}
                onChange={(next) => setFolder(next === "__none" ? "" : next)}
                options={[
                  ...folders.map((item) => ({ value: item, label: item })),
                  { value: "__none", label: "Без папка" },
                ]}
              />
            </label>
            <input
              ref={fileInput}
              type="file"
              multiple
              accept={acceptAttribute}
              className="sr-only"
              onChange={(event) => {
                upload(event.target.files);
                event.target.value = "";
              }}
            />
            <input
              ref={cameraInput}
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              onChange={(event) => {
                upload(event.target.files);
                event.target.value = "";
              }}
            />
            <Button
              type="button"
              isDisabled={busy}
              onPress={() => fileInput.current?.click()}
              className="h-10 gap-2"
            >
              <Upload className="size-4" /> Качи файлове
            </Button>
            <Button
              type="button"
              variant="outline"
              isDisabled={busy}
              onPress={() => cameraInput.current?.click()}
              className="h-10 gap-2 sm:hidden"
            >
              <Camera className="size-4" /> Снимай
            </Button>
            {templates.length ? (
              <TemplateButton projectId={projectId} templates={templates} />
            ) : null}
          </div>
          {portal ? (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={share}
                onChange={(event) => setShare(event.target.checked)}
                className="size-4 accent-primary"
              />{" "}
              Сподели с клиента още при качването
            </label>
          ) : null}
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              const value = newFolder.trim();
              if (value) {
                setExtraFolders((items) => [...items, value]);
                setFolder(value);
                setNewFolder("");
              }
            }}
          >
            <Input
              value={newFolder}
              onChange={(event) => setNewFolder(event.target.value)}
              maxLength={80}
              placeholder="Нова папка"
              className="h-9 max-w-xs"
            />
            <Button type="submit" variant="outline" className="h-9 gap-1.5">
              <FolderPlus className="size-4" /> Добави
            </Button>
          </form>
          {progress ? (
            <p role="status" className="font-mono text-xs text-blue">
              {progress}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
        <span className="font-mono text-xs">
          {documents.length} {documents.length === 1 ? "файл" : "файла"} ·
          хранилище на кантората {formatBytes(used)} от {formatBytes(quota)}
        </span>
        {documents.length ? (
          <a
            href={`/api/projects/${projectId}/documents`}
            className="inline-flex items-center gap-1.5 text-blue hover:underline"
          >
            <Download className="size-4" /> Свали всичко (ZIP)
          </a>
        ) : null}
      </div>

      {[
        ...full.map((name) => ({
          name,
          items: documents.filter((item) => item.folder === name),
        })),
        ...(loose.length ? [{ name: "", items: loose }] : []),
      ].map((group) => (
        <section key={group.name || "loose"} className="grid">
          <h3 className="flex items-center gap-2 border-b border-ink pb-1.5 text-sm font-bold">
            <Folder className="size-4 text-blue" /> {group.name || "Без папка"}{" "}
            <span className="font-mono text-xs font-normal text-muted-foreground">
              {group.items.length || ""}
            </span>
          </h3>
          {group.items.map((item) => (
            <DocumentRow
              key={item.id}
              item={item}
              folders={folders}
              canEdit={canEdit}
              portal={portal}
            />
          ))}
        </section>
      ))}
      {empty.length ? (
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <Folder className="mt-0.5 size-4 shrink-0" />
          <span>
            {empty.length === 1 ? "Празна папка" : "Празни папки"}:{" "}
            {empty.join(", ")}
          </span>
        </p>
      ) : null}
    </div>
  );
}

function DocumentRow({
  item,
  folders,
  canEdit,
  portal,
}: {
  item: StoreDocument;
  folders: string[];
  canEdit: boolean;
  portal: boolean;
}) {
  const [mode, setMode] = useState<"view" | "history" | "move">("view");
  const [preview, setPreview] = useState(false);
  const kind = previewKind(item.name);
  return (
    <div className="border-b py-2.5">
      <div className="grid grid-cols-[1.5rem_1fr_auto] items-start gap-2">
        <FileText className="mt-0.5 size-4 text-muted-foreground" />
        <div className="min-w-0">
          {kind ? (
            <button
              type="button"
              onClick={() => setPreview(true)}
              className="text-left font-medium break-words hover:text-blue hover:underline"
            >
              {item.name}
            </button>
          ) : (
            <a
              href={`/api/documents/${item.id}?download`}
              className="font-medium break-words hover:text-blue hover:underline"
            >
              {item.name}
            </a>
          )}
          <p className="text-xs text-muted-foreground">
            {formatBytes(item.sizeBytes)} · {item.created}
            {item.uploadedBy ? ` · ${item.uploadedBy}` : ""}
            {item.version > 1 ? ` · версия ${item.version}` : ""}
            {item.fromClient ? (
              <span className="ml-1.5 border border-blue px-1 font-mono text-3xs text-blue uppercase">
                от клиента
              </span>
            ) : null}
            {item.clientVisible ? (
              <span className="ml-1.5 border border-ok px-1 font-mono text-3xs text-ok uppercase">
                вижда го клиентът
              </span>
            ) : null}
          </p>
        </div>
        <div className="flex items-center gap-0.5">
          <a
            href={`/api/documents/${item.id}?download`}
            aria-label="Свали"
            className="grid size-8 place-items-center hover:bg-muted"
          >
            <Download className="size-4" />
          </a>
          {item.versions.length ? (
            <Button
              type="button"
              variant="ghost"
              aria-label="Версии"
              onPress={() => setMode(mode === "history" ? "view" : "history")}
              className="size-8 p-0"
            >
              <History className="size-4" />
            </Button>
          ) : null}
          {canEdit && portal ? (
            <ActionForm
              action={setDocumentVisibilityAction}
              success={
                item.clientVisible ? "Скрит от клиента" : "Споделен с клиента"
              }
            >
              <input type="hidden" name="documentId" value={item.id} />
              <input
                type="hidden"
                name="visible"
                value={item.clientVisible ? "off" : "on"}
              />
              <IconSubmit
                label={
                  item.clientVisible ? "Скрий от клиента" : "Сподели с клиента"
                }
              >
                {item.clientVisible ? (
                  <EyeOff className="size-4" />
                ) : (
                  <Eye className="size-4" />
                )}
              </IconSubmit>
            </ActionForm>
          ) : null}
          {canEdit ? (
            <Button
              type="button"
              variant="ghost"
              aria-label="Премести или преименувай"
              onPress={() => setMode(mode === "move" ? "view" : "move")}
              className="size-8 p-0"
            >
              <Folder className="size-4" />
            </Button>
          ) : null}
          {canEdit ? (
            <ConfirmDialog
              trigger={
                <Button
                  type="button"
                  variant="ghost"
                  aria-label="Изтрий с всички версии"
                  className="size-8 p-0 text-late"
                >
                  <Trash2 className="size-4" />
                </Button>
              }
              title="Да изтрия ли файла?"
              description={`„${item.name}“ ще бъде изтрит${item.versions.length ? ` заедно с всички негови версии (${item.versions.length + 1})` : ""}. Това не може да се върне.`}
              confirmLabel="Изтрий"
              action={deleteDocumentAction}
              fields={{ documentId: item.id }}
              success="Файлът е изтрит"
            />
          ) : null}
        </div>
      </div>
      {kind ? (
        <Dialog
          isOpen={preview}
          onOpenChange={setPreview}
          className="sm:max-w-4xl"
        >
          <DialogHeader>
            <DialogTitle className="pr-8 break-words">{item.name}</DialogTitle>
          </DialogHeader>
          {preview ? (
            kind === "image" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={`/api/documents/${item.id}`}
                alt={item.name}
                className="mx-auto max-h-[70vh] max-w-full object-contain"
              />
            ) : (
              <iframe
                src={`/api/documents/${item.id}`}
                title={item.name}
                className="h-[70vh] w-full border"
              />
            )
          ) : null}
          <div className="flex justify-end">
            <a
              href={`/api/documents/${item.id}?download`}
              className="inline-flex h-9 items-center gap-2 border border-ink px-3 text-sm hover:bg-muted"
            >
              <Download className="size-4" /> Свали
            </a>
          </div>
        </Dialog>
      ) : null}
      {mode === "history" ? (
        <ul className="mt-2 ml-8 grid gap-1 border-l pl-3 text-sm">
          {item.versions.map((version) => (
            <li key={version.id}>
              <a
                href={`/api/documents/${version.id}`}
                target="_blank"
                rel="noreferrer"
                className="text-blue hover:underline"
              >
                Версия {version.version}
              </a>{" "}
              <span className="text-muted-foreground">
                · {formatBytes(version.sizeBytes)} · {version.created}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {mode === "move" ? (
        <ActionForm
          action={moveDocumentAction}
          success="Запазено"
          onSuccess={() => setMode("view")}
          className="mt-2 ml-8 flex flex-wrap items-end gap-2"
        >
          <input type="hidden" name="documentId" value={item.id} />
          <label className="grid gap-1 text-xs">
            Име
            <Input
              name="name"
              defaultValue={item.name}
              maxLength={200}
              className="h-9 w-64"
            />
          </label>
          <label className="grid gap-1 text-xs">
            Папка
            <div className="w-48">
              <FolderSelect folders={folders} defaultValue={item.folder} />
            </div>
          </label>
          <ActionSubmit className="h-9">Запази</ActionSubmit>
        </ActionForm>
      ) : null}
    </div>
  );
}

/** What the browser can show inside the modal; everything else is downloaded. */
function previewKind(name: string): "image" | "frame" | null {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (["jpg", "jpeg", "png", "webp"].includes(ext)) return "image";
  if (["pdf", "txt"].includes(ext)) return "frame";
  return null;
}

function IconSubmit({
  label,
  danger = false,
  children,
}: {
  label: string;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="submit"
      aria-label={label}
      title={label}
      className={cn(
        "grid size-8 place-items-center hover:bg-muted",
        danger && "text-late",
      )}
    >
      {children}
    </button>
  );
}

/** A folder picker for a form; "Без папка" posts an empty value. */
function FolderSelect({
  folders,
  defaultValue,
}: {
  folders: string[];
  defaultValue: string;
}) {
  const [value, setValue] = useState(defaultValue || "__none");
  return (
    <>
      <input
        type="hidden"
        name="folder"
        value={value === "__none" ? "" : value}
      />
      <FormSelect
        aria-label="Папка"
        value={value}
        onChange={setValue}
        className="h-9"
        options={[
          ...folders.map((name) => ({ value: name, label: name })),
          { value: "__none", label: "Без папка" },
        ]}
      />
    </>
  );
}
