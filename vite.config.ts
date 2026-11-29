import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { webUpdateNotice } from "@plugin-web-update-notification/vite";
import babel from "@rolldown/plugin-babel";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as {
  version: string;
};

// https://vite.dev/config/
export default defineConfig({
  base: "./",
  resolve: {
    alias: {
      "~": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [
    {
      name: "watch-package-version",
      configureServer(server) {
        const pkgPath = fileURLToPath(new URL("./package.json", import.meta.url));
        server.watcher.add(pkgPath);
        server.watcher.on("change", (file) => {
          if (file === pkgPath) {
            void server.restart();
          }
        });
      },
    },
    react(), //
    babel({ presets: [reactCompilerPreset()] }),
    webUpdateNotice({
      hiddenDefaultNotification: true,
      checkInterval: 3 * 60 * 1000,
      checkOnWindowFocus: true,
    }),
    VitePWA({
      registerType: "autoUpdate",
      manifestFilename: "manifest.json",
      includeAssets: [
        "icon.svg",
        "icon-maskable.svg",
        "apple-touch-icon.png",
        "pwa-192x192.png",
        "pwa-512x512.png",
        "pwa-maskable-512x512.png",
        "fonts/pixel16.bfnt.z",
        "fonts/fusion12.bfnt.z",
        "fonts/fusion10.bfnt.z",
        "fonts/barlow-condensed-bold.woff2",
      ],
      manifest: {
        name: "InkCard Workbench — 墨水屏价签助手",
        short_name: "InkCard",
        description: '面向多尺寸黑白红三色墨水屏价签（2.13" / 2.9"）的离线卡片工作台与蓝牙刷图、OTA、串口调试工具',
        start_url: "./index.html",
        scope: "./",
        display: "standalone",
        orientation: "portrait",
        background_color: "#F6F5F3",
        theme_color: "#F5F4F3",
        icons: [
          {
            src: "./pwa-192x192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "./pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "./pwa-maskable-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
          {
            src: "./icon.svg",
            sizes: "any",
            type: "image/svg+xml",
            purpose: "any",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,ico,woff2,z}"],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
});
