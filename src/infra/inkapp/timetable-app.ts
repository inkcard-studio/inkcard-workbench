import { centeredBaselineY } from "~/features/cards/helpers";
import { pixelFont, renderWithBitmapFont } from "~/infra/canvas/canvas";
import type { ScreenProfile } from "~/types";
import {
  BytecodeBuilder,
  DATE_FIELD,
  INKAPP_FLAG_LANDSCAPE,
  INK_COLOR,
  OP,
  SYSCALL,
  encodeBwr2PlaneRleAsset,
  packInkAppBundle,
} from "./isa";
import type { InkAppAssetInput, PackedInkApp } from "./isa";

export interface TimetableCell {
  title: string;
  highlight?: boolean;
}

/** 7 cells indexed by JS/Gregorian weekday: 0=周日, 1=周一 .. 6=周六 */
export type WeekCells = [
  TimetableCell,
  TimetableCell,
  TimetableCell,
  TimetableCell,
  TimetableCell,
  TimetableCell,
  TimetableCell,
];

export interface TimetableSlot {
  label: string;
  days: WeekCells;
}

export interface TimetableAppOptions {
  theme: "red" | "black";
  slots: TimetableSlot[];
  screen: ScreenProfile;
  bitmapFontsReady?: boolean;
}

export const TIMETABLE_MAX_ROWS = 6;
export const WEEKDAY_SHORT = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"] as const;

function makeSlot(
  label: string,
  cells: [string, string, string, string, string, string, string],
): TimetableSlot {
  const days = cells.map((raw) => {
    const trimmed = raw.trim();
    if (trimmed.startsWith("!") || trimmed.startsWith("！")) {
      return { title: trimmed.slice(1).trim(), highlight: true };
    }
    return { title: trimmed, highlight: false };
  }) as WeekCells;
  return { label, days };
}

export const DEFAULT_TIMETABLE_SLOTS: TimetableSlot[] = [
  // Order inside cells: [周日, 周一, 周二, 周三, 周四, 周五, 周六]
  makeSlot("08:00", ["", "!高等数学", "线性代数", "高等数学", "大学英语", "概率统计", ""]),
  makeSlot("10:00", ["自主复习", "大学英语", "计算机组成", "离散数学", "数据结构", "软件工程", "户外运动"]),
  makeSlot("14:00", ["", "数据结构", "模拟电子", "操作系统", "计算机网络", "选修课", ""]),
  makeSlot("16:00", ["整理书包", "体育", "", "!实验课", "", "", ""]),
  makeSlot("19:00", ["", "晚自习", "", "社团活动", "", "", ""]),
];

export const SCHOOL_TIMETABLE_SLOTS: TimetableSlot[] = [
  makeSlot("第1节", ["", "语文", "数学", "语文", "数学", "语文", ""]),
  makeSlot("第2节", ["阅读30分", "数学", "语文", "数学", "英语", "数学", "完成作业"]),
  makeSlot("第3节", ["", "英语", "英语", "道法", "语文", "英语", ""]),
  makeSlot("第4节", ["", "科学", "音乐", "科学", "体育", "班会", "户外活动"]),
  makeSlot("第5节", ["整理书包", "体育", "美术", "信息", "劳动", "社团", ""]),
];

interface TimetableTableMetrics {
  logicalW: number;
  logicalH: number;
  headerH: number;
  timeColW: number;
  todayColW: number;
  dateX: number;
  dateY: number;
  timeFontPx: number;
  todayFontPx: number;
  tomorrowFontPx: number;
}

