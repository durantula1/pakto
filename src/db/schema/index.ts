import {
  bigint,
  boolean,
  char,
  date,
  foreignKey,
  index,
  inet,
  integer,
  jsonb,
  numeric,
  pgSchema,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type { AttributionTouch } from "@/lib/analytics/touch";

export type ApprovalMode = "client" | "staff";
export type PortalMode = "full" | "view_only" | "off";
export type WorkProfile = "solo" | "team" | "contract" | "legal";
/** "legal" = адвокатска кантора: legal words, calendar, offers as fee proposals (src/lib/terms.ts). */
export type Vertical = "general" | "legal";
export type AgreementMethod = "verbal" | "signed" | "email" | "other";

export const appSchema = pgSchema("app");

export const memberRole = appSchema.enum("member_role", [
  "owner",
  "admin",
  "member",
  "field",
  "office",
]);
export const memberPermission = appSchema.enum("member_permission", [
  "projects.create",
  "milestones.manage",
  "offers.edit",
  "changes.draft",
  "documents.send",
  "drafts.view_all",
  "notes.view",
  "payments.record",
  "finance.view",
  "clients.manage",
  "tasks.assign",
  "tasks.view_all",
]);
export const taskStatus = appSchema.enum("task_status", [
  "todo",
  "doing",
  "review",
  "done",
]);
export const memberStatus = appSchema.enum("member_status", [
  "active",
  "invited",
  "disabled",
]);
export const paymentKind = appSchema.enum("payment_kind", [
  "deposit",
  "progress",
  "final",
  "other",
]);
const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
};

export const profiles = appSchema.table(
  "profiles",
  {
    id: uuid("id").primaryKey(),
    displayName: text("display_name").notNull(),
    email: text("email"),
    phone: text("phone"),
    /** Set when the user asks to delete the account; the purge job runs after the grace period. */
    deletionRequestedAt: timestamp("deletion_requested_at", {
      withTimezone: true,
    }),
    /** Set once the auth user is gone and the row is anonymized. */
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    /** When the user went through or skipped the welcome screens; null shows them on the next visit to /app. */
    welcomeSeenAt: timestamp("welcome_seen_at", { withTimezone: true }),
    /** Version of the "what's new" screens the user has seen (src/lib/whats-new.ts); null = none yet. */
    whatsNewSeen: text("whats_new_seen"),
    /** Released features already shown in "what's new"; null = everything released since the welcome screens. */
    featuresSeenAt: timestamp("features_seen_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index("profiles_deletion_due_idx")
      .on(table.deletionRequestedAt)
      .where(
        sql`${table.deletionRequestedAt} is not null and ${table.deletedAt} is null`,
      ),
  ],
);

export const userConsents = appSchema.table(
  "user_consents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull(),
    document: text("document", { enum: ["terms", "privacy"] }).notNull(),
    version: text("version").notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("user_consents_user_document_version_uidx").on(
      table.userId,
      table.document,
      table.version,
    ),
  ],
);

export const organizations = appSchema.table(
  "organizations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    logoStoragePath: text("logo_storage_path"),
    /** small | medium | large; see logoBox() in src/modules/organizations/logo-box.ts. */
    logoSize: text("logo_size", { enum: ["small", "medium", "large"] })
      .notNull()
      .default("medium"),
    /** The company's public phone; the client portal offers it as call and Viber buttons. */
    phone: text("phone"),
    defaultCurrency: char("default_currency", { length: 3 })
      .notNull()
      .default("EUR"),
    defaultTaxRate: numeric("default_tax_rate", { precision: 5, scale: 2 })
      .notNull()
      .default("20.00"),
    portalSessionDays: integer("portal_session_days").notNull().default(30),
    offerValidityDays: integer("offer_validity_days").notNull().default(14),
    /** Days of silence before the client gets a reminder; 0 = never. */
    clientNudgeAfterDays: integer("client_nudge_after_days")
      .notNull()
      .default(3),
    /** Days before an offer expires that the client is warned; 0 = never. */
    clientExpiryWarningDays: integer("client_expiry_warning_days")
      .notNull()
      .default(2),
    /** Days after an unpaid installment falls due that the client is reminded; 0 = never. */
    clientPaymentReminderDays: integer("client_payment_reminder_days")
      .notNull()
      .default(0),
    clientScheduleDigestEnabled: boolean("client_schedule_digest_enabled")
      .notNull()
      .default(true),
    /** Days ahead a stage counts as "coming up" on the dashboard and in the stages list. */
    stageWarningDays: integer("stage_warning_days").notNull().default(7),
    /** Set when the sole member deletes their account; app.purge_organization() removes the company later. */
    closureRequestedAt: timestamp("closure_requested_at", {
      withTimezone: true,
    }),
    /** "client": the client approves in the portal; "staff": the team records the agreement. */
    approvalMode: text("approval_mode")
      .$type<ApprovalMode>()
      .notNull()
      .default("client"),
    /** "full", "view_only" (the client sees, decides nothing) or "off" (no links, no client emails). */
    portalMode: text("portal_mode")
      .$type<PortalMode>()
      .notNull()
      .default("full"),
    tasksEnabled: boolean("tasks_enabled").notNull().default(true),
    catalogEnabled: boolean("catalog_enabled").notNull().default(true),
    financeEnabled: boolean("finance_enabled").notNull().default(true),
    vertical: text("vertical").$type<Vertical>().notNull().default("general"),
    offersEnabled: boolean("offers_enabled").notNull().default(true),
    calendarEnabled: boolean("calendar_enabled").notNull().default(false),
    /** The 7:30 "Днес и утре" email to each member. */
    morningDigestEnabled: boolean("morning_digest_enabled")
      .notNull()
      .default(false),
    /** What the owner picked at sign-up; it only set the defaults above. */
    workProfile: text("work_profile").$type<WorkProfile>(),
    ...timestamps,
  },
  (table) => [uniqueIndex("organizations_slug_uidx").on(table.slug)],
);

/**
 * Marketing touch captured at registration. `organization_id` is filled when the user gets a company.
 * Click ids are absent when the visitor refused cookies. The previous app ignores the table;
 * ON DELETE SET NULL keeps `app.purge_organization()` working.
 */
export const signupAttributions = appSchema.table(
  "signup_attributions",
  {
    userId: uuid("user_id").primaryKey(),
    organizationId: uuid("organization_id").references(() => organizations.id, {
      onDelete: "set null",
    }),
    method: text("method", { enum: ["email", "google"] })
      .notNull()
      .default("email"),
    firstTouch: jsonb("first_touch")
      .$type<AttributionTouch>()
      .notNull()
      .default({}),
    lastTouch: jsonb("last_touch")
      .$type<AttributionTouch>()
      .notNull()
      .default({}),
    conversionReportedAt: timestamp("conversion_reported_at", {
      withTimezone: true,
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("signup_attributions_organization_idx").on(table.organizationId),
  ],
);

export const organizationMembers = appSchema.table(
  "organization_members",
  {
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull(),
    role: memberRole("role").notNull(),
    status: memberStatus("status").notNull().default("active"),
    permissions: memberPermission("permissions").array().notNull().default([]),
    allProjects: boolean("all_projects").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.organizationId, table.userId] }),
    index("organization_members_user_idx").on(table.userId, table.status),
  ],
);

// Change-order domain. The previous passport tables intentionally remain
// available for data migration, but the application reads and writes these tables.
export const projectStatus = appSchema.enum("project_status", [
  "active",
  "completed",
  "archived",
]);
export const projectPermission = appSchema.enum("project_permission", [
  "view",
  "draft",
  "send",
  "manage",
]);
export const portalContactRole = appSchema.enum("portal_contact_role", [
  "viewer",
  "approver",
]);
export const changeLifecycleStatus = appSchema.enum("change_lifecycle_status", [
  "draft",
  "open",
  "resolved",
  "canceled",
]);
export const changeWorkStatus = appSchema.enum("change_work_status", [
  "not_started",
  "scheduled",
  "in_progress",
  "completed",
  "invoiced",
  "paid",
]);
export const changeRevisionStatus = appSchema.enum("change_revision_status", [
  "draft",
  "sent",
  "viewed",
  "approved",
  "declined",
  "changes_requested",
  "canceled",
  "expired",
  "superseded",
]);
export const changeKind = appSchema.enum("change_kind", [
  "addition",
  "credit",
  "no_cost",
  "schedule_only",
]);
export const documentKind = appSchema.enum("document_kind", [
  "offer",
  "change",
]);
export const scheduleImpactType = appSchema.enum("schedule_impact_type", [
  "none",
  "days",
  "unknown",
]);
export const changeDecision = appSchema.enum("change_decision", [
  "approved",
  "declined",
  "changes_requested",
]);
export const timelineActorType = appSchema.enum("timeline_actor_type", [
  "staff",
  "portal_contact",
  "system",
  "ai",
]);
export const timelineVisibility = appSchema.enum("timeline_visibility", [
  "internal",
  "client",
]);
export const attachmentKind = appSchema.enum("attachment_kind", [
  "image",
  "audio",
  "document",
]);
export const attachmentVisibility = appSchema.enum("attachment_visibility", [
  "internal",
  "client",
]);

