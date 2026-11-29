import { createSystem, defaultConfig, defineConfig } from "@chakra-ui/react";

/**
 * Zed.dev-derived Architectural Cream & Offgray Theme
 * Exact tokens distilled from zed.dev CSS:
 * - Light: cream-50 (#F5F4F3) nav, cream-100/20 (#F6F5F3) canvas, offgray-50 (#E3E4E7) hairlines,
 *          dual-offset blueprint shadow (6px 6px 0 #074dcf0f, -6px -6px 0 #074dcf0f)
 * - Dark : nav #121417, offgray-950 (#18191D / #24252A), offgray-600/18 hairlines,
 *          dual-offset shadow (5px 5px 0 #3d7df50d, -5px -5px 0 #3a7df80d)
 */
const PAPER_GRAIN_LIGHT =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='220' height='220'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='matrix' values='0 0 0 0 0.25 0 0 0 0 0.24 0 0 0 0 0.22 0 0 0 0.036 0'/%3E%3C/filter%3E%3Crect width='220' height='220' filter='url(%23n)'/%3E%3C/svg%3E\")";

const PAPER_GRAIN_DARK = "radial-gradient(ellipse 80% 45% at 50% 0%, rgba(61, 125, 245, 0.05) 0%, transparent 70%)";

export const BLUEPRINT_GRID_LIGHT =
  "linear-gradient(to right, rgba(114, 119, 134, 0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(114, 119, 134, 0.06) 1px, transparent 1px)";

export const BLUEPRINT_GRID_DARK =
  "linear-gradient(to right, rgba(171, 173, 182, 0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(171, 173, 182, 0.05) 1px, transparent 1px)";

/** Exact 45° 4×4 diagonal slash hatch from zed.dev #divider-slash */
export const ZED_SLASH_HATCH_LIGHT =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='6' height='6'%3E%3Cpath d='M-1,1 l2,-2 M0,6 l6,-6 M5,7 l2,-2' stroke='%23c0c2c9' stroke-width='1' stroke-opacity='0.45'/%3E%3C/svg%3E\")";

export const ZED_SLASH_HATCH_DARK =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='6' height='6'%3E%3Cpath d='M-1,1 l2,-2 M0,6 l6,-6 M5,7 l2,-2' stroke='%23888b98' stroke-width='1' stroke-opacity='0.18'/%3E%3C/svg%3E\")";

export const ZED_SHADOW_LIGHT =
  "0 1px 2px rgba(24, 25, 29, 0.04), 0 8px 24px -6px rgba(24, 25, 29, 0.07), 0 0 0 1px rgba(24, 25, 29, 0.02)";
export const ZED_SHADOW_DARK = "0 1px 2px rgba(0, 0, 0, 0.35), 0 12px 28px -8px rgba(0, 0, 0, 0.55)";

export const ZED_CARD_SHADOW = {
  boxShadow: { _light: ZED_SHADOW_LIGHT, _dark: ZED_SHADOW_DARK },
} as const;

export const DOT_GRID_STYLES = {
  bgImage: { _light: BLUEPRINT_GRID_LIGHT, _dark: BLUEPRINT_GRID_DARK },
  bgSize: "24px 24px",
  bgRepeat: "repeat",
} as const;

export const ZED_DIVIDER_SLASH_STYLES = {
  bgImage: { _light: ZED_SLASH_HATCH_LIGHT, _dark: ZED_SLASH_HATCH_DARK },
  bgRepeat: "repeat",
} as const;

const config = defineConfig({
  globalCss: {
    "*": {
      scrollbarWidth: "thin",
      scrollbarColor: "var(--chakra-colors-border-emphasized) transparent",
      WebkitTapHighlightColor: "transparent",
    },
    "*::-webkit-scrollbar": {
      width: "6px",
      height: "6px",
    },
    "*::-webkit-scrollbar-track": {
      background: "transparent",
    },
    "*::-webkit-scrollbar-thumb": {
      background: "var(--chakra-colors-border-emphasized)",
      borderRadius: "9999px",
    },
    "html, body": {
      margin: 0,
      padding: 0,
      bg: "bg.canvas",
      bgImage: { _light: PAPER_GRAIN_LIGHT, _dark: PAPER_GRAIN_DARK },
      bgRepeat: { _light: "repeat", _dark: "no-repeat" },
      color: "fg",
      fontFamily:
        '-apple-system, BlinkMacSystemFont, "Inter", "SF Pro Text", "PingFang SC", "Microsoft YaHei", sans-serif',
      overscrollBehaviorY: "none",
      overflowX: "clip",
      minHeight: "100dvh",
    },
    ".epd-canvas": {
      imageRendering: "pixelated",
      touchAction: "none",
    },
    ".topbar-safe": {
      paddingTop: "env(safe-area-inset-top)",
    },
    ".bottom-nav-safe": {
      paddingBottom: "env(safe-area-inset-bottom)",
    },
    ".odd-full-card:last-of-type:nth-of-type(odd)": {
      "@media (max-width: 767px)": {
        gridColumn: "1 / -1",
      },
    },
  },
  theme: {
    tokens: {
      fonts: {
        heading: {
          value: '"IBM Plex Serif", "Source Serif 4", Georgia, "Songti SC", "Noto Serif SC", serif',
        },
        serif: {
          value: '"IBM Plex Serif", "Source Serif 4", Georgia, "Songti SC", "Noto Serif SC", serif',
        },
        mono: {
          value: '"IBM Plex Mono", "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
        },
      },
    },
    semanticTokens: {
      colors: {
        bg: {
          DEFAULT: {
            value: { _light: "#FFFFFF", _dark: "#181A1F" },
          },
          nav: {
            value: { _light: "#F5F4F3", _dark: "#121417" },
          },
          canvas: {
            value: { _light: "#F6F5F3", _dark: "#121417" },
          },
          surface: {
            value: { _light: "#FFFFFF", _dark: "#1B1D22" },
          },
          inset: {
            value: { _light: "#F5F4F3", _dark: "#15171B" },
          },
          subtle: {
            value: { _light: "#ECEBE8", _dark: "#24252A" },
          },
        },
        fg: {
          DEFAULT: {
            value: { _light: "#242529", _dark: "#EFEFF2" },
          },
          muted: {
            value: { _light: "#626673", _dark: "#ABADBA" },
          },
          subtle: {
            value: { _light: "#888B98", _dark: "#727786" },
          },
        },
        border: {
          DEFAULT: {
            value: { _light: "#E3E4E7", _dark: "#2A2C33" },
          },
          card: {
            value: { _light: "#E3E4E7", _dark: "#2A2C33" },
          },
          emphasized: {
            value: { _light: "#CECFD5", _dark: "#3B3E47" },
          },
        },
        brand: {
          solid: {
            value: { _light: "#C8232C", _dark: "#E5484D" },
          },
        },
      },
    },
  },
});

export const system = createSystem(defaultConfig, config);
