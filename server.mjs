import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { resolve, extname } from "node:path";

export const securityHeaders = new Map([
  ["X-Content-Type-Options", "nosniff"],
  ["Referrer-Policy", "no-referrer"],
  ["X-Frame-Options", "DENY"],
  ["Permissions-Policy", "camera=(), microphone=(), geolocation=()"],
  [
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'",
  ],
]);

const root = resolve("dist");

const mime = new Map([
  [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".mjs", "text/javascript; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".svg", "image/svg+xml"],
  [".png", "image/png"],
  [".webmanifest", "application/manifest+json"],
  [".wasm", "application/wasm"],
  [".json", "application/json"],
]);

/**
 * @param {import("node:http").IncomingMessage} req
 * @param {import("node:http").ServerResponse} res
 */
async function serveRequest(req, res) {
  res.setHeaders(securityHeaders);

  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405);
    res.end();

    return;
  }

  try {
    const pathname = decodeURIComponent(new URL(req.url ?? "/", "http://local").pathname);

    let file = resolve(root, "." + pathname);

    if (file !== root && !file.startsWith(root + "/")) {
      res.writeHead(403);
      res.end();

      return;
    }

    if (pathname === "/health") {
      res.writeHead(200, { "Content-Type": "text/plain" });
      res.end("ok");

      return;
    }

    if (pathname === "/") {
      file = resolve(root, "index.html");
    }

    try {
      if (!(await stat(file)).isFile()) {
        throw new Error("Missing");
      }
    } catch {
      if (!extname(pathname)) {
        file = resolve(root, "index.html");
      } else {
        res.writeHead(404);
        res.end("Not found");

        return;
      }
    }

    const bytes = await readFile(file);
    res.setHeader("Content-Type", mime.get(extname(file)) ?? "application/octet-stream");
    res.setHeader(
      "Cache-Control",
      file.includes("/assets/") ? "public, max-age=31536000, immutable" : "no-cache",
    );
    res.writeHead(200);
    res.end(req.method === "HEAD" ? undefined : bytes);
  } catch {
    res.writeHead(400);
    res.end("Bad request");
  }
}

if (import.meta.main) {
  const portSetting = process.env.PORT;
  const port = Number(portSetting === undefined || portSetting === "" ? 4319 : portSetting);
  const hostSetting = process.env.HOST;
  const host = hostSetting === undefined || hostSetting === "" ? "127.0.0.1" : hostSetting;

  createServer((req, res) => {
    serveRequest(req, res).catch((error) => {
      // oxlint-disable-next-line no-console -- Surface unexpected request failures instead of leaving a rejected promise unhandled.
      console.error("Local request failed:", error);

      if (res.headersSent) {
        res.destroy();
      } else {
        res.writeHead(500);
        res.end("Server error");
      }
    });
  }).listen(port, host, () => {
    // oxlint-disable-next-line no-console -- The local server reports its listening URL to the operator.
    console.log(`Holdfast at http://${host}:${port}`);
  });
}
