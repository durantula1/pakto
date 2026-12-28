import Link from "next/link";

/** Under a list that starts with the active records only: how many more there are, one tap away. */
export function AllStatusesHint({
  count,
  href,
  children,
}: {
  count: number;
  href: string;
  /** "приключени", "одобрени и отказани" */
  children: string;
}) {
  if (count <= 0) return null;
  return (
    <Link
      href={href}
      scroll={false}
      className="inline-flex min-h-11 items-center self-start text-sm font-medium text-blue underline-offset-4 hover:underline"
    >
      Покажи и {children} ({count})
    </Link>
  );
}
