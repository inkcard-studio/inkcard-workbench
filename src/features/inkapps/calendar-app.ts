import { centeredBaselineY } from "~/features/cards/helpers";
import { getLoadedBitmapFont } from "~/infra/canvas/bitmap-font";
import { pixelFont, renderWithBitmapFont } from "~/infra/canvas/canvas";
import { rasterizeGeometricDigit1bpp } from "~/infra/canvas/pixel-display-digits";
import type { Orientation, ScreenProfile } from "~/types";
import {
  emitDailyGuardEpilogue,
  emitDailyGuardPrologue,
  quantizeCanvasToBwr,
  truncateToWidth,
} from "~/infra/inkapp/helpers";
import {
  BytecodeBuilder,
  DATE_FIELD,
  INKAPP_FLAG_FLIP180,
  INKAPP_FLAG_LANDSCAPE,
  INK_COLOR,
  OP,
  SYSCALL,
  encode1bppRleAsset,
  encodeBwr2PlaneRleAsset,
  encodeRawDataAsset,
  packInkAppBundle,
} from "~/infra/inkapp/isa";
import type { InkAppAssetInput, PackedInkApp } from "~/infra/inkapp/isa";
import {
  BRANCH_ZODIAC_YEAR_LABELS,
  HEAVENLY_STEM_LABELS,
  LUNAR_DAY_LABELS,
  LUNAR_MONTH_LABELS,
  SOLAR_TERM_LABELS,
  TCCD_CALENDAR_BIN,
  TCCD_END_YEAR,
  TCCD_HEADER_SIZE,
  TCCD_SOLAR_TERM_TABLE_OFFSET,
  TCCD_START_YEAR,
  ZODIAC_YEAR_LABELS,
} from "~/infra/inkapp/tccd-data";

export type CalendarAppVersion = 1 | 2;

export interface CalendarAppOptions {
  theme: "red" | "black";
  footerText: string;
  screen: ScreenProfile;
  orientation?: Orientation;
  flip180?: boolean;
  bitmapFontsReady?: boolean;
  appVer?: CalendarAppVersion;
}

const WEEKDAY_LABELS = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"] as const;
const WEEK_HEADERS = ["日", "一", "二", "三", "四", "五", "六"] as const;

interface CalendarLayoutMetrics {
  landscape: boolean;
  logicalW: number;
  logicalH: number;
  /* Portrait: top banner height; Landscape: left panel width */
  headerH: number;
  leftW: number;
  ymX: number;
  ymY: number;
  digitW: number;
  digitH: number;
  digitX0: number;
  digitY: number;
  digitGap: number;
  digitColor: number;
  wdayW: number;
  wdayH: number;
  wdayX: number;
  wdayY: number;
  wdayWhite: boolean;
  gridHeaderY: number;
  gridX: number;
  gridY: number;
  colW: number;
  rowH: number;
  footerY: number;
}

function getLayoutMetrics(screen: ScreenProfile, orientation: Orientation): CalendarLayoutMetrics {
  const is290 = screen.id === "290";
  if (orientation === "landscape") {
    const logicalW = screen.height;
    const logicalH = screen.visibleW;
    const leftW = is290 ? 104 : 88;
    const digitW = is290 ? 34 : 30;
    const digitH = is290 ? 52 : 48;
    const digitGap = 4;
    const wdayW = is290 ? 72 : 64;
    return {
      landscape: true,
      logicalW,
      logicalH,
      headerH: 0,
      leftW,
      ymX: Math.floor((leftW - 43) / 2),
      ymY: is290 ? 11 : 10,
      digitW,
      digitH,
      digitX0: Math.floor((leftW - (digitW * 2 + digitGap)) / 2),
      digitY: is290 ? 34 : 31,
      digitGap,
      digitColor: INK_COLOR.WHITE,
      wdayW,
      wdayH: 18,
      wdayX: Math.floor((leftW - wdayW) / 2),
      wdayY: is290 ? 96 : 90,
      wdayWhite: true,
      gridHeaderY: 6,
      gridX: is290 ? 110 : 94,
      gridY: is290 ? 24 : 23,
      colW: is290 ? 26 : 22,
      rowH: is290 ? 15 : 14,
      footerY: is290 ? 116 : 110,
    };
  }

  const logicalW = screen.visibleW;
  const logicalH = screen.height;
  const headerH = is290 ? 30 : 26;
  const digitW = is290 ? 32 : 28;
  const digitH = is290 ? 50 : 44;
  const digitGap = 4;
  const wdayW = is290 ? 72 : 64;
  return {
    landscape: false,
    logicalW,
    logicalH,
    headerH,
    leftW: 0,
    ymX: 7,
    ymY: Math.floor((headerH - V2_YM_DIGIT_H) / 2),
    digitW,
    digitH,
    digitX0: Math.floor((logicalW - (digitW * 2 + digitGap)) / 2),
    digitY: is290 ? 38 : 33,
    digitGap,
    digitColor: INK_COLOR.BLACK,
    wdayW,
    wdayH: 18,
    wdayX: Math.floor((logicalW - wdayW) / 2),
    wdayY: is290 ? 94 : 82,
    wdayWhite: false,
    gridHeaderY: is290 ? 120 : 106,
    gridX: 2,
    gridY: is290 ? 138 : 122,
    colW: is290 ? 18 : 17,
    rowH: is290 ? 20 : 17,
    footerY: is290 ? 270 : 230,
  };
}

function rasterizeBitmapText1bpp(text: string, width: number, height: number, fontPx: number): Uint8Array {
  const rowBytes = (width + 7) >> 3;
  const out = new Uint8Array(rowBytes * height);
  if (typeof document === "undefined") {
    for (let r = 2; r < height - 2; r++) {
      out[r * rowBytes] = 0x7e;
    }
    return out;
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return out;

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);
  renderWithBitmapFont(ctx, (rctx) => {
    rctx.fillStyle = "#000000";
    rctx.font = pixelFont(fontPx);
    rctx.textAlign = "center";
    rctx.textBaseline = "alphabetic";
    rctx.fillText(text, Math.floor(width / 2), centeredBaselineY(0, height, fontPx));
  });

  const img = ctx.getImageData(0, 0, width, height).data;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = (y * width + x) * 4;
      const luma = 0.299 * img[p] + 0.587 * img[p + 1] + 0.114 * img[p + 2];
      if (luma < 155) {
        out[y * rowBytes + (x >> 3)] |= 0x80 >> (x & 7);
      }
    }
  }
  return out;
}