/** A natural person the organization works for; may have several projects. */
export const clients = appSchema.table(
  "clients",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    email: text("email"),
    emailNormalized: text("email_normalized").generatedAlwaysAs(
      sql`nullif(lower(btrim(email)), '')`,
    ),
    phone: text("phone"),
    /** Digits with a leading +, set by the app; used to suggest duplicates. */
    phoneNormalized: text("phone_normalized"),
    address: text("address"),
    notes: text("notes"),
    /** ЕИК of a company client; the Commercial Register is watched for it (law firms). */
    eik: text("eik"),
    /** "person" or "company" when a law firm chose it; null is worked out, see modules/clients/kind.ts. */
    kind: text("kind"),
    mergedIntoId: uuid("merged_into_id").references(
      (): AnyPgColumn => clients.id,
    ),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdBy: uuid("created_by"),
    ...timestamps,
  },
  (table) => [
    unique("clients_org_id_unique").on(table.organizationId, table.id),
    index("clients_org_name_idx").on(table.organizationId, table.name),
    index("clients_org_email_idx")
      .on(table.organizationId, table.emailNormalized)
      .where(sql`${table.emailNormalized} is not null`),
    index("clients_org_phone_idx")
      .on(table.organizationId, table.phoneNormalized)
      .where(sql`${table.phoneNormalized} is not null`),
  ],
);

export const projects = appSchema.table(
  "projects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    publicId: uuid("public_id").notNull().defaultRandom(),
    name: text("name").notNull(),
    siteAddress: text("site_address").notNull(),
    reference: text("reference"),
    status: projectStatus("status").notNull().default("active"),
    createdBy: uuid("created_by").notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    /** Last time the client got the daily progress email for this project. */
    clientDigestAt: timestamp("client_digest_at", { withTimezone: true }),
    /** The contracting client; set at creation and never changed (a trigger guards it). */
    clientId: uuid("client_id").notNull(),
    ...timestamps,
  },
  (table) => [
    unique("projects_org_id_unique").on(table.organizationId, table.id),
    foreignKey({
      columns: [table.organizationId, table.clientId],
      foreignColumns: [clients.organizationId, clients.id],
      name: "projects_client_tenant_fk",
    }).onDelete("restrict"),
    index("projects_org_client_idx").on(table.organizationId, table.clientId),
    uniqueIndex("projects_public_id_uidx").on(table.publicId),
    index("projects_org_status_updated_idx").on(
      table.organizationId,
      table.status,
      table.updatedAt,
    ),
    index("projects_org_updated_active_idx")
      .on(table.organizationId, table.updatedAt.desc())
      .where(sql`${table.archivedAt} is null`),
  ],
);

export const projectMembers = appSchema.table(
  "project_members",
  {
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull(),
    permission: projectPermission("permission").notNull().default("view"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.projectId, table.userId] }),
    index("project_members_user_idx").on(table.userId, table.projectId),
  ],
);

export const projectContacts = appSchema.table(
  "project_contacts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id").notNull(),
    /** The person behind this invitation; name, email and phone here stay a per-project snapshot. */
    clientId: uuid("client_id").notNull(),
    name: text("name").notNull(),
    email: text("email"),
    phone: text("phone"),
    portalRole: portalContactRole("portal_role").notNull().default("approver"),
    isPrimary: boolean("is_primary").notNull().default(true),
    emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    /** A removed contact keeps its history but its links stop working. */
    removedAt: timestamp("removed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("project_contacts_project_idx").on(table.projectId),
    index("project_contacts_client_idx").on(table.clientId),
    uniqueIndex("project_contacts_one_per_client_uidx")
      .on(table.projectId, table.clientId)
      .where(sql`${table.removedAt} is null`),
    foreignKey({
      columns: [table.organizationId, table.projectId],
      foreignColumns: [projects.organizationId, projects.id],
      name: "project_contacts_project_tenant_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.organizationId, table.clientId],
      foreignColumns: [clients.organizationId, clients.id],
      name: "project_contacts_client_tenant_fk",
    }).onDelete("restrict"),
    uniqueIndex("project_contacts_one_approver_uidx")
      .on(table.projectId)
      .where(
        sql`${table.isPrimary} and ${table.portalRole} = 'approver' and ${table.removedAt} is null`,
      ),
  ],
);

