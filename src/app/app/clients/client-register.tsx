import { Building2, Mail, Phone, User } from "lucide-react";
import { redirect } from "next/navigation";

import { ClientStatusBadge } from "@/components/clients/client-status-badge";
import { AllStatusesHint } from "@/components/workspace/all-statuses-hint";
import {
  DataTable,
  DataTableSkeleton,
  type DataTableColumn,
} from "@/components/workspace/data-table";
import { ListPagination } from "@/components/workspace/list-filters";
import { EmptyState } from "@/components/workspace/page/page-shell";
import { RowSummary } from "@/components/workspace/row-summary";
import type { TenantContext } from "@/lib/authz/tenant-context";
import { lastPage, PAGE_SIZE, pageHref, pageOffset } from "@/lib/pagination";
import { clientKind, clientKindLabels } from "@/modules/clients/kind";
import { countClients } from "@/modules/clients/queries";
import {
  listClientRegister,
  seesClientFees,
  type ClientSort,
} from "@/modules/clients/register";

const label = "Клиенти";
/** Quieter lines between the rows, as in „Дела“. */
const tableClassName = "[&_tr]:border-hairline";
/** On a small laptop a long header takes two lines, so every column fits. */
const wrapHeader = "max-[90rem]:[&:is(th)]:whitespace-normal";

function registerColumns(fees: boolean): DataTableColumn[] {
  return [
    { id: "name", header: "Име", mobile: "primary" },
    // Where the table is narrower the icon before the name says it.
    {
      id: "kind",
      header: "Вид",
      className: "whitespace-nowrap max-[90rem]:hidden",
    },
    { id: "phone", header: "Телефон", className: "whitespace-nowrap" },
    { id: "email", header: "Имейл" },
    { id: "status", header: "Статус", skeleton: "badge" },
    {
      id: "cases",
      header: "Активни дела",
      className: `text-right ${wrapHeader}`,
    },
    ...(fees
      ? [
          {
            id: "unpaid",
            header: "Неплатени хонорари",
            className: `text-right whitespace-nowrap ${wrapHeader}`,
          },
        ]
      : []),
    {
      id: "activity",
      header: "Последна активност",
      className: `text-right whitespace-nowrap ${wrapHeader}`,
    },
  ];
}

const day = new Intl.DateTimeFormat("bg-BG", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "Europe/Sofia",
});
const euro = new Intl.NumberFormat("bg-BG", {
  style: "currency",
  currency: "EUR",
  useGrouping: "always",
});
/** "450 €" instead of "450,00 €", where the row is narrow. */
const wholeEuro = new Intl.NumberFormat("bg-BG", {
  style: "currency",
  currency: "EUR",
  useGrouping: "always",
  trailingZeroDisplay: "stripIfInteger",
});

type Client = Awaited<ReturnType<typeof listClientRegister>>[number];

const telHref = (phone: string) => `tel:${phone.replace(/\s+/g, "")}`;

const none = <span className="text-muted-foreground">—</span>;

function casesText(client: Client) {
  if (client.activeCases)
    return client.activeCases === 1
      ? "1 активно дело"
      : `${client.activeCases} активни дела`;
  return client.cases ? "Няма активни дела" : "Няма дела";
}

const contactButtonClassName =
  "flex size-11 items-center justify-center text-blue active:bg-muted";

/** On a phone: who it is and what is open, then a tap to write or call. */
function ClientSummary({
  client,
  showStatus,
}: {
  client: Client;
  showStatus: boolean;
}) {
  return (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1">
        <RowSummary
          title={<ClientName client={client} />}
          aside={
            client.archivedAt && client.unpaidMinor ? (
              <ClientStatusBadge archived />
            ) : undefined
          }
          detail={casesText(client)}
          state={
            client.unpaidMinor ? (
              <span className="font-medium text-warn-ink tabular-nums">
                {wholeEuro.format(client.unpaidMinor / 100)} неплатени
              </span>
            ) : showStatus ? (
              <ClientStatusBadge archived={Boolean(client.archivedAt)} />
            ) : null
          }
        />
      </div>
      {client.phone || client.email ? (
        <div className="-mr-3 flex shrink-0">
          {client.email ? (
            <a
              href={`mailto:${client.email}`}
              aria-label={`Имейл до ${client.name}`}
              className={contactButtonClassName}
            >
              <Mail className="size-5" />
            </a>
          ) : null}
          {client.phone ? (
            <a
              href={telHref(client.phone)}
              aria-label={`Обади се на ${client.name}`}
              className={contactButtonClassName}
            >
              <Phone className="size-5" />
            </a>
          ) : (
            <span className="size-11" />
          )}
        </div>
      ) : null}
    </div>
  );
}

