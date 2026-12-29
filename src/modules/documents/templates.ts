import "server-only";

import {
  AlignmentType,
  Document,
  Packer,
  Paragraph,
  TextRun,
  type ParagraphChild,
} from "docx";
import { and, asc, desc, eq } from "drizzle-orm";

import { getDatabase } from "@/db";
import {
  caseParties,
  caseProceedings,
  clients,
  organizations,
  profiles,
  projects,
} from "@/db/schema";
import { formatAmount } from "@/lib/money";
import { costKinds, type CaseCost } from "@/modules/cases/costs";

/**
 * "Създай документ": Word drafts filled from the case (client, parties, court and number, the lawyer). Every
 * gap the case does not know stays as dots to fill in Word. The texts are starting drafts, not legal advice.
 */

export type TemplateId =
  | "power_of_attorney"
  | "legal_services_contract"
  | "claim"
  | "court_request"
  | "payment_notice";

export const documentTemplates: {
  id: TemplateId;
  label: string;
  description: string;
  folder: string;
}[] = [
  {
    id: "power_of_attorney",
    label: "Пълномощно",
    description: "Клиентът упълномощава адвоката по делото.",
    folder: "Пълномощни и договори",
  },
  {
    id: "legal_services_contract",
    label: "Договор за правна защита и съдействие",
    description: "Между клиента и адвоката, с предмет и възнаграждение.",
    folder: "Пълномощни и договори",
  },
  {
    id: "claim",
    label: "Искова молба",
    description: "Шапка със съда, ищеца и ответника, и раздели за попълване.",
    folder: "Искове и жалби",
  },
  {
    id: "court_request",
    label: "Молба по делото",
    description: "До съда по номера на делото, от името на клиента.",
    folder: "Искове и жалби",
  },
  {
    id: "payment_notice",
    label: "Покана за доброволно изпълнение",
    description: "До длъжника (насрещната страна) преди съд.",
    folder: "Кореспонденция",
  },
];

const GAP = "……………………";

export type CaseFacts = {
  firm: string;
  lawyer: string;
  caseName: string;
  client: {
    name: string;
    eik: string | null;
    address: string | null;
    email: string | null;
    phone: string | null;
  };
  opponents: { name: string; eik: string | null; address: string | null }[];
  court: string | null;
  caseNumber: string | null;
};

export async function loadCaseFacts(
  organizationId: string,
  projectId: string,
  userId: string,
): Promise<CaseFacts | null> {
  const db = getDatabase();
  const [row] = await db
    .select({
      caseName: projects.name,
      firm: organizations.name,
      clientName: clients.name,
      clientEik: clients.eik,
      clientAddress: clients.address,
      clientEmail: clients.email,
      clientPhone: clients.phone,
    })
    .from(projects)
    .innerJoin(organizations, eq(organizations.id, projects.organizationId))
    .innerJoin(clients, eq(clients.id, projects.clientId))
    .where(
      and(
        eq(projects.id, projectId),
        eq(projects.organizationId, organizationId),
      ),
    )
    .limit(1);
  if (!row) return null;
  const [lawyer] = await db
    .select({ name: profiles.displayName })
    .from(profiles)
    .where(eq(profiles.id, userId))
    .limit(1);
  const opponents = await db
    .select({
      name: caseParties.name,
      eik: caseParties.eik,
      address: caseParties.address,
    })
    .from(caseParties)
    .where(
      and(
        eq(caseParties.projectId, projectId),
        eq(caseParties.organizationId, organizationId),
        eq(caseParties.role, "opponent"),
      ),
    )
    .orderBy(asc(caseParties.createdAt));
  const [proceeding] = await db
    .select({
      court: caseProceedings.court,
      caseNumber: caseProceedings.caseNumber,
    })
    .from(caseProceedings)
    .where(
      and(
        eq(caseProceedings.projectId, projectId),
        eq(caseProceedings.organizationId, organizationId),
      ),
    )
    .orderBy(desc(caseProceedings.position))
    .limit(1);
  return {
    firm: row.firm,
    lawyer: lawyer?.name ?? "",
    caseName: row.caseName,
    client: {
      name: row.clientName,
      eik: row.clientEik,
      address: row.clientAddress,
      email: row.clientEmail,
      phone: row.clientPhone,
    },
    opponents,
    court: proceeding?.court ?? null,
    caseNumber: proceeding?.caseNumber ?? null,
  };
}

