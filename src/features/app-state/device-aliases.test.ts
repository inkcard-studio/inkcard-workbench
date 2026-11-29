import { describe, expect, it } from "vitest";
import {
  DEVICE_ALIAS_MAX_LEN,
  formatDeviceLabel,
  formatDeviceWithRaw,
  getDeviceAlias,
  normalizeDeviceAlias,
  sanitizeDeviceAliases,
  updateDeviceAliases,
} from "./device-aliases";

describe("device-aliases", () => {
  it("normalizes whitespace and enforces max length without splitting surrogate pairs", () => {
    expect(normalizeDeviceAlias("   ")).toBe("");
    expect(normalizeDeviceAlias("  书桌价签  ")).toBe("书桌价签");
    const longEmoji = "😀".repeat(DEVICE_ALIAS_MAX_LEN + 5);
    expect(Array.from(normalizeDeviceAlias(longEmoji))).toHaveLength(DEVICE_ALIAS_MAX_LEN);
  });

  it("sanitizes untrusted persisted alias records", () => {
    expect(sanitizeDeviceAliases(null)).toEqual({});
    expect(sanitizeDeviceAliases(["bad"])).toEqual({});
    expect(
      sanitizeDeviceAliases({
        " InkCard_3441 ": "  书桌工位牌 ",
        InkCard_0000: "   ",
        "": "ignored",
        InkCard_1234: 12345,
      }),
    ).toEqual({
      InkCard_3441: "书桌工位牌",
    });
  });

  it("sets, updates, and deletes device aliases immutably", () => {
    const initial: Record<string, string> = {};
    const added = updateDeviceAliases(initial, "InkCard_3441", "书桌价签");
    expect(added).toEqual({ InkCard_3441: "书桌价签" });
    expect(initial).toEqual({});

    // No-op update returns same reference
    expect(updateDeviceAliases(added, "InkCard_3441", "  书桌价签  ")).toBe(added);

    // Clearing removes the entry
    const cleared = updateDeviceAliases(added, "InkCard_3441", "   ");
    expect(cleared).toEqual({});

    // Clearing missing key is a no-op
    expect(updateDeviceAliases(cleared, "InkCard_9999", "")).toBe(cleared);
  });

  it("looks up and formats device names with optional aliases", () => {
    const aliases = { InkCard_3441: "工位牌" };
    expect(getDeviceAlias(aliases, "InkCard_3441")).toBe("工位牌");
    expect(getDeviceAlias(aliases, "InkCard_0000")).toBe("");

    expect(formatDeviceLabel("InkCard_3441", "工位牌")).toBe("工位牌");
    expect(formatDeviceLabel("InkCard_3441", "")).toBe("InkCard_3441");
    expect(formatDeviceLabel("", "")).toBe("InkCard");

    expect(formatDeviceWithRaw("InkCard_3441", "工位牌")).toBe("工位牌 (InkCard_3441)");
    expect(formatDeviceWithRaw("InkCard_3441", "")).toBe("InkCard_3441");
    expect(formatDeviceWithRaw("", "", "已连接")).toBe("已连接");
  });
});