function ClientName({ client }: { client: Client }) {
  const kind = clientKind(client);
  const Icon = kind === "company" ? Building2 : User;
  return (
    <span className="flex items-start gap-2">
      <Icon
        role="img"
        aria-label={clientKindLabels[kind]}
        className="mt-0.5 size-4 shrink-0 text-muted-foreground"
      />
      <span className="min-w-0">{client.name}</span>
    </span>
  );
}

export async function ClientRegister({
  context,
  query,
  status,
  sort,
  page,
  searchState,
}: {
  context: TenantContext;
  query: string;
  status: "active" | "archived" | "all";
  sort: ClientSort;
  page: number;
  searchState: Record<string, string>;
}) {
  const filters = {
    query,
    archived: status === "archived",
    all: status === "all",
  };
  const [clients, total, everything] = await Promise.all([
    listClientRegister(context, {
      ...filters,
      sort,
      limit: PAGE_SIZE,
      offset: pageOffset(page),
    }),
    countClients(context, filters),
    status === "active" ? countClients(context, { query, all: true }) : 0,
  ]);
  if (!clients.length && page > lastPage(total))
    redirect(pageHref("/app/clients", searchState, "page", lastPage(total)));
  const hint = (
    <AllStatusesHint
      count={everything - total}
      href={pageHref(
        "/app/clients",
        { ...searchState, status: "all" },
        "page",
        1,
      )}
    >
      архивираните
    </AllStatusesHint>
  );
  if (!clients.length)
    return query || status !== "active" || everything ? (
      <EmptyState
        title="Няма намерени клиенти"
        description="Опитай с друго име, имейл или телефон."
      >
        {hint}
      </EmptyState>
    ) : (
      <EmptyState
        title="Още няма клиенти"
        description="Добави клиент с „Нов клиент“ или направо с ново дело."
      />
    );
  const fees = seesClientFees(context);
  return (
    <>
      <DataTable
        label={label}
        columns={registerColumns(fees)}
        density="compact"
        className={tableClassName}
        rows={clients.map((client) => ({
          id: client.id,
          href: `/app/clients/${client.id}`,
          summary: (
            <ClientSummary client={client} showStatus={status !== "active"} />
          ),
          cells: [
            <div key="name" className="min-w-40 font-medium">
              <ClientName client={client} />
            </div>,
            <span key="kind" className="text-muted-foreground">
              {clientKind(client) === "company" ? "Юр. лице" : "Физ. лице"}
            </span>,
            client.phone ? (
              <a
                key="phone"
                href={telHref(client.phone)}
                className="tabular-nums hover:text-blue hover:underline"
              >
                {client.phone}
              </a>
            ) : (
              none
            ),
            client.email ? (
              <a
                key="email"
                href={`mailto:${client.email}`}
                title={client.email}
                className="block max-w-36 truncate hover:text-blue hover:underline min-[90rem]:max-w-48 min-[100rem]:max-w-72"
              >
                {client.email}
              </a>
            ) : (
              none
            ),
            <ClientStatusBadge
              key="status"
              archived={Boolean(client.archivedAt)}
            />,
            client.activeCases || none,
            ...(fees
              ? [
                  client.unpaidMinor ? (
                    <span
                      key="unpaid"
                      className="font-medium text-warn-ink tabular-nums"
                    >
                      {euro.format(client.unpaidMinor / 100)}
                    </span>
                  ) : (
                    none
                  ),
                ]
              : []),
            <span key="activity" className="text-muted-foreground tabular-nums">
              {day.format(client.lastActivityAt)}
            </span>,
          ],
        }))}
        footer={
          <ListPagination
            path="/app/clients"
            params={searchState}
            page={page}
            total={total}
          />
        }
      />
      {hint}
    </>
  );
}

export function ClientRegisterSkeleton({ fees = false }: { fees?: boolean }) {
  return (
    <DataTableSkeleton
      label={label}
      columns={registerColumns(fees)}
      density="compact"
      className={tableClassName}
    />
  );
}
