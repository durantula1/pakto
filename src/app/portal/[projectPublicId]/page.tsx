import { notFound } from "next/navigation";
import { ChevronDown, History, Lock, MapPin } from "lucide-react";
import { AcceptancePanel } from "@/components/portal/acceptance-panel";
import { ChoicePanel } from "@/components/portal/choice-panel";
import { listProjectChoices } from "@/modules/client-choices/queries";
import {
  PortalSteps,
  stepAmount,
  type PortalStep,
} from "@/components/portal/action-card";
import { cents } from "@/modules/projects/state";
import { EmptyResult } from "@/components/workspace/page/empty-result";
import { documentName, formatShortDay } from "@/modules/change-orders/labels";
import { AgreementTree } from "@/components/portal/agreement-tree";
import { ProjectGlance } from "@/components/portal/project-glance";
import {
  MoneyTile,
  NextInstallment,
  WorkTile,
  currentStage,
  nextInstallment,
  today,
} from "@/components/portal/project-tiles";
import { getPortalProject } from "@/modules/change-portal/queries";
import {
  PortalPayments,
  PortalSchedule,
  PortalSummary,
} from "@/components/projects/project-overview";
import { PortalEmailVerification } from "@/components/portal/email-verification";
import { ClientProjectsBar } from "@/components/portal/client-projects-bar";
import { DocumentTimeline } from "@/components/portal/document-timeline";
import { CompanyContact } from "@/components/portal/company-contact";
import { MotionDetails } from "@/components/ui/motion-details";
import { clientNavigation } from "@/modules/change-portal/session";
import { maskEmail } from "@/lib/email/send";
import { scopeView } from "@/modules/projects/scope";
import { dateOnly } from "@/lib/dates";
import { PhotoGrid } from "@/components/documents/photo-grid";
import { CaseOpened } from "@/components/cases/case-opened";
import { CasePanel } from "@/components/portal/case-panel";
import { FeeConfirmation } from "@/components/portal/fee-confirmation";
import { listProjectEvents } from "@/modules/calendar/queries";
import { getCaseFile } from "@/modules/cases/queries";
import {
  listProjectDocuments,
  listWorkPhotos,
} from "@/modules/documents/queries";
import { listDocumentRequests } from "@/modules/document-requests/queries";

const dateFormat = dateOnly;

/** "9 окт." already ends the sentence; "15 май" needs its full stop. */
const sentenceEnd = (text: string) => (text.endsWith(".") ? text : `${text}.`);