function buildBackgroundAsset(opts: CalendarAppOptions, m: CalendarLayoutMetrics): InkAppAssetInput {
  const { screen, theme, footerText } = opts;
  const assetW = m.landscape ? m.logicalW : screen.hwW;
  const assetH = m.logicalH;
  const rowBytes = (assetW + 7) >> 3;
  const planeBytes = rowBytes * assetH;

  if (typeof document === "undefined") {
    const bw = new Uint8Array(planeBytes);
    const red = new Uint8Array(planeBytes);
    const target = theme === "red" ? red : bw;
    if (m.landscape) {
      for (let y = 0; y < assetH; y++) {
        for (let x = 0; x < m.leftW; x++) {
          target[y * rowBytes + (x >> 3)] |= 0x80 >> (x & 7);
        }
      }
    } else {
      target.fill(0xff, 0, rowBytes * m.headerH);
    }
    return encodeBwr2PlaneRleAsset(assetW, assetH, bw, red);
  }

  const canvas = document.createElement("canvas");
  canvas.width = m.logicalW;
  canvas.height = m.logicalH;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return encodeBwr2PlaneRleAsset(assetW, assetH, new Uint8Array(planeBytes), new Uint8Array(planeBytes));
  }

  const accentHex = theme === "red" ? "#C8232C" : "#111111";

  // White background
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, m.logicalW, m.logicalH);

  if (m.landscape) {
    // Left solid accent panel
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, m.leftW, m.logicalH);

    renderWithBitmapFont(ctx, (rctx) => {
      // Weekday headers (日 一 二 三 四 五 六)
      rctx.font = pixelFont(10);
      rctx.textAlign = "center";
      rctx.textBaseline = "alphabetic";
      const wdayHeaderBaseY = centeredBaselineY(2, m.gridY - 3, 10);
      for (let i = 0; i < 7; i++) {
        rctx.fillStyle = i === 0 || i === 6 ? accentHex : "#111111";
        const cx = m.gridX + i * m.colW + Math.floor((m.colW - 2) / 2);
        rctx.fillText(WEEK_HEADERS[i], cx, wdayHeaderBaseY);
      }

      // Divider below weekday headers
      rctx.fillStyle = "#111111";
      rctx.fillRect(m.leftW + 4, m.gridY - 3, m.logicalW - m.leftW - 8, 1);

      // Footer divider + motto on right panel
      rctx.fillStyle = "#111111";
      rctx.fillRect(m.leftW + 4, m.footerY - 2, m.logicalW - m.leftW - 8, 1);
      const label = footerText.trim() || "INKCARD · AUTO";
      rctx.font = pixelFont(10);
      rctx.textAlign = "center";
      rctx.textBaseline = "alphabetic";
      const rightCenterX = m.leftW + Math.floor((m.logicalW - m.leftW) / 2);
      const maxFooterW = m.logicalW - m.leftW - 10;
      rctx.fillText(truncateToWidth(rctx, label, maxFooterW), rightCenterX, centeredBaselineY(m.footerY - 1, m.logicalH - 1, 10));
    });
  } else {
    // Portrait top header bar
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, m.logicalW, m.headerH);

    renderWithBitmapFont(ctx, (rctx) => {
      rctx.fillStyle = "#FFFFFF";
      rctx.font = pixelFont(12);
      rctx.textAlign = "right";
      rctx.textBaseline = "alphabetic";
      rctx.fillText("日历", m.logicalW - 6, centeredBaselineY(0, m.headerH, 12));

      rctx.fillStyle = "#111111";
      rctx.fillRect(4, m.gridHeaderY - 4, m.logicalW - 8, 1);

      rctx.font = pixelFont(10);
      rctx.textAlign = "center";
      rctx.textBaseline = "alphabetic";
      const wdayHeaderBaseY = centeredBaselineY(m.gridHeaderY - 2, m.gridY - 4, 10);
      for (let i = 0; i < 7; i++) {
        rctx.fillStyle = i === 0 || i === 6 ? accentHex : "#111111";
        const cx = m.gridX + i * m.colW + Math.floor((m.colW - 1) / 2);
        rctx.fillText(WEEK_HEADERS[i], cx, wdayHeaderBaseY);
      }

      rctx.fillStyle = "#111111";
      rctx.fillRect(4, m.gridY - 4, m.logicalW - 8, 1);

      rctx.fillStyle = "#111111";
      rctx.fillRect(4, m.footerY - 4, m.logicalW - 8, 1);
      const label = footerText.trim() || "INKCARD · AUTO";
      rctx.font = pixelFont(10);
      rctx.textAlign = "center";
      rctx.textBaseline = "alphabetic";
      rctx.fillText(
        truncateToWidth(rctx, label, m.logicalW - 10),
        Math.floor(m.logicalW / 2),
        centeredBaselineY(m.footerY - 2, m.logicalH - 2, 10),
      );
    });
  }

  const { bwPlane, redPlane } = quantizeCanvasToBwr(canvas, assetW, assetH);
  return encodeBwr2PlaneRleAsset(assetW, assetH, bwPlane, redPlane);
}

function buildCalendarBytecode(m: CalendarLayoutMetrics, theme: "red" | "black"): Uint8Array {
  const b = new BytecodeBuilder();
  const accentInk = theme === "red" ? INK_COLOR.RED : INK_COLOR.BLACK;
  const skipDrawPatch = emitDailyGuardPrologue(b);

  // Blit Asset 0 (full-screen BWR RLE background)
  b.i8(0).i8(0).i8(0).i8(INK_COLOR.BLACK).sys(SYSCALL.GFX_BLIT_ASSET);

  // Header YYYY-MM (white 5x7 digits on red/black bar)
  b.pushInt(m.ymX).pushInt(m.ymY).i8(DATE_FIELD.YEAR).sys(SYSCALL.SYS_DATE_FIELD).i8(4).i8(1).i8(INK_COLOR.WHITE);
  b.sys(SYSCALL.GFX_DRAW_NUM);
  b.pushInt(m.ymX + 25).pushInt(m.ymY + 3).i8(4).i8(INK_COLOR.WHITE).sys(SYSCALL.GFX_HLINE);
  b.pushInt(m.ymX + 31).pushInt(m.ymY).i8(DATE_FIELD.MONTH).sys(SYSCALL.SYS_DATE_FIELD).i8(2).i8(1).i8(INK_COLOR.WHITE);
  b.sys(SYSCALL.GFX_DRAW_NUM);

  // local 1 = today (1..31)
  b.i8(DATE_FIELD.DAY).sys(SYSCALL.SYS_DATE_FIELD).store(1);

  // Big centered 2-digit day using Assets 1..10 ('0'..'9')
  const digitX1 = m.digitX0 + m.digitW + m.digitGap;
  b.i8(1).load(1).i8(10).op(OP.DIV).op(OP.ADD);
  b.pushInt(m.digitX0).pushInt(m.digitY).pushInt(m.digitColor).sys(SYSCALL.GFX_BLIT_ASSET);

  b.i8(1).load(1).i8(10).op(OP.MOD).op(OP.ADD);
  b.pushInt(digitX1).pushInt(m.digitY).pushInt(m.digitColor).sys(SYSCALL.GFX_BLIT_ASSET);

  // Chinese weekday sprite: assetId = 11 + weekday
  b.i8(11).i8(DATE_FIELD.WEEKDAY).sys(SYSCALL.SYS_DATE_FIELD).op(OP.ADD);
  b.pushInt(m.wdayX).pushInt(m.wdayY);
  if (m.wdayWhite) {
    b.i8(INK_COLOR.WHITE);
  } else if (accentInk === INK_COLOR.BLACK) {
    b.i8(INK_COLOR.BLACK);
  } else {
    b.i8(DATE_FIELD.WEEKDAY).sys(SYSCALL.SYS_DATE_FIELD).i8(0).op(OP.EQ);
    b.i8(DATE_FIELD.WEEKDAY).sys(SYSCALL.SYS_DATE_FIELD).i8(6).op(OP.EQ).op(OP.OR);
    const wdayNotWeekend = b.jmpPlaceholder(OP.JZ);
    b.i8(accentInk);
    const wdayColorDone = b.jmpPlaceholder(OP.JMP);
    b.patchTarget(wdayNotWeekend);
    b.i8(INK_COLOR.BLACK);
    b.patchTarget(wdayColorDone);
  }
  b.sys(SYSCALL.GFX_BLIT_ASSET);

  // Monthly grid loop: d = 1 .. daysInMonth
  b.i8(DATE_FIELD.DAYS_IN_MONTH).sys(SYSCALL.SYS_DATE_FIELD).store(2);
  b.i8(DATE_FIELD.FIRST_WDAY).sys(SYSCALL.SYS_DATE_FIELD).store(3);
  b.i8(1).store(4);

  const loopStart = b.length;
  b.load(4).load(2).op(OP.GT);
  const loopDone = b.jmpPlaceholder(OP.JNZ);

  // slot = firstWday + d - 1; col = slot % 7; row = slot / 7
  b.load(3).load(4).op(OP.ADD).i8(1).op(OP.SUB).store(5);
  b.load(5).i8(7).op(OP.MOD).store(6);
  b.load(5).i8(7).op(OP.DIV).store(7);

  // cellX = gridX + col * colW; cellY = gridY + row * rowH
  b.pushInt(m.gridX).load(6).pushInt(m.colW).op(OP.MUL).op(OP.ADD).store(8);
  b.pushInt(m.gridY).load(7).pushInt(m.rowH).op(OP.MUL).op(OP.ADD).store(9);

  const singleDigitOffX = Math.max(2, Math.floor((m.colW - 2 - 5) / 2));
  const doubleDigitOffX = Math.max(1, Math.floor((m.colW - 2 - 11) / 2));
  const numOffsetY = Math.max(2, Math.floor((m.rowH - 2 - 7) / 2));

  // Is d == today?
  b.load(4).load(1).op(OP.EQ);
  const notTodayPatch = b.jmpPlaceholder(OP.JZ);

  // Today: filled accent highlight box + WHITE day number
  b.load(8).load(9).pushInt(m.colW - 2).pushInt(m.rowH - 2).i8(accentInk).sys(SYSCALL.GFX_FILL_RECT);
  b.load(8).load(4).i8(10).op(OP.LT);
  const todayTwoDigit = b.jmpPlaceholder(OP.JZ);
  b.pushInt(singleDigitOffX).op(OP.ADD);
  const todayXDone = b.jmpPlaceholder(OP.JMP);
  b.patchTarget(todayTwoDigit);
  b.pushInt(doubleDigitOffX).op(OP.ADD);
  b.patchTarget(todayXDone);
  b.load(9).pushInt(numOffsetY).op(OP.ADD).load(4).i8(1).i8(1).i8(INK_COLOR.WHITE).sys(SYSCALL.GFX_DRAW_NUM);
  const nextDayPatch = b.jmpPlaceholder(OP.JMP);

  // Not today: BLACK (or accentInk on Sunday/Saturday)
  b.patchTarget(notTodayPatch);
  b.load(8).load(4).i8(10).op(OP.LT);
  const normTwoDigit = b.jmpPlaceholder(OP.JZ);
  b.pushInt(singleDigitOffX).op(OP.ADD);
  const normXDone = b.jmpPlaceholder(OP.JMP);
  b.patchTarget(normTwoDigit);
  b.pushInt(doubleDigitOffX).op(OP.ADD);
  b.patchTarget(normXDone);
  b.load(9).pushInt(numOffsetY).op(OP.ADD).load(4).i8(1).i8(1);
  if (accentInk === INK_COLOR.BLACK) {
    b.i8(INK_COLOR.BLACK);
  } else {
    b.load(6).i8(0).op(OP.EQ).load(6).i8(6).op(OP.EQ).op(OP.OR);
    const normWeekday = b.jmpPlaceholder(OP.JZ);
    b.i8(accentInk);
    const normColorDone = b.jmpPlaceholder(OP.JMP);
    b.patchTarget(normWeekday);
    b.i8(INK_COLOR.BLACK);
    b.patchTarget(normColorDone);
  }
  b.sys(SYSCALL.GFX_DRAW_NUM);

  // d = d + 1; jmp loopStart
  b.patchTarget(nextDayPatch);
  b.load(4).i8(1).op(OP.ADD).store(4);
  b.jmp(loopStart);

  b.patchTarget(loopDone);

  emitDailyGuardEpilogue(b, skipDrawPatch);
  return b.build();
}

