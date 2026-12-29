import Link from "next/link";

import { AuthHint } from "@/components/marketing/auth-hint";
import { FaqItem } from "@/components/marketing/faq-item";
import { SiteFooter, SiteNav } from "@/components/marketing/site-chrome";
import { LegalSignupLink } from "@/components/marketing/legal-signup-link";
import { siteUrl } from "@/lib/seo/site";

/** The links of the law-firm pages other than /advokati itself. */
export const lawSubpageLinks = [
  { href: "/advokati", label: "За адвокати" },
  { href: "/advokati/funkcii", label: "Всички функции" },
  { href: "/advokati/kalkulator-srok", label: "Срок" },
  { href: "/advokati/kalkulator-lihva", label: "Лихва" },
  { href: "/faq", label: "Въпроси" },
];

/** A free calculator for lawyers: the tool first, then how it counts and short answers for people and search. */
export function ToolPage({
  path,
  title,
  text,
  name,
  printTitle = name,
  children,
  questions,
  other,
}: {
  path: string;
  title: string;
  text: string;
  /** The tool's name for search engines. */
  name: string;
  printTitle?: string;
  children: React.ReactNode;
  questions: { q: string; a: string }[];
  other: { href: string; label: string };
}) {
  const structuredData = [
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name,
      url: `${siteUrl}${path}`,
      inLanguage: "bg",
      applicationCategory: "BusinessApplication",
      operatingSystem: "Any",
      offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      url: `${siteUrl}${path}`,
      inLanguage: "bg",
      mainEntity: questions.map(({ q, a }) => ({
        "@type": "Question",
        name: q,
        acceptedAnswer: { "@type": "Answer", text: a },
      })),
    },
  ];
  return (
    <>
      <AuthHint />
      <script
        type="application/ld+json"
        // Static, trusted content; `<` is escaped so the JSON cannot close the script tag.
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData).replace(/</g, "\\u003c"),
        }}
      />
      <main className="ys">
        <div className="print:hidden">
          <SiteNav
            links={lawSubpageLinks}
            signup={
              <LegalSignupLink className="mf-when-out btn ink sm">
                Започнете безплатно
              </LegalSignupLink>
            }
          />
        </div>
        <div className="g12 doc print:!block print:!py-4">
          <div className="rail print:!static">
            <h1 className="text-balance print:hidden">{title}</h1>
            <p className="hidden text-2xl font-bold print:block">{printTitle}</p>
            <p className="print:hidden">{text}</p>
            <p className="print:hidden">
              <Link
                href={other.href}
                className="font-semibold text-ink underline underline-offset-4 hover:text-blue"
              >
                {other.label}
              </Link>
            </p>
          </div>
          <div className="body flex flex-col gap-14 print:!mt-6">
            {children}
            <section
              aria-labelledby="tool-questions"
              className="print:hidden"
            >
              <h2
                id="tool-questions"
                className="mb-4 text-3xl font-bold tracking-[-0.04em]"
              >
                Как се смята
              </h2>
              <div className="border-t border-ink">
                {questions.map(({ q, a }) => (
                  <FaqItem key={q} q={q} a={a} size="md" />
                ))}
              </div>
            </section>
          </div>
        </div>
        <div className="print:hidden">
          <SiteFooter legal />
        </div>
      </main>
    </>
  );
}