export const portalGrants = appSchema.table(
  "portal_grants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectContactId: uuid("project_contact_id")
      .notNull()
      .references(() => projectContacts.id, { onDelete: "restrict" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    tokenCiphertext: text("token_ciphertext"),
    scope: text("scope").array().notNull().default(["view", "decide"]),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdBy: uuid("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastExchangedAt: timestamp("last_exchanged_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("portal_grants_token_hash_uidx").on(table.tokenHash),
    index("portal_grants_project_contact_idx").on(
      table.projectId,
      table.projectContactId,
    ),
  ],
);

export const portalSessions = appSchema.table(
  "portal_sessions",
  {
    id: bigint("id", { mode: "number" })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    portalGrantId: uuid("portal_grant_id")
      .notNull()
      .references(() => portalGrants.id, { onDelete: "cascade" }),
    sessionHash: text("session_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdIp: inet("created_ip"),
    userAgent: text("user_agent"),
    /** Set for a client-wide session; `portalGrantId` is the link it started from. */
    clientId: uuid("client_id").references(() => clients.id, {
      onDelete: "cascade",
    }),
    /** The client confirmed a code in this session; until then only the starting project is open. */
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("portal_sessions_session_hash_uidx").on(table.sessionHash),
    index("portal_sessions_grant_idx").on(table.portalGrantId),
    index("portal_sessions_client_idx")
      .on(table.clientId)
      .where(sql`${table.clientId} is not null`),
  ],
);

export const changeOrders = appSchema.table(
  "change_orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "restrict" }),
    sequenceNumber: bigint("sequence_number", { mode: "number" }).notNull(),
    documentKind: documentKind("document_kind").notNull().default("change"),
    baselineOfferId: uuid("baseline_offer_id"),
    /** The version being worked on: a draft, or the one awaiting the client. */
    currentRevisionId: bigint("current_revision_id", { mode: "number" }),
    /**
     * The version in force: the last one the client approved. Moves only on approval.
     * Like `currentRevisionId`, its foreign key (to a revision of this same document) lives in SQL only.
     */
    approvedRevisionId: bigint("approved_revision_id", { mode: "number" }),
    lifecycleStatus: changeLifecycleStatus("lifecycle_status")
      .notNull()
      .default("draft"),
    workStatus: changeWorkStatus("work_status")
      .notNull()
      .default("not_started"),
    /** The approved offer version that includes this change; the change then no longer adds to the price. */
    absorbedByRevisionId: bigint("absorbed_by_revision_id", { mode: "number" }),
    /** Overrides the company's approval mode for this document; null = the company's. */
    approvalMode: text("approval_mode").$type<ApprovalMode>(),
    createdBy: uuid("created_by").notNull(),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("change_orders_project_id_uidx").on(table.projectId, table.id),
    uniqueIndex("change_orders_project_kind_sequence_uidx").on(
      table.projectId,
      table.documentKind,
      table.sequenceNumber,
    ),
    index("change_orders_baseline_idx").on(table.baselineOfferId),
    foreignKey({
      columns: [table.baselineOfferId],
      foreignColumns: [table.id],
      name: "change_orders_baseline_offer_id_change_orders_id_fk",
    }).onDelete("restrict"),
    index("change_orders_project_status_updated_idx").on(
      table.projectId,
      table.lifecycleStatus,
      table.updatedAt,
    ),
    index("change_orders_org_idx").on(table.organizationId),
    index("change_orders_org_kind_updated_idx")
      .on(table.organizationId, table.documentKind, table.updatedAt.desc())
      .where(sql`${table.archivedAt} is null`),
    index("change_orders_project_kind_updated_idx")
      .on(table.projectId, table.documentKind, table.updatedAt.desc())
      .where(sql`${table.archivedAt} is null`),
  ],
);

export const changeOrderRevisions = appSchema.table(
  "change_order_revisions",
  {
    id: bigint("id", { mode: "number" })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    changeOrderId: uuid("change_order_id")
      .notNull()
      .references(() => changeOrders.id, { onDelete: "restrict" }),
    revisionNumber: integer("revision_number").notNull(),
    status: changeRevisionStatus("status").notNull().default("draft"),
    title: text("title").notNull(),
    description: text("description").notNull(),
    reason: text("reason"),
    changeKind: changeKind("change_kind").notNull().default("addition"),
    pricingType: text("pricing_type").notNull().default("fixed"),
    currency: char("currency", { length: 3 }).notNull(),
    subtotal: numeric("subtotal", { precision: 14, scale: 2 }).notNull(),
    taxRate: numeric("tax_rate", { precision: 5, scale: 2 })
      .notNull()
      .default("0"),
    taxAmount: numeric("tax_amount", { precision: 14, scale: 2 })
      .notNull()
      .default("0"),
    total: numeric("total", { precision: 14, scale: 2 }).notNull(),
    scheduleImpactType: scheduleImpactType("schedule_impact_type")
      .notNull()
      .default("none"),
    scheduleImpactDays: integer("schedule_impact_days"),
    agreedDeadline: date("agreed_deadline"),
    responseDueAt: timestamp("response_due_at", { withTimezone: true }),
    /** First time the client opened this version in the portal. */
    viewedAt: timestamp("viewed_at", { withTimezone: true }),
    clientRemindedAt: timestamp("client_reminded_at", { withTimezone: true }),
    expiryWarnedAt: timestamp("expiry_warned_at", { withTimezone: true }),
    /** Offer-level discount; `subtotal` is the taxable base after it. */
    discountType: text("discount_type", { enum: ["percent", "amount"] }),
    discountValue: numeric("discount_value", { precision: 14, scale: 2 }),
    discountAmount: numeric("discount_amount", { precision: 14, scale: 2 })
      .notNull()
      .default("0"),
    clientNote: text("client_note"),
    internalNote: text("internal_note"),
    frozenAt: timestamp("frozen_at", { withTimezone: true }),
    contentHash: text("content_hash"),
    /** Company logo at the moment of sending; drafts show the current `organizations.logoStoragePath`. */
    logoStoragePath: text("logo_storage_path"),
    createdBy: uuid("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("change_revisions_order_number_uidx").on(
      table.changeOrderId,
      table.revisionNumber,
    ),
    uniqueIndex("change_revisions_order_id_uidx").on(
      table.changeOrderId,
      table.id,
    ),
    index("change_revisions_order_status_idx").on(
      table.changeOrderId,
      table.status,
    ),
  ],
);

export const changeOrderLineItems = appSchema.table(
  "change_order_line_items",
  {
    id: bigint("id", { mode: "number" })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    revisionId: bigint("revision_id", { mode: "number" })
      .notNull()
      .references(() => changeOrderRevisions.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    description: text("description").notNull(),
    quantity: numeric("quantity", { precision: 12, scale: 3 }).notNull(),
    unit: text("unit"),
    unitPrice: numeric("unit_price", { precision: 14, scale: 2 }).notNull(),
    lineTotal: numeric("line_total", { precision: 14, scale: 2 }).notNull(),
  },
  (table) => [index("change_line_items_revision_idx").on(table.revisionId)],
);

/** Indicative stages of an offer version: a title and a duration, no dates. Frozen with the version. */
export const changeOrderScheduleItems = appSchema.table(
  "change_order_schedule_items",
  {
    id: bigint("id", { mode: "number" })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    revisionId: bigint("revision_id", { mode: "number" })
      .notNull()
      .references(() => changeOrderRevisions.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    title: text("title").notNull(),
    durationDays: integer("duration_days").notNull(),
    /** Stable across versions of the same offer: a line copied into a new version keeps its key. */
    lineKey: uuid("line_key").notNull().defaultRandom(),
  },
  (table) => [
    uniqueIndex("change_order_schedule_items_revision_id_position_key").on(
      table.revisionId,
      table.position,
    ),
    uniqueIndex("change_order_schedule_items_line_key_uidx").on(
      table.revisionId,
      table.lineKey,
    ),
  ],
);

/** When and how much of an offer version's total is due. Frozen with the version; turned into installments on approval. */
export const changeOrderPaymentTerms = appSchema.table(
  "change_order_payment_terms",
  {
    id: bigint("id", { mode: "number" })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    revisionId: bigint("revision_id", { mode: "number" })
      .notNull()
      .references(() => changeOrderRevisions.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    title: text("title").notNull(),
    percent: numeric("percent", { precision: 5, scale: 2 }).notNull(),
    dueTrigger: text("due_trigger", {
      enum: ["on_approval", "on_stage", "on_completion", "on_date"],
    }).notNull(),
    dueOn: date("due_on"),
    scheduleLineKey: uuid("schedule_line_key"),
  },
  (table) => [
    unique("change_order_payment_terms_revision_id_position_key").on(
      table.revisionId,
      table.position,
    ),
  ],
);

/** Approved changes that an offer version already includes; on its approval they stop adding to the price. */
export const revisionAbsorbedChanges = appSchema.table(
  "revision_absorbed_changes",
  {
    revisionId: bigint("revision_id", { mode: "number" })
      .notNull()
      .references(() => changeOrderRevisions.id, { onDelete: "cascade" }),
    changeOrderId: uuid("change_order_id")
      .notNull()
      .references(() => changeOrders.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.revisionId, table.changeOrderId] }),
    index("revision_absorbed_changes_change_idx").on(table.changeOrderId),
  ],
);

export const changeAttachments = appSchema.table(
  "change_attachments",
  {
    id: bigint("id", { mode: "number" })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "restrict" }),
    changeOrderId: uuid("change_order_id")
      .notNull()
      .references(() => changeOrders.id, { onDelete: "restrict" }),
    revisionId: bigint("revision_id", { mode: "number" }).references(
      () => changeOrderRevisions.id,
      { onDelete: "restrict" },
    ),
    storagePath: text("storage_path").notNull(),
    originalName: text("original_name").notNull(),
    kind: attachmentKind("kind").notNull(),
    mimeType: text("mime_type").notNull(),
    byteSize: bigint("byte_size", { mode: "number" }).notNull(),
    sha256: text("sha256").notNull(),
    visibility: attachmentVisibility("visibility").notNull().default("client"),
    createdBy: uuid("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("change_attachments_revision_path_uidx").on(
      table.revisionId,
      table.storagePath,
    ),
    index("change_attachments_change_order_idx").on(table.changeOrderId),
    index("change_attachments_revision_idx").on(table.revisionId),
    index("change_attachments_project_idx").on(table.projectId),
  ],
);

export const portalOtps = appSchema.table(
  "portal_otps",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    portalSessionId: bigint("portal_session_id", { mode: "number" })
      .notNull()
      .references(() => portalSessions.id, { onDelete: "cascade" }),
    projectContactId: uuid("project_contact_id")
      .notNull()
      .references(() => projectContacts.id, { onDelete: "cascade" }),
    purpose: text("purpose")
      .$type<"claim" | "email_change" | "decision" | "unlock" | "acceptance">()
      .notNull(),
    revisionId: bigint("revision_id", { mode: "number" }).references(
      () => changeOrderRevisions.id,
      { onDelete: "cascade" },
    ),
    decision: changeDecision("decision"),
    email: text("email").notNull(),
    targetEmail: text("target_email"),
    codeHash: text("code_hash").notNull(),
    attempts: integer("attempts").notNull().default(0),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    createdIp: inet("created_ip"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("portal_otps_contact_created_idx").on(
      table.projectContactId,
      table.createdAt,
    ),
    index("portal_otps_session_idx").on(table.portalSessionId),
    index("portal_otps_revision_idx").on(table.revisionId),
  ],
);

export const portalDecisions = appSchema.table(
  "portal_decisions",
  {
    id: bigint("id", { mode: "number" })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    revisionId: bigint("revision_id", { mode: "number" })
      .notNull()
      .references(() => changeOrderRevisions.id, { onDelete: "restrict" }),
    projectContactId: uuid("project_contact_id")
      .notNull()
      .references(() => projectContacts.id, { onDelete: "restrict" }),
    portalSessionId: bigint("portal_session_id", { mode: "number" })
      .notNull()
      .references(() => portalSessions.id, { onDelete: "restrict" }),
    decision: changeDecision("decision").notNull(),
    comment: text("comment"),
    typedName: text("typed_name").notNull(),
    consentTextVersion: text("consent_text_version").notNull(),
    revisionContentHash: text("revision_content_hash").notNull(),
    idempotencyKey: uuid("idempotency_key").notNull(),
    otpId: uuid("otp_id").references(() => portalOtps.id, {
      onDelete: "restrict",
    }),
    verifiedEmail: text("verified_email"),
    signatureStoragePath: text("signature_storage_path"),
    signatureSha256: text("signature_sha256"),
    ip: inet("ip"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("portal_decisions_idempotency_uidx").on(table.idempotencyKey),
    uniqueIndex("portal_decisions_revision_uidx").on(table.revisionId),
    uniqueIndex("portal_decisions_otp_uidx").on(table.otpId),
    index("portal_decisions_contact_idx").on(table.projectContactId),
    index("portal_decisions_session_idx").on(table.portalSessionId),
  ],
);

export const timelineEvents = appSchema.table(
  "timeline_events",
  {
    id: bigint("id", { mode: "number" })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "restrict" }),
    changeOrderId: uuid("change_order_id").references(() => changeOrders.id, {
      onDelete: "restrict",
    }),
    revisionId: bigint("revision_id", { mode: "number" }).references(
      () => changeOrderRevisions.id,
      { onDelete: "restrict" },
    ),
    actorType: timelineActorType("actor_type").notNull(),
    actorId: text("actor_id"),
    eventType: text("event_type").notNull(),
    visibility: timelineVisibility("visibility").notNull().default("internal"),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("timeline_project_cursor_idx").on(
      table.projectId,
      table.createdAt,
      table.id,
    ),
    index("timeline_change_created_idx").on(
      table.changeOrderId,
      table.createdAt,
      table.id,
    ),
    index("timeline_client_digest_idx")
      .on(table.createdAt)
      .where(
        sql`${table.visibility} = 'client' and ${table.actorType} = 'staff'`,
      ),
    index("timeline_revision_idx").on(table.revisionId),
  ],
);