export function buildAutoCalendarApp(opts: CalendarAppOptions): PackedInkApp {
  if (opts.appVer === 2) {
    return buildAutoCalendarV2App(opts);
  }
  const orientation = opts.orientation ?? "portrait";
  const m = getLayoutMetrics(opts.screen, orientation);
  const assets: InkAppAssetInput[] = [];

  // Asset 0: full-screen BWR RLE background
  assets.push(buildBackgroundAsset(opts, m));

  // Assets 1..10: crisp 1bpp geometric display digits '0'..'9'
  for (let d = 0; d <= 9; d++) {
    const raw = rasterizeGeometricDigit1bpp(String(d), m.digitW, m.digitH);
    assets.push(encode1bppRleAsset(m.digitW, m.digitH, raw));
  }

  // Assets 11..17: crisp 12px pixel bitmap Chinese weekday labels 星期日..星期六
  for (const label of WEEKDAY_LABELS) {
    const raw = rasterizeBitmapText1bpp(label, m.wdayW, m.wdayH, 12);
    assets.push(encode1bppRleAsset(m.wdayW, m.wdayH, raw));
  }

  const bytecode = buildCalendarBytecode(m, opts.theme);
  let flags = 0;
  if (opts.flip180) flags |= INKAPP_FLAG_FLIP180;
  if (m.landscape) flags |= INKAPP_FLAG_LANDSCAPE;

  return packInkAppBundle({
    appVer: 1,
    formatVer: 1,
    bytecode,
    assets,
    flags,
  });
}

/* ==================== Calendar v2 (Lunar + 24 Solar Terms via TCCD v1) ==================== */

const V2_ASSET_TCCD = 11;
const V2_ASSET_LUNAR_MONTH_BASE = 12; /* 12..23 (12 months) */
const V2_ASSET_LUNAR_LEAP = 24; /* '闰' */
const V2_ASSET_LUNAR_DAY_BASE = 25; /* 25..54 (30 days) */
const V2_ASSET_SOLAR_TERM_BASE = 55; /* 55..78 (24 solar terms) */
const V2_ASSET_DAYS_AFTER = 79; /* '天后' */
const V2_ASSET_YM_DIGIT_BASE = 80; /* 80..89 (pixel16 1x digits '0'..'9', 8x11) */
const V2_ASSET_STEM_BASE = 90; /* 90..99 (10 heavenly stems) */
const V2_ASSET_BRANCH_ZODIAC_BASE = 100; /* 100..111 (12 '子鼠年'..'亥猪年') */
const V2_ASSET_TERM_DIGIT_BASE = 112; /* 112..121 (bitmap digits '0'..'9', matches CJK term font) */
const V2_ASSET_YM_SLASH = 122; /* pixel16 1x '/' separator (8x11) */
const V2_YM_DIGIT_W = 8;
const V2_YM_DIGIT_H = 11;
const V2_YM_STEP = 9; /* 1px extra tracking between YYYY / MM digits */
const V2_YM_TOTAL_W = 68; /* 4 digits(35) + ' / '(16) + 2 digits(17) */

interface CalendarV2LayoutMetrics extends CalendarLayoutMetrics {
  compactYearLabel: boolean; /* When true (2.13" landscape), show "牛年" instead of "辛丑牛年" */
  ganzhiY: number;
  ganzhiStemW: number;
  ganzhiRestW: number;
  ganzhiH: number;
  ganzhiLunarGap: number;
  lunarY: number;
  lunarH: number;
  lunarMonthW: number;
  lunarDayW: number;
  lunarLeapW: number;
  lunarFontPx: number;
  lunarCenterX: number;
  lunarWhite: boolean;
  termFontPx: number;
  termDigitW: number;
  termW: number;
  termH: number;
  daysAfterW: number;
  termBadgePadX: number;
  termCenterX: number;
  termY: number;
}

