import "server-only";

import { and, eq, inArray, isNull, sql } from "drizzle-orm";

import { getDatabase } from "@/db";
import {
  catalogItems,
  changeOrderLineItems,
  lineItemCosts,
  organizationMembers,
} from "@/db/schema";
import { can } from "@/lib/authz/permissions";
import { seesAllProjects } from "@/lib/authz/project-access";
import type { TenantContext } from "@/lib/authz/tenant-context";
import { formatAmount } from "@/lib/money";
import { money } from "@/modules/change-orders/pricing";
import { notifyUsers } from "@/modules/notifications/staff";

/*
 * Purchase prices ("на каква цена купуваш") and what a price rise does to the offers already sent.
 *
 * A catalog item may carry `unit_cost`. Offer lines that came from the catalog (picked, or with the same
 * name) are linked to it in `line_item_costs` together with the purchase price at that moment. When the
 * price rises later, the offers that are still open (waiting for the client, or agreed and not handed
 * over) earn less: `(new − old) × quantity`. Nothing here is ever shown to the client.
 */

type Executor = Pick<
  ReturnType<typeof getDatabase>,
  "select" | "insert" | "update" | "execute"
>;

const nameKey = (value: string) => value.trim().toLocaleLowerCase("bg-BG");

/** Who may see purchase prices and profit: the module is on and the person sees finances. */
export function seesCosts(context: TenantContext) {
  return (
    context.features.catalog &&
    context.features.vertical !== "legal" &&
    can(context, "finance.view")
  );
}

/**
 * Links the lines of a freshly written offer version to catalog items: by the item picked in the
 * editor, else by the same name. Each link keeps the item's current purchase price as its baseline.
 */
export async function linkRevisionLines(
  tx: Executor,
  organizationId: string,
  revisionId: number,
  picked: Array<string | undefined>,
) {
  const lines = await tx
    .select({
      id: changeOrderLineItems.id,
      position: changeOrderLineItems.position,
      description: changeOrderLineItems.description,
    })
    .from(changeOrderLineItems)
    .where(eq(changeOrderLineItems.revisionId, revisionId));
  if (!lines.length) return;
  const items = await tx
    .select({
      id: catalogItems.id,
      name: catalogItems.name,
      unitCost: catalogItems.unitCost,
    })
    .from(catalogItems)
    .where(
      and(
        eq(catalogItems.organizationId, organizationId),
        isNull(catalogItems.archivedAt),
      ),
    );
  if (!items.length) return;
  const byId = new Map(items.map((item) => [item.id, item]));
  const byName = new Map(items.map((item) => [nameKey(item.name), item]));
  const rows = lines.flatMap((line) => {
    const pickedId = picked[line.position - 1];
    const item =
      (pickedId ? byId.get(pickedId) : undefined) ??
      byName.get(nameKey(line.description));
    return item
      ? [
          {
            lineItemId: line.id,
            organizationId,
            catalogItemId: item.id,
            unitCost: item.unitCost,
          },
        ]
      : [];
  });
  if (rows.length)
    await tx.insert(lineItemCosts).values(rows).onConflictDoNothing();
}

/** The open version of every offer: the one waiting for the client, else the agreed one until the work is handed over. */
function activeOffersSql(
  organizationId: string,
  filter: { changeOrderId?: string; userId?: string; projectIds?: string[] },
) {
  return sql`
    select co.id as offer_id, co.project_id, co.sequence_number, p.name as project_name, co.current_revision_id,
      case when cur.status in ('sent', 'viewed', 'changes_requested') then cur.id else co.approved_revision_id end as revision_id,
      (cur.status in ('sent', 'viewed', 'changes_requested')) as pending
    from app.change_orders co
    join app.projects p on p.id = co.project_id
    join app.change_order_revisions cur on cur.id = co.current_revision_id
    where co.organization_id = ${organizationId}
      and co.document_kind = 'offer' and co.archived_at is null and co.lifecycle_status <> 'canceled'
      and p.status = 'active' and p.archived_at is null
      and (cur.status in ('sent', 'viewed', 'changes_requested')
        or (co.approved_revision_id is not null
          and coalesce((select a.kind from app.offer_acceptances a where a.offer_id = co.id order by a.created_at desc limit 1), '') <> 'accepted'))
      ${filter.changeOrderId ? sql`and co.id = ${filter.changeOrderId}` : sql``}
      ${filter.userId ? sql`and exists (select 1 from app.project_members pm where pm.project_id = co.project_id and pm.user_id = ${filter.userId})` : sql``}
  `;
}