export const teamInvites = appSchema.table(
  "team_invites",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    email: text("email").notNull(),
    role: memberRole("role").notNull(),
    permissions: memberPermission("permissions").array().notNull().default([]),
    allProjects: boolean("all_projects").notNull().default(false),
    projectIds: uuid("project_ids").array().notNull().default([]),
    tokenHash: text("token_hash").notNull(),
    createdBy: uuid("created_by").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("team_invites_token_hash_uidx").on(table.tokenHash),
    index("team_invites_org_email_idx").on(table.organizationId, table.email),
  ],
);

export const ownerRoleRequests = appSchema.table(
  "owner_role_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    targetUserId: uuid("target_user_id").notNull(),
    requestedRole: memberRole("requested_role"),
    /** The target's role when the change was proposed; approval fails when it has changed since. */
    targetRole: memberRole("target_role"),
    removeMember: boolean("remove_member").notNull().default(false),
    requestedBy: uuid("requested_by").notNull(),
    approvedBy: uuid("approved_by"),
    status: text("status").notNull().default("pending"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (table) => [
    index("owner_role_requests_org_status_idx").on(
      table.organizationId,
      table.status,
    ),
  ],
);

export const staffNotifications = appSchema.table(
  "staff_notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    userId: uuid("user_id").notNull(),
    projectId: uuid("project_id").references(() => projects.id),
    eventType: text("event_type").notNull(),
    title: text("title").notNull(),
    body: text("body"),
    href: text("href"),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("staff_notifications_org_user_created_idx").on(
      table.organizationId,
      table.userId,
      table.createdAt.desc(),
    ),
    index("staff_notifications_org_user_unread_idx")
      .on(table.organizationId, table.userId)
      .where(sql`${table.readAt} is null`),
  ],
);

export const projectMilestones = appSchema.table(
  "project_milestones",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id),
    changeOrderId: uuid("change_order_id").references(() => changeOrders.id),
    /** The base offer this stage belongs to; null means the project as a whole. */
    offerId: uuid("offer_id"),
    /** The offer schedule line this stage was created from, if any. */
    scheduleItemId: bigint("schedule_item_id", { mode: "number" }).references(
      () => changeOrderScheduleItems.id,
      { onDelete: "set null" },
    ),
    /** Same line in any version of the offer (see `changeOrderScheduleItems.lineKey`). */
    scheduleLineKey: uuid("schedule_line_key"),
    title: text("title").notNull(),
    dueOn: date("due_on").notNull(),
    /** The date before the last move, shown to the client with the reason. */
    previousDueOn: date("previous_due_on"),
    dueChangeReason: text("due_change_reason"),
    status: text("status").notNull().default("planned"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdBy: uuid("created_by").notNull(),
    ...timestamps,
  },
  (table) => [
    index("project_milestones_project_due_idx").on(
      table.projectId,
      table.dueOn,
    ),
    index("project_milestones_project_offer_idx").on(
      table.projectId,
      table.offerId,
    ),
    index("project_milestones_change_order_idx")
      .on(table.changeOrderId)
      .where(sql`${table.changeOrderId} is not null`),
    foreignKey({
      columns: [table.projectId, table.offerId],
      foreignColumns: [changeOrders.projectId, changeOrders.id],
      name: "project_milestones_offer_fk",
    }),
    index("project_milestones_org_open_due_idx")
      .on(table.organizationId, table.dueOn)
      .where(sql`${table.status} <> 'completed'`),
  ],
);

export const paymentInstallments = appSchema.table(
  "payment_installments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id),
    offerId: uuid("offer_id"),
    /** The payment term of the approved offer version this installment was generated from. */
    termId: bigint("term_id", { mode: "number" }).references(
      () => changeOrderPaymentTerms.id,
      { onDelete: "set null" },
    ),
    milestoneId: uuid("milestone_id").references(() => projectMilestones.id),
    kind: paymentKind("kind").notNull(),
    title: text("title").notNull(),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    currency: char("currency", { length: 3 }).notNull(),
    dueOn: date("due_on").notNull(),
    /** False only for a law firm's fee with no agreed date: `dueOn` is then the day it was added. */
    hasDueDate: boolean("has_due_date").notNull().default(true),
    /** A law firm's fee: when the client was asked to confirm it, and when they did. */
    confirmationRequestedAt: timestamp("confirmation_requested_at", {
      withTimezone: true,
    }),
    clientConfirmedAt: timestamp("client_confirmed_at", { withTimezone: true }),
    /** When the client was last reminded that this installment is due. */
    clientRemindedAt: timestamp("client_reminded_at", { withTimezone: true }),
    createdBy: uuid("created_by").notNull(),
    ...timestamps,
  },
  (table) => [
    index("payment_installments_project_due_idx").on(
      table.projectId,
      table.dueOn,
    ),
    index("payment_installments_project_offer_idx").on(
      table.projectId,
      table.offerId,
    ),
    index("payment_installments_milestone_idx")
      .on(table.milestoneId)
      .where(sql`${table.milestoneId} is not null`),
    foreignKey({
      columns: [table.projectId, table.offerId],
      foreignColumns: [changeOrders.projectId, changeOrders.id],
      name: "payment_installments_offer_fk",
    }),
  ],
);

export const projectReceipts = appSchema.table(
  "project_receipts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id),
    /** Null: not assigned to an offer yet. Can be set once; the row is otherwise append-only. */
    offerId: uuid("offer_id"),
    installmentId: uuid("installment_id").references(
      () => paymentInstallments.id,
    ),
    correctionOfId: uuid("correction_of_id"),
    kind: paymentKind("kind").notNull(),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    currency: char("currency", { length: 3 }).notNull(),
    method: text("method").notNull(),
    receivedOn: date("received_on").notNull(),
    note: text("note"),
    createdBy: uuid("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("project_receipts_org_date_idx").on(
      table.organizationId,
      table.receivedOn,
    ),
    index("project_receipts_project_date_idx").on(
      table.projectId,
      table.receivedOn,
    ),
    index("project_receipts_project_offer_idx").on(
      table.projectId,
      table.offerId,
    ),
    index("project_receipts_installment_idx")
      .on(table.installmentId)
      .where(sql`${table.installmentId} is not null`),
    foreignKey({
      columns: [table.projectId, table.offerId],
      foreignColumns: [changeOrders.projectId, changeOrders.id],
      name: "project_receipts_offer_fk",
    }),
  ],
);

export const paymentDisputes = appSchema.table(
  "payment_disputes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id),
    receiptId: uuid("receipt_id")
      .notNull()
      .references(() => projectReceipts.id),
    projectContactId: uuid("project_contact_id")
      .notNull()
      .references(() => projectContacts.id),
    reason: text("reason").notNull(),
    status: text("status").notNull().default("open"),
    resolution: text("resolution"),
    resolvedBy: uuid("resolved_by"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("payment_disputes_project_status_idx").on(
      table.projectId,
      table.status,
    ),
    uniqueIndex("payment_disputes_one_open_uidx")
      .on(table.receiptId)
      .where(sql`${table.status} = 'open'`),
  ],
);

