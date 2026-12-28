"use client";

import { Plus } from "lucide-react";

import { Button } from "@/components/ui/button";

/** Opens the board's "Нова задача" panel through the address (`?new=1`), the same way "Ново" does. */
export function NewTaskButton() {
  return (
    <Button
      type="button"
      className="min-h-10 gap-2 px-4 font-semibold"
      onPress={() => {
        const url = new URL(window.location.href);
        url.searchParams.set("new", "1");
        window.history.replaceState(null, "", url);
      }}
    >
      <Plus className="size-4" /> Нова задача
    </Button>
  );
}