export type CostLine = {
  lineItemId: number;
  description: string;
  quantity: number;
  unit: string | null;
  unitPrice: number;
  catalogItemId: string;
  itemName: string;
  /** Purchase price when the offer was written (or when the price was first entered). */
  baseCost: number;
  currentCost: number;
  /** Profit lost on this line: (current − base) × quantity. */
  loss: number;
};

export type CostAlert = {
  offerId: string;
  projectId: string;
  projectName: string;
  sequenceNumber: number;
  title: string;
  currency: string;
  /** The version the client has (true) or the agreed one in force (false). */
  pending: boolean;
  revisionId: number;
  /** The open version is also the one the editor would revise (no newer draft in between). */
  revisable: boolean;
  /** Lines whose purchase price rose since the offer was written (and the firm did not accept it). */
  raised: CostLine[];
  loss: number;
  /** Profit in % over the lines with a purchase price, before and after the rise. */
  marginBefore: number | null;
  marginNow: number | null;
  /** Every line of the version with its purchase price, for the table on the offer page. */
  lines: Array<{
    lineItemId: number;
    description: string;
    quantity: number;
    unitPrice: number;
    unitCost: number | null;
    margin: number | null;
    raisedBy: number | null;
  }>;
};

type Row = {
  offer_id: string;
  project_id: string;
  sequence_number: number | string;
  project_name: string;
  current_revision_id: number | string;
  revision_id: number | string;
  pending: boolean;
  title: string;
  subtotal: string;
  currency: string;
  line_id: number | string;
  description: string;
  quantity: string;
  unit: string | null;
  unit_price: string;
  line_total: string;
  catalog_item_id: string | null;
  item_name: string | null;
  base_cost: string | null;
  acknowledged_cost: string | null;
  current_cost: string | null;
};

/** Open offers whose purchase prices rose. With `changeOrderId`, that one offer (raised or not, for its table). */
async function loadAlerts(
  organizationId: string,
  filter: { changeOrderId?: string; userId?: string; includeQuiet?: boolean },
): Promise<CostAlert[]> {
  const rows = await getDatabase().execute<Row>(sql`
    with active as (${activeOffersSql(organizationId, filter)})
    select a.offer_id, a.project_id, a.sequence_number, a.project_name, a.current_revision_id, a.revision_id, a.pending,
      r.title, r.subtotal, r.currency,
      li.id as line_id, li.description, li.quantity, li.unit, li.unit_price, li.line_total,
      ci.id as catalog_item_id, ci.name as item_name, lc.unit_cost as base_cost, lc.acknowledged_cost, ci.unit_cost as current_cost
    from active a
    join app.change_order_revisions r on r.id = a.revision_id
    join app.change_order_line_items li on li.revision_id = r.id
    left join app.line_item_costs lc on lc.line_item_id = li.id
    left join app.catalog_items ci on ci.id = lc.catalog_item_id
    ${
      filter.includeQuiet
        ? sql``
        : sql`where exists (
      select 1 from app.change_order_line_items li2
      join app.line_item_costs lc2 on lc2.line_item_id = li2.id
      join app.catalog_items ci2 on ci2.id = lc2.catalog_item_id
      where li2.revision_id = a.revision_id and ci2.unit_cost > coalesce(lc2.acknowledged_cost, lc2.unit_cost)
    )`
    }
    order by a.offer_id, li.position
  `);
  const offers = new Map<string, Row[]>();
  for (const row of rows)
    offers.set(row.offer_id, [...(offers.get(row.offer_id) ?? []), row]);
  return [...offers.values()]
    .map(toAlert)
    .filter((alert) => filter.includeQuiet || alert.raised.length > 0)
    .sort((a, b) => b.loss - a.loss);
}

