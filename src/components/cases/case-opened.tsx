"use client";

import { useEffect } from "react";

/** Tells the server that the case is really on screen, for "Кой е отварял делото". */
export function CaseOpened(props: { projectId: string } | { portal: string }) {
  const body = JSON.stringify(props);
  useEffect(() => {
    void fetch("/api/cases/opened", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => undefined);
  }, [body]);
  return null;
}