/** "I paid" from the client; the company confirms it (recording a receipt) or rejects it with a reason. */
export const paymentClaims = appSchema.table(
  "payment_claims",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id),
    offerId: uuid("offer_id"),
    installmentId: uuid("installment_id").references(
      () => paymentInstallments.id,
    ),
    projectContactId: uuid("project_contact_id")
      .notNull()
      .references(() => projectContacts.id),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    currency: char("currency", { length: 3 }).notNull(),
    method: text("method", {
      enum: ["cash", "bank", "card", "other"],
    }).notNull(),
    paidOn: date("paid_on").notNull(),
    note: text("note"),
    status: text("status", { enum: ["pending", "confirmed", "rejected"] })
      .notNull()
      .default("pending"),
    response: text("response"),
    receiptId: uuid("receipt_id").references(() => projectReceipts.id),
    resolvedBy: uuid("resolved_by"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("payment_claims_project_status_idx").on(
      table.projectId,
      table.status,
    ),
    index("payment_claims_installment_idx")
      .on(table.installmentId)
      .where(sql`${table.installmentId} is not null`),
    foreignKey({
      columns: [table.projectId, table.offerId],
      foreignColumns: [changeOrders.projectId, changeOrders.id],
    }),
  ],
);

/** Handover of one offer's work: requested by the company, accepted or answered with issues by the client. Append-only. */
export const offerAcceptances = appSchema.table(
  "offer_acceptances",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id),
    offerId: uuid("offer_id").notNull(),
    kind: text("kind", { enum: ["requested", "accepted", "issues"] }).notNull(),
    note: text("note"),
    typedName: text("typed_name"),
    actorType: text("actor_type", {
      enum: ["staff", "portal_contact"],
    }).notNull(),
    actorId: uuid("actor_id").notNull(),
    ip: inet("ip"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("offer_acceptances_offer_idx").on(table.offerId, table.createdAt),
    index("offer_acceptances_project_idx").on(table.projectId, table.createdAt),
    foreignKey({
      columns: [table.projectId, table.offerId],
      foreignColumns: [changeOrders.projectId, changeOrders.id],
    }),
  ],
);

/** Handover of one stage, like `offerAcceptances` for a whole offer. Append-only; the latest row is the state. */
export const stageAcceptances = appSchema.table(
  "stage_acceptances",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    projectId: uuid("project_id").notNull(),
    milestoneId: uuid("milestone_id")
      .notNull()
      .references(() => projectMilestones.id),
    kind: text("kind", { enum: ["requested", "accepted", "issues"] }).notNull(),
    note: text("note"),
    typedName: text("typed_name"),
    /** "staff" when the team recorded it (no full client portal). */
    actorType: text("actor_type", {
      enum: ["staff", "portal_contact"],
    }).notNull(),
    actorId: uuid("actor_id").notNull(),
    ip: inet("ip"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("stage_acceptances_milestone_idx").on(
      table.milestoneId,
      table.createdAt,
    ),
    index("stage_acceptances_project_idx").on(table.projectId, table.createdAt),
    foreignKey({
      columns: [table.organizationId, table.projectId],
      foreignColumns: [projects.organizationId, projects.id],
      name: "stage_acceptances_project_tenant_fk",
    }).onDelete("cascade"),
  ],
);

/** One option of a client choice. `image` is a path in the "client-choices" bucket. */
export type ChoiceOption = {
  key: string;
  label: string;
  description: string | null;
  image: string | null;
};

/** A small question to the client without a price. Options never change once asked. */
export const clientChoices = appSchema.table(
  "client_choices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    projectId: uuid("project_id").notNull(),
    question: text("question").notNull(),
    note: text("note"),
    options: jsonb("options").$type<ChoiceOption[]>().notNull(),
    dueOn: date("due_on"),
    createdBy: uuid("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    canceledAt: timestamp("canceled_at", { withTimezone: true }),
  },
  (table) => [
    index("client_choices_project_idx").on(table.projectId, table.createdAt),
    foreignKey({
      columns: [table.organizationId, table.projectId],
      foreignColumns: [projects.organizationId, projects.id],
      name: "client_choices_project_tenant_fk",
    }).onDelete("cascade"),
  ],
);

/** The one answer to a client choice. Append-only. */
export const clientChoiceAnswers = appSchema.table(
  "client_choice_answers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    projectId: uuid("project_id").notNull(),
    choiceId: uuid("choice_id")
      .notNull()
      .references(() => clientChoices.id, { onDelete: "cascade" }),
    optionKey: text("option_key").notNull(),
    comment: text("comment"),
    actorType: text("actor_type", {
      enum: ["staff", "portal_contact"],
    }).notNull(),
    actorId: uuid("actor_id").notNull(),
    ip: inet("ip"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("client_choice_answers_choice_uidx").on(table.choiceId),
    foreignKey({
      columns: [table.organizationId, table.projectId],
      foreignColumns: [projects.organizationId, projects.id],
      name: "client_choice_answers_project_tenant_fk",
    }).onDelete("cascade"),
  ],
);

export const internalNotes = appSchema.table(
  "internal_notes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    changeOrderId: uuid("change_order_id").references(() => changeOrders.id, {
      onDelete: "cascade",
    }),
    authorId: uuid("author_id").notNull(),
    body: text("body").notNull(),
    pinned: boolean("pinned").notNull().default(false),
    ...timestamps,
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("internal_notes_project_idx").on(
      table.projectId,
      table.createdAt.desc(),
    ),
    index("internal_notes_change_order_idx").on(
      table.changeOrderId,
      table.createdAt.desc(),
    ),
  ],
);

export const documentMessages = appSchema.table(
  "document_messages",
  {
    id: bigint("id", { mode: "number" })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    /** Every message is about one offer or change. */
    changeOrderId: uuid("change_order_id")
      .notNull()
      .references(() => changeOrders.id, { onDelete: "cascade" }),
    revisionId: bigint("revision_id", { mode: "number" }).references(
      () => changeOrderRevisions.id,
      { onDelete: "set null" },
    ),
    authorType: text("author_type", {
      enum: ["staff", "portal_contact"],
    }).notNull(),
    authorId: uuid("author_id").notNull(),
    body: text("body").notNull(),
    readByStaffAt: timestamp("read_by_staff_at", { withTimezone: true }),
    readByClientAt: timestamp("read_by_client_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("document_messages_change_order_idx").on(
      table.changeOrderId,
      table.createdAt,
    ),
  ],
);

export const notificationPreferences = appSchema.table(
  "notification_preferences",
  {
    userId: uuid("user_id").notNull(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    eventType: text("event_type").notNull(),
    email: boolean("email").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({
      columns: [table.userId, table.organizationId, table.eventType],
    }),
  ],
);

export const catalogItems = appSchema.table(
  "catalog_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    unit: text("unit"),
    unitPrice: numeric("unit_price", { precision: 14, scale: 2 }).notNull(),
    category: text("category"),
    /** What the firm pays for it; internal, never shown to the client. Optional. */
    unitCost: numeric("unit_cost", { precision: 14, scale: 2 }),
    costUpdatedAt: timestamp("cost_updated_at", { withTimezone: true }),
    /** Supplier's code, for matching a supplier price list. Unique per firm among active items. */
    code: text("code"),
    createdBy: uuid("created_by").notNull(),
    ...timestamps,
    archivedAt: timestamp("archived_at", { withTimezone: true }),
  },
  (table) => [
    index("catalog_items_org_name_idx").on(
      table.organizationId,
      sql`lower(${table.name})`,
    ),
    uniqueIndex("catalog_items_org_code_uidx")
      .on(table.organizationId, sql`lower(${table.code})`)
      .where(sql`${table.code} IS NOT NULL AND ${table.archivedAt} IS NULL`),
  ],
);

/**
 * The catalog item an offer line came from and its purchase price when the line was written.
 * Apart from the line itself, because sent lines are frozen and this link is internal.
 */
