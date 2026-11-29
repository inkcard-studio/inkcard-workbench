import { describe, expect, it } from "vitest";
import { buildAutoCalendarApp } from "~/features/inkapps/calendar-app";
import { buildCountdownApp } from "~/features/inkapps/countdown-app";
import {
  STANDARD_LIMIT_RULES,
  buildPlateLimitApp,
  extractPlateTailDigit,
  rotateLimitRules,
} from "~/features/inkapps/plate-limit-app";
import {
  DEFAULT_TIMETABLE_SLOTS,
  SCHOOL_TIMETABLE_SLOTS,
  buildTimetableApp,
  resolveTwoDisplayDays,
} from "~/features/inkapps/timetable-app";
import { SCREEN_PROFILES } from "~/types";
import { validateInkAppBundle } from "./helpers";
import {
  BytecodeBuilder,
  INKAPP_FLAG_LANDSCAPE,
  INKAPP_FORMAT_VER,
  INKAPP_HEADER_SIZE,
  INKAPP_MAGIC,
  OP,
  SYSCALL,
  calcCrc32,
  packInkAppBundle,
} from "./isa";
import { runInkVmSimulator, simUnixToDate } from "./simulator";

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

    // Empty-weekend skip logic (SCHOOL_TIMETABLE_SLOTS has empty Sat & Sun)
    expect(resolveTwoDisplayDays(5, SCHOOL_TIMETABLE_SLOTS)).toEqual([5, 1]); // Fri -> Fri + Mon
    expect(resolveTwoDisplayDays(6, SCHOOL_TIMETABLE_SLOTS)).toEqual([1, 2]); // Sat -> Mon + Tue
    expect(resolveTwoDisplayDays(0, SCHOOL_TIMETABLE_SLOTS)).toEqual([1, 2]); // Sun -> Mon + Tue

    // Week-grid vertical mode packs & runs cleanly
    const weekPacked = buildTimetableApp({
      theme: "red",
      slots: SCHOOL_TIMETABLE_SLOTS,
      layoutMode: "week",
      screen: profile,
    });
    expect(validateInkAppBundle(weekPacked.bundle).ok).toBe(true);
    expect(weekPacked.assetCount).toBe(7);
  });

  it("handles leap year, year rollover, and strict black theme with zero red ink", () => {
    const profile = SCREEN_PROFILES["213"];
    const packed = buildAutoCalendarApp({
      theme: "black",
      footerText: "BLACK THEME",
      screen: profile,
      orientation: "landscape",
    });

    // 2024-02-29 12:00 +08:00 -> next midnight is 2024-03-01 00:00:05 +08:00
    const leapTs = Math.floor(Date.UTC(2024, 1, 29, 4, 0, 0) / 1000);
    const rLeap = runInkVmSimulator({
      bundle: packed.bundle,
      visibleW: profile.visibleW,
      hwW: profile.hwW,
      height: profile.height,
      unixTs: leapTs,
      tzOffsetMin: 480,
    });
    expect(rLeap.err).toBe(0);
    expect(rLeap.persist[0]).toBe(20240229);
    // Strict black theme should have zero red pixels
    expect(rLeap.fb.redPlane.some((b) => b !== 0)).toBe(false);
    const afterLeap = simUnixToDate(rLeap.nextWakeTs, 480);
    expect(afterLeap.year).toBe(2024);
    expect(afterLeap.month).toBe(3);
    expect(afterLeap.day).toBe(1);

    // 2026-12-31 23:50 +08:00 -> next midnight is 2027-01-01 00:00:05 +08:00
    const nyeTs = Math.floor(Date.UTC(2026, 11, 31, 15, 50, 0) / 1000);
    const rNye = runInkVmSimulator({
      bundle: packed.bundle,
      visibleW: profile.visibleW,
      hwW: profile.hwW,
      height: profile.height,
      unixTs: nyeTs,
      tzOffsetMin: 480,
    });
    const newYear = simUnixToDate(rNye.nextWakeTs, 480);
    expect(newYear.year).toBe(2027);
    expect(newYear.month).toBe(1);
    expect(newYear.day).toBe(1);
  });

  it("validates bundle integrity and catches simulator stack overflow on syscalls", () => {
    const profile = SCREEN_PROFILES["213"];
    const packed = buildTimetableApp({
      theme: "black",
      slots: [],
      screen: profile,
    });
    expect(validateInkAppBundle(packed.bundle).ok).toBe(true);

    // Corrupt a payload byte -> CRC mismatch
    const corrupted = packed.bundle.slice();
    corrupted[corrupted.length - 1] ^= 0xff;
    const badCheck = validateInkAppBundle(corrupted);
    expect(badCheck.ok).toBe(false);

    // Push 64 values then call SYS_UNIX_TIME -> stack overflow (err === 2)
    const b = new BytecodeBuilder();
    for (let i = 0; i < 64; i++) b.i8(1);
    b.sys(SYSCALL.SYS_UNIX_TIME).op(OP.HALT);
    const overflowBundle = packInkAppBundle({
      appVer: 1,
      bytecode: b.build(),
      assets: [],
    }).bundle;
    const sim = runInkVmSimulator({
      bundle: overflowBundle,
      visibleW: profile.visibleW,
      hwW: profile.hwW,
      height: profile.height,
      unixTs: 1795924800,
      tzOffsetMin: 480,
    });
    expect(sim.err).toBe(2);
  });

  it("switches countdown layout on due-today and overdue days automatically", () => {
    const profile = SCREEN_PROFILES["213"];
    const packed = buildCountdownApp({
      mode: "countdown",
      title: "项目上线",
      targetDate: "2026-12-10",
      startDate: "2026-11-10",
      showProgress: true,
      overdueStyle: "alert",
      theme: "red",
      orientation: "landscape",
      screen: profile,
    });
    expect(validateInkAppBundle(packed.bundle).ok).toBe(true);
    expect(packed.assetCount).toBe(13); // 3 backgrounds + 10 digits

    const runOn = (y: number, m: number, d: number, persist?: Int32Array) =>
      runInkVmSimulator({
        bundle: packed.bundle,
        visibleW: profile.visibleW,
        hwW: profile.hwW,
        height: profile.height,
        unixTs: Math.floor(Date.UTC(y, m - 1, d, 4, 0, 0) / 1000), // 12:00 +08:00
        tzOffsetMin: 480,
        persist,
      });

    // 5 days before due -> normal countdown
    const rBefore = runOn(2026, 12, 5);
    expect(rBefore.err).toBe(0);
    expect(rBefore.refreshRequested).toBe(true);
    expect(rBefore.persist[0]).toBe(20261205);

    // Due today -> switches to Asset 1 (full-bleed red alert in fallback)
    const rDue = runOn(2026, 12, 10, rBefore.persist);
    expect(rDue.err).toBe(0);
    expect(rDue.refreshRequested).toBe(true);
    expect(rDue.persist[0]).toBe(20261210);
    // Due-today full-bleed red screen has much higher red coverage than normal screen
    const dueRedBytes = rDue.fb.redPlane.reduce((acc, b) => acc + (b ? 1 : 0), 0);
    const beforeRedBytes = rBefore.fb.redPlane.reduce((acc, b) => acc + (b ? 1 : 0), 0);
    expect(dueRedBytes).toBeGreaterThan(beforeRedBytes);

    // Overdue 3 days -> switches to Asset 2
    const rOver = runOn(2026, 12, 13, rDue.persist);
    expect(rOver.err).toBe(0);
    expect(rOver.refreshRequested).toBe(true);
    expect(rOver.persist[0]).toBe(20261213);
  });

  it("switches vehicle plate limit alert across weekdays and rotates rules", () => {
    expect(extractPlateTailDigit("川A·12346")).toBe(6);
    expect(extractPlateTailDigit("京A·8888X")).toBe(8);
    expect(rotateLimitRules(STANDARD_LIMIT_RULES)).toEqual(["5,0", "1,6", "2,7", "3,8", "4,9"]);

    const profile = SCREEN_PROFILES["213"];
    const packed = buildPlateLimitApp({
      plateText: "川A·12346",
      myTailDigit: 6, // Restricted on Monday (1,6)
      cityLabel: "成都",
      rules: STANDARD_LIMIT_RULES,
      orientation: "landscape",
      screen: profile,
    });
    expect(validateInkAppBundle(packed.bundle).ok).toBe(true);
    expect(packed.assetCount).toBe(7);

    // Sunday 2026-11-29 (day before Monday restriction -> tomorrow warning)
    const rSun = runInkVmSimulator({
      bundle: packed.bundle,
      visibleW: profile.visibleW,
      hwW: profile.hwW,
      height: profile.height,
      unixTs: Math.floor(Date.UTC(2026, 10, 29, 4, 0, 0) / 1000),
      tzOffsetMin: 480,
    });
    expect(rSun.err).toBe(0);

    // Monday 2026-11-30 (restricted day -> full-bleed red alert!)
    const rMon = runInkVmSimulator({
      bundle: packed.bundle,
      visibleW: profile.visibleW,
      hwW: profile.hwW,
      height: profile.height,
      unixTs: Math.floor(Date.UTC(2026, 10, 30, 4, 0, 0) / 1000),
      tzOffsetMin: 480,
      persist: rSun.persist,
    });
    expect(rMon.err).toBe(0);
    expect(rMon.refreshRequested).toBe(true);
    const monRed = rMon.fb.redPlane.reduce((acc, b) => acc + (b ? 1 : 0), 0);
    const sunRed = rSun.fb.redPlane.reduce((acc, b) => acc + (b ? 1 : 0), 0);
    expect(monRed).toBeGreaterThan(sunRed);
  });
});