// --- Building blocks ---------------------------------------------------------------------------------

type Line = string | ParagraphChild[];

function paragraph(
  content: Line,
  options: {
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
    bold?: boolean;
    after?: number;
    indent?: boolean;
    size?: number;
  } = {},
) {
  return new Paragraph({
    alignment: options.align ?? AlignmentType.JUSTIFIED,
    spacing: { after: options.after ?? 120, line: 300 },
    indent: options.indent ? { firstLine: 567 } : undefined,
    children:
      typeof content === "string"
        ? [
            new TextRun({
              text: content,
              bold: options.bold,
              size: options.size,
            }),
          ]
        : content,
  });
}

const bold = (text: string) => new TextRun({ text, bold: true });
const plain = (text: string) => new TextRun({ text });
const blank = () => paragraph("", { after: 0 });
const title = (text: string) =>
  paragraph(text, {
    align: AlignmentType.CENTER,
    bold: true,
    after: 240,
    size: 28,
  });

function today() {
  return new Intl.DateTimeFormat("bg-BG", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Europe/Sofia",
  })
    .format(new Date())
    .replace(/\s*г\.?$/, "");
}

/** "„Фирма“ ООД, ЕИК 123456789, със седалище и адрес на управление …" or a person's name and address. */
function partyLine(party: {
  name: string;
  eik: string | null;
  address: string | null;
}) {
  return party.eik
    ? `${party.name}, ЕИК ${party.eik}, със седалище и адрес на управление ${party.address || GAP}`
    : `${party.name}, ЕГН ${GAP}, с адрес ${party.address || GAP}`;
}

function lawyerLine(facts: CaseFacts) {
  return `адв. ${facts.lawyer || GAP}${facts.firm ? `, ${facts.firm}` : ""}`;
}

/** "гражданско дело № 1234/2026 по описа на Софийски районен съд"; the number as ЕПЕП writes it or as typed. */
function caseRef(facts: CaseFacts) {
  const number = facts.caseNumber?.trim();
  const named = number
    ? /дело/i.test(number)
      ? number.charAt(0).toLowerCase() + number.slice(1)
      : `дело № ${number.replace(/^№\s*/, "")}`
    : `дело № ${GAP}`;
  return `${named} по описа на ${facts.court || GAP}`;
}

function signature(label: string, name: string) {
  return [
    blank(),
    paragraph(`Дата: ${today()} г.`, { align: AlignmentType.LEFT }),
    paragraph(`${label}: ………………………`, { align: AlignmentType.RIGHT, after: 0 }),
    paragraph(`/${name}/`, { align: AlignmentType.RIGHT }),
  ];
}

function court(facts: CaseFacts) {
  return [
    paragraph([bold("ДО")], { align: AlignmentType.LEFT, after: 0 }),
    paragraph([bold((facts.court || GAP).toUpperCase())], {
      align: AlignmentType.LEFT,
      after: 360,
    }),
  ];
}

// --- Templates ---------------------------------------------------------------------------------------