function toAlert(rows: Row[]): CostAlert {
  const head = rows[0]!;
  const gross = rows.reduce((sum, row) => sum + Number(row.line_total), 0);
  // The offer discount lowers every line alike; VAT is not profit.
  const factor = gross > 0 ? Number(head.subtotal) / gross : 1;
  let revenue = 0;
  let costBefore = 0;
  let costNow = 0;
  const raised: CostLine[] = [];
  const lines = rows.map((row) => {
    const quantity = Number(row.quantity);
    const unitPrice = Number(row.unit_price);
    const current =
      row.current_cost === null || row.catalog_item_id === null
        ? null
        : Number(row.current_cost);
    const base = row.base_cost === null ? current : Number(row.base_cost);
    let margin: number | null = null;
    let raisedBy: number | null = null;
    if (current !== null && base !== null) {
      const lineRevenue = Number(row.line_total) * factor;
      revenue += lineRevenue;
      costBefore += base * quantity;
      costNow += current * quantity;
      margin =
        lineRevenue > 0
          ? ((lineRevenue - current * quantity) / lineRevenue) * 100
          : null;
      const accepted =
        row.acknowledged_cost === null ? base : Number(row.acknowledged_cost);
      if (current > accepted && current > base) {
        raisedBy = money(current - base);
        raised.push({
          lineItemId: Number(row.line_id),
          description: row.description,
          quantity,
          unit: row.unit,
          unitPrice,
          catalogItemId: row.catalog_item_id!,
          itemName: row.item_name ?? row.description,
          baseCost: base,
          currentCost: current,
          loss: money((current - base) * quantity),
        });
      }
    }
    return {
      lineItemId: Number(row.line_id),
      description: row.description,
      quantity,
      unitPrice,
      unitCost: current,
      margin,
      raisedBy,
    };
  });
  return {
    offerId: head.offer_id,
    projectId: head.project_id,
    projectName: head.project_name,
    sequenceNumber: Number(head.sequence_number),
    title: head.title,
    currency: head.currency,
    pending: head.pending,
    revisionId: Number(head.revision_id),
    revisable: Number(head.revision_id) === Number(head.current_revision_id),
    raised,
    loss: money(raised.reduce((sum, line) => sum + line.loss, 0)),
    marginBefore: revenue > 0 ? ((revenue - costBefore) / revenue) * 100 : null,
    marginNow: revenue > 0 ? ((revenue - costNow) / revenue) * 100 : null,
    lines,
  };
}

/** Open offers the person can see that earn less after a price rise, biggest loss first. */
export async function listCostAlerts(context: TenantContext) {
  if (!seesCosts(context)) return [];
  return loadAlerts(context.organizationId, {
    userId: seesAllProjects(context) ? undefined : context.userId,
  });
}

/** The purchase-price picture of one offer, for its page. Null when there is nothing to show. */
export async function getOfferCosts(
  context: TenantContext,
  changeOrderId: string,
) {
  if (!seesCosts(context)) return null;
  const [alert] = await loadAlerts(context.organizationId, {
    changeOrderId,
    includeQuiet: true,
  });
  return alert && alert.lines.some((line) => line.unitCost !== null)
    ? alert
    : null;
}

/** The materials behind the alerts: what each costs now, how many offers it touches and the profit lost. */
export function groupByItem(alerts: CostAlert[]) {
  const items = new Map<
    string,
    {
      id: string;
      name: string;
      from: number;
      to: number;
      offers: Set<string>;
      loss: number;
    }
  >();
  for (const alert of alerts) {
    for (const line of alert.raised) {
      const item = items.get(line.catalogItemId) ?? {
        id: line.catalogItemId,
        name: line.itemName,
        from: line.baseCost,
        to: line.currentCost,
        offers: new Set<string>(),
        loss: 0,
      };
      item.from = Math.min(item.from, line.baseCost);
      item.offers.add(alert.offerId);
      item.loss = money(item.loss + line.loss);
      items.set(line.catalogItemId, item);
    }
  }
  return [...items.values()]
    .map((item) => ({ ...item, offers: item.offers.size }))
    .sort((a, b) => b.loss - a.loss);
}

/**
 * New unit prices for "Подготви оферта с новите цени": each raised line goes up by exactly what the
 * purchase price went up, so the profit per unit is what it was when the offer was written.
 */
export function repricedLines(alert: CostAlert) {
  return new Map(
    alert.raised.map((line) => [
      line.lineItemId,
      money(line.unitPrice + line.currentCost - line.baseCost),
    ]),
  );
}

export type CostChange = {
  id: string;
  name: string;
  before: number | null;
  after: number | null;
};

/**
 * After purchase prices were saved (one item or a price list): a first price becomes the baseline of
 * the open offers that use the item, and a rise is announced to the people who see finances.
 */