function getTableMetrics(screen: ScreenProfile): TimetableTableMetrics {
  const is290 = screen.id === "290";
  const logicalW = screen.height; // 250 or 296
  const logicalH = screen.visibleW; // 122 or 128
  const headerH = is290 ? 22 : 20;
  const timeColW = is290 ? 44 : 38;
  const remainW = logicalW - timeColW - 2; // 2px for 2 vertical dividers
  const todayColW = Math.ceil(remainW / 2);
  const todayColX = timeColW + 1;
  return {
    logicalW,
    logicalH,
    headerH,
    timeColW,
    todayColW,
    // MM-DD width ~28px, aligned right inside Today header
    dateX: todayColX + todayColW - 33,
    dateY: Math.floor((headerH - 7) / 2),
    timeFontPx: 10,
    todayFontPx: 12,
    tomorrowFontPx: 10,
  };
}

function truncateToWidth(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxW) {
    s = s.slice(0, -1);
  }
  return `${s}…`;
}

function drawDottedHLine(ctx: CanvasRenderingContext2D, x0: number, x1: number, y: number): void {
  ctx.fillStyle = "#111111";
  for (let x = x0; x < x1; x += 2) {
    ctx.fillRect(x, y, 1, 1);
  }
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

function buildDayPairAsset(
  wday: number,
  opts: TimetableAppOptions,
  m: TimetableTableMetrics,
): InkAppAssetInput {
  const tomorrow = (wday + 1) % 7;
  const visibleSlots = opts.slots.slice(0, TIMETABLE_MAX_ROWS);
  const accentHex = opts.theme === "red" ? "#C8232C" : "#111111";

  const rowBytes = (m.logicalW + 7) >> 3;
  const planeBytes = rowBytes * m.logicalH;

  if (typeof document === "undefined") {
    const bw = new Uint8Array(planeBytes);
    const red = new Uint8Array(planeBytes);
    const target = opts.theme === "red" ? red : bw;
    const xStart = m.timeColW + 1;
    const xEnd = xStart + m.todayColW;
    for (let y = 0; y < m.headerH; y++) {
      for (let x = xStart; x < xEnd; x++) {
        target[y * rowBytes + (x >> 3)] |= 0x80 >> (x & 7);
      }
    }
    return encodeBwr2PlaneRleAsset(m.logicalW, m.logicalH, bw, red);
  }

  const canvas = document.createElement("canvas");
  canvas.width = m.logicalW;
  canvas.height = m.logicalH;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return encodeBwr2PlaneRleAsset(
      m.logicalW,
      m.logicalH,
      new Uint8Array(planeBytes),
      new Uint8Array(planeBytes),
    );
  }

  const col1X = m.timeColW; // 1st vertical divider
  const todayX = col1X + 1;
  const col2X = todayX + m.todayColW; // 2nd vertical divider
  const tomorrowX = col2X + 1;
  const tomorrowW = m.logicalW - tomorrowX;

  // White background
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, m.logicalW, m.logicalH);

  // Header: Time column (dark ink), Today column (solid accent), Tomorrow column (white)
  ctx.fillStyle = "#111111";
  ctx.fillRect(0, 0, m.timeColW, m.headerH);

  ctx.fillStyle = accentHex;
  ctx.fillRect(todayX, 0, m.todayColW, m.headerH);

  // Header bottom rule across entire width
  ctx.fillStyle = "#111111";
  ctx.fillRect(0, m.headerH, m.logicalW, 1);

  // Vertical table dividers
  ctx.fillStyle = "#111111";
  ctx.fillRect(col1X, 0, 1, m.logicalH);
  ctx.fillRect(col2X, 0, 1, m.logicalH);

  const bodyTop = m.headerH + 1;
  const bodyH = m.logicalH - bodyTop;
  const rowCount = Math.max(visibleSlots.length, 1);
  const todayHasAny = visibleSlots.some((s) => (s.days[wday]?.title ?? "").trim().length > 0);
  const tomorrowHasAny = visibleSlots.some((s) => (s.days[tomorrow]?.title ?? "").trim().length > 0);

  // Draw horizontal row dividers
  for (let i = 1; i < rowCount; i++) {
    const y = bodyTop + Math.round((bodyH * i) / rowCount);
    drawDottedHLine(ctx, 0, col1X, y);
    if (todayHasAny) {
      drawDottedHLine(ctx, todayX, col2X, y);
    }
    if (tomorrowHasAny) {
      drawDottedHLine(ctx, tomorrowX, m.logicalW, y);
    }
  }

  renderWithBitmapFont(ctx, (rctx) => {
    rctx.textBaseline = "alphabetic";

    // Header labels
    rctx.fillStyle = "#FFFFFF";
    rctx.font = pixelFont(10);
    rctx.textAlign = "center";
    rctx.fillText("时段", Math.floor(m.timeColW / 2), centeredBaselineY(0, m.headerH, 10));

    rctx.fillStyle = "#FFFFFF";
    rctx.font = pixelFont(12);
    rctx.textAlign = "left";
    rctx.fillText(`今·${WEEKDAY_SHORT[wday]}`, todayX + 4, centeredBaselineY(0, m.headerH, 12));

    rctx.fillStyle = accentHex;
    rctx.font = pixelFont(12);
    rctx.textAlign = "center";
    rctx.fillText(
      `明日·${WEEKDAY_SHORT[tomorrow]}`,
      tomorrowX + Math.floor(tomorrowW / 2),
      centeredBaselineY(0, m.headerH, 12),
    );

    if (visibleSlots.length === 0) {
      rctx.fillStyle = "#111111";
      rctx.font = pixelFont(12);
      rctx.textAlign = "center";
      rctx.fillText("暂无课表", todayX + Math.floor(m.todayColW / 2), centeredBaselineY(bodyTop, m.logicalH, 12));
      return;
    }

    // Time column labels
    rctx.font = pixelFont(m.timeFontPx);
    rctx.textAlign = "center";
    rctx.fillStyle = "#111111";
    for (let i = 0; i < visibleSlots.length; i++) {
      const y0 = bodyTop + Math.round((bodyH * i) / rowCount);
      const y1 = bodyTop + Math.round((bodyH * (i + 1)) / rowCount);
      const label = truncateToWidth(rctx, visibleSlots[i].label.trim() || `${i + 1}`, m.timeColW - 4);
      rctx.fillText(label, Math.floor(m.timeColW / 2), centeredBaselineY(y0, y1, m.timeFontPx));
    }

    // Today column
    if (!todayHasAny) {
      rctx.fillStyle = "#111111";
      rctx.font = pixelFont(12);
      rctx.textAlign = "center";
      rctx.fillText("今日无课", todayX + Math.floor(m.todayColW / 2), centeredBaselineY(bodyTop, m.logicalH, 12));
    } else {
      rctx.font = pixelFont(m.todayFontPx);
      rctx.textAlign = "center";
      for (let i = 0; i < visibleSlots.length; i++) {
        const cell = visibleSlots[i].days[wday];
        const title = cell?.title.trim() ?? "";
        if (!title) continue;
        const y0 = bodyTop + Math.round((bodyH * i) / rowCount);
        const y1 = bodyTop + Math.round((bodyH * (i + 1)) / rowCount);
        rctx.fillStyle = cell.highlight ? accentHex : "#111111";
        const text = truncateToWidth(rctx, title, m.todayColW - 8);
        rctx.fillText(text, todayX + Math.floor(m.todayColW / 2), centeredBaselineY(y0, y1, m.todayFontPx));
      }
    }

    // Tomorrow column
    if (!tomorrowHasAny) {
      rctx.fillStyle = "#111111";
      rctx.font = pixelFont(10);
      rctx.textAlign = "center";
      rctx.fillText("明日无课", tomorrowX + Math.floor(tomorrowW / 2), centeredBaselineY(bodyTop, m.logicalH, 10));
    } else {
      rctx.font = pixelFont(m.tomorrowFontPx);
      rctx.textAlign = "center";
      for (let i = 0; i < visibleSlots.length; i++) {
        const cell = visibleSlots[i].days[tomorrow];
        const title = cell?.title.trim() ?? "";
        if (!title) continue;
        const y0 = bodyTop + Math.round((bodyH * i) / rowCount);
        const y1 = bodyTop + Math.round((bodyH * (i + 1)) / rowCount);
        rctx.fillStyle = cell.highlight ? accentHex : "#111111";
        const text = truncateToWidth(rctx, title, tomorrowW - 8);
        rctx.fillText(text, tomorrowX + Math.floor(tomorrowW / 2), centeredBaselineY(y0, y1, m.tomorrowFontPx));
      }
    }
  });

  const { bwPlane, redPlane } = quantizeCanvasToBwr(canvas, m.logicalW, m.logicalH);
  return encodeBwr2PlaneRleAsset(m.logicalW, m.logicalH, bwPlane, redPlane);
}

