import { defineConfig } from "vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { securityHeaders } from "./server.mjs";

// `cf build --mode cloudflare` is the only caller that enables the Cloudflare plugin, so `vite build`
// keeps writing dist/ for the Docker, Vercel, Netlify and Railway paths.
export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    ...(mode === "cloudflare" ? [cloudflare()] : []),
    {
      name: "holdfast-pages-headers",
      apply: "build",
      generateBundle() {
        const headers = Array.from(securityHeaders, ([name, value]) => `  ${name}: ${value}`);

        this.emitFile({
          type: "asset",
          fileName: "_headers",
          source: ["/*", ...headers, "/sw.js", "  Cache-Control: no-cache", ""].join("\n"),
        });
      },
    },
    // src/sidebar.tsx registers /sw.js itself; public/manifest.webmanifest stays hand-written.
    VitePWA({
      injectRegister: false,
      manifest: false,
      workbox: {
        cacheId: "holdfast",
        globPatterns: ["**/*"],
        globIgnores: ["**/node_modules/**/*", "_headers"],
        navigateFallback: "/index.html",
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
      },
    }),
  ],
  server: { host: "127.0.0.1", port: 4319, strictPort: true },
  build: { target: "es2022" },
}));