function getV2LayoutMetrics(screen: ScreenProfile, orientation: Orientation): CalendarV2LayoutMetrics {
  const is290 = screen.id === "290";
  if (orientation === "landscape") {
    const logicalW = screen.height;
    const logicalH = screen.visibleW;
    const compactYearLabel = !is290;
    const leftW = is290 ? 120 : 102;
    const digitW = is290 ? 34 : 30;
    const digitH = is290 ? 46 : 44;
    const digitGap = 4;
    const lunarFontPx = 12;
    const lunarCharW = 12;
    return {
      landscape: true,
      compactYearLabel,
      logicalW,
      logicalH,
      headerH: 0,
      leftW,
      ymX: Math.floor((leftW - V2_YM_TOTAL_W) / 2),
      ymY: is290 ? 10 : 9,
      digitW,
      digitH,
      digitX0: Math.floor((leftW - (digitW * 2 + digitGap)) / 2),
      digitY: is290 ? 29 : 28,
      digitGap,
      digitColor: INK_COLOR.WHITE,
      wdayW: 0,
      wdayH: 0,
      wdayX: 0,
      wdayY: 0,
      wdayWhite: true,
      ganzhiY: is290 ? 82 : 77,
      ganzhiStemW: compactYearLabel ? 0 : lunarCharW,
      ganzhiRestW: compactYearLabel ? lunarCharW * 2 : lunarCharW * 3,
      ganzhiH: 14,
      ganzhiLunarGap: 4,
      lunarY: is290 ? 82 : 77,
      lunarH: 14,
      lunarMonthW: lunarCharW * 2,
      lunarDayW: lunarCharW * 2,
      lunarLeapW: lunarCharW,
      lunarFontPx,
      lunarCenterX: Math.floor(leftW / 2),
      lunarWhite: true,
      termFontPx: 12,
      termDigitW: 7,
      termW: 24,
      termH: 14,
      daysAfterW: 24,
      termBadgePadX: 4,
      termCenterX: Math.floor(leftW / 2),
      termY: is290 ? 103 : 97,
      gridHeaderY: 6,
      gridX: is290 ? 124 : 106,
      gridY: is290 ? 24 : 23,
      colW: is290 ? 24 : 20,
      rowH: is290 ? 15 : 14,
      footerY: is290 ? 116 : 110,
    };
  }

  const logicalW = screen.visibleW;
  const logicalH = screen.height;
  const headerH = is290 ? 28 : 24;
  const digitW = is290 ? 32 : 28;
  const digitH = is290 ? 48 : 42;
  const digitGap = 4;
  return {
    landscape: false,
    compactYearLabel: false,
    logicalW,
    logicalH,
    headerH,
    leftW: 0,
    ymX: 7,
    ymY: Math.floor((headerH - V2_YM_DIGIT_H) / 2),
    digitW,
    digitH,
    digitX0: Math.floor((logicalW - (digitW * 2 + digitGap)) / 2),
    digitY: is290 ? 33 : 28,
    digitGap,
    digitColor: INK_COLOR.BLACK,
    wdayW: 0,
    wdayH: 0,
    wdayX: 0,
    wdayY: 0,
    wdayWhite: false,
    ganzhiY: is290 ? 85 : 73,
    ganzhiStemW: 12,
    ganzhiRestW: 36,
    ganzhiH: 14,
    ganzhiLunarGap: 4,
    lunarY: is290 ? 85 : 73,
    lunarH: 14,
    lunarMonthW: 24,
    lunarDayW: 24,
    lunarLeapW: 12,
    lunarFontPx: 12,
    lunarCenterX: Math.floor(logicalW / 2),
    lunarWhite: false,
    termFontPx: 12,
    termDigitW: 7,
    termW: 24,
    termH: 14,
    daysAfterW: 24,
    termBadgePadX: 4,
    termCenterX: Math.floor(logicalW / 2),
    termY: is290 ? 102 : 89,
    gridHeaderY: is290 ? 127 : 112,
    gridX: 2,
    gridY: is290 ? 144 : 127,
    colW: is290 ? 18 : 17,
    rowH: is290 ? 20 : 16,
    footerY: is290 ? 270 : 230,
  };
}