function buildTimetableBytecode(m: TimetableTableMetrics): Uint8Array {
  const b = new BytecodeBuilder();

  // local 0 = year*10000 + month*100 + day
  b.i8(DATE_FIELD.YEAR).sys(SYSCALL.SYS_DATE_FIELD).i16(10000).op(OP.MUL);
  b.i8(DATE_FIELD.MONTH).sys(SYSCALL.SYS_DATE_FIELD).i8(100).op(OP.MUL).op(OP.ADD);
  b.i8(DATE_FIELD.DAY).sys(SYSCALL.SYS_DATE_FIELD).op(OP.ADD);
  b.store(0);

  // Skip redraw if persist[0] == todayKey && todayKey != 0
  b.i8(0).sys(SYSCALL.SYS_PERSIST_GET).load(0).op(OP.EQ);
  b.load(0).i8(0).op(OP.NE).op(OP.AND);
  const skipDrawPatch = b.jmpPlaceholder(OP.JNZ);

  // Blit Asset[weekday] (0..6) at (0, 0)
  b.i8(DATE_FIELD.WEEKDAY).sys(SYSCALL.SYS_DATE_FIELD);
  b.i8(0).i8(0).i8(INK_COLOR.BLACK).sys(SYSCALL.GFX_BLIT_ASSET);

  // Overlay dynamic MM-DD in white 5x7 digits on top-right of Today header
  b.pushInt(m.dateX).pushInt(m.dateY).i8(DATE_FIELD.MONTH).sys(SYSCALL.SYS_DATE_FIELD).i8(2).i8(1).i8(INK_COLOR.WHITE);
  b.sys(SYSCALL.GFX_DRAW_NUM);
  b.pushInt(m.dateX + 13).pushInt(m.dateY + 3).i8(3).i8(INK_COLOR.WHITE).sys(SYSCALL.GFX_HLINE);
  b.pushInt(m.dateX + 18).pushInt(m.dateY).i8(DATE_FIELD.DAY).sys(SYSCALL.SYS_DATE_FIELD).i8(2).i8(1).i8(INK_COLOR.WHITE);
  b.sys(SYSCALL.GFX_DRAW_NUM);

  // Save todayKey & refresh EPD
  b.i8(0).load(0).sys(SYSCALL.SYS_PERSIST_SET);
  b.sys(SYSCALL.EPD_REFRESH);

  // Schedule next midnight wakeup & halt
  b.patchTarget(skipDrawPatch);
  b.sys(SYSCALL.SYS_WAKE_NEXT_MIDNIGHT).op(OP.POP);
  b.op(OP.HALT);

  return b.build();
}

export function buildTimetableApp(opts: TimetableAppOptions): PackedInkApp {
  const m = getTableMetrics(opts.screen);
  const assets: InkAppAssetInput[] = [];
  for (let wday = 0; wday < 7; wday++) {
    assets.push(buildDayPairAsset(wday, opts, m));
  }

  const bytecode = buildTimetableBytecode(m);
  return packInkAppBundle({
    appVer: 1,
    bytecode,
    assets,
    flags: INKAPP_FLAG_LANDSCAPE,
  });
}