export default async function PortalProjectPage({
  params,
  searchParams,
}: PageProps<"/portal/[projectPublicId]">) {
  const [{ projectPublicId }, query] = await Promise.all([
    params,
    searchParams,
  ]);
  const data = await getPortalProject(projectPublicId);
  if (!data || !data.state) notFound();
  const path = `/portal/${projectPublicId}`;
  const state = data.state;
  // A law firm's client sees "Вашето дело": shared hearings, proceedings and documents.
  const legal = data.session.organizationVertical === "legal";
  // A law firm's client sees fees to confirm, never the offer builder's documents.
  const offersOn =
    data.session.offersEnabled && data.session.organizationVertical !== "legal";
  const [
    navigation,
    choices,
    caseEvents,
    caseFile,
    caseDocuments,
    requests,
    photos,
  ] = await Promise.all([
    clientNavigation(data.session),
    // Questions are answered only through the full portal; a view-only one shows none.
    data.session.portalMode === "full"
      ? listProjectChoices(data.session.organizationId, data.session.projectId)
      : Promise.resolve([]),
    legal && data.session.calendarEnabled
      ? listProjectEvents(data.session.organizationId, data.session.projectId)
      : Promise.resolve([]),
    legal
      ? getCaseFile(data.session.organizationId, data.session.projectId)
      : Promise.resolve(null),
    legal
      ? listProjectDocuments(
          data.session.organizationId,
          data.session.projectId,
          { clientOnly: true, contactId: data.session.contactId },
        )
      : Promise.resolve([]),
    legal
      ? listDocumentRequests(
          data.session.organizationId,
          data.session.projectId,
          { forClient: true },
        )
      : Promise.resolve([]),
    legal
      ? Promise.resolve([])
      : listWorkPhotos(data.session.organizationId, data.session.projectId, {
          clientOnly: true,
        }),
  ]);
  const openChoices = choices.filter((choice) => !choice.answer);
  const isApprover = data.session.contactRole === "approver";
  const verified = !!data.session.contactEmailVerifiedAt;
  const active = data.project.status === "active";
  const verification = {
    projectPublicId,
    maskedEmail: data.session.contactEmail
      ? maskEmail(data.session.contactEmail)
      : null,
    hasEmail: !!data.session.contactEmail,
    verified,
  };
  const { pending } = data;
  // What "Какво сте договорили" already lists is not repeated below it: only the rest (declined,
  // expired, waiting, older) stays in the history, and with no agreement yet that is everything.
  const agreed = new Set(
    state.offers
      .filter((offer) => offer.inForce)
      .flatMap((offer) => [
        offer.id,
        ...offer.changes.map((change) => change.id),
        ...offer.absorbedChanges.map((change) => change.id),
      ]),
  );
  const documents = data.documents.filter(
    (document) => !agreed.has(document.id),
  );
  const multipleOffers = state.offers.length > 1;
  // Stages the company asked to accept, and those the client answered with remarks (shown until asked again).
  const stageHandovers = state.milestones.filter(
    (item) => item.acceptance && item.acceptance.kind !== "accepted",
  );
  const awaitingAcceptance = state.offers.filter(
    (offer) => offer.status === "awaiting_acceptance",
  );
  const nameOf = new Map(
    state.offers.map((offer) => [
      offer.id,
      documentName("offer", offer.sequenceNumber),
    ]),
  );

  const steps: PortalStep[] = active
    ? [
        ...pending
          .toSorted(
            (left, right) =>
              (left.responseDueAt?.getTime() ?? Infinity) -
              (right.responseDueAt?.getTime() ?? Infinity),
          )
          .map((item) => {
            const offer = item.documentKind === "offer";
            const revised = item.revisionNumber > 1;
            const parent =
              !offer && multipleOffers && item.baselineOfferId
                ? nameOf.get(item.baselineOfferId)
                : null;
            return {
              key: item.id,
              kind: offer
                ? revised
                  ? "Обновена оферта"
                  : "Нова оферта"
                : revised
                  ? "Обновена промяна"
                  : "Промяна по офертата",
              tone: "decide" as const,
              title: item.title,
              detail: (
                <>
                  {documentName(item.documentKind, item.sequenceNumber)}
                  {parent ? ` към ${parent}` : ""}
                  {revised ? `, версия ${item.revisionNumber}` : ""} ·{" "}
                  {stepAmount(
                    item.documentKind,
                    cents(item.total),
                    item.currency,
                  )}
                </>
              ),
              due: item.responseDueAt,
              href: `${path}/changes/${item.id}`,
              action: "Прегледайте и решете",
            };
          }),
        ...awaitingAcceptance.map((offer) => ({
          key: `accept-${offer.id}`,
          kind: "Приемане на работа",
          tone: "accept" as const,
          title: offer.title,
          detail: "Работата е готова. Прегледайте я и я приемете.",
          href: `${path}/changes/${offer.id}#acceptance`,
          action: "Прегледайте и приемете",
        })),
        ...stageHandovers
          .filter((item) => item.acceptance?.kind === "requested")
          .map((item) => ({
            key: `accept-stage-${item.id}`,
            kind: "Приемане на етап",
            tone: "accept" as const,
            title: item.title,
            detail: "Етапът е завършен. Прегледайте го и го приемете.",
            href: `#acceptance-${item.id}`,
            action: "Прегледайте и приемете",
          })),
        ...openChoices.map((choice) => ({
          key: `choice-${choice.id}`,
          kind: "Въпрос от фирмата",
          tone: "decide" as const,
          title: choice.question,
          detail: choice.options.map((option) => option.label).join(" · "),
          due: choice.dueOn ? new Date(`${choice.dueOn}T12:00:00Z`) : null,
          href: `#choice-${choice.id}`,
          action: "Изберете",
        })),
      ]
    : [];
  const all = scopeView(state, "all");
  const stage = all.hasAgreement ? currentStage(all) : undefined;
  const canAct = data.project.status !== "archived" && isApprover;
  const dueInstallment = canAct ? nextInstallment(all) : undefined;
  const paymentDue =
    !legal && Boolean(dueInstallment && dueInstallment.dueOn <= today());
  // A law firm's client has fees to confirm below: "nothing to do" would be wrong.
  const feesToConfirm =
    legal && canAct
      ? state.unassigned.installments.filter(
          (item) => item.confirmationRequestedAt && !item.clientConfirmedAt,
        ).length
      : 0;
  const disputed =
    query.payment === "disputed" &&
    state.receipts.some((item) => item.disputed);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      {legal ? <CaseOpened portal={projectPublicId} /> : null}
      <div className="flex flex-col gap-4">
        {data.project.siteAddress ? (
          <p className="inline-flex max-w-full min-w-0 items-center gap-1.5 self-start bg-card px-3 py-2 text-sm text-muted-foreground">
            <MapPin className="size-4 shrink-0 text-blue" />
            <span className="truncate">{data.project.siteAddress}</span>
          </p>
        ) : null}
        <h1 className="max-w-[18ch] text-[2rem] leading-[1.08] font-semibold tracking-tight text-balance sm:text-5xl sm:leading-[1.05]">
          {data.project.name}
        </h1>
        {data.project.status !== "archived" ? (
          <CompanyContact
            phone={data.project.organizationPhone}
            organizationName={data.project.organizationName}
          />
        ) : null}
        {navigation && !navigation.unlocked ? (
          <ClientProjectsBar
            projectPublicId={projectPublicId}
            organizationName={data.project.organizationName}
            navigation={navigation}
          />
        ) : null}
      </div>

      {!active ? (
        <p
          role="status"
          className="flex items-center gap-3 rounded-3xl bg-muted px-5 py-4 text-sm text-muted-foreground"
        >
          <Lock className="size-4 shrink-0 text-muted-foreground" />
          <span>
            {legal
              ? caseFile?.outsideCourt
                ? "Казусът е приключен"
                : "Делото е приключено"
              : "Проектът е приключен"}
            {data.project.completedAt
              ? ` на ${dateFormat.format(data.project.completedAt)}`
              : "."}{" "}
            Всичко остава тук за справка.
          </span>
        </p>
      ) : null}

      {/* With an email on file the first decision code confirms it; a separate step only when there is none. */}
      {isApprover && !verified && active && !data.session.contactEmail ? (
        <PortalEmailVerification {...verification} />
      ) : null}

      {/* 1. Does anything wait for me? */}
      <PortalSteps
        steps={steps}
        calmTitle={
          paymentDue
            ? "Следва плащане"
            : feesToConfirm
              ? "Хонорарът чака Вашето потвърждение"
              : undefined
        }
        calm={
          active ? (
            <span>
              {/* One line: the stage under way says enough; the email line only when nothing else is said. */}
              {paymentDue
                ? "Дължимата вноска е отворена по-долу. Платили сте я? Натиснете „Платих“."
                : feesToConfirm
                  ? "Прегледайте го по-долу и го потвърдете с едно натискане."
                  : stage
                    ? `${stage.status === "in_progress" ? "Сега се работи по" : "Следва"} „${stage.title}“ до ${sentenceEnd(formatShortDay(stage.dueOn))}`
                    : legal
                      ? caseFile?.outsideCourt
                        ? "Когато има нова среща, документ или хонорар, ще получите имейл."
                        : "Когато има ново заседание, документ или хонорар, ще получите имейл."
                      : "Когато фирмата изпрати нова оферта или промяна, ще получите имейл."}
            </span>
          ) : null
        }
      />

      {stageHandovers.length ? (
        <div className="flex flex-col gap-3">
          {stageHandovers.map((item) => (
            <AcceptancePanel
              key={item.id}
              projectPublicId={projectPublicId}
              stage={{ id: item.id, title: item.title }}
              code="Етап"
              acceptance={item.acceptance!}
              organizationName={data.project.organizationName}
              signerName={data.session.contactName}
              canAnswer={active && isApprover && verified}
            />
          ))}
        </div>
      ) : null}

      {choices.length && active ? (
        <div className="flex flex-col gap-3">
          {/* Open questions first; the last few answers stay as one-line receipts. */}
          {[
            ...openChoices,
            ...choices.filter((choice) => choice.answer).slice(0, 3),
          ].map((choice) => (
            <ChoicePanel
              key={choice.id}
              projectPublicId={projectPublicId}
              choice={choice}
              organizationName={data.project.organizationName}
              canAnswer={isApprover}
            />
          ))}
        </div>
      ) : null}

      {/* 2. How are the work and the money going? */}
      {all.hasAgreement && !legal ? (
        <div id="payments" className="scroll-mt-20">
          <ProjectGlance
            initial={query.payment || paymentDue ? "money" : null}
            work={<WorkTile view={all} />}
            money={<MoneyTile view={all} claims={data.claims} />}
            workPanel={<PortalSchedule view={all} foldDone />}
            moneyPanel={
              <>
                {/* The query param outlives the dispute; once the firm resolves it the receipt shows the answer instead. */}
                {disputed ? (
                  <p
                    role="status"
                    className="rounded-xl bg-primary/10 p-4 text-sm font-medium"
                  >
                    Изпратихме оспорването на фирмата. Отговорът ще се появи при
                    плащането.
                  </p>
                ) : null}
                <NextInstallment
                  view={all}
                  claims={data.claims}
                  portalPublicId={projectPublicId}
                  canAct={canAct}
                />
                <PortalSummary state={state} view={all} />
                <PortalPayments
                  view={all}
                  portalPublicId={projectPublicId}
                  claims={data.claims}
                  canAct={canAct}
                  showBalance={false}
                  claimedElsewhere={
                    canAct ? nextInstallment(all)?.id : undefined
                  }
                />
              </>
            }
          />
        </div>
      ) : legal ? null : (
        <p className="rounded-3xl bg-card p-5 text-sm leading-6 text-muted-foreground">
          Плащанията и графикът ще се появят тук, след като одобрите оферта.
        </p>
      )}

      {photos.length ? (
        <section id="photos" className="grid scroll-mt-20 gap-3">
          <h2 className="text-lg font-semibold">Снимки от работата</h2>
          <PhotoGrid photos={photos} />
        </section>
      ) : null}

      {legal ? (
        <FeeConfirmation
          projectPublicId={projectPublicId}
          fees={state.unassigned.installments
            .filter((item) => item.confirmationRequestedAt)
            .map((item) => ({
              id: item.id,
              title: item.title,
              amountMinor: Number(item.remainingMinor + item.receivedMinor),
              receivedMinor: Number(item.receivedMinor),
              dueOn: item.hasDueDate ? item.dueOn : null,
              paid: item.remainingMinor <= 0n,
              confirmed: Boolean(item.clientConfirmedAt),
            }))}
        />
      ) : null}

      {legal ? (
        <CasePanel
          projectPublicId={projectPublicId}
          events={caseEvents}
          caseFile={caseFile}
          documents={caseDocuments}
          requests={requests}
          canUpload={
            data.session.portalMode === "full" &&
            data.project.status !== "archived" &&
            active
          }
          legal
        />
      ) : null}

      {/* 3. What did we agree? */}
      {offersOn ? (
        <AgreementTree state={state} portalPublicId={projectPublicId} />
      ) : null}

      {offersOn ? (
        <section
          id="offers"
          aria-label="Оферти и промени"
          className="scroll-mt-20"
        >
          {documents.length ? (
            <MotionDetails
              defaultOpen={!all.hasAgreement}
              // Open, the row and its list sit in one framed well, so it is clear what the row unfolded.
              className="group transition-[background-color,padding,box-shadow] duration-300 data-[state=open]:bg-foreground/[0.04] data-[state=open]:p-1.5 data-[state=open]:shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--foreground)_12%,transparent)] [&>summary::-webkit-details-marker]:hidden"
            >
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 bg-card py-2 pr-2 pl-3 text-sm font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
                <span className="inline-flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className="grid size-9 place-items-center bg-muted text-muted-foreground"
                  >
                    <History className="size-4" />
                  </span>
                  {agreed.size
                    ? "Други оферти и промени"
                    : "Всички оферти и промени"}
                  <span className="bg-muted px-2 py-0.5 text-xs tabular-nums">
                    {documents.length}
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className="grid size-10 place-items-center bg-muted"
                >
                  <ChevronDown className="size-4 transition-transform duration-300 group-data-[state=open]:rotate-180" />
                </span>
              </summary>
              <div className="mt-1.5">
                <DocumentTimeline
                  documents={documents}
                  projectPublicId={projectPublicId}
                  offerNames={nameOf}
                />
              </div>
            </MotionDetails>
          ) : !pending.length && !agreed.size ? (
            <EmptyResult
              className="rounded-3xl bg-card"
              title={
                legal ? "Още няма предложения за хонорар." : "Още няма оферти."
              }
            />
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