function emitTccdDecodeToLocals(b: BytecodeBuilder): void {
  /*
   * Decodes today's lunar date & current/next solar term from Asset 11 (TCCD v1 calendar.bin):
   *   Inputs:  local[1] = day (1..31), local[10] = year, local[11] = month (1..12)
   *   Outputs: local[20] = lunar_month (1..12, 0 if out of range)
   *            local[21] = lunar_day (1..30)
   *            local[22] = lunar_is_leap (0|1)
   *            local[23] = solar_term (0..23, -1 if none)
   *            local[27] = days_until_term (0 if today, 1..16 for next term, -1 if none)
   *            local[29] = lunar_year (e.g. 2025)
   */
  b.i8(0).store(20);
  b.i8(0).store(21);
  b.i8(0).store(22);
  b.i8(-1).store(23);
  b.i8(-1).store(27);
  b.load(10).store(29);

  /* Range check: year >= 1901 && year <= 2100 */
  b.load(10).pushInt(TCCD_START_YEAR).op(OP.LT);
  const outOfRange1 = b.jmpPlaceholder(OP.JNZ);
  b.load(10).pushInt(TCCD_END_YEAR).op(OP.GT);
  const outOfRange2 = b.jmpPlaceholder(OP.JNZ);

  /* local[12] = today_epoch = days_from_date(year, month, day) */
  b.load(10).load(11).load(1).sys(SYSCALL.SYS_DAYS_FROM_DATE).store(12);

  /* local[13] = raw24 = asset_read(18, 36 + (year - 1901) * 3, 3) */
  b.i8(V2_ASSET_TCCD);
  b.pushInt(TCCD_HEADER_SIZE).load(10).pushInt(TCCD_START_YEAR).op(OP.SUB).i8(3).op(OP.MUL).op(OP.ADD);
  b.i8(3).sys(SYSCALL.SYS_ASSET_READ).store(13);

  /* local[14] = sf_epoch = days_from_date(year, 1, 21) + ((raw24 >> 17) & 31) */
  b.load(10).i8(1).i8(21).sys(SYSCALL.SYS_DAYS_FROM_DATE);
  b.load(13).i8(17).op(OP.SHR).i8(31).op(OP.AND).op(OP.ADD).store(14);

  /* If today_epoch < sf_epoch -> belongs to previous lunar year */
  b.load(12).load(14).op(OP.LT);
  const inCurrYear = b.jmpPlaceholder(OP.JZ);
  b.load(10).i8(1).op(OP.SUB).store(29);

  /* Check if year == 1901 (pre-start lunar tail) */
  b.load(10).pushInt(TCCD_START_YEAR).op(OP.EQ);
  const notStartYear = b.jmpPlaceholder(OP.JZ);

  /* 1901-01-01..1901-02-18: preStartLunar = 1900-11-11 (29d), then 1900-12 (30d) */
  b.load(12).pushInt(TCCD_START_YEAR).i8(1).i8(1).sys(SYSCALL.SYS_DAYS_FROM_DATE).op(OP.SUB).store(15);
  b.load(15).i8(19).op(OP.LT);
  const preMonth12 = b.jmpPlaceholder(OP.JZ);
  b.i8(11).store(20);
  b.i8(11).load(15).op(OP.ADD).store(21);
  const preDone1 = b.jmpPlaceholder(OP.JMP);
  b.patchTarget(preMonth12);
  b.i8(12).store(20);
  b.load(15).i8(19).op(OP.SUB).i8(1).op(OP.ADD).store(21);
  const preDone2 = b.jmpPlaceholder(OP.JMP);

  /* Fallback to previous year (year - 1) */
  b.patchTarget(notStartYear);
  b.i8(V2_ASSET_TCCD);
  b.pushInt(TCCD_HEADER_SIZE).load(10).pushInt(TCCD_START_YEAR + 1).op(OP.SUB).i8(3).op(OP.MUL).op(OP.ADD);
  b.i8(3).sys(SYSCALL.SYS_ASSET_READ).store(13);
  b.load(10).i8(1).op(OP.SUB).i8(1).i8(21).sys(SYSCALL.SYS_DAYS_FROM_DATE);
  b.load(13).i8(17).op(OP.SHR).i8(31).op(OP.AND).op(OP.ADD).store(14);

  /* Resolve lunar month/day within raw24 (local[13]) from sf_epoch (local[14]) */
  b.patchTarget(inCurrYear);
  b.load(12).load(14).op(OP.SUB).store(15); /* rem */
  b.load(13).i8(15).op(OP.AND).store(16); /* leap_month */
  b.load(13).i8(4).op(OP.SHR).pushInt(0x1fff).op(OP.AND).store(17); /* month_mask */
  b.i8(1).store(18); /* m = 1 */
  b.i8(0).store(19); /* k = 0 */

  const monthLoop = b.length;
  b.load(18).i8(12).op(OP.GT);
  const monthLoopEnd = b.jmpPlaceholder(OP.JNZ);

  /* tmp_days = 29 + ((month_mask >> k) & 1); k++ */
  b.i8(29).load(17).load(19).op(OP.SHR).i8(1).op(OP.AND).op(OP.ADD).store(24);
  b.load(19).i8(1).op(OP.ADD).store(19);

  /* if (rem < tmp_days) -> found regular month */
  b.load(15).load(24).op(OP.LT);
  const notRegMonth = b.jmpPlaceholder(OP.JZ);
  b.load(18).store(20);
  b.load(15).i8(1).op(OP.ADD).store(21);
  b.i8(0).store(22);
  const foundReg = b.jmpPlaceholder(OP.JMP);

  b.patchTarget(notRegMonth);
  b.load(15).load(24).op(OP.SUB).store(15);

  /* if (leap_month == m) */
  b.load(16).load(18).op(OP.EQ);
  const noLeapHere = b.jmpPlaceholder(OP.JZ);
  b.i8(29).load(17).load(19).op(OP.SHR).i8(1).op(OP.AND).op(OP.ADD).store(24);
  b.load(19).i8(1).op(OP.ADD).store(19);
  b.load(15).load(24).op(OP.LT);
  const notLeapMonth = b.jmpPlaceholder(OP.JZ);
  b.load(18).store(20);
  b.load(15).i8(1).op(OP.ADD).store(21);
  b.i8(1).store(22);
  const foundLeap = b.jmpPlaceholder(OP.JMP);

  b.patchTarget(notLeapMonth);
  b.load(15).load(24).op(OP.SUB).store(15);

  b.patchTarget(noLeapHere);
  b.load(18).i8(1).op(OP.ADD).store(18);
  b.jmp(monthLoop);

  b.patchTarget(preDone1);
  b.patchTarget(preDone2);
  b.patchTarget(foundReg);
  b.patchTarget(foundLeap);
  b.patchTarget(monthLoopEnd);

  /* Solar term lookup (current or next):
   * local[25] = 636 + (year - 1901) * 6; local[26] = t0 = (month - 1) * 2
   */
  b.pushInt(TCCD_SOLAR_TERM_TABLE_OFFSET)
    .load(10)
    .pushInt(TCCD_START_YEAR)
    .op(OP.SUB)
    .i8(6)
    .op(OP.MUL)
    .op(OP.ADD)
    .store(25);
  b.load(11).i8(1).op(OP.SUB).i8(2).op(OP.MUL).store(26);

  /* local[28] = dom(t0); if (day <= dom0) -> term=t0, days=dom0-day */
  b.i8(V2_ASSET_TCCD).i8(12).load(26).op(OP.ADD).i8(1).sys(SYSCALL.SYS_ASSET_READ);
  b.i8(V2_ASSET_TCCD).load(25).load(26).i8(2).op(OP.SHR).op(OP.ADD).i8(1).sys(SYSCALL.SYS_ASSET_READ);
  b.load(26).i8(3).op(OP.AND).i8(2).op(OP.MUL).op(OP.SHR).i8(3).op(OP.AND).op(OP.ADD).store(28);
  b.load(1).load(28).op(OP.LE);
  const checkT1 = b.jmpPlaceholder(OP.JZ);
  b.load(26).store(23);
  b.load(28).load(1).op(OP.SUB).store(27);
  const termDone1 = b.jmpPlaceholder(OP.JMP);

  /* local[26] = t1 = t0 + 1; local[28] = dom(t1); if (day <= dom1) -> term=t1, days=dom1-day */
  b.patchTarget(checkT1);
  b.load(26).i8(1).op(OP.ADD).store(26);
  b.i8(V2_ASSET_TCCD).i8(12).load(26).op(OP.ADD).i8(1).sys(SYSCALL.SYS_ASSET_READ);
  b.i8(V2_ASSET_TCCD).load(25).load(26).i8(2).op(OP.SHR).op(OP.ADD).i8(1).sys(SYSCALL.SYS_ASSET_READ);
  b.load(26).i8(3).op(OP.AND).i8(2).op(OP.MUL).op(OP.SHR).i8(3).op(OP.AND).op(OP.ADD).store(28);
  b.load(1).load(28).op(OP.LE);
  const checkNextMonthTerm = b.jmpPlaceholder(OP.JZ);
  b.load(26).store(23);
  b.load(28).load(1).op(OP.SUB).store(27);
  const termDone2 = b.jmpPlaceholder(OP.JMP);

  /* Past both solar terms of this month -> look up first term of next month */
  b.patchTarget(checkNextMonthTerm);
  b.load(11).i8(12).op(OP.LT);
  const nextYearTerm = b.jmpPlaceholder(OP.JZ);

  /* Next month in same year: t = t1 + 1, month = month + 1 */
  b.load(26).i8(1).op(OP.ADD).store(26);
  b.i8(V2_ASSET_TCCD).i8(12).load(26).op(OP.ADD).i8(1).sys(SYSCALL.SYS_ASSET_READ);
  b.i8(V2_ASSET_TCCD).load(25).load(26).i8(2).op(OP.SHR).op(OP.ADD).i8(1).sys(SYSCALL.SYS_ASSET_READ);
  b.load(26).i8(3).op(OP.AND).i8(2).op(OP.MUL).op(OP.SHR).i8(3).op(OP.AND).op(OP.ADD).store(28);
  b.load(26).store(23);
  b.load(10).load(11).i8(1).op(OP.ADD).load(28).sys(SYSCALL.SYS_DAYS_FROM_DATE).load(12).op(OP.SUB).store(27);
  const termDone3 = b.jmpPlaceholder(OP.JMP);

  /* December past Dongzhi -> next year's Xiaohan (term 0) if year < 2100 */
  b.patchTarget(nextYearTerm);
  b.load(10).pushInt(TCCD_END_YEAR).op(OP.LT);
  const termDone4 = b.jmpPlaceholder(OP.JZ);
  b.i8(V2_ASSET_TCCD).i8(12).i8(1).sys(SYSCALL.SYS_ASSET_READ);
  b.i8(V2_ASSET_TCCD).load(25).i8(6).op(OP.ADD).i8(1).sys(SYSCALL.SYS_ASSET_READ).i8(3).op(OP.AND).op(OP.ADD).store(28);
  b.i8(0).store(23);
  b.load(10).i8(1).op(OP.ADD).i8(1).load(28).sys(SYSCALL.SYS_DAYS_FROM_DATE).load(12).op(OP.SUB).store(27);

  b.patchTarget(termDone1);
  b.patchTarget(termDone2);
  b.patchTarget(termDone3);
  b.patchTarget(termDone4);
  b.patchTarget(outOfRange1);
  b.patchTarget(outOfRange2);
}

