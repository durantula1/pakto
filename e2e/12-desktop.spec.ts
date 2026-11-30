import { mkdirSync } from "node:fs";
import path from "node:path";

import { expect, test, type Page } from "@playwright/test";

import {
  clearClientCodes,
  clearMailbox,
  clientLink,
  lastEmailTo,
  markWhatsNewSeen,
  newDraftOffer,
  OFFER_ID as SEED_OFFER,
  PROJECT_ID,
  resetOrg,
  signIn,
  sql,
  typeCode,
  waitForCode,
} from "./support/helpers";

// Снимки на работен плот (1280 пиксела) на ключовите екрани: портал, оферта, одобрение с код, екипът и админът.
// Снимките отиват в SHOTS (по подразбиране test-results/desktop); E2E_SHOTS_DESKTOP ги пренасочва.
const SHOTS = process.env.E2E_SHOTS_DESKTOP ?? "test-results/desktop";
const CLIENT = "ivan@pakto.local";

async function shot(page: Page, name: string) {
  mkdirSync(SHOTS, { recursive: true });
  await page.waitForTimeout(600);
  await page.screenshot({
    path: path.join(SHOTS, `${name}.png`),
    fullPage: true,
  });
}

test.beforeEach(async () => {
  await clearMailbox();
  resetOrg();
  markWhatsNewSeen();
  clearClientCodes();
});

test("работен плот: портал, оферта и одобрение с код", async ({
  browser,
  page,
}) => {
  const offerId = newDraftOffer("Боядисване на апартамента");
  await signIn(page);
  await page.goto(`/app/offers/${offerId}`);
  await page.getByRole("button", { name: "Изпрати на клиента" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Изпрати", exact: true })
    .click();
  await expect
    .poll(() =>
      sql(
        `select status from app.change_order_revisions where change_order_id = '${offerId}' and revision_number = 1`,
      ),
    )
    .toBe("sent");

  const mail = await lastEmailTo(CLIENT);
  const client = await (
    await browser.newContext({
      locale: "bg-BG",
      viewport: { width: 1280, height: 800 },
    })
  ).newPage();
  await client.goto(clientLink(mail.text));
  await client.waitForURL(/\/portal\/[0-9a-f-]{36}$/);
  await shot(client, "client-1-home");
  await client.goto(`${client.url()}/changes/${offerId}`);
  await shot(client, "client-2-offer");
  await client.getByRole("checkbox", { name: /Одобрявам за/ }).check();
  await client.getByRole("button", { name: "Изпратете ми код" }).click();
  await expect(client.getByText("Въведете кода от имейла")).toBeVisible();
  await shot(client, "client-3-code");
  await typeCode(client, await waitForCode(CLIENT));
  await expect
    .poll(() =>
      sql(
        `select status from app.change_order_revisions where change_order_id = '${offerId}' and revision_number = 1`,
      ),
    )
    .toBe("approved");
  await client.reload();
  await shot(client, "client-4-approved");
});

test("работен плот: екранът на екипа и админът", async ({ page }) => {
  await signIn(page);
  const pages: [string, string][] = [
    ["staff-1-dashboard", "/app"],
    ["staff-2-project", `/app/projects/${PROJECT_ID}`],
    ["staff-3-offer", `/app/offers/${SEED_OFFER}`],
    ["staff-4-tasks", "/app/tasks"],
    ["staff-5-finance", "/app/finance"],
    ["admin-1", "/app/admin"],
    ["admin-2-requests", "/app/admin/requests"],
  ];
  for (const [name, url] of pages) {
    await page.goto(url);
    await page.waitForLoadState("networkidle");
    await shot(page, name);
  }
});
