"use client";

import Link from "next/link";

/** The section links and "Вход" on phones and tablets, where the top bar has no room for them. */
export function MobileMenu({
  links,
}: {
  links: { href: string; label: string }[];
}) {
  return (
    <div className="menu">
      <button type="button" popoverTarget="site-menu">
        Меню
      </button>
      {/* A native popover: Escape and a tap outside close it, and the focus returns to the button. */}
      <nav
        id="site-menu"
        popover="auto"
        aria-label="Меню"
        onClick={(event) => {
          if ((event.target as HTMLElement).closest("a"))
            event.currentTarget.hidePopover();
        }}
      >
        {links.map((link) => (
          <a key={link.href} href={link.href}>
            {link.label}
          </a>
        ))}
        <Link href="/sign-in" className="mf-when-out">
          Вход
        </Link>
      </nav>
    </div>
  );
}
