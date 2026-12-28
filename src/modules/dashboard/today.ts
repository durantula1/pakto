import "server-only";

import {
  and,
  asc,
  desc,
  eq,
  exists,
  isNull,
  notExists,
  type SQL,
} from "drizzle-orm";

import { getDatabase } from "@/db";
import {
  changeOrderRevisions,
  changeOrders,
  clientChoiceAnswers,
  clientChoices,
  clients,
  documentMessages,
  paymentClaims,
  projectMembers,
  projects,
} from "@/db/schema";
import { seesAllProjects } from "@/lib/authz/project-access";
import type { TenantContext } from "@/lib/authz/tenant-context";

/** What the home screen reads besides the lists other pages already have. */
const LIMIT = 50;

/** Projects of this company the caller can open; every query below goes through it. */
function visibleProjects(context: TenantContext): SQL | undefined {
  const db = getDatabase();
  return and(
    eq(projects.organizationId, context.organizationId),
    isNull(projects.archivedAt),
    seesAllProjects(context)
      ? undefined
      : exists(
          db
            .select({ id: projectMembers.projectId })
            .from(projectMembers)
            .where(
              and(
                eq(projectMembers.projectId, projects.id),
                eq(projectMembers.userId, context.userId),
              ),
            ),
        ),
  );
}

/** Offers and changes where the client wrote last, so an answer is due. The oldest wait first. */
export async function listUnansweredQuestions(context: TenantContext) {
  const db = getDatabase();
  const last = db
    .selectDistinctOn([documentMessages.changeOrderId], {
      changeOrderId: documentMessages.changeOrderId,
      authorType: documentMessages.authorType,
      body: documentMessages.body,
      createdAt: documentMessages.createdAt,
    })
    .from(documentMessages)
    .innerJoin(
      changeOrders,
      eq(changeOrders.id, documentMessages.changeOrderId),
    )
    .where(eq(changeOrders.organizationId, context.organizationId))
    .orderBy(
      documentMessages.changeOrderId,
      desc(documentMessages.createdAt),
      desc(documentMessages.id),
    )
    .as("last_message");
  return db
    .select({
      id: changeOrders.id,
      body: last.body,
      title: changeOrderRevisions.title,
      projectName: projects.name,
      clientName: clients.name,
    })
    .from(last)
    .innerJoin(changeOrders, eq(changeOrders.id, last.changeOrderId))
    .innerJoin(projects, eq(projects.id, changeOrders.projectId))
    .leftJoin(clients, eq(clients.id, projects.clientId))
    .leftJoin(
      changeOrderRevisions,
      eq(changeOrderRevisions.id, changeOrders.currentRevisionId),
    )
    .where(
      and(
        visibleProjects(context),
        eq(last.authorType, "portal_contact"),
        isNull(changeOrders.archivedAt),
      ),
    )
    .orderBy(asc(last.createdAt))
    .limit(LIMIT);
}

/** "Платих" reports from clients nobody has confirmed yet. */
export async function listPendingClaims(context: TenantContext) {
  return getDatabase()
    .select({
      id: paymentClaims.id,
      projectId: projects.id,
      projectName: projects.name,
      clientName: clients.name,
      amount: paymentClaims.amount,
      currency: paymentClaims.currency,
    })
    .from(paymentClaims)
    .innerJoin(projects, eq(projects.id, paymentClaims.projectId))
    .leftJoin(clients, eq(clients.id, projects.clientId))
    .where(and(visibleProjects(context), eq(paymentClaims.status, "pending")))
    .orderBy(asc(paymentClaims.createdAt))
    .limit(LIMIT);
}

/** Questions to the client (tab "Въпроси") still without an answer. */
export async function listOpenChoices(context: TenantContext) {
  const db = getDatabase();
  return db
    .select({
      id: clientChoices.id,
      projectId: projects.id,
      projectName: projects.name,
      question: clientChoices.question,
      dueOn: clientChoices.dueOn,
    })
    .from(clientChoices)
    .innerJoin(projects, eq(projects.id, clientChoices.projectId))
    .where(
      and(
        visibleProjects(context),
        eq(projects.status, "active"),
        isNull(clientChoices.canceledAt),
        notExists(
          db
            .select({ id: clientChoiceAnswers.choiceId })
            .from(clientChoiceAnswers)
            .where(eq(clientChoiceAnswers.choiceId, clientChoices.id)),
        ),
      ),
    )
    .orderBy(asc(clientChoices.createdAt))
    .limit(LIMIT);
}
