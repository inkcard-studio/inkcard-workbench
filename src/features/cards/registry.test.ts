import { describe, expect, it } from "vitest";
import {
  CardRegistry,
  defineCardPlugin,
  fromLegacyTemplate,
  getCardById,
  getCardFields,
  getMatchingLayouts,
  getSupportedCards,
  isCardSupportedOnScreen,
  matchesScreen,
  resolveCardLayout,
  resolveCardOrientation,
} from "~/features/cards";
import { PIXEL_ARTWORKS } from "~/features/cards/plugins/pixel-art";
import { SCREEN_PROFILES } from "~/types";
import type { CardPlugin } from "~/types";

const noopRender = () => undefined;

const samplePlugin: CardPlugin = defineCardPlugin({
  id: "demo",
  category: "life",
  icon: "car",
  title: "示例卡片",
  desc: "用于测试多尺寸布局匹配",
  defaultOrientation: "landscape",
  defaults: { title: "Hi" },
  fields: [{ key: "title", label: "标题", type: "text" }],
  layouts: [
    {
      id: "213-compact",
      label: "2.13 紧凑版",
      match: ["213"],
      orientations: ["landscape"],
      render: noopRender,
    },
    {
      id: "290-wide",
      label: "2.9 宽屏版",
      match: ["290"],
      extraFields: [
        { key: "plate", label: "车牌", type: "text" },
        { key: "title", label: "重复键应被忽略", type: "text" },
      ],
      render: noopRender,
    },
    {
      id: "290-bold",
      label: "2.9 大字版",
      match: (screen) => screen.visibleW >= 128 && screen.colorMode === "bwr",
      render: noopRender,
    },
  ],
});

describe("Card Plugin Registry", () => {
  it("matches screens by explicit ID list or capability predicate", () => {
    expect(matchesScreen(["213"], SCREEN_PROFILES["213"])).toBe(true);
    expect(matchesScreen(["213"], SCREEN_PROFILES["290"])).toBe(false);
    expect(matchesScreen((s) => s.height >= 296, SCREEN_PROFILES["290"])).toBe(true);
    expect(matchesScreen((s) => s.height >= 296, SCREEN_PROFILES["213"])).toBe(false);
  });

  it("resolves matching layouts per screen and falls back to first matched layout", () => {
    const layouts213 = getMatchingLayouts(samplePlugin, SCREEN_PROFILES["213"]);
    expect(layouts213.map((l) => l.id)).toEqual(["213-compact"]);

    const layouts290 = getMatchingLayouts(samplePlugin, SCREEN_PROFILES["290"]);
    expect(layouts290.map((l) => l.id)).toEqual(["290-wide", "290-bold"]);

    // Preferred layout from another screen safely falls back to current screen's default
    expect(resolveCardLayout(samplePlugin, SCREEN_PROFILES["290"], "213-compact")?.id).toBe("290-wide");
    expect(resolveCardLayout(samplePlugin, SCREEN_PROFILES["290"], "290-bold")?.id).toBe("290-bold");
  });

  it("merges layout extraFields without duplicating base fields", () => {
    const layout290 = resolveCardLayout(samplePlugin, SCREEN_PROFILES["290"], "290-wide");
    const fields = getCardFields(samplePlugin, layout290);
    expect(fields.map((f) => f.key)).toEqual(["title", "plate"]);
  });

  it("enforces layout orientation constraints", () => {
    const layout213 = resolveCardLayout(samplePlugin, SCREEN_PROFILES["213"]);
    expect(resolveCardOrientation(samplePlugin, layout213, "portrait")).toBe("landscape");
  });

  it("filters unsupported cards automatically in CardRegistry", () => {
    const reg = new CardRegistry();
    const only290 = defineCardPlugin({
      ...samplePlugin,
      id: "only-290",
      layouts: samplePlugin.layouts.filter((l) => l.id === "290-wide"),
    });
    reg.registerAll([samplePlugin, only290]);

    expect(isCardSupportedOnScreen(only290, SCREEN_PROFILES["213"])).toBe(false);
    expect(reg.getSupportedForScreen(SCREEN_PROFILES["213"]).map((c) => c.id)).toEqual(["demo"]);
    expect(reg.getSupportedForScreen(SCREEN_PROFILES["290"]).map((c) => c.id)).toEqual(["demo", "only-290"]);
  });

  it("adapts legacy TemplateDef cleanly", () => {
    const adapted = fromLegacyTemplate({
      id: "legacy-card",
      category: "desk",
      icon: "tag",
      title: "旧卡片",
      desc: "兼容适配器测试",
      supportedScreens: ["213"],
      defaultOrientation: "portrait",
      isPhoto: true,
      defaults: {},
      fields: [],
      render: noopRender,
    });
    expect(adapted.capabilities?.photo).toBe(true);
    expect(isCardSupportedOnScreen(adapted, SCREEN_PROFILES["213"])).toBe(true);
    expect(isCardSupportedOnScreen(adapted, SCREEN_PROFILES["290"])).toBe(false);
  });

  it("registers all 15 built-in cards including multi-screen parking and pixel-art plugins", () => {
    expect(getSupportedCards(SCREEN_PROFILES["213"]).length).toBe(15);
    expect(getSupportedCards(SCREEN_PROFILES["290"]).length).toBe(15);
    expect(getCardById("pixel-art")).toBeDefined();
    expect(PIXEL_ARTWORKS.length).toBe(48);
    expect(PIXEL_ARTWORKS.every((item) => item.src.length > 0)).toBe(true);
    const parking = getCardById("parking");
    expect(parking).toBeDefined();
    expect(getMatchingLayouts(parking!, SCREEN_PROFILES["213"]).map((l) => l.id)).toEqual([
      "213-qr",
      "213-bold",
      "213-badge",
    ]);
    expect(getMatchingLayouts(parking!, SCREEN_PROFILES["290"]).map((l) => l.id)).toEqual([
      "290-qr",
      "290-bold",
      "290-badge",
    ]);
  });
});