function buildCalendarV2Bytecode(m: CalendarV2LayoutMetrics, theme: "red" | "black"): Uint8Array {
  const b = new BytecodeBuilder();
  const accentInk = theme === "red" ? INK_COLOR.RED : INK_COLOR.BLACK;
  const skipDrawPatch = emitDailyGuardPrologue(b);

  // Blit Asset 0 (full-screen BWR RLE background)
  b.i8(0).i8(0).i8(0).i8(INK_COLOR.BLACK).sys(SYSCALL.GFX_BLIT_ASSET);

  // Cache year (local[10]), month (local[11]), day (local[1])
  b.i8(DATE_FIELD.YEAR).sys(SYSCALL.SYS_DATE_FIELD).store(10);
  b.i8(DATE_FIELD.MONTH).sys(SYSCALL.SYS_DATE_FIELD).store(11);
  b.i8(DATE_FIELD.DAY).sys(SYSCALL.SYS_DATE_FIELD).store(1);

  // Header "YYYY / MM" using pixel16 1x bitmap digits (Assets 80..89) & '/' (Asset 122)
  b.pushInt(V2_ASSET_YM_DIGIT_BASE).load(10).i16(1000).op(OP.DIV).i8(10).op(OP.MOD).op(OP.ADD);
  b.pushInt(m.ymX).pushInt(m.ymY).i8(INK_COLOR.WHITE).sys(SYSCALL.GFX_BLIT_ASSET);
  b.pushInt(V2_ASSET_YM_DIGIT_BASE).load(10).i8(100).op(OP.DIV).i8(10).op(OP.MOD).op(OP.ADD);
  b.pushInt(m.ymX + V2_YM_STEP).pushInt(m.ymY).i8(INK_COLOR.WHITE).sys(SYSCALL.GFX_BLIT_ASSET);
  b.pushInt(V2_ASSET_YM_DIGIT_BASE).load(10).i8(10).op(OP.DIV).i8(10).op(OP.MOD).op(OP.ADD);
  b.pushInt(m.ymX + V2_YM_STEP * 2).pushInt(m.ymY).i8(INK_COLOR.WHITE).sys(SYSCALL.GFX_BLIT_ASSET);
  b.pushInt(V2_ASSET_YM_DIGIT_BASE).load(10).i8(10).op(OP.MOD).op(OP.ADD);
  b.pushInt(m.ymX + V2_YM_STEP * 3).pushInt(m.ymY).i8(INK_COLOR.WHITE).sys(SYSCALL.GFX_BLIT_ASSET);
  b.pushInt(V2_ASSET_YM_SLASH).pushInt(m.ymX + 39).pushInt(m.ymY).i8(INK_COLOR.WHITE).sys(SYSCALL.GFX_BLIT_ASSET);
  b.pushInt(V2_ASSET_YM_DIGIT_BASE).load(11).i8(10).op(OP.DIV).op(OP.ADD);
  b.pushInt(m.ymX + 51).pushInt(m.ymY).i8(INK_COLOR.WHITE).sys(SYSCALL.GFX_BLIT_ASSET);
  b.pushInt(V2_ASSET_YM_DIGIT_BASE).load(11).i8(10).op(OP.MOD).op(OP.ADD);
  b.pushInt(m.ymX + 51 + V2_YM_STEP).pushInt(m.ymY).i8(INK_COLOR.WHITE).sys(SYSCALL.GFX_BLIT_ASSET);

  // Big centered 2-digit day using Assets 1..10
  const digitX1 = m.digitX0 + m.digitW + m.digitGap;
  b.i8(1).load(1).i8(10).op(OP.DIV).op(OP.ADD);
  b.pushInt(m.digitX0).pushInt(m.digitY).pushInt(m.digitColor).sys(SYSCALL.GFX_BLIT_ASSET);
  b.i8(1).load(1).i8(10).op(OP.MOD).op(OP.ADD);
  b.pushInt(digitX1).pushInt(m.digitY).pushInt(m.digitColor).sys(SYSCALL.GFX_BLIT_ASSET);

  // Decode lunar date & solar term from Asset 11 (calendar.bin)
  emitTccdDecodeToLocals(b);

  // Solar term line: today -> inverted badge [小寒]; upcoming -> "N天后冬至"
  const termFg = m.landscape ? INK_COLOR.WHITE : INK_COLOR.BLACK;
  const badgeBg = m.landscape ? INK_COLOR.WHITE : accentInk;
  const badgeFg = m.landscape ? accentInk : INK_COLOR.WHITE;
  const badgeW = m.termW + m.termBadgePadX * 2;
  const badgeX = m.termCenterX - Math.floor(badgeW / 2);

  b.load(23).i8(0).op(OP.GE);
  const skipTermLine = b.jmpPlaceholder(OP.JZ);

  b.load(27).i8(0).op(OP.EQ);
  const drawUpcomingTerm = b.jmpPlaceholder(OP.JZ);

  // Today is a solar term: crisp inverted pill badge
  b.pushInt(badgeX).pushInt(m.termY).pushInt(badgeW).pushInt(m.termH + 1).i8(badgeBg).sys(SYSCALL.GFX_FILL_RECT);
  b.pushInt(V2_ASSET_SOLAR_TERM_BASE).load(23).op(OP.ADD);
  b.pushInt(badgeX + m.termBadgePadX).pushInt(m.termY + 1).i8(badgeFg).sys(SYSCALL.GFX_BLIT_ASSET);
  const termLineDone = b.jmpPlaceholder(OP.JMP);

  // Upcoming solar term: "<N>天后<Term>" using matching bitmap digits (Assets 112..121)
  b.patchTarget(drawUpcomingTerm);
  const gap1 = 1;
  const gap2 = 1;
  const wSingle = m.termDigitW + gap1 + m.daysAfterW + gap2 + m.termW;
  const wDouble = m.termDigitW * 2 + gap1 + m.daysAfterW + gap2 + m.termW;
  const xSingle = m.termCenterX - Math.floor(wSingle / 2);
  const xDouble = m.termCenterX - Math.floor(wDouble / 2);

  b.load(27).i8(10).op(OP.LT);
  const upcomingTwoDigit = b.jmpPlaceholder(OP.JZ);

  b.pushInt(V2_ASSET_TERM_DIGIT_BASE).load(27).op(OP.ADD).pushInt(xSingle).pushInt(m.termY).i8(termFg).sys(SYSCALL.GFX_BLIT_ASSET);
  b.pushInt(V2_ASSET_DAYS_AFTER).pushInt(xSingle + m.termDigitW + gap1).pushInt(m.termY).i8(termFg).sys(SYSCALL.GFX_BLIT_ASSET);
  b.pushInt(V2_ASSET_SOLAR_TERM_BASE).load(23).op(OP.ADD);
  b.pushInt(xSingle + m.termDigitW + gap1 + m.daysAfterW + gap2).pushInt(m.termY).i8(termFg).sys(SYSCALL.GFX_BLIT_ASSET);
  const upcomingDone = b.jmpPlaceholder(OP.JMP);

  b.patchTarget(upcomingTwoDigit);
  b.pushInt(V2_ASSET_TERM_DIGIT_BASE).load(27).i8(10).op(OP.DIV).op(OP.ADD).pushInt(xDouble).pushInt(m.termY).i8(termFg).sys(SYSCALL.GFX_BLIT_ASSET);
  b.pushInt(V2_ASSET_TERM_DIGIT_BASE).load(27).i8(10).op(OP.MOD).op(OP.ADD).pushInt(xDouble + m.termDigitW).pushInt(m.termY).i8(termFg).sys(SYSCALL.GFX_BLIT_ASSET);
  b.pushInt(V2_ASSET_DAYS_AFTER).pushInt(xDouble + m.termDigitW * 2 + gap1).pushInt(m.termY).i8(termFg).sys(SYSCALL.GFX_BLIT_ASSET);
  b.pushInt(V2_ASSET_SOLAR_TERM_BASE).load(23).op(OP.ADD);
  b.pushInt(xDouble + m.termDigitW * 2 + gap1 + m.daysAfterW + gap2).pushInt(m.termY).i8(termFg).sys(SYSCALL.GFX_BLIT_ASSET);

  b.patchTarget(upcomingDone);
  b.patchTarget(termLineDone);
  b.patchTarget(skipTermLine);

  // Draw ganzhi zodiac year + lunar date if lunar_month (local[20]) > 0
  const lunarColor = m.lunarWhite ? INK_COLOR.WHITE : INK_COLOR.BLACK;
  const ganzhiW = m.ganzhiStemW + m.ganzhiRestW;

  b.load(20).i8(0).op(OP.GT);
  const skipLunar = b.jmpPlaceholder(OP.JZ);

  // local[30] = stem = (lunar_year - 4) % 10; local[31] = branch = (lunar_year - 4) % 12
  b.load(29).i8(4).op(OP.SUB).i8(10).op(OP.MOD).store(30);
  b.load(29).i8(4).op(OP.SUB).i8(12).op(OP.MOD).store(31);

  // Single centered line "辛丑牛年 腊月十三" (or "乙巳蛇年 闰六月初一") for both portrait & landscape
  const normalTotalW = ganzhiW + m.ganzhiLunarGap + m.lunarMonthW + m.lunarDayW;
  const leapTotalW = ganzhiW + m.ganzhiLunarGap + m.lunarLeapW + m.lunarMonthW + m.lunarDayW;
  const normalX0 = m.lunarCenterX - Math.floor(normalTotalW / 2);
  const leapX0 = m.lunarCenterX - Math.floor(leapTotalW / 2);

  b.load(22).i8(0).op(OP.NE);
  const notLeapLunar = b.jmpPlaceholder(OP.JZ);

  if (!m.compactYearLabel) {
    b.pushInt(V2_ASSET_STEM_BASE).load(30).op(OP.ADD).pushInt(leapX0).pushInt(m.lunarY).i8(lunarColor).sys(SYSCALL.GFX_BLIT_ASSET);
  }
  b.pushInt(V2_ASSET_BRANCH_ZODIAC_BASE)
    .load(31)
    .op(OP.ADD)
    .pushInt(leapX0 + m.ganzhiStemW)
    .pushInt(m.lunarY)
    .i8(lunarColor)
    .sys(SYSCALL.GFX_BLIT_ASSET);
  const leapLunarStart = leapX0 + ganzhiW + m.ganzhiLunarGap;
  b.pushInt(V2_ASSET_LUNAR_LEAP).pushInt(leapLunarStart).pushInt(m.lunarY).i8(lunarColor).sys(SYSCALL.GFX_BLIT_ASSET);
  b.pushInt(V2_ASSET_LUNAR_MONTH_BASE - 1).load(20).op(OP.ADD);
  b.pushInt(leapLunarStart + m.lunarLeapW).pushInt(m.lunarY).i8(lunarColor).sys(SYSCALL.GFX_BLIT_ASSET);
  b.pushInt(V2_ASSET_LUNAR_DAY_BASE - 1).load(21).op(OP.ADD);
  b.pushInt(leapLunarStart + m.lunarLeapW + m.lunarMonthW).pushInt(m.lunarY).i8(lunarColor).sys(SYSCALL.GFX_BLIT_ASSET);
  const lunarDrawDone = b.jmpPlaceholder(OP.JMP);

  b.patchTarget(notLeapLunar);
  if (!m.compactYearLabel) {
    b.pushInt(V2_ASSET_STEM_BASE).load(30).op(OP.ADD).pushInt(normalX0).pushInt(m.lunarY).i8(lunarColor).sys(SYSCALL.GFX_BLIT_ASSET);
  }
  b.pushInt(V2_ASSET_BRANCH_ZODIAC_BASE)
    .load(31)
    .op(OP.ADD)
    .pushInt(normalX0 + m.ganzhiStemW)
    .pushInt(m.lunarY)
    .i8(lunarColor)
    .sys(SYSCALL.GFX_BLIT_ASSET);
  const normLunarStart = normalX0 + ganzhiW + m.ganzhiLunarGap;
  b.pushInt(V2_ASSET_LUNAR_MONTH_BASE - 1).load(20).op(OP.ADD);
  b.pushInt(normLunarStart).pushInt(m.lunarY).i8(lunarColor).sys(SYSCALL.GFX_BLIT_ASSET);
  b.pushInt(V2_ASSET_LUNAR_DAY_BASE - 1).load(21).op(OP.ADD);
  b.pushInt(normLunarStart + m.lunarMonthW).pushInt(m.lunarY).i8(lunarColor).sys(SYSCALL.GFX_BLIT_ASSET);

  b.patchTarget(lunarDrawDone);

  b.patchTarget(skipLunar);

  // Monthly grid loop: d = 1 .. daysInMonth
  b.i8(DATE_FIELD.DAYS_IN_MONTH).sys(SYSCALL.SYS_DATE_FIELD).store(2);
  b.i8(DATE_FIELD.FIRST_WDAY).sys(SYSCALL.SYS_DATE_FIELD).store(3);
  b.i8(1).store(4);

  const loopStart = b.length;
  b.load(4).load(2).op(OP.GT);
  const loopDone = b.jmpPlaceholder(OP.JNZ);

  b.load(3).load(4).op(OP.ADD).i8(1).op(OP.SUB).store(5);
  b.load(5).i8(7).op(OP.MOD).store(6);
  b.load(5).i8(7).op(OP.DIV).store(7);

  b.pushInt(m.gridX).load(6).pushInt(m.colW).op(OP.MUL).op(OP.ADD).store(8);
  b.pushInt(m.gridY).load(7).pushInt(m.rowH).op(OP.MUL).op(OP.ADD).store(9);

  /* Force odd highlight box dimensions so 5x7 / 11x7 digits have exact symmetric margins */
  const rawBoxW = m.colW - 2;
  const rawBoxH = m.rowH - 2;
  const boxW = rawBoxW % 2 === 0 ? rawBoxW - 1 : rawBoxW;
  const boxH = rawBoxH % 2 === 0 ? rawBoxH - 1 : rawBoxH;
  const boxOffX = Math.floor((m.colW - 2 - boxW) / 2);
  const boxOffY = Math.floor((m.rowH - 2 - boxH) / 2);
  const singleDigitOffX = boxOffX + Math.floor((boxW - 5) / 2);
  const doubleDigitOffX = boxOffX + Math.floor((boxW - 11) / 2);
  const numOffsetY = boxOffY + Math.floor((boxH - 7) / 2);

  b.load(4).load(1).op(OP.EQ);
  const notTodayPatch = b.jmpPlaceholder(OP.JZ);

  b.load(8)
    .pushInt(boxOffX)
    .op(OP.ADD)
    .load(9)
    .pushInt(boxOffY)
    .op(OP.ADD)
    .pushInt(boxW)
    .pushInt(boxH)
    .i8(accentInk)
    .sys(SYSCALL.GFX_FILL_RECT);
  b.load(8).load(4).i8(10).op(OP.LT);
  const todayTwoDigit = b.jmpPlaceholder(OP.JZ);
  b.pushInt(singleDigitOffX).op(OP.ADD);
  const todayXDone = b.jmpPlaceholder(OP.JMP);
  b.patchTarget(todayTwoDigit);
  b.pushInt(doubleDigitOffX).op(OP.ADD);
  b.patchTarget(todayXDone);
  b.load(9).pushInt(numOffsetY).op(OP.ADD).load(4).i8(1).i8(1).i8(INK_COLOR.WHITE).sys(SYSCALL.GFX_DRAW_NUM);
  const nextDayPatch = b.jmpPlaceholder(OP.JMP);

  b.patchTarget(notTodayPatch);
  b.load(8).load(4).i8(10).op(OP.LT);
  const normTwoDigit = b.jmpPlaceholder(OP.JZ);
  b.pushInt(singleDigitOffX).op(OP.ADD);
  const normXDone = b.jmpPlaceholder(OP.JMP);
  b.patchTarget(normTwoDigit);
  b.pushInt(doubleDigitOffX).op(OP.ADD);
  b.patchTarget(normXDone);
  b.load(9).pushInt(numOffsetY).op(OP.ADD).load(4).i8(1).i8(1);
  if (accentInk === INK_COLOR.BLACK) {
    b.i8(INK_COLOR.BLACK);
  } else {
    b.load(6).i8(0).op(OP.EQ).load(6).i8(6).op(OP.EQ).op(OP.OR);
    const normWeekday = b.jmpPlaceholder(OP.JZ);
    b.i8(accentInk);
    const normColorDone = b.jmpPlaceholder(OP.JMP);
    b.patchTarget(normWeekday);
    b.i8(INK_COLOR.BLACK);
    b.patchTarget(normColorDone);
  }
  b.sys(SYSCALL.GFX_DRAW_NUM);

  b.patchTarget(nextDayPatch);
  b.load(4).i8(1).op(OP.ADD).store(4);
  b.jmp(loopStart);

  b.patchTarget(loopDone);

  emitDailyGuardEpilogue(b, skipDrawPatch);
  return b.build();
}