export const lineItemCosts = appSchema.table(
  "line_item_costs",
  {
    lineItemId: bigint("line_item_id", { mode: "number" })
      .primaryKey()
      .references(() => changeOrderLineItems.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    catalogItemId: uuid("catalog_item_id")
      .notNull()
      .references(() => catalogItems.id, { onDelete: "cascade" }),
    /** Null until the catalog item gets a purchase price; then the price at that moment. */
    unitCost: numeric("unit_cost", { precision: 14, scale: 2 }),
    /** The purchase price the firm accepted for this offer ("Остави я така"). */
    acknowledgedCost: numeric("acknowledged_cost", { precision: 14, scale: 2 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("line_item_costs_item_idx").on(table.catalogItemId),
    index("line_item_costs_org_idx").on(table.organizationId),
  ],
);

export type TemplateLine = {
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number;
};

export const offerTemplates = appSchema.table(
  "offer_templates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull(),
    clientNote: text("client_note"),
    taxRate: numeric("tax_rate", { precision: 5, scale: 2 }).notNull(),
    lines: jsonb("lines").$type<TemplateLine[]>().notNull().default([]),
    createdBy: uuid("created_by").notNull(),
    ...timestamps,
    archivedAt: timestamp("archived_at", { withTimezone: true }),
  },
  (table) => [
    index("offer_templates_org_idx").on(
      table.organizationId,
      table.createdAt.desc(),
    ),
  ],
);

export type EmailOutboxStatus = "sending" | "queued" | "sent" | "failed";

/** One row per outgoing email (see src/lib/email/send.ts). Bodies are kept only for mail that may be retried. */
export const emailOutbox = appSchema.table(
  "email_outbox",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: text("kind").notNull(),
    toAddress: text("to_address").notNull(),
    subject: text("subject"),
    textBody: text("text_body"),
    htmlBody: text("html_body"),
    replyTo: text("reply_to"),
    status: text("status")
      .$type<EmailOutboxStatus>()
      .notNull()
      .default("sending"),
    attempts: integer("attempts").notNull().default(0),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }),
    lastError: text("last_error"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
  },
  (table) => [
    index("email_outbox_due_idx")
      .on(table.nextAttemptAt)
      .where(sql`${table.status} = 'queued'`),
    index("email_outbox_sent_idx")
      .on(table.sentAt)
      .where(sql`${table.status} = 'sent'`),
    index("email_outbox_created_idx").on(table.createdAt),
  ],
);

/*
 * Better Auth (src/lib/auth/server.ts). Ids are UUIDs, like profiles.id and every user_id; they come from the
 * database default (Better Auth's generateId "uuid" leaves them to Postgres). Passwords are bcrypt.
 */
export const authUsers = appSchema.table(
  "auth_users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    twoFactorEnabled: boolean("two_factor_enabled").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [uniqueIndex("auth_users_email_uidx").on(table.email)],
);

export const authSessions = appSchema.table(
  "auth_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    token: text("token").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("auth_sessions_token_uidx").on(table.token),
    index("auth_sessions_user_idx").on(table.userId),
  ],
);

export const authAccounts = appSchema.table(
  "auth_accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true,
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      withTimezone: true,
    }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("auth_accounts_user_idx").on(table.userId)],
);

export const authVerifications = appSchema.table(
  "auth_verifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("auth_verifications_identifier_idx").on(table.identifier)],
);

/** The second code at sign-in (Better Auth's two-factor plugin); secret and backup codes are stored encrypted. */
export const authTwoFactors = appSchema.table(
  "auth_two_factors",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    secret: text("secret").notNull(),
    backupCodes: text("backup_codes").notNull(),
    verified: boolean("verified").notNull().default(false),
    failedVerificationCount: integer("failed_verification_count")
      .notNull()
      .default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
  },
  (table) => [uniqueIndex("auth_two_factors_user_uidx").on(table.userId)],
);

/** A browser that allowed notifications; `kinds` are the ones chosen on that device. */
export const pushSubscriptions = appSchema.table(
  "push_subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    kinds: text("kinds")
      .array()
      .notNull()
      .default(sql`'{act,hearing,deadline,client,agenda,today}'`),
    device: text("device"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastSentAt: timestamp("last_sent_at", { withTimezone: true }),
  },
  (table) => [index("push_subscriptions_user_idx").on(table.userId)],
);

/** Pakto opened from the home screen icon of a phone: one row per person, company and kind of phone. */
export const appOpens = appSchema.table(
  "app_opens",
  {
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    platform: text("platform", { enum: ["iphone", "android"] }).notNull(),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({
      columns: [table.organizationId, table.userId, table.platform],
    }),
    index("app_opens_user_idx").on(table.userId),
  ],
);

/** Day-to-day work of a project: who does what by when. Internal; the client never sees it. */
export const tasks = appSchema.table(
  "tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").notNull(),
    title: text("title").notNull(),
    description: text("description"),
    status: taskStatus("status").notNull().default("todo"),
    assigneeId: uuid("assignee_id"),
    dueOn: date("due_on"),
    /** The stage of the project this task is part of; cleared when the stage is deleted. */
    milestoneId: uuid("milestone_id").references(() => projectMilestones.id, {
      onDelete: "set null",
    }),
    createdBy: uuid("created_by").notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    foreignKey({
      columns: [table.organizationId, table.projectId],
      foreignColumns: [projects.organizationId, projects.id],
      name: "tasks_project_tenant_fk",
    }).onDelete("cascade"),
    index("tasks_org_status_due_idx").on(
      table.organizationId,
      table.status,
      table.dueOn,
    ),
    index("tasks_project_idx").on(table.projectId),
    index("tasks_milestone_idx")
      .on(table.milestoneId)
      .where(sql`${table.milestoneId} is not null`),
    index("tasks_assignee_idx")
      .on(table.organizationId, table.assigneeId)
      .where(sql`${table.assigneeId} is not null`),
  ],
);

/** An agreement the team recorded instead of the client's decision in the portal. Append-only. */
export const recordedAgreements = appSchema.table(
  "recorded_agreements",
  {
    id: bigint("id", { mode: "number" })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").notNull(),
    revisionId: bigint("revision_id", { mode: "number" })
      .notNull()
      .references(() => changeOrderRevisions.id, { onDelete: "cascade" }),
    method: text("method").$type<AgreementMethod>().notNull(),
    agreedOn: date("agreed_on").notNull(),
    note: text("note"),
    revisionContentHash: text("revision_content_hash").notNull(),
    recordedBy: uuid("recorded_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("recorded_agreements_revision_uidx").on(table.revisionId),
    index("recorded_agreements_project_idx").on(table.projectId),
  ],
);

export const featureRequestStatus = appSchema.enum("feature_request_status", [
  "received",
  "reviewing",
  "planned",
  "in_progress",
  "released",
  "declined",
]);

/** "Заяви функция": what a company misses in Pakto. Each company sees only its own; the platform admin sees all. */
export const featureRequests = appSchema.table(
  "feature_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    number: bigint("number", { mode: "number" })
      .notNull()
      .generatedAlwaysAsIdentity(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    authorUserId: uuid("author_user_id").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    module: text("module", {
      enum: [
        "projects",
        "offers",
        "tasks",
        "finance",
        "catalog",
        "portal",
        "other",
      ],
    }).notNull(),
    imagePath: text("image_path"),
    status: featureRequestStatus("status").notNull().default("received"),
    dueOn: date("due_on"),
    reply: text("reply"),
    repliedAt: timestamp("replied_at", { withTimezone: true }),
    internalNote: text("internal_note"),
    mergedIntoId: uuid("merged_into_id").references(
      (): AnyPgColumn => featureRequests.id,
      { onDelete: "set null" },
    ),
    releaseTitle: text("release_title"),
    releaseWhere: text("release_where"),
    // Released only for the company that asked: not in "what's new" for the others.
    releasePrivate: boolean("release_private").notNull().default(false),
    releasedAt: timestamp("released_at", { withTimezone: true }),
    seenAt: timestamp("seen_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("feature_requests_number_idx").on(table.number),
    index("feature_requests_org_created_idx").on(
      table.organizationId,
      table.createdAt.desc(),
    ),
    index("feature_requests_status_idx").on(
      table.status,
      table.createdAt.desc(),
    ),
    index("feature_requests_merged_idx")
      .on(table.mergedIntoId)
      .where(sql`${table.mergedIntoId} is not null`),
    index("feature_requests_released_idx")
      .on(table.releasedAt)
      .where(
        sql`${table.releasedAt} is not null and ${table.mergedIntoId} is null`,
      ),
  ],
);

/** Status history of a feature request. Append-only. */
export const featureRequestEvents = appSchema.table(
  "feature_request_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => featureRequests.id, { onDelete: "cascade" }),
    status: featureRequestStatus("status").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("feature_request_events_request_idx").on(
      table.requestId,
      table.createdAt,
    ),
  ],
);

/* Law firms and the calendar (db/migrations/20261202110000_calendar_cases.sql). */

export type CalendarEventKind =
  "hearing" | "deadline" | "meeting" | "task" | "other";
export type CalendarEventStatus =
  "scheduled" | "done" | "postponed" | "cancelled";
export type ReminderRecipient = "assignee" | "team" | "client";
export type CaseKind =
  | "civil"
  | "commercial"
  | "administrative"
  | "admin_penal"
  | "criminal"
  | "enforcement"
  | "advice"
  | "other";
export type ProceedingInstance =
  "first" | "appeal" | "cassation" | "enforcement" | "pretrial" | "other";
export type ProceedingStatus = "pending" | "suspended" | "decided" | "closed";

export const caseProceedings = appSchema.table(
  "case_proceedings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(1),
    instance: text("instance").$type<ProceedingInstance>().notNull(),
    court: text("court"),
    caseNumber: text("case_number"),
    panel: text("panel"),
    status: text("status")
      .$type<ProceedingStatus>()
      .notNull()
      .default("pending"),
    /** "Обявено за решаване": the hearings are over and the court owes its decision. Only while pending. */
    reservedOn: date("reserved_on"),
    /** The link to the case in ЕПЕП's public lookup (court, kind, number and year find it there). */
    epepCourtId: integer("epep_court_id"),
    epepCaseKindId: integer("epep_case_kind_id"),
    epepRegNumber: integer("epep_reg_number"),
    epepRegYear: integer("epep_reg_year"),
    epepGid: uuid("epep_gid"),
    epepJudge: text("epep_judge"),
    epepLinkedBy: uuid("epep_linked_by"),
    epepSyncedAt: timestamp("epep_synced_at", { withTimezone: true }),
    /** The last time it was asked for, also when the answer was a failure. */
    epepCheckedAt: timestamp("epep_checked_at", { withTimezone: true }),
    epepSyncError: text("epep_sync_error"),
    epepFailCount: integer("epep_fail_count").notNull().default(0),
    /** A filed claim without a case number yet: ЕПЕП is asked by the incoming number until the case is formed. */
    epepFilingCourtId: integer("epep_filing_court_id"),
    epepFilingKindId: integer("epep_filing_kind_id"),
    epepFilingNumber: integer("epep_filing_number"),
    epepFilingYear: integer("epep_filing_year"),
    epepFilingSince: timestamp("epep_filing_since", { withTimezone: true }),
    epepFilingCheckedAt: timestamp("epep_filing_checked_at", {
      withTimezone: true,
    }),
    epepFilingNote: text("epep_filing_note"),
    ...timestamps,
  },
  (table) => [
    index("case_proceedings_project_idx").on(table.projectId, table.position),
  ],
);

