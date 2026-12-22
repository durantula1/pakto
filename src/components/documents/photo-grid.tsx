"use client";

import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";

export type WorkPhoto = {
  id: string;
  caption: string;
  /** Already formatted. */
  day: string;
};

const FIRST = 6;

/** Newest photos first, a few at a time; each opens full size in a new tab. */
export function PhotoGrid({
  photos,
  action,
}: {
  photos: WorkPhoto[];
  /** Staff only: what sits on the photo's corner. */
  action?: (photo: WorkPhoto) => ReactNode;
}) {
  const [all, setAll] = useState(false);
  if (!photos.length) return null;
  const shown = all ? photos : photos.slice(0, FIRST);
  return (
    <div className="grid gap-3">
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {shown.map((photo) => (
          <li key={photo.id} className="relative border bg-card">
            <a
              href={`/api/documents/${photo.id}`}
              target="_blank"
              rel="noreferrer"
              className="block"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- private file behind the session; next/image cannot fetch it */}
              <img
                src={`/api/documents/${photo.id}`}
                alt={photo.caption}
                loading="lazy"
                className="aspect-[4/3] w-full bg-muted object-cover"
              />
              <span className="block truncate px-2.5 pt-2 text-xs font-medium">
                {photo.caption}
              </span>
              <span className="block px-2.5 pb-2 text-xs text-muted-foreground">
                {photo.day}
              </span>
            </a>
            {action?.(photo)}
          </li>
        ))}
      </ul>
      {photos.length > shown.length ? (
        <Button
          type="button"
          variant="outline"
          className="h-10 justify-self-start"
          onPress={() => setAll(true)}
        >
          Покажи всички {photos.length} снимки
        </Button>
      ) : null}
    </div>
  );
}
