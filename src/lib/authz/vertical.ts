import "server-only";

import { getOptionalTenantContext } from "@/lib/authz/tenant-context";

/**
 * The firm type for server code that has no tenant context of its own, such as `loading.tsx`:
 * a law firm's loading screens must look like its pages, not like a construction firm's.
 * The context is cached per request, so this costs nothing after the layout has read it.
 *
 * How the two systems are kept apart (law firm = `organizations.vertical = 'legal'`):
 * - Modules: `requireTenantContext()` turns off offers, tasks and catalog for a law firm, whatever
 *   is stored, so every page, action and menu that checks `context.features` hides them.
 * - Words: `termsFor(vertical)` (src/lib/terms.ts) on the server, `useTerms()` / `useVertical()`
 *   (terms-provider.tsx) in the browser.
 * - Screens a law firm has instead: legal-dashboard, legal-guide, case-fees, the case tabs.
 * - A general firm never reaches a legal branch: every `legal` check defaults to the old behaviour.
 */
export async function isLawFirm() {
  const context = await getOptionalTenantContext();
  return context?.features.vertical === "legal";
}