export type DocumentRequestStatus =
  "open" | "received" | "accepted" | "cancelled";

/** "Поискай документ": what the firm needs from the client; the client uploads it in the portal. */
export const documentRequests = appSchema.table(
  "document_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    note: text("note"),
    dueOn: date("due_on"),
    status: text("status")
      .$type<DocumentRequestStatus>()
      .notNull()
      .default("open"),
    returnReason: text("return_reason"),
    documentId: uuid("document_id").references(() => projectDocuments.id, {
      onDelete: "set null",
    }),
    createdBy: uuid("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    receivedAt: timestamp("received_at", { withTimezone: true }),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    remindedAt: timestamp("reminded_at", { withTimezone: true }),
  },
  (table) => [
    index("document_requests_project_idx").on(table.projectId, table.createdAt),
    index("document_requests_open_idx")
      .on(table.organizationId, table.status)
      .where(sql`${table.status} in ('open', 'received')`),
  ],
);

export type CaseLinkKind = "higher_instance" | "private_appeal" | "other";

/** Two separate cases that belong together: `projectId` is the later case (appeal), `relatedProjectId` the earlier. */
export const caseLinks = appSchema.table(
  "case_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    relatedProjectId: uuid("related_project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    kind: text("kind").$type<CaseLinkKind>().notNull(),
    appealedAct: text("appealed_act"),
    createdBy: uuid("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("case_links_project_id_related_project_id_key").on(
      table.projectId,
      table.relatedProjectId,
    ),
    index("case_links_related_idx").on(table.relatedProjectId),
  ],
);

export type CasePartyRole = "opponent" | "third_party" | "other";

