"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { TriangleAlert } from "lucide-react";

import { checkConflictsAction } from "@/modules/cases/conflict-actions";
import type { Conflict } from "@/modules/cases/conflicts";

const roles: Record<Conflict["role"], string> = {
  client: "твой клиент",
  opponent: "насрещна страна",
  third_party: "трето лице",
  other: "страна",
};

/**
 * "Провери за конфликт": watches the name and ЕИК inputs of the form around it and says when the future
 * client is a party in another case, or the party is a client. It warns and never stops the save.
 */
export function ConflictNotice({
  as,
  nameField,
  eikField,
  client,
  projectId,
  className,
}: {
  as: "client" | "party";
  /** Names of the form's inputs. */
  nameField?: string;
  eikField?: string;
  /** An existing client picked from the list, instead of typed fields. */
  client?: { id: string; name: string } | null;
  projectId?: string;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const clientId = client?.id;
  const clientName = client?.name;

  useEffect(() => {
    const form = ref.current?.closest("form");
    let timer: ReturnType<typeof setTimeout> | undefined;
    let last = "";
    let request = 0;
    const value = (name?: string) => {
      const input = name ? form?.elements.namedItem(name) : null;
      return input instanceof HTMLInputElement ? input.value.trim() : "";
    };
    function check() {
      const name = clientName ?? value(nameField);
      const eik = value(eikField);
      const key = `${name}|${eik}`;
      if (key === last) return;
      last = key;
      const current = ++request;
      if (name.length < 3 && eik.length < 9) {
        setConflicts([]);
        return;
      }
      checkConflictsAction({ as, name, eik, clientId, projectId }).then(
        (found) => {
          if (current === request) setConflicts(found);
        },
        // The check is a help, not a gate: when it fails the form works as before.
        () => {},
      );
    }
    function schedule() {
      clearTimeout(timer);
      timer = setTimeout(check, 500);
    }
    schedule();
    form?.addEventListener("input", schedule);
    return () => {
      clearTimeout(timer);
      request++;
      form?.removeEventListener("input", schedule);
    };
  }, [as, nameField, eikField, clientId, clientName, projectId]);

  return (
    <div ref={ref} role="status" className={className}>
      {conflicts.length ? (
        <div className="grid gap-2 border border-warn bg-warn-tint p-3 text-sm">
          <p className="flex items-center gap-2 font-semibold text-warn">
            <TriangleAlert className="size-4 shrink-0" />
            Провери за конфликт на интереси
          </p>
          <ul className="grid gap-1">
            {conflicts.map((conflict) => (
              <li key={conflict.key}>
                <b>{conflict.name}</b> вече е {roles[conflict.role]}
                {conflict.sameEik ? " (същият ЕИК)" : ""}
                {conflict.project ? (
                  <>
                    {" "}
                    по дело{" "}
                    <Link
                      href={`/app/projects/${conflict.project.id}`}
                      target="_blank"
                      className="font-medium text-blue underline underline-offset-4"
                    >
                      {conflict.project.name}
                    </Link>
                  </>
                ) : conflict.hidden ? (
                  " по дело, до което нямаш достъп"
                ) : null}
                .
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">
            Може да е съвпадение на имена. Записът не е спрян.
          </p>
        </div>
      ) : null}
    </div>
  );
}
