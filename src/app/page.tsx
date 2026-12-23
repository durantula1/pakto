import type { Metadata } from "next";

import "./site.css";
import "./home.css";
import "./story.css";

import { faqQuestions } from "@/components/marketing/faq";
import { Landing } from "@/components/marketing/landing";
import { productDefinition, siteUrl } from "@/lib/seo/site";

/** Блокчето „Коледа“ се сверява с датата най-много на час. */
export const revalidate = 3600;

export const metadata: Metadata = {
  alternates: { canonical: "/" },
  // Потвърждение на pakto.net пред OpenAI (бизнес профил); изтича 2026-12-19, може да се махне след потвърждението.
  other: {
    "business-profile-verification":
      "HG7kg2FJxgg0pCtz9a1V2_SARueQq-s7q5LUeR_VBZ8",
  },
};

/** Organization, product and the visible FAQ, word for word, for search and AI answer engines. */
const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${siteUrl}/#organization`,
      name: "Pakto",
      url: `${siteUrl}/`,
      logo: `${siteUrl}/pakto-mark.svg`,
      address: {
        "@type": "PostalAddress",
        addressLocality: "София",
        addressCountry: "BG",
      },
    },
    {
      "@type": "SoftwareApplication",
      name: "Pakto",
      url: `${siteUrl}/`,
      description: productDefinition,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      inLanguage: "bg",
      publisher: { "@id": `${siteUrl}/#organization` },
    },
    {
      "@type": "FAQPage",
      mainEntity: faqQuestions.map(({ q, a }) => ({
        "@type": "Question",
        name: q,
        acceptedAnswer: { "@type": "Answer", text: a },
      })),
    },
  ],
};

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        // Static, trusted content; `<` is escaped so the JSON cannot close the script tag.
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData).replace(/</g, "\\u003c"),
        }}
      />
      <Landing />
    </>
  );
}
