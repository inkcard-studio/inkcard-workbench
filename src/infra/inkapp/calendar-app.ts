import { centeredBaselineY } from "~/features/cards/helpers";
import { drawCondensedDigitsCentered, pixelFont, renderWithBitmapFont } from "~/infra/canvas/canvas";
import type { Orientation, ScreenProfile } from "~/types";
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
  packInkAppBundle,
} from "./isa";
import type { InkAppAssetInput, PackedInkApp } from "./isa";

export interface CalendarAppOptions {
  theme: "red" | "black";
  footerText: string;
  screen: ScreenProfile;
  orientation?: Orientation;
  flip180?: boolean;
  bitmapFontsReady?: boolean;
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
    ymY: Math.floor((headerH - 7) / 2),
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

function quantizeCanvasToBwr(canvas: HTMLCanvasElement, strideW: number, height: number): {
  bwPlane: Uint8Array;
  redPlane: Uint8Array;
} {
  const rowBytes = (strideW + 7) >> 3;
  const planeBytes = rowBytes * height;
  const bwPlane = new Uint8Array(planeBytes);
  const redPlane = new Uint8Array(planeBytes);
  const ctx = canvas.getContext("2d");
  if (!ctx) return { bwPlane, redPlane };
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const visW = Math.min(canvas.width, strideW);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < visW; x++) {
      const p = (y * canvas.width + x) * 4;
      const r = img[p];
      const g = img[p + 1];
      const b = img[p + 2];
      const idx = y * rowBytes + (x >> 3);
      const mask = 0x80 >> (x & 7);
      if (r > 140 && r - g > 55 && r - b > 55) {
        redPlane[idx] |= mask;
      } else if (0.299 * r + 0.587 * g + 0.114 * b < 150) {
        bwPlane[idx] |= mask;
      }
    }
  }
  return { bwPlane, redPlane };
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

function rasterizeEslDigit1bpp(digit: string, width: number, height: number): Uint8Array {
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
  drawCondensedDigitsCentered(
    ctx,
    digit,
    Math.floor(width / 2),
    Math.floor(height / 2),
    width - 2,
    height - 2,
    "#000000",
  );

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

  // White background
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, m.logicalW, m.logicalH);

  if (m.landscape) {
    // Left solid accent panel
    ctx.fillStyle = theme === "red" ? "#C8232C" : "#111111";
    ctx.fillRect(0, 0, m.leftW, m.logicalH);

    renderWithBitmapFont(ctx, (rctx) => {
      // Weekday headers (日 一 二 三 四 五 六)
      rctx.font = pixelFont(10);
      rctx.textAlign = "center";
      rctx.textBaseline = "alphabetic";
      const wdayHeaderBaseY = centeredBaselineY(2, m.gridY - 3, 10);
      for (let i = 0; i < 7; i++) {
        rctx.fillStyle = i === 0 || i === 6 ? "#C8232C" : "#111111";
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
      rctx.fillText(label.slice(0, 22), rightCenterX, centeredBaselineY(m.footerY - 1, m.logicalH - 1, 10));
    });
  } else {
    // Portrait top header bar
    ctx.fillStyle = theme === "red" ? "#C8232C" : "#111111";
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
        rctx.fillStyle = i === 0 || i === 6 ? "#C8232C" : "#111111";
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
      rctx.fillText(label.slice(0, 20), Math.floor(m.logicalW / 2), centeredBaselineY(m.footerY - 2, m.logicalH - 2, 10));
    });
  }

  const { bwPlane, redPlane } = quantizeCanvasToBwr(canvas, assetW, assetH);
  return encodeBwr2PlaneRleAsset(assetW, assetH, bwPlane, redPlane);
}