export function buildAutoCalendarV2App(opts: CalendarAppOptions): PackedInkApp {
  const orientation = opts.orientation ?? "portrait";
  const m = getV2LayoutMetrics(opts.screen, orientation);
  const assets: InkAppAssetInput[] = [];

  // Asset 0: full-screen BWR RLE background
  assets.push(buildBackgroundAsset(opts, m));

  // Assets 1..10: crisp 1bpp geometric display digits '0'..'9'
  for (let d = 0; d <= 9; d++) {
    const raw = rasterizeGeometricDigit1bpp(String(d), m.digitW, m.digitH);
    assets.push(encode1bppRleAsset(m.digitW, m.digitH, raw));
  }

  // Asset 11: embedded TCCD v1 binary calendar database (1901-2100, 1,840 bytes)
  assets.push(encodeRawDataAsset(TCCD_CALENDAR_BIN));

  // Assets 12..23: lunar month labels 正月..腊月
  for (const label of LUNAR_MONTH_LABELS) {
    const raw = rasterizeBitmapText1bpp(label, m.lunarMonthW, m.lunarH, m.lunarFontPx);
    assets.push(encode1bppRleAsset(m.lunarMonthW, m.lunarH, raw));
  }

  // Asset 24: leap prefix '闰'
  assets.push(
    encode1bppRleAsset(m.lunarLeapW, m.lunarH, rasterizeBitmapText1bpp("闰", m.lunarLeapW, m.lunarH, m.lunarFontPx)),
  );

  // Assets 25..54: lunar day labels 初一..三十
  for (const label of LUNAR_DAY_LABELS) {
    const raw = rasterizeBitmapText1bpp(label, m.lunarDayW, m.lunarH, m.lunarFontPx);
    assets.push(encode1bppRleAsset(m.lunarDayW, m.lunarH, raw));
  }

  // Assets 55..78: 24 solar term labels 小寒..冬至
  for (const label of SOLAR_TERM_LABELS) {
    const raw = rasterizeBitmapText1bpp(label, m.termW, m.termH, m.termFontPx);
    assets.push(encode1bppRleAsset(m.termW, m.termH, raw));
  }

  // Asset 79: '天后' suffix for upcoming solar term countdown
  assets.push(
    encode1bppRleAsset(m.daysAfterW, m.termH, rasterizeBitmapText1bpp("天后", m.daysAfterW, m.termH, m.termFontPx)),
  );

  // Helper for native 1x pixel16 ASCII glyph (8x11)
  const pixel16 = getLoadedBitmapFont("pixel16");
  const rasterizePixel16Glyph = (codepoint: number): Uint8Array => {
    const raw = new Uint8Array(V2_YM_DIGIT_H);
    const glyph = pixel16?.findGlyph(codepoint) ?? null;
    if (pixel16 && glyph && glyph.bbw > 0 && glyph.bbh > 0) {
      const ox = Math.floor((V2_YM_DIGIT_W - glyph.bbw) / 2);
      const oy = Math.floor((V2_YM_DIGIT_H - glyph.bbh) / 2);
      for (let r = 0; r < glyph.bbh; r++) {
        const py = oy + r;
        if (py < 0 || py >= V2_YM_DIGIT_H) continue;
        for (let c = 0; c < glyph.bbw; c++) {
          const px = ox + c;
          if (px >= 0 && px < V2_YM_DIGIT_W && pixel16.getGlyphPixel(glyph, c, r)) {
            raw[py] |= 0x80 >> px;
          }
        }
      }
    } else {
      raw.fill(0x3c, 1, V2_YM_DIGIT_H - 1);
    }
    return raw;
  };

  // Assets 80..89: native 1x pixel16 bitmap digits '0'..'9' (8x11) for YYYY / MM header
  for (let d = 0; d <= 9; d++) {
    assets.push(encode1bppRleAsset(V2_YM_DIGIT_W, V2_YM_DIGIT_H, rasterizePixel16Glyph(48 + d)));
  }

  // Assets 90..99: 10 heavenly stems 甲..癸 (placeholder 1x1 when compactYearLabel omits stem)
  for (const stem of HEAVENLY_STEM_LABELS) {
    if (m.compactYearLabel) {
      assets.push(encode1bppRleAsset(1, 1, new Uint8Array(1)));
    } else {
      const raw = rasterizeBitmapText1bpp(stem, m.ganzhiStemW, m.ganzhiH, m.lunarFontPx);
      assets.push(encode1bppRleAsset(m.ganzhiStemW, m.ganzhiH, raw));
    }
  }

  // Assets 100..111: 12 branch+zodiac+year labels ('子鼠年'..'亥猪年', or compact '鼠年'..'猪年')
  const yearLabels = m.compactYearLabel ? ZODIAC_YEAR_LABELS : BRANCH_ZODIAC_YEAR_LABELS;
  for (const label of yearLabels) {
    const raw = rasterizeBitmapText1bpp(label, m.ganzhiRestW, m.ganzhiH, m.lunarFontPx);
    assets.push(encode1bppRleAsset(m.ganzhiRestW, m.ganzhiH, raw));
  }

  // Assets 112..121: bitmap digits '0'..'9' matching '天后<节气>' baseline & height
  for (let d = 0; d <= 9; d++) {
    const raw = rasterizeBitmapText1bpp(String(d), m.termDigitW, m.termH, m.termFontPx);
    assets.push(encode1bppRleAsset(m.termDigitW, m.termH, raw));
  }

  // Asset 122: native 1x pixel16 '/' separator for "YYYY / MM"
  assets.push(encode1bppRleAsset(V2_YM_DIGIT_W, V2_YM_DIGIT_H, rasterizePixel16Glyph(47)));

  const bytecode = buildCalendarV2Bytecode(m, opts.theme);
  let flags = 0;
  if (opts.flip180) flags |= INKAPP_FLAG_FLIP180;
  if (m.landscape) flags |= INKAPP_FLAG_LANDSCAPE;

  return packInkAppBundle({
    appVer: 2,
    formatVer: 2,
    bytecode,
    assets,
    flags,
  });
}