/** "Страни" in the case file: the opposing side and third parties. Staff only, never in the portal. */
export const caseParties = appSchema.table(
  "case_parties",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    role: text("role").$type<CasePartyRole>().notNull(),
    name: text("name").notNull(),
    eik: text("eik"),
    address: text("address"),
    notes: text("notes"),
    createdBy: uuid("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("case_parties_project_idx").on(table.projectId)],
);

/** Legal interest per half-year: БНБ ОЛП + 10 until 2025, ECB main refinancing rate + 8 from 2026. */
export const legalInterestRates = appSchema.table("legal_interest_rates", {
  periodStart: date("period_start").primaryKey(),
  baseRate: numeric("base_rate", { precision: 6, scale: 3 }).notNull(),
  margin: numeric("margin", { precision: 5, scale: 2 }).notNull(),
  source: text("source").$type<"bnb" | "ecb">().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type RegistryStatus =
  "active" | "liquidation" | "insolvency" | "deleted" | "unknown";

/** The last known state of a company in the Commercial Register (public data, shared by all firms). */
export const registryCompanies = appSchema.table("registry_companies", {
  eik: text("eik").primaryKey(),
  name: text("name"),
  legalForm: text("legal_form"),
  seat: text("seat"),
  managers: text("managers")
    .array()
    .notNull()
    .default(sql`'{}'`),
  status: text("status").$type<RegistryStatus>().notNull().default("active"),
  checkedAt: timestamp("checked_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  changedOn: date("changed_on"),
});

export type RegistryAlertKind =
  | "insolvency"
  | "liquidation"
  | "deleted"
  | "managers"
  | "name"
  | "seat"
  | "other";

/** A change in the Commercial Register for a company in one of the firm's cases. */
export const registryAlerts = appSchema.table(
  "registry_alerts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    eik: text("eik").notNull(),
    kind: text("kind").$type<RegistryAlertKind>().notNull(),
    summary: text("summary").notNull(),
    registryDate: date("registry_date").notNull(),
    projectIds: uuid("project_ids")
      .array()
      .notNull()
      .default(sql`'{}'`),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("registry_alerts_organization_id_eik_kind_registry_date_key").on(
      table.organizationId,
      table.eik,
      table.kind,
      table.registryDate,
    ),
    index("registry_alerts_org_idx").on(table.organizationId, table.createdAt),
  ],
);

/** Daily Commercial Register files read from data.egov.bg. No longer written: data.egov.bg refuses the server (see registry/monitor.ts). */
export const registryFeedDays = appSchema.table("registry_feed_days", {
  day: date("day").primaryKey(),
  resourceUri: text("resource_uri").notNull(),
  records: integer("records").notNull().default(0),
  matched: integer("matched").notNull().default(0),
  processedAt: timestamp("processed_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const epepHearings = appSchema.table(
  "epep_hearings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    proceedingId: uuid("proceeding_id")
      .notNull()
      .references(() => caseProceedings.id, { onDelete: "cascade" }),
    epepGid: uuid("epep_gid").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    hearingType: text("hearing_type"),
    result: text("result"),
    isCanceled: boolean("is_canceled").notNull().default(false),
    courtRoom: text("court_room"),
    calendarEventId: uuid("calendar_event_id").references(
      (): AnyPgColumn => calendarEvents.id,
      { onDelete: "set null" },
    ),
    ...timestamps,
  },
  (table) => [unique().on(table.proceedingId, table.epepGid)],
);

export type ActServiceState = "waiting" | "deadline" | "dismissed";

export const epepActs = appSchema.table(
  "epep_acts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    proceedingId: uuid("proceeding_id")
      .notNull()
      .references(() => caseProceedings.id, { onDelete: "cascade" }),
    epepGid: uuid("epep_gid").notNull(),
    kind: text("kind"),
    number: text("number"),
    signedOn: date("signed_on"),
    inPowerOn: date("in_power_on"),
    /** "Връчено ли ти е?": null for the history and for acts that carry no deadline. */
    serviceState: text("service_state").$type<ActServiceState>(),
    servedOn: date("served_on"),
    askAgainOn: date("ask_again_on"),
    deadlineEventId: uuid("deadline_event_id").references(
      (): AnyPgColumn => calendarEvents.id,
      { onDelete: "set null" },
    ),
    /** The published text: "saved" has a document, "missing" is not published (yet). */
    fileState: text("file_state").$type<"saved" | "missing">(),
    fileCheckedAt: timestamp("file_checked_at", { withTimezone: true }),
    fileTries: integer("file_tries").notNull().default(0),
    documentId: uuid("document_id").references(
      (): AnyPgColumn => projectDocuments.id,
      { onDelete: "set null" },
    ),
    bodyText: text("body_text"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique().on(table.proceedingId, table.epepGid),
    index("epep_acts_proceeding_idx").on(
      table.proceedingId,
      table.signedOn.desc(),
    ),
    index("epep_acts_waiting_idx")
      .on(table.organizationId, table.askAgainOn)
      .where(sql`${table.serviceState} = 'waiting'`),
  ],
);

export const epepCourts = appSchema.table("epep_courts", {
  id: integer("id").primaryKey(),
  name: text("name").notNull(),
  refreshedAt: timestamp("refreshed_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const epepCaseKinds = appSchema.table("epep_case_kinds", {
  id: integer("id").primaryKey(),
  name: text("name").notNull(),
  refreshedAt: timestamp("refreshed_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const caseCustomKinds = appSchema.table(
  "case_custom_kinds",
  {
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.organizationId, table.name] })],
);

export const caseDetails = appSchema.table("case_details", {
  projectId: uuid("project_id")
    .primaryKey()
    .references(() => projects.id, { onDelete: "cascade" }),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  caseKind: text("case_kind").$type<CaseKind>().notNull().default("civil"),
  // The firm's own kind, written by the lawyer, when caseKind is "other".
  customKind: text("custom_kind"),
  /** "Клиентът вижда заседанията от съда". */
  shareHearings: boolean("share_hearings").notNull().default(false),
  /** When "Списък по чл. 80 ГПК" was last made. */
  costsListedAt: timestamp("costs_listed_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const calendarEvents = appSchema.table(
  "calendar_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, {
      onDelete: "cascade",
    }),
    proceedingId: uuid("proceeding_id").references(() => caseProceedings.id, {
      onDelete: "set null",
    }),
    kind: text("kind").$type<CalendarEventKind>().notNull(),
    title: text("title").notNull(),
    location: text("location"),
    notes: text("notes"),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    allDay: boolean("all_day").notNull().default(false),
    /** Who the event is for; null = the whole team. */
    assigneeUserId: uuid("assignee_user_id"),
    createdBy: uuid("created_by").notNull(),
    /** Shown in the client portal and allowed in client reminders. */
    clientVisible: boolean("client_visible").notNull().default(false),
    /** Private matter of the assignee: nobody else in the firm sees it, and it has no case. */
    personal: boolean("personal").notNull().default(false),
    status: text("status")
      .$type<CalendarEventStatus>()
      .notNull()
      .default("scheduled"),
    outcomeNote: text("outcome_note"),
    /** The reminder for the list under чл. 80 ГПК went out for this hearing. */
    costsRemindedAt: timestamp("costs_reminded_at", { withTimezone: true }),
    postponedToId: uuid("postponed_to_id").references(
      (): AnyPgColumn => calendarEvents.id,
      { onDelete: "set null" },
    ),
    /** Shared by the occurrences of a repeating event. */
    seriesId: uuid("series_id"),
    ...timestamps,
  },
  (table) => [
    index("calendar_events_series_idx")
      .on(table.seriesId, table.startsAt)
      .where(sql`${table.seriesId} is not null`),
    index("calendar_events_org_start_idx").on(
      table.organizationId,
      table.startsAt,
    ),
    index("calendar_events_project_idx")
      .on(table.projectId, table.startsAt)
      .where(sql`${table.projectId} is not null`),
  ],
);

export const calendarReminders = appSchema.table(
  "calendar_reminders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => calendarEvents.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    offsetMinutes: integer("offset_minutes").notNull(),
    recipient: text("recipient").$type<ReminderRecipient>().notNull(),
    sendAt: timestamp("send_at", { withTimezone: true }).notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    /** How the reminder ended once claimed: sent, skipped (outcome_note says why) or failed. */
    outcome: text("outcome").$type<"sent" | "skipped" | "failed">(),
    outcomeNote: text("outcome_note"),
    attempts: integer("attempts").notNull().default(0),
  },
  (table) => [
    unique("calendar_reminders_event_id_offset_minutes_recipient_key").on(
      table.eventId,
      table.offsetMinutes,
      table.recipient,
    ),
    index("calendar_reminders_due_idx")
      .on(table.sendAt)
      .where(sql`${table.sentAt} is null`),
  ],
);

export const calendarFeeds = appSchema.table(
  "calendar_feeds",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (table) => [
    index("calendar_feeds_user_idx")
      .on(table.organizationId, table.userId)
      .where(sql`${table.revokedAt} is null`),
  ],
);

export const morningDigests = appSchema.table(
  "morning_digests",
  {
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull(),
    digestDate: date("digest_date").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({
      columns: [table.organizationId, table.userId, table.digestDate],
    }),
  ],
);

/** Who already got the 07:30 notification "Днес" on the phone that day. */
export const morningPushes = appSchema.table(
  "morning_pushes",
  {
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    pushDate: date("push_date").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({
      columns: [table.organizationId, table.userId, table.pushDate],
    }),
  ],
);

export const projectDocuments = appSchema.table(
  "project_documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    folder: text("folder").notNull().default(""),
    name: text("name").notNull(),
    /** Key in the project-documents bucket: <organization_id>/<project_id>/<id>.<ext> */
    storagePath: text("storage_path").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    version: integer("version").notNull().default(1),
    replacesId: uuid("replaces_id").references(
      (): AnyPgColumn => projectDocuments.id,
      { onDelete: "set null" },
    ),
    isLatest: boolean("is_latest").notNull().default(true),
    uploadedByUserId: uuid("uploaded_by_user_id"),
    uploadedByContactId: uuid("uploaded_by_contact_id"),
    clientVisible: boolean("client_visible").notNull().default(false),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("project_documents_project_idx")
      .on(table.projectId, table.folder, table.name)
      .where(sql`${table.deletedAt} is null`),
    index("project_documents_org_idx")
      .on(table.organizationId)
      .where(sql`${table.deletedAt} is null`),
  ],
);

export type CaseAccessAction =
  | "open"
  | "view_file"
  | "download_file"
  | "download_all"
  | "portal_open"
  | "portal_file";

/** "Кой е отварял делото": append-only (a trigger), kept 12 months. */
export const caseAccessLog = appSchema.table(
  "case_access_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    userId: uuid("user_id"),
    contactId: uuid("contact_id"),
    action: text("action").$type<CaseAccessAction>().notNull(),
    detail: text("detail"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("case_access_log_project_idx").on(
      table.projectId,
      table.createdAt.desc(),
    ),
    index("case_access_log_age_idx").on(table.createdAt),
  ],
);

export type CaseCostKind = "fee" | "state_fee" | "expert" | "other";

/** "Разноски": what the client paid for the case, for the list under чл. 80 ГПК. */
export const caseCosts = appSchema.table(
  "case_costs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    kind: text("kind").$type<CaseCostKind>().notNull(),
    title: text("title").notNull(),
    amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
    paidOn: date("paid_on"),
    documentId: uuid("document_id").references(() => projectDocuments.id, {
      onDelete: "set null",
    }),
    createdBy: uuid("created_by").notNull(),
    ...timestamps,
  },
  (table) => [
    index("case_costs_project_idx").on(table.projectId, table.createdAt),
  ],
);

export type OutreachRecipientStatus =
  "pending" | "sending" | "sent" | "bounced" | "unsub" | "skipped_invalid";

/** A cold email campaign run from /app/admin/outreach (src/modules/outreach). */
export const outreachCampaigns = appSchema.table("outreach_campaigns", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  status: text("status", { enum: ["paused", "running"] })
    .notNull()
    .default("paused"),
  dailyLimit: integer("daily_limit").notNull().default(500),
  windowStartHour: integer("window_start_hour").notNull().default(9),
  windowEndHour: integer("window_end_hour").notNull().default(18),
  stopReason: text("stop_reason"),
  /** Slug of the campaign this one waits for; cleared once it starts or is started or paused by hand. */
  startAfter: text("start_after"),
  lastTickAt: timestamp("last_tick_at", { withTimezone: true }),
  lastCheckAt: timestamp("last_check_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const outreachRecipients = appSchema.table(
  "outreach_recipients",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => outreachCampaigns.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    name: text("name").notNull().default(""),
    email: text("email").notNull(),
    status: text("status")
      .$type<OutreachRecipientStatus>()
      .notNull()
      .default("pending"),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("outreach_recipients_campaign_id_email_key").on(
      table.campaignId,
      table.email,
    ),
    index("outreach_recipients_next_idx")
      .on(table.campaignId, table.position)
      .where(sql`${table.status} = 'pending'`),
    index("outreach_recipients_sent_idx")
      .on(table.campaignId, table.sentAt)
      .where(sql`${table.sentAt} is not null`),
  ],
);

/** The holiday survey in the app: one row per person; a null rating means they closed it without answering. */
export const surveyResponses = appSchema.table(
  "survey_responses",
  {
    survey: text("survey").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    rating: smallint("rating"),
    areas: text("areas").array().notNull().default([]),
    comment: text("comment"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.survey, table.userId] }),
    index("survey_responses_organization_idx").on(table.organizationId),
  ],
);
