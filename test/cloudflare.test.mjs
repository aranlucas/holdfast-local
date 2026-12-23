import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, expect, it } from "vitest";
import { z } from "zod";
import { securityHeaders } from "../server.mjs";

const worker = join(".cloudflare", "output", "v1", "workers", "default");
const assets = join(worker, "assets");

// `cf build` is the only supported Cloudflare path, so run the real build into the real output.
beforeAll(() => {
  rmSync(".cloudflare/output", { recursive: true, force: true });
  execFileSync("pnpm", ["exec", "cf", "build", "--mode", "cloudflare"], { stdio: "pipe" });
}, 120_000);

it("keeps the Worker name and serves unknown paths as the single-page app", () => {
  const config = z
    .object({ name: z.string(), assets: z.object({ notFoundHandling: z.string() }) })
    .parse(JSON.parse(readFileSync(join(worker, "worker.config.json"), "utf8")));

  expect(config.name).toBe("holdfast");
  expect(config.assets.notFoundHandling).toBe("single-page-application");
});

it("ships the app shell and hashed bundles as static assets", () => {
  expect(existsSync(join(assets, "index.html"))).toBe(true);
  expect(existsSync(join(assets, "manifest.webmanifest"))).toBe(true);
  expect(readFileSync(join(assets, "index.html"), "utf8")).toMatch(/\/assets\/index-[\w-]+\.js/);
});

it("emits the same security headers and uncached service worker as the Node host", () => {
  const headers = readFileSync(join(assets, "_headers"), "utf8");

  for (const [name, value] of securityHeaders) {
    expect(headers).toContain(`${name}: ${value}`);
  }

  expect(headers).toMatch(/\/sw\.js\n\s+Cache-Control: no-cache/);
});

it("precaches the shell but not the headers file, and falls back to index.html offline", () => {
  const sw = readFileSync(join(assets, "sw.js"), "utf8");
  expect(sw).toContain("index.html");
  expect(sw).not.toContain("_headers");
});