function powerOfAttorney(facts: CaseFacts) {
  return [
    title("ПЪЛНОМОЩНО"),
    paragraph([bold("Долуподписаният/ата: "), plain(partyLine(facts.client))], {
      indent: true,
    }),
    paragraph(
      [
        bold("УПЪЛНОМОЩАВАМ "),
        plain(`${lawyerLine(facts)}, вписан/а в ${GAP} адвокатска колегия,`),
      ],
      {
        indent: true,
      },
    ),
    paragraph(
      `да ме представлява по ${caseRef(facts)} („${facts.caseName}“) пред всички съдебни инстанции, като от мое име подава искови молби, жалби, молби и възражения, получава призовки и съобщения, сключва спогодби, оттегля и се отказва от искове, получава присъдени суми и извършва всички други необходими действия по чл. 34 ГПК.`,
      { indent: true },
    ),
    paragraph(
      "Пълномощникът има право да преупълномощава други адвокати с правата по това пълномощно.",
      { indent: true },
    ),
    ...signature("Упълномощител", facts.client.name),
    blank(),
    paragraph("Приемам пълномощието:", { align: AlignmentType.LEFT, after: 0 }),
    paragraph(`………………………  /${lawyerLine(facts)}/`, {
      align: AlignmentType.LEFT,
    }),
  ];
}

function legalServicesContract(facts: CaseFacts) {
  return [
    title("ДОГОВОР ЗА ПРАВНА ЗАЩИТА И СЪДЕЙСТВИЕ"),
    paragraph(`Днес, ${today()} г., в гр. ${GAP}, между:`, { indent: true }),
    paragraph(
      [
        bold("1. "),
        plain(`${partyLine(facts.client)}, наричан/а по-долу КЛИЕНТ,`),
      ],
      {
        indent: true,
      },
    ),
    paragraph(
      [
        bold("2. "),
        plain(
          `${lawyerLine(facts)}, вписан/а в ${GAP} адвокатска колегия, наричан/а по-долу АДВОКАТ,`,
        ),
      ],
      {
        indent: true,
      },
    ),
    paragraph("се сключи настоящият договор за следното:", { indent: true }),
    paragraph(
      [
        bold("Предмет. "),
        plain(
          `КЛИЕНТЪТ възлага, а АДВОКАТЪТ приема да осъществи правна защита и съдействие по ${caseRef(facts)} („${facts.caseName}“), изразяваща се в: ${GAP}.`,
        ),
      ],
      {
        indent: true,
      },
    ),
    paragraph(
      [
        bold("Възнаграждение. "),
        plain(
          `КЛИЕНТЪТ заплаща на АДВОКАТА възнаграждение в размер на ${GAP} €, платимо ${GAP}, по банков път или в брой. Възнаграждението не включва държавни такси, разноски за вещи лица и свидетели и други разноски по делото, които са за сметка на КЛИЕНТА.`,
        ),
      ],
      {
        indent: true,
      },
    ),
    paragraph(
      [
        bold("Задължения. "),
        plain(
          "АДВОКАТЪТ се задължава да защитава интересите на КЛИЕНТА добросъвестно и при спазване на Закона за адвокатурата и Етичния кодекс. КЛИЕНТЪТ се задължава да предоставя навреме информацията и документите, нужни за делото, и да плаща уговореното възнаграждение.",
        ),
      ],
      {
        indent: true,
      },
    ),
    paragraph([bold("Други условия. "), plain(GAP)], { indent: true }),
    paragraph(
      "Договорът се подписа в два еднообразни екземпляра, по един за всяка от страните.",
      {
        indent: true,
      },
    ),
    blank(),
    paragraph(`КЛИЕНТ: ………………………  /${facts.client.name}/`, {
      align: AlignmentType.LEFT,
    }),
    paragraph(`АДВОКАТ: ………………………  /${facts.lawyer || GAP}/`, {
      align: AlignmentType.LEFT,
    }),
  ];
}

