import { describe, expect, it } from "vitest";
import { SCREEN_PROFILES } from "~/types";
import { buildAutoCalendarApp } from "./calendar-app";
import { INKAPP_FLAG_LANDSCAPE, INKAPP_FORMAT_VER, INKAPP_HEADER_SIZE, INKAPP_MAGIC, calcCrc32 } from "./isa";
import { runInkVmSimulator, simUnixToDate } from "./simulator";
import { DEFAULT_TIMETABLE_SLOTS, buildTimetableApp } from "./timetable-app";

describe("InkApp bundler + simulator (Auto Calendar)", () => {
  it("packs a valid INKA header and CRC32 for both 2.13 and 2.9 screens", () => {
    for (const profile of [SCREEN_PROFILES["213"], SCREEN_PROFILES["290"]]) {
      const packed = buildAutoCalendarApp({
        theme: "red",
        footerText: "INKCARD",
        screen: profile,
      });

      expect(packed.bundle.length).toBeGreaterThan(INKAPP_HEADER_SIZE);
      expect(packed.bundle.length).toBeLessThan(16 * 1024);
      expect(packed.assetCount).toBe(18); // 1 bg + 10 digits + 7 weekdays

      const dv = new DataView(packed.bundle.buffer);
      expect(dv.getUint32(0, true)).toBe(INKAPP_MAGIC);
      expect(dv.getUint16(4, true)).toBe(INKAPP_FORMAT_VER);
      expect(dv.getUint32(8, true)).toBe(packed.bundle.length);
      expect(dv.getUint32(12, true)).toBe(packed.payloadCrc32);
      expect(calcCrc32(packed.bundle)).toBe(packed.totalCrc32);
    }
  });

  it("renders Day 1, skips same-day redraw, and auto-flips at next midnight", () => {
    const profile = SCREEN_PROFILES["213"];
    const packed = buildAutoCalendarApp({
      theme: "red",
      footerText: "DAILY",
      screen: profile,
    });

    // 2026-11-29 11:55:00 +08:00
    const tsDay1 = 1795924500;
    const tz = 480;

    const r1 = runInkVmSimulator({
      bundle: packed.bundle,
      visibleW: profile.visibleW,
      hwW: profile.hwW,
      height: profile.height,
      unixTs: tsDay1,
      tzOffsetMin: tz,
    });
    expect(r1.err).toBe(0);
    expect(r1.refreshRequested).toBe(true);
    expect(r1.wakeUpdated).toBe(true);
    expect(r1.persist[0]).toBe(20261129);
    expect(r1.stepsExecuted).toBeGreaterThan(50);
    expect(r1.stepsExecuted).toBeLessThan(20000);

    // Same day 2 hours later -> idempotent skip (no refresh!)
    const r2 = runInkVmSimulator({
      bundle: packed.bundle,
      visibleW: profile.visibleW,
      hwW: profile.hwW,
      height: profile.height,
      unixTs: tsDay1 + 7200,
      tzOffsetMin: tz,
      persist: r1.persist,
    });
    expect(r2.err).toBe(0);
    expect(r2.refreshRequested).toBe(false);
    expect(r2.persist[0]).toBe(20261129);

    // Next midnight wakeup -> 2026-11-30 00:00:05 +08:00 -> refreshes!
    const nextDate = simUnixToDate(r1.nextWakeTs, tz);
    expect(nextDate.year).toBe(2026);
    expect(nextDate.month).toBe(11);
    expect(nextDate.day).toBe(30);
    expect(nextDate.hour).toBe(0);
    expect(nextDate.minute).toBe(0);
    expect(nextDate.second).toBe(5);

    const r3 = runInkVmSimulator({
      bundle: packed.bundle,
      visibleW: profile.visibleW,
      hwW: profile.hwW,
      height: profile.height,
      unixTs: r1.nextWakeTs,
      tzOffsetMin: tz,
      persist: r2.persist,
    });
    expect(r3.err).toBe(0);
    expect(r3.refreshRequested).toBe(true);
    expect(r3.persist[0]).toBe(20261130);
  });

  it("handles leap year 2024-02-29 accurately", () => {
    const profile = SCREEN_PROFILES["290"];
    const packed = buildAutoCalendarApp({
      theme: "black",
      footerText: "LEAP",
      screen: profile,
    });

    const r = runInkVmSimulator({
      bundle: packed.bundle,
      visibleW: profile.visibleW,
      hwW: profile.hwW,
      height: profile.height,
      unixTs: 1709210096, // 2024-02-29 12:34:56 UTC
      tzOffsetMin: 0,
    });
    expect(r.err).toBe(0);
    expect(r.refreshRequested).toBe(true);
    expect(r.persist[0]).toBe(20240229);
  });

  it("packs and runs landscape calendar with INKAPP_FLAG_LANDSCAPE", () => {
    const profile = SCREEN_PROFILES["213"];
    const packed = buildAutoCalendarApp({
      theme: "red",
      footerText: "DESK",
      screen: profile,
      orientation: "landscape",
    });

    const dv = new DataView(packed.bundle.buffer);
    expect(dv.getUint16(30, true) & INKAPP_FLAG_LANDSCAPE).toBe(INKAPP_FLAG_LANDSCAPE);

    const r = runInkVmSimulator({
      bundle: packed.bundle,
      visibleW: profile.visibleW,
      hwW: profile.hwW,
      height: profile.height,
      unixTs: 1795924500,
      tzOffsetMin: 480,
    });
    expect(r.err).toBe(0);
    expect(r.fb.landscape).toBe(true);
    expect(r.refreshRequested).toBe(true);
    expect(r.persist[0]).toBe(20261129);
  });

  it("packs and runs landscape daily timetable across days without firmware changes", () => {
    const profile = SCREEN_PROFILES["213"];
    const packed = buildTimetableApp({
      theme: "red",
      slots: DEFAULT_TIMETABLE_SLOTS,
      screen: profile,
    });

    expect(packed.assetCount).toBe(7);
    const dv = new DataView(packed.bundle.buffer);
    expect(dv.getUint16(30, true) & INKAPP_FLAG_LANDSCAPE).toBe(INKAPP_FLAG_LANDSCAPE);

    // Sunday 2026-11-29 12:00 +08:00
    const r1 = runInkVmSimulator({
      bundle: packed.bundle,
      visibleW: profile.visibleW,
      hwW: profile.hwW,
      height: profile.height,
      unixTs: 1795924800,
      tzOffsetMin: 480,
    });
    expect(r1.err).toBe(0);
    expect(r1.fb.landscape).toBe(true);
    expect(r1.refreshRequested).toBe(true);
    expect(r1.persist[0]).toBe(20261129);

    // Same day -> skip redraw
    const r2 = runInkVmSimulator({
      bundle: packed.bundle,
      visibleW: profile.visibleW,
      hwW: profile.hwW,
      height: profile.height,
      unixTs: 1795924800 + 3600,
      tzOffsetMin: 480,
      persist: r1.persist,
    });
    expect(r2.err).toBe(0);
    expect(r2.refreshRequested).toBe(false);

    // Next midnight -> Monday 2026-11-30 -> refreshes!
    const r3 = runInkVmSimulator({
      bundle: packed.bundle,
      visibleW: profile.visibleW,
      hwW: profile.hwW,
      height: profile.height,
      unixTs: r1.nextWakeTs,
      tzOffsetMin: 480,
      persist: r2.persist,
    });
    expect(r3.err).toBe(0);
    expect(r3.refreshRequested).toBe(true);
    expect(r3.persist[0]).toBe(20261130);
  });
});
