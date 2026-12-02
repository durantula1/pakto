"use client";

import Link from "next/link";

/** Sign-up from a law-firm page: remembers the choice so the company form starts on "Адвокатска кантора". */
export function LegalSignupLink({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href="/sign-up"
      prefetch={false}
      className={className}
      onClick={() => {
        try {
          localStorage.setItem("pakto:profile", "legal");
        } catch {
          /* private mode: the owner picks the type by hand */
        }
      }}
    >
      {children}
    </Link>
  );
}