function claim(facts: CaseFacts) {
  const defendants = facts.opponents.length
    ? facts.opponents
    : [{ name: GAP, eik: null, address: null }];
  return [
    ...court(facts),
    title("ИСКОВА МОЛБА"),
    paragraph(
      [
        bold("от "),
        plain(`${partyLine(facts.client)}, чрез ${lawyerLine(facts)}`),
      ],
      {
        indent: true,
      },
    ),
    paragraph(
      [
        bold("съдебен адрес: "),
        plain(
          `${GAP}${facts.client.email ? `, ел. поща ${facts.client.email}` : ""}`,
        ),
      ],
      { indent: true },
    ),
    ...defendants.map((defendant) =>
      paragraph([bold("срещу "), plain(partyLine(defendant))], {
        indent: true,
      }),
    ),
    paragraph([bold("Правно основание: "), plain(GAP)], { indent: true }),
    paragraph([bold("Цена на иска: "), plain(`${GAP} €`)], {
      indent: true,
      after: 240,
    }),
    paragraph("УВАЖАЕМИ ГОСПОДИН/ГОСПОЖО СЪДИЯ,", {
      align: AlignmentType.LEFT,
      bold: true,
    }),
    paragraph([bold("Обстоятелства. "), plain(GAP)], { indent: true }),
    paragraph([bold("Доказателства. "), plain(GAP)], { indent: true }),
    paragraph(
      "Моля, след като се убедите в основателността на иска, да постановите решение, с което да осъдите ответника да заплати на ищеца:",
      {
        indent: true,
      },
    ),
    paragraph(
      `1. сумата от ${GAP} €, ведно със законната лихва от датата на подаване на исковата молба до окончателното изплащане;`,
      {
        indent: true,
      },
    ),
    paragraph(
      `2. сумата от ${GAP} € – мораторна лихва за периода от ${GAP} до ${GAP};`,
      {
        indent: true,
      },
    ),
    paragraph(
      "3. направените по делото разноски, включително адвокатско възнаграждение, съгласно списък по чл. 80 ГПК.",
      {
        indent: true,
      },
    ),
    paragraph(
      [
        bold("Приложения: "),
        plain(
          `документ за платена държавна такса; пълномощно; препис от исковата молба и приложенията за ответника; ${GAP}`,
        ),
      ],
      {
        indent: true,
      },
    ),
    ...signature("С уважение", lawyerLine(facts)),
  ];
}

function courtRequest(facts: CaseFacts) {
  return [
    ...court(facts),
    paragraph([bold("По "), plain(caseRef(facts))], {
      align: AlignmentType.LEFT,
      after: 240,
    }),
    title("МОЛБА"),
    paragraph(
      [
        bold("от "),
        plain(`${partyLine(facts.client)}, чрез ${lawyerLine(facts)}`),
      ],
      {
        indent: true,
        after: 240,
      },
    ),
    paragraph("УВАЖАЕМИ ГОСПОДИН/ГОСПОЖО СЪДИЯ,", {
      align: AlignmentType.LEFT,
      bold: true,
    }),
    paragraph(GAP, { indent: true }),
    paragraph(`Моля, ${GAP}`, { indent: true }),
    ...signature("С уважение", lawyerLine(facts)),
  ];
}

function paymentNotice(facts: CaseFacts) {
  const debtor = facts.opponents[0] ?? { name: GAP, eik: null, address: null };
  return [
    paragraph([bold("ДО "), plain(partyLine(debtor))], {
      align: AlignmentType.LEFT,
      after: 360,
    }),
    title("ПОКАНА ЗА ДОБРОВОЛНО ИЗПЪЛНЕНИЕ"),
    paragraph(
      [
        bold("от "),
        plain(`${partyLine(facts.client)}, чрез ${lawyerLine(facts)}`),
      ],
      {
        indent: true,
        after: 240,
      },
    ),
    paragraph(
      `Уведомяваме Ви, че дължите на ${facts.client.name} сумата от ${GAP} €, представляваща ${GAP}, с падеж ${GAP}, ведно със законната лихва за забава от ${GAP} до датата на плащането.`,
      { indent: true },
    ),
    paragraph(
      `Каним Ви в срок от ${GAP} дни от получаването на тази покана да платите дължимата сума по банкова сметка IBAN ${GAP}.`,
      { indent: true },
    ),
    paragraph(
      "При неплащане в срок ще предприемем действия за принудително събиране по съдебен ред, при което ще дължите и съдебните разноски, включително адвокатско възнаграждение.",
      { indent: true },
    ),
    ...signature("С уважение", lawyerLine(facts)),
  ];
}

