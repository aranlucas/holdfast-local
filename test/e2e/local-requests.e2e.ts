import { test, expect } from "@playwright/test";
import { collectExternalRequests } from "@test/helpers/external-requests";

test("Node responses and the Pages build carry the same security headers", async ({ request }) => {
  const health = await request.get("/health");
  const pages = await request.get("/_headers");
  expect(health.ok()).toBe(true);
  expect(pages.ok()).toBe(true);

  const headers = health.headers();

  const globalHeaders = [
    "X-Content-Type-Options",
    "Referrer-Policy",
    "X-Frame-Options",
    "Permissions-Policy",
    "Content-Security-Policy",
  ].map((name) => {
    const value = headers[name.toLowerCase()];
    expect(value, name).toBeTruthy();

    return `  ${name}: ${value}`;
  });

  expect(await pages.text()).toBe(
    ["/*", ...globalHeaders, "/sw.js", "  Cache-Control: no-cache", ""].join("\n"),
  );
});

test("local-request checks reject prefix-matching ports across pages", async ({
  page,
  context,
  baseURL,
}) => {
  const external = collectExternalRequests(context, baseURL);
  // Every probe is fulfilled in memory; no connection reaches another port.
  await context.route("**/*", (route) =>
    route.fulfill({ contentType: "text/plain", body: "origin probe" }),
  );
  const local = new URL("/origin-probe?case=local", baseURL);
  await page.goto(local.href);
  expect(external).toEqual([]);

  const other = new URL(local);
  other.port += "0";
  expect(other.origin).not.toBe(local.origin);
  const anotherPage = await context.newPage();
  await anotherPage.goto(other.href);
  expect(external).toContain(other.href);
});
