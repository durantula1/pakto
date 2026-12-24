import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDatabase } from "@/db";
import { organizationMembers, organizations } from "@/db/schema";
import { Wordmark } from "@/components/brand/wordmark";
import { SignupConversionSlot } from "@/components/analytics/signup-conversion-slot";
import { OnboardingForm } from "@/components/onboarding/onboarding-form";
import {
  OnboardingAside,
  OnboardingIntro,
} from "@/components/onboarding/signup-profile";
import {
  DeleteAccountDialog,
  DeletionPendingBanner,
} from "@/components/settings/account-dialogs";
import { getOptionalTenantContext } from "@/lib/authz/tenant-context";
import { ACCOUNT_DELETION_GRACE_DAYS, accountDeletionDate } from "@/lib/legal";
import { placeholderName } from "@/lib/auth/placeholder-name";
import { getSessionUser, userHasPassword } from "@/lib/auth/server";
import { getAccountSummary } from "@/modules/account/queries";
import type { Metadata } from "next";
import { dateOnly } from "@/lib/dates";

export const metadata: Metadata = { title: "Настрой фирмата" };

export default async function OnboardingPage() {
  const user = await getSessionUser();
  if (!user) redirect("/sign-in");
  if (await getOptionalTenantContext()) redirect("/app");
  const account = await getAccountSummary(user.id);
  // A session that outlived its purged profile: sign it out instead of offering to set up a firm.
  if (!account) redirect("/auth/signed-out");
  const pendingDeletion = account.deletionRequestedAt ?? null;
  const [suspended] = await getDatabase()
    .select({ name: organizations.name })
    .from(organizationMembers)
    .innerJoin(
      organizations,
      eq(organizations.id, organizationMembers.organizationId),
    )
    .where(
      and(
        eq(organizationMembers.userId, user.id),
        eq(organizationMembers.status, "disabled"),
      ),
    )
    .limit(1);
  // Signed up without a name: ask for it instead of offering the start of the email.
  const name = user.name === placeholderName(user.email) ? "" : user.name;
  return (
    <main className="min-h-screen px-5 py-6">
      <SignupConversionSlot />
      <div className="mx-auto max-w-5xl">
        <Wordmark />
        <div className="mt-12 grid overflow-hidden border border-ink bg-card lg:grid-cols-2">
          <section className="p-7 sm:p-10">
            <p className="text-sm font-semibold text-blue">Последна стъпка</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight">
              Настрой фирмата
            </h1>
            <OnboardingIntro />
            {suspended ? (
              <p
                role="status"
                className="mt-6 border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm"
              >
                Достъпът ти до „{suspended.name}“ е спрян. Свържи се със
                собственика на фирмата или настрой своя собствена фирма.
              </p>
            ) : null}
            <OnboardingForm defaultName={name} />
            {pendingDeletion ? (
              <div className="mt-8">
                <DeletionPendingBanner
                  deleteOn={dateOnly.format(
                    accountDeletionDate(pendingDeletion),
                  )}
                />
              </div>
            ) : (
              <div className="mt-10 flex flex-col gap-3 border-t pt-6">
                <p className="text-sm text-muted-foreground">
                  Не искаш да продължиш с Pakto? Можеш да изтриеш профила си.
                </p>
                <DeleteAccountDialog
                  plan={{ kind: "account" }}
                  graceDays={ACCOUNT_DELETION_GRACE_DAYS}
                  hasPassword={await userHasPassword(user.id)}
                />
              </div>
            )}
          </section>
          <OnboardingAside />
        </div>
      </div>
    </main>
  );
}