const builders: Record<TemplateId, (facts: CaseFacts) => Paragraph[]> = {
  power_of_attorney: powerOfAttorney,
  legal_services_contract: legalServicesContract,
  claim,
  court_request: courtRequest,
  payment_notice: paymentNotice,
};

/** "Списък на разноските" (чл. 80 ГПК): handed in by the end of the last hearing of the instance. */
function costsList(facts: CaseFacts, costs: CaseCost[]) {
  const total = costs.reduce((sum, cost) => sum + cost.amountCents, 0);
  const euro = (cents: number) => `${formatAmount(cents / 100)} €`;
  const day = (value: string) => `${value.split("-").reverse().join(".")} г.`;
  return [
    ...court(facts),
    paragraph([bold("По "), plain(caseRef(facts))], {
      align: AlignmentType.LEFT,
      after: 240,
    }),
    paragraph("СПИСЪК НА РАЗНОСКИТЕ", {
      align: AlignmentType.CENTER,
      bold: true,
      after: 0,
      size: 28,
    }),
    paragraph("по чл. 80 от Гражданския процесуален кодекс", {
      align: AlignmentType.CENTER,
      after: 240,
    }),
    paragraph(
      [
        bold("от "),
        plain(`${partyLine(facts.client)}, чрез ${lawyerLine(facts)}`),
      ],
      { indent: true, after: 240 },
    ),
    paragraph("УВАЖАЕМИ ГОСПОДИН/ГОСПОЖО СЪДИЯ,", {
      align: AlignmentType.LEFT,
      bold: true,
    }),
    paragraph(
      "Представям списък на разноските по делото, направени от страната, която представлявам:",
      { indent: true },
    ),
    ...costs.map((cost, index) => {
      const kind = costKinds[cost.kind];
      const name =
        cost.kind === "other" || cost.title === kind
          ? cost.title
          : `${kind} (${cost.title})`;
      return paragraph([
        plain(`${index + 1}. ${name}: `),
        bold(euro(cost.amountCents)),
        plain(
          `${cost.paidOn ? `, платени на ${day(cost.paidOn)}` : ""}${cost.documentName ? `, документ: ${cost.documentName.replace(/\.[^.]+$/, "")}` : `, документ: ${GAP}`}${index === costs.length - 1 ? "." : ";"}`,
        ),
      ]);
    }),
    paragraph([bold(`Общо: ${euro(total)}`)], { after: 240 }),
    paragraph(
      "Моля насрещната страна да бъде осъдена да заплати направените по делото разноски.",
      { indent: true },
    ),
    ...signature("С уважение", lawyerLine(facts)),
  ];
}

export function renderCostsList(facts: CaseFacts, costs: CaseCost[]) {
  return pack(facts, "Списък на разноските", costsList(facts, costs));
}

export function renderTemplate(id: TemplateId, facts: CaseFacts) {
  return pack(
    facts,
    documentTemplates.find((item) => item.id === id)!.label,
    builders[id](facts),
  );
}

function pack(facts: CaseFacts, name: string, children: Paragraph[]) {
  const document = new Document({
    creator: facts.firm || "Pakto",
    title: name,
    styles: {
      default: {
        document: { run: { font: "Times New Roman", size: 24 } },
      },
    },
    sections: [
      {
        properties: {
          page: {
            margin: { top: 1134, bottom: 1134, left: 1418, right: 1134 },
          },
        },
        children,
      },
    ],
  });
  return Packer.toBuffer(document);
}
