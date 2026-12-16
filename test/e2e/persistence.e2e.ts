import { expect, test } from "@playwright/test";

for (const result of ["Granted", "Not granted", "Unknown"]) {
  test(`sample purchases survive a reload with persistence status: ${result}`, async ({ page }) => {
    await page.addInitScript((status) => {
      Object.defineProperty(navigator, "storage", {
        value:
          status === "Unknown"
            ? undefined
            : {
                persist() {
                  sessionStorage.setItem("requested", "yes");

                  return Promise.resolve(status === "Granted");
                },
                persisted() {
                  return Promise.resolve(
                    status === "Granted" && sessionStorage.getItem("requested") === "yes",
                  );
                },
              },
      });
    }, result);
    await page.goto("/");
    await page.getByRole("button", { name: "Try a sample shelf" }).click();
    const item = page.getByRole("button", { name: /^Open Studio wireless headphones/ });
    await expect(item).toBeVisible();
    await page.reload();
    await expect(item).toBeVisible();
    await page.getByRole("button", { name: "My device", exact: true }).click();
    await expect(page.getByText(result, { exact: true })).toBeVisible();
  });
}
