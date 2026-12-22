import type { Metadata } from "next";
import Link from "next/link";

import { NotFoundArt } from "@/components/brand/line-drawings";

export const metadata: Metadata = { title: "Страницата не е намерена" };

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <NotFoundArt className="mx-auto mb-4 max-w-[20rem]" />
      <h1 className="text-4xl font-bold leading-none tracking-[-0.045em] text-balance">
        Страницата не е намерена
      </h1>
      <p className="text-muted-foreground">
        Адресът може да е грешен или линкът вече да не е активен. Ако сте
        клиент, отворете линка от последния имейл от фирмата.
      </p>
      <Link
        href="/"
        className="bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-ink"
      >
        Към началото
      </Link>
    </main>
  );
}
