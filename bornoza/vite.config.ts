import fs from "node:fs";
import path from "node:path";
import { defineConfig, Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const proxyTarget = process.env.VITE_BACKEND_PROXY_TARGET || "http://localhost:3000";
const rawSiteUrl = (process.env.VITE_SITE_URL || "https://bornoza.com").trim().replace(/\/+$/, "");
const siteUrl = /^https?:\/\//i.test(rawSiteUrl) ? rawSiteUrl : `https://${rawSiteUrl}`;

function bornozaSeoSiteUrlPlugin(): Plugin {
  return {
    name: "bornoza-seo-site-url",
    transformIndexHtml(html) {
      return html.replaceAll("https://bornoza.com", siteUrl);
    },
    closeBundle() {
      const distDir = path.resolve("dist");
      for (const file of ["robots.txt", "sitemap.xml"]) {
        const target = path.join(distDir, file);
        if (fs.existsSync(target)) {
          const content = fs.readFileSync(target, "utf8");
          fs.writeFileSync(target, content.replaceAll("https://bornoza.com", siteUrl), "utf8");
        }
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), bornozaSeoSiteUrlPlugin()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: proxyTarget,
        changeOrigin: true,
      },
    },
  },
  preview: {
    port: 4173,
    proxy: {
      "/api": {
        target: proxyTarget,
        changeOrigin: true,
      },
    },
  },
});