export async function afterCostsChanged(
  context: TenantContext,
  changes: CostChange[],
) {
  const db = getDatabase();
  const first = changes.filter(
    (change) => change.before === null && change.after !== null,
  );
  for (const change of first) {
    await db
      .update(lineItemCosts)
      .set({ unitCost: change.after!.toFixed(2) })
      .where(
        and(
          eq(lineItemCosts.catalogItemId, change.id),
          isNull(lineItemCosts.unitCost),
        ),
      );
  }
  if (first.length)
    await linkOpenLines(
      context.organizationId,
      first.map((change) => change.id),
    );

  const rose = changes.filter(
    (change) =>
      change.before !== null &&
      change.after !== null &&
      change.after > change.before,
  );
  if (!rose.length) return;
  const ids = new Set(rose.map((change) => change.id));
  const alerts = (await loadAlerts(context.organizationId, {}))
    .map((alert) => ({
      ...alert,
      raised: alert.raised.filter((line) => ids.has(line.catalogItemId)),
    }))
    .filter((alert) => alert.raised.length);
  if (!alerts.length) return;
  const loss = money(
    alerts.reduce(
      (sum, alert) =>
        sum + alert.raised.reduce((total, line) => total + line.loss, 0),
      0,
    ),
  );
  const offers = alerts.length;
  const what =
    rose.length === 1
      ? `„${rose[0]!.name}“ поскъпна`
      : `${rose.length} материала поскъпнаха`;
  const recipients = await db
    .select({
      userId: organizationMembers.userId,
      role: organizationMembers.role,
      permissions: organizationMembers.permissions,
    })
    .from(organizationMembers)
    .where(
      and(
        eq(organizationMembers.organizationId, context.organizationId),
        eq(organizationMembers.status, "active"),
      ),
    );
  await notifyUsers(
    db,
    recipients
      .filter(
        (member) =>
          member.userId !== context.userId && can(member, "finance.view"),
      )
      .map((member) => member.userId),
    {
      organizationId: context.organizationId,
      eventType: "purchase_price_rose",
      title: `${what}: в ${offers === 1 ? "1 оферта" : `${offers} оферти`} ще спечелиш с ${formatAmount(loss.toFixed(2))} € по-малко`,
      body: "Виж кои са и подготви оферта с новите цени.",
      href: "/app#cost-alerts",
    },
  );
}

/**
 * Lines of open offers written before the item had a purchase price, matched by name: linked with
 * today's price as their baseline, so a later rise shows on them too.
 */
async function linkOpenLines(organizationId: string, itemIds: string[]) {
  const db = getDatabase();
  await db.execute(sql`
    insert into app.line_item_costs (line_item_id, organization_id, catalog_item_id, unit_cost)
    select li.id, ${organizationId}, ci.id, ci.unit_cost
    from (${activeOffersSql(organizationId, {})}) a
    join app.change_order_line_items li on li.revision_id = a.revision_id
    join app.catalog_items ci on ci.organization_id = ${organizationId} and ci.archived_at is null
      and lower(btrim(ci.name)) = lower(btrim(li.description))
    where ci.id in (${sql.join(
      itemIds.map((id) => sql`${id}::uuid`),
      sql`, `,
    )})
      and not exists (select 1 from app.line_item_costs lc where lc.line_item_id = li.id)
    on conflict do nothing
  `);
}

/** "Остави я така": the firm keeps the offer as it is at today's purchase prices; it is flagged again only if they rise further. */
export async function acknowledgeOfferCosts(
  organizationId: string,
  revisionId: number,
) {
  const db = getDatabase();
  const lines = await db
    .select({ id: changeOrderLineItems.id })
    .from(changeOrderLineItems)
    .where(eq(changeOrderLineItems.revisionId, revisionId));
  if (!lines.length) return;
  await db
    .update(lineItemCosts)
    .set({
      acknowledgedCost: sql`(select ${catalogItems.unitCost} from ${catalogItems} where ${catalogItems.id} = ${lineItemCosts.catalogItemId})`,
    })
    .where(
      and(
        eq(lineItemCosts.organizationId, organizationId),
        inArray(
          lineItemCosts.lineItemId,
          lines.map((line) => line.id),
        ),
      ),
    );
}

/** Which catalog item each line of a version came from, so a new version keeps the links. No prices. */
export async function lineCatalogLinks(revisionId: number) {
  const rows = await getDatabase()
    .select({
      lineItemId: lineItemCosts.lineItemId,
      catalogItemId: lineItemCosts.catalogItemId,
    })
    .from(lineItemCosts)
    .innerJoin(
      changeOrderLineItems,
      eq(changeOrderLineItems.id, lineItemCosts.lineItemId),
    )
    .where(eq(changeOrderLineItems.revisionId, revisionId));
  return new Map(rows.map((row) => [row.lineItemId, row.catalogItemId]));
}
