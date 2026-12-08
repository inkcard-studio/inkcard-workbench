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
import {
  CALENDAR_APP_VERSIONS,
  getCompatibleVersions,
  getNewerLockedVersion,
  resolveLatestCompatibleVersion,
} from "~/features/inkapps/registry";
import { SCREEN_PROFILES } from "~/types";
import {
  compareFirmwareVersion,
  formatFirmwareRange,
  isFirmwareCompatible,
  isFirmwareInRange,
  parseFirmwareVersion,
  validateInkAppBundle,
} from "./helpers";
import {
  BytecodeBuilder,
  INKAPP_FLAG_LANDSCAPE,
  INKAPP_FORMAT_VER,
  INKAPP_FORMAT_VER_MIN,
  INKAPP_HEADER_SIZE,
  INKAPP_MAGIC,
  OP,
  SYSCALL,
  calcCrc32,
  encodeRawDataAsset,
  packInkAppBundle,
} from "./isa";
import { runInkVmSimulator, simDaysFromDate, simUnixToDate } from "./simulator";
import { TCCD_CALENDAR_BIN } from "./tccd-data";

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
      expect(dv.getUint16(4, true)).toBe(INKAPP_FORMAT_VER_MIN);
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

  it("resolves firmware version compatibility and auto-selects latest supported app version", () => {
    expect(parseFirmwareVersion("v2.0.2")).toEqual([2, 0, 2]);
    expect(parseFirmwareVersion("v1.7")).toEqual([1, 7, 0]);
    expect(parseFirmwareVersion(null)).toBeNull();
    expect(compareFirmwareVersion("v2.1.0", "2.0.2")).toBeGreaterThan(0);
    expect(isFirmwareCompatible("v2.0.2", "2.0.0")).toBe(true);
    expect(isFirmwareCompatible("v2.0.2", "2.1.0")).toBe(false);
    expect(isFirmwareCompatible("v2.1.0", "2.1.0")).toBe(true);
    expect(isFirmwareInRange("v2.1.0", { min: "2.1.0", max: "2.1.1" })).toBe(true);
    expect(isFirmwareInRange("v2.1.1", { min: "2.1.0", max: "2.1.1" })).toBe(true);
    expect(isFirmwareInRange("v2.1.2", { min: "2.1.0", max: "2.1.1" })).toBe(false);
    expect(formatFirmwareRange({ min: "2.0.0" })).toBe("v2.0.0+");
    expect(formatFirmwareRange({ min: "2.1.0", max: "2.1.1" })).toBe("v2.1.0 ~ v2.1.1");

    expect(getCompatibleVersions(CALENDAR_APP_VERSIONS, "v1.7")).toEqual([]);
    expect(resolveLatestCompatibleVersion(CALENDAR_APP_VERSIONS, "v1.7")).toBeNull();
    expect(getCompatibleVersions(CALENDAR_APP_VERSIONS, "v2.1.1").map((v) => v.appVer)).toEqual([1]);
    expect(getCompatibleVersions(CALENDAR_APP_VERSIONS, "v2.2.0").map((v) => v.appVer)).toEqual([1, 2]);
    expect(resolveLatestCompatibleVersion(CALENDAR_APP_VERSIONS, "v2.1.1")?.appVer).toBe(1);
    expect(resolveLatestCompatibleVersion(CALENDAR_APP_VERSIONS, "v2.2.0")?.appVer).toBe(2);
    expect(resolveLatestCompatibleVersion(CALENDAR_APP_VERSIONS, null)?.appVer).toBe(2);
    expect(getNewerLockedVersion(CALENDAR_APP_VERSIONS, "v2.1.1")?.appVer).toBe(2);
    expect(getNewerLockedVersion(CALENDAR_APP_VERSIONS, "v2.2.0")).toBeNull();
  });

  it("supports v2 syscalls (RAW_DATA asset read, mem[], days_from_date) in simulator", () => {
    expect(simDaysFromDate(1970, 1, 1)).toBe(0);
    expect(simDaysFromDate(2025, 7, 25) - simDaysFromDate(2025, 1, 29)).toBe(177);
    expect(TCCD_CALENDAR_BIN.length).toBe(1840);

    const b = new BytecodeBuilder();
    // persist[0] = asset_len(0)
    b.i8(0).i8(0).sys(SYSCALL.SYS_ASSET_LEN).sys(SYSCALL.SYS_PERSIST_SET);
    // persist[1] = asset_read(0, 36 + 124 * 3, 3) -> 2025 raw24 = 0x10ea56
    b.i8(1).i8(0).pushInt(36 + 124 * 3).i8(3).sys(SYSCALL.SYS_ASSET_READ).sys(SYSCALL.SYS_PERSIST_SET);
    // mem[63] = 4321; persist[2] = mem[63] + mem[64](OOB -> 0)
    b.i8(63).i16(4321).sys(SYSCALL.SYS_MEM_SET);
    b.i8(2).i8(63).sys(SYSCALL.SYS_MEM_GET).i8(64).sys(SYSCALL.SYS_MEM_GET).op(OP.ADD).sys(SYSCALL.SYS_PERSIST_SET);
    // persist[3] = days_from_date(2025, 7, 25) - days_from_date(2025, 1, 29) -> 177
    b.i8(3)
      .i16(2025)
      .i8(7)
      .i8(25)
      .sys(SYSCALL.SYS_DAYS_FROM_DATE)
      .i16(2025)
      .i8(1)
      .i8(29)
      .sys(SYSCALL.SYS_DAYS_FROM_DATE)
      .op(OP.SUB)
      .sys(SYSCALL.SYS_PERSIST_SET);
    b.op(OP.HALT);

    const packed = packInkAppBundle({
      appVer: 2,
      formatVer: INKAPP_FORMAT_VER,
      bytecode: b.build(),
      assets: [encodeRawDataAsset(TCCD_CALENDAR_BIN)],
    });
    const checked = validateInkAppBundle(packed.bundle);
    expect(checked).toMatchObject({ ok: true, formatVer: 2 });

    const profile = SCREEN_PROFILES["213"];
    const r = runInkVmSimulator({
      bundle: packed.bundle,
      visibleW: profile.visibleW,
      hwW: profile.hwW,
      height: profile.height,
      unixTs: 1753416000,
      tzOffsetMin: 480,
    });
    expect(r.err).toBe(0);
    expect(r.persist[0]).toBe(1840);
    expect(r.persist[1]).toBe(0x10ea56);
    expect(r.persist[2]).toBe(4321);
    expect(r.persist[3]).toBe(177);
  });

  it("packs and runs Calendar v2 (lunar + solar terms) across screens, orientations, and edge dates", () => {
    for (const profile of [SCREEN_PROFILES["213"], SCREEN_PROFILES["290"]]) {
      for (const orientation of ["portrait", "landscape"] as const) {
        const packed = buildAutoCalendarApp({
          theme: "red",
          footerText: "农历日历",
          screen: profile,
          orientation,
          appVer: 2,
        });
        expect(packed.appVer).toBe(2);
        expect(packed.formatVer).toBe(2);
        expect(packed.assetCount).toBe(123);
        expect(packed.bundle.length).toBeLessThan(20 * 1024);

        // Leap 6th month, Xiaohan, pre-Spring-Festival, Dec past Dongzhi (next year Xiaohan), 1901-01-01
        for (const [y, m, d] of [
          [2025, 7, 25],
          [2025, 1, 5],
          [2025, 1, 15],
          [2025, 12, 25],
          [2026, 12, 8],
          [1901, 1, 1],
        ] as const) {
          const unixTs = Math.floor(Date.UTC(y, m - 1, d, 4, 0, 0) / 1000);
          const r = runInkVmSimulator({
            bundle: packed.bundle,
            visibleW: profile.visibleW,
            hwW: profile.hwW,
            height: profile.height,
            unixTs,
            tzOffsetMin: 480,
          });
          expect(r.err).toBe(0);
          expect(r.refreshRequested).toBe(true);
          expect(r.stepsExecuted).toBeLessThan(10000);
        }
      }
    }
  });
});