function buildCalendarBytecode(m: CalendarLayoutMetrics): Uint8Array {
  const b = new BytecodeBuilder();

  // local 0 = year*10000 + month*100 + day
  b.i8(DATE_FIELD.YEAR).sys(SYSCALL.SYS_DATE_FIELD).i16(10000).op(OP.MUL);
  b.i8(DATE_FIELD.MONTH).sys(SYSCALL.SYS_DATE_FIELD).i8(100).op(OP.MUL).op(OP.ADD);
  b.i8(DATE_FIELD.DAY).sys(SYSCALL.SYS_DATE_FIELD).op(OP.ADD);
  b.store(0);

  // If persist[0] == todayKey && todayKey != 0 -> skip redraw (save battery!)
  b.i8(0).sys(SYSCALL.SYS_PERSIST_GET).load(0).op(OP.EQ);
  b.load(0).i8(0).op(OP.NE).op(OP.AND);
  const skipDrawPatch = b.jmpPlaceholder(OP.JNZ);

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
  } else {
    b.i8(DATE_FIELD.WEEKDAY).sys(SYSCALL.SYS_DATE_FIELD).i8(0).op(OP.EQ);
    b.i8(DATE_FIELD.WEEKDAY).sys(SYSCALL.SYS_DATE_FIELD).i8(6).op(OP.EQ).op(OP.OR);
    const wdayNotWeekend = b.jmpPlaceholder(OP.JZ);
    b.i8(INK_COLOR.RED);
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

  // Today: filled RED highlight box + WHITE day number
  b.load(8).load(9).pushInt(m.colW - 2).pushInt(m.rowH - 2).i8(INK_COLOR.RED).sys(SYSCALL.GFX_FILL_RECT);
  b.load(8).load(4).i8(10).op(OP.LT);
  const todayTwoDigit = b.jmpPlaceholder(OP.JZ);
  b.pushInt(singleDigitOffX).op(OP.ADD);
  const todayXDone = b.jmpPlaceholder(OP.JMP);
  b.patchTarget(todayTwoDigit);
  b.pushInt(doubleDigitOffX).op(OP.ADD);
  b.patchTarget(todayXDone);
  b.load(9).pushInt(numOffsetY).op(OP.ADD).load(4).i8(1).i8(1).i8(INK_COLOR.WHITE).sys(SYSCALL.GFX_DRAW_NUM);
  const nextDayPatch = b.jmpPlaceholder(OP.JMP);

  // Not today: BLACK (or RED on Sunday/Saturday)
  b.patchTarget(notTodayPatch);
  b.load(8).load(4).i8(10).op(OP.LT);
  const normTwoDigit = b.jmpPlaceholder(OP.JZ);
  b.pushInt(singleDigitOffX).op(OP.ADD);
  const normXDone = b.jmpPlaceholder(OP.JMP);
  b.patchTarget(normTwoDigit);
  b.pushInt(doubleDigitOffX).op(OP.ADD);
  b.patchTarget(normXDone);
  b.load(9).pushInt(numOffsetY).op(OP.ADD).load(4).i8(1).i8(1);
  b.load(6).i8(0).op(OP.EQ).load(6).i8(6).op(OP.EQ).op(OP.OR);
  const normWeekday = b.jmpPlaceholder(OP.JZ);
  b.i8(INK_COLOR.RED);
  const normColorDone = b.jmpPlaceholder(OP.JMP);
  b.patchTarget(normWeekday);
  b.i8(INK_COLOR.BLACK);
  b.patchTarget(normColorDone);
  b.sys(SYSCALL.GFX_DRAW_NUM);

  // d = d + 1; jmp loopStart
  b.patchTarget(nextDayPatch);
  b.load(4).i8(1).op(OP.ADD).store(4);
  b.jmp(loopStart);

  b.patchTarget(loopDone);

  // Save todayKey to persist[0] and trigger EPD refresh
  b.i8(0).load(0).sys(SYSCALL.SYS_PERSIST_SET);
  b.sys(SYSCALL.EPD_REFRESH);

  // Schedule next midnight wakeup & halt
  b.patchTarget(skipDrawPatch);
  b.sys(SYSCALL.SYS_WAKE_NEXT_MIDNIGHT).op(OP.POP);
  b.op(OP.HALT);

  return b.build();
}

export function buildAutoCalendarApp(opts: CalendarAppOptions): PackedInkApp {
  const orientation = opts.orientation ?? "portrait";
  const m = getLayoutMetrics(opts.screen, orientation);
  const assets: InkAppAssetInput[] = [];

  // Asset 0: full-screen BWR RLE background
  assets.push(buildBackgroundAsset(opts, m));

  // Assets 1..10: big crisp ESL pixel digits '0'..'9'
  for (let d = 0; d <= 9; d++) {
    const raw = rasterizeEslDigit1bpp(String(d), m.digitW, m.digitH);
    assets.push(encode1bppRleAsset(m.digitW, m.digitH, raw));
  }

  // Assets 11..17: crisp 12px pixel bitmap Chinese weekday labels 星期日..星期六
  for (const label of WEEKDAY_LABELS) {
    const raw = rasterizeBitmapText1bpp(label, m.wdayW, m.wdayH, 12);
    assets.push(encode1bppRleAsset(m.wdayW, m.wdayH, raw));
  }

  const bytecode = buildCalendarBytecode(m);
  let flags = 0;
  if (opts.flip180) flags |= INKAPP_FLAG_FLIP180;
  if (m.landscape) flags |= INKAPP_FLAG_LANDSCAPE;

  return packInkAppBundle({
    appVer: 1,
    bytecode,
    assets,
    flags,
  });
}
