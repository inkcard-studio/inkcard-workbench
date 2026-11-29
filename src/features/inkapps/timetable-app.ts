import { centeredBaselineY } from "~/features/cards/helpers";
import { pixelFont, renderWithBitmapFont } from "~/infra/canvas/canvas";
import type { ScreenProfile } from "~/types";
import {
  emitDailyGuardEpilogue,
  emitDailyGuardPrologue,
  quantizeCanvasToBwr,
  truncateToWidth,
} from "~/infra/inkapp/helpers";
import {
  BytecodeBuilder,
  DATE_FIELD,
  INKAPP_FLAG_LANDSCAPE,
  INK_COLOR,
  SYSCALL,
  encodeBwr2PlaneRleAsset,
  packInkAppBundle,
} from "~/infra/inkapp/isa";
import type { InkAppAssetInput, PackedInkApp } from "~/infra/inkapp/isa";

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

export type TimetableLayoutMode = "two_day" | "week";
export type WeekendBehavior = "next_week" | "week_overview" | "normal";

export interface TimetableAppOptions {
  theme: "red" | "black";
  slots: TimetableSlot[];
  layoutMode?: TimetableLayoutMode;
  weekendBehavior?: WeekendBehavior;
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
  makeSlot("第2节", ["", "数学", "语文", "数学", "英语", "数学", ""]),
  makeSlot("第3节", ["", "英语", "英语", "道法", "语文", "英语", ""]),
  makeSlot("第4节", ["", "科学", "音乐", "科学", "体育", "班会", ""]),
  makeSlot("第5节", ["", "体育", "美术", "信息", "劳动", "社团", ""]),
];

interface TimetableTableMetrics {
  logicalW: number;
  logicalH: number;
  headerH: number;
  dayColW: number;
  dateX: number;
  dateY: number;
}

function getTableMetrics(screen: ScreenProfile): TimetableTableMetrics {
  const is290 = screen.id === "290";
  const logicalW = screen.height; // 250 or 296
  const logicalH = screen.visibleW; // 122 or 128
  const headerH = is290 ? 20 : 18;
  const dayColW = is290 ? 40 : 36;
  return {
    logicalW,
    logicalH,
    headerH,
    dayColW,
    // Dynamic MM-DD is 29px wide x 7px tall, centered inside top-left corner cell
    dateX: Math.floor((dayColW - 29) / 2),
    dateY: Math.floor((headerH - 7) / 2),
  };
}

function drawDottedHLine(ctx: CanvasRenderingContext2D, x0: number, x1: number, y: number): void {
  ctx.fillStyle = "#111111";
  for (let x = x0; x < x1; x += 2) {
    ctx.fillRect(x, y, 1, 1);
  }
}

function drawDottedVLine(ctx: CanvasRenderingContext2D, x: number, y0: number, y1: number): void {
  ctx.fillStyle = "#111111";
  for (let y = y0; y < y1; y += 2) {
    ctx.fillRect(x, y, 1, 1);
  }
}

/** Greedily wrap text into lines fitting maxW using current canvas font */
function wrapTextToLines(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const chars = Array.from(text);
  const lines: string[] = [];
  let cur = "";
  for (const ch of chars) {
    const next = cur + ch;
    if (cur.length > 0 && ctx.measureText(next).width > maxW) {
      lines.push(cur);
      cur = ch;
    } else {
      cur = next;
    }
  }
  if (cur.length > 0) lines.push(cur);
  return lines;
}

/**
 * Draw course title inside a horizontal table cell with auto font sizing:
 * prefers crisp 16px (1-2 lines), falls back to 12px (up to 3 lines) for longer names.
 */
function drawCellCourseText(
  rctx: CanvasRenderingContext2D,
  text: string,
  x0: number,
  y0: number,
  cellW: number,
  cellH: number,
  color: string,
): void {
  const maxW = Math.max(12, cellW - 4);
  const cx = x0 + Math.floor(cellW / 2);

  // Try 16px pixel font (up to 2 lines)
  rctx.font = pixelFont(16);
  const lines16 = wrapTextToLines(rctx, text, maxW);
  if (lines16.length <= 2 && lines16.length * 17 <= cellH - 2) {
    const lineH = 17;
    const totalH = lines16.length * lineH;
    const startY = y0 + Math.floor((cellH - totalH) / 2);
    rctx.fillStyle = color;
    rctx.textAlign = "center";
    rctx.textBaseline = "alphabetic";
    for (let i = 0; i < lines16.length; i++) {
      const ly0 = startY + i * lineH;
      rctx.fillText(lines16[i], cx, centeredBaselineY(ly0, ly0 + lineH, 16));
    }
    return;
  }

  // Fallback: 12px pixel font (up to 3 lines, truncating last line if needed)
  rctx.font = pixelFont(12);
  const raw12 = wrapTextToLines(rctx, text, maxW);
  const maxLines = Math.max(1, Math.min(3, Math.floor((cellH - 2) / 14)));
  const lines12 = raw12.slice(0, maxLines);
  if (raw12.length > maxLines) {
    lines12[maxLines - 1] = truncateToWidth(rctx, raw12.slice(maxLines - 1).join(""), maxW);
  }
  const lineH = 14;
  const totalH = lines12.length * lineH;
  const startY = y0 + Math.floor((cellH - totalH) / 2);
  rctx.fillStyle = color;
  rctx.textAlign = "center";
  rctx.textBaseline = "alphabetic";
  for (let i = 0; i < lines12.length; i++) {
    const ly0 = startY + i * lineH;
    rctx.fillText(lines12[i], cx, centeredBaselineY(ly0, ly0 + lineH, 12));
  }
}

/**
 * Resolve which two weekdays to display in 2-day horizontal mode:
 * if Saturday/Sunday has no classes, automatically skip empty weekend days
 * so Friday previews Monday, and empty Saturday/Sunday previews next Mon + Tue.
 */
export function resolveTwoDisplayDays(wday: number, slots: TimetableSlot[]): [number, number] {
  const hasClasses = (d: number) => slots.some((s) => (s.days[d]?.title ?? "").trim().length > 0);
  const isEmptyWeekend = (d: number) => (d === 0 || d === 6) && !hasClasses(d);

  const first = isEmptyWeekend(wday) ? 1 : wday;
  let second = (first + 1) % 7;
  while (isEmptyWeekend(second) && second !== first) {
    second = (second + 1) % 7;
  }
  return [first, second];
}

function buildDayPairAsset(
  wday: number,
  opts: TimetableAppOptions,
  m: TimetableTableMetrics,
): InkAppAssetInput {
  const visibleSlots = opts.slots.slice(0, TIMETABLE_MAX_ROWS);
  const skipWeekend = (opts.weekendBehavior ?? "next_week") === "next_week";
  const [firstDay, secondDay]: [number, number] = skipWeekend
    ? resolveTwoDisplayDays(wday, visibleSlots)
    : [wday, (wday + 1) % 7];
  const isFirstActuallyToday = firstDay === wday;
  const accentHex = opts.theme === "red" ? "#C8232C" : "#111111";

  const rowBytes = (m.logicalW + 7) >> 3;
  const planeBytes = rowBytes * m.logicalH;

  if (typeof document === "undefined") {
    const bw = new Uint8Array(planeBytes);
    const red = new Uint8Array(planeBytes);
    const target = opts.theme === "red" ? red : bw;
    const row1Top = m.headerH + 1;
    const row1H = Math.floor((m.logicalH - row1Top - 1) / 2);
    for (let y = row1Top; y < row1Top + row1H; y++) {
      for (let x = 0; x < m.dayColW; x++) {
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

  const colStartX = m.dayColW + 1;
  const gridW = m.logicalW - colStartX;
  const colCount = Math.max(visibleSlots.length, 1);

  const row1Y = m.headerH + 1;
  const row1H = Math.floor((m.logicalH - row1Y - 1) / 2);
  const midRuleY = row1Y + row1H;
  const row2Y = midRuleY + 1;
  const row2H = m.logicalH - row2Y;

  const firstHasAny = visibleSlots.some((s) => (s.days[firstDay]?.title ?? "").trim().length > 0);
  const secondHasAny = visibleSlots.some((s) => (s.days[secondDay]?.title ?? "").trim().length > 0);

  // White background
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, m.logicalW, m.logicalH);

  // Top-left corner cell (black background for white dynamic MM-DD)
  ctx.fillStyle = "#111111";
  ctx.fillRect(0, 0, m.dayColW, m.headerH);

  // Row 1 left label cell: solid RED only when it is actually today; white (no fill) when previewing next week
  if (isFirstActuallyToday) {
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, row1Y, m.dayColW, row1H);
  }

  // Solid structural table rules
  ctx.fillStyle = "#111111";
  ctx.fillRect(0, m.headerH, m.logicalW, 1); // Under header
  ctx.fillRect(0, midRuleY, m.logicalW, 1); // Between Row 1 and Row 2
  ctx.fillRect(m.dayColW, 0, 1, m.logicalH); // Right of day column

  // Column dividers between periods
  for (let i = 1; i < colCount; i++) {
    const x = colStartX + Math.round((gridW * i) / colCount);
    ctx.fillStyle = "#111111";
    ctx.fillRect(x, 0, 1, m.headerH);
    if (firstHasAny) {
      drawDottedVLine(ctx, x, row1Y + 1, midRuleY);
    }
    if (secondHasAny) {
      drawDottedVLine(ctx, x, row2Y + 1, m.logicalH);
    }
  }

  renderWithBitmapFont(ctx, (rctx) => {
    rctx.textBaseline = "alphabetic";
    rctx.textAlign = "center";

    // Left Day Labels: Row 1 = white 16px on red when today, black 16px on white when previewing next week
    const dayCx = Math.floor(m.dayColW / 2);
    rctx.font = pixelFont(16);
    rctx.fillStyle = isFirstActuallyToday ? "#FFFFFF" : "#111111";
    rctx.fillText(WEEKDAY_SHORT[firstDay], dayCx, centeredBaselineY(row1Y, midRuleY, 16));

    rctx.fillStyle = "#111111";
    rctx.fillText(WEEKDAY_SHORT[secondDay], dayCx, centeredBaselineY(row2Y, m.logicalH, 16));

    if (visibleSlots.length === 0) {
      rctx.fillStyle = "#111111";
      rctx.font = pixelFont(16);
      rctx.fillText("暂无课表", colStartX + Math.floor(gridW / 2), centeredBaselineY(row1Y, m.logicalH, 16));
      return;
    }

    // Period header labels (top row)
    rctx.font = pixelFont(10);
    rctx.fillStyle = "#111111";
    for (let i = 0; i < visibleSlots.length; i++) {
      const x0 = colStartX + Math.round((gridW * i) / colCount);
      const x1 = colStartX + Math.round((gridW * (i + 1)) / colCount);
      const label = truncateToWidth(rctx, visibleSlots[i].label.trim() || `${i + 1}`, x1 - x0 - 4);
      rctx.fillText(label, Math.floor((x0 + x1) / 2), centeredBaselineY(0, m.headerH, 10));
    }

    // Row 1 courses
    if (!firstHasAny) {
      rctx.fillStyle = "#111111";
      rctx.font = pixelFont(16);
      rctx.fillText("暂无课程", colStartX + Math.floor(gridW / 2), centeredBaselineY(row1Y, midRuleY, 16));
    } else {
      for (let i = 0; i < visibleSlots.length; i++) {
        const cell = visibleSlots[i].days[firstDay];
        const title = cell?.title.trim() ?? "";
        if (!title) continue;
        const x0 = colStartX + Math.round((gridW * i) / colCount) + (i > 0 ? 1 : 0);
        const x1 = colStartX + Math.round((gridW * (i + 1)) / colCount);
        const cellW = x1 - x0;
        let textColor = cell.highlight ? accentHex : "#111111";
        if (cell.highlight && opts.theme === "black") {
          rctx.fillStyle = "#111111";
          rctx.fillRect(x0 + 2, row1Y + 3, Math.max(1, cellW - 4), row1H - 6);
          textColor = "#FFFFFF";
        }
        drawCellCourseText(rctx, title, x0, row1Y, cellW, row1H, textColor);
      }
    }

    // Row 2 courses
    if (!secondHasAny) {
      rctx.fillStyle = "#111111";
      rctx.font = pixelFont(16);
      rctx.fillText("暂无课程", colStartX + Math.floor(gridW / 2), centeredBaselineY(row2Y, m.logicalH, 16));
    } else {
      for (let i = 0; i < visibleSlots.length; i++) {
        const cell = visibleSlots[i].days[secondDay];
        const title = cell?.title.trim() ?? "";
        if (!title) continue;
        const x0 = colStartX + Math.round((gridW * i) / colCount) + (i > 0 ? 1 : 0);
        const x1 = colStartX + Math.round((gridW * (i + 1)) / colCount);
        const cellW = x1 - x0;
        let textColor = cell.highlight ? accentHex : "#111111";
        if (cell.highlight && opts.theme === "black") {
          rctx.fillStyle = "#111111";
          rctx.fillRect(x0 + 2, row2Y + 3, Math.max(1, cellW - 4), row2H - 6);
          textColor = "#FFFFFF";
        }
        drawCellCourseText(rctx, title, x0, row2Y, cellW, row2H, textColor);
      }
    }
  });

  const { bwPlane, redPlane } = quantizeCanvasToBwr(canvas, m.logicalW, m.logicalH);
  return encodeBwr2PlaneRleAsset(m.logicalW, m.logicalH, bwPlane, redPlane);
}

const WEEK_SHORT_CHAR = ["日", "一", "二", "三", "四", "五", "六"] as const;

function buildWeekGridAsset(
  wday: number,
  opts: TimetableAppOptions,
  m: TimetableTableMetrics,
): InkAppAssetInput {
  const visibleSlots = opts.slots.slice(0, TIMETABLE_MAX_ROWS);
  const accentHex = opts.theme === "red" ? "#C8232C" : "#111111";

  const rowBytes = (m.logicalW + 7) >> 3;
  const planeBytes = rowBytes * m.logicalH;

  if (typeof document === "undefined") {
    const bw = new Uint8Array(planeBytes);
    const red = new Uint8Array(planeBytes);
    const target = opts.theme === "red" ? red : bw;
    for (let y = 0; y < m.headerH; y++) {
      for (let x = m.dayColW + 1; x < m.logicalW; x++) {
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

  const hasWeekend = visibleSlots.some(
    (s) => (s.days[6]?.title ?? "").trim().length > 0 || (s.days[0]?.title ?? "").trim().length > 0,
  );
  const dayCols: readonly number[] = hasWeekend ? [1, 2, 3, 4, 5, 6, 0] : [1, 2, 3, 4, 5];
  const colCount = dayCols.length;
  const colStartX = m.dayColW + 1;
  const gridW = m.logicalW - colStartX;
  const bodyTop = m.headerH + 1;
  const bodyH = m.logicalH - bodyTop;
  const rowCount = Math.max(visibleSlots.length, 1);

  // White background
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, m.logicalW, m.logicalH);

  // Top-left corner cell (black background for white dynamic MM-DD)
  ctx.fillStyle = "#111111";
  ctx.fillRect(0, 0, m.dayColW, m.headerH);

  // Highlight today's column header in solid accent (no highlight fill on empty weekend days)
  const highlightColIdx = dayCols.indexOf(wday);
  if (highlightColIdx >= 0) {
    const x0 = colStartX + Math.round((gridW * highlightColIdx) / colCount);
    const x1 = colStartX + Math.round((gridW * (highlightColIdx + 1)) / colCount);
    ctx.fillStyle = accentHex;
    ctx.fillRect(x0, 0, x1 - x0, m.headerH);
  }

  // Solid header bottom rule & left time-column border
  ctx.fillStyle = "#111111";
  ctx.fillRect(0, m.headerH, m.logicalW, 1);
  ctx.fillRect(m.dayColW, 0, 1, m.logicalH);

  // Vertical dividers between days
  for (let c = 1; c < colCount; c++) {
    const x = colStartX + Math.round((gridW * c) / colCount);
    ctx.fillStyle = "#111111";
    ctx.fillRect(x, 0, 1, m.headerH);
    drawDottedVLine(ctx, x, bodyTop, m.logicalH);
  }

  // Horizontal dotted dividers between period rows
  for (let r = 1; r < rowCount; r++) {
    const y = bodyTop + Math.round((bodyH * r) / rowCount);
    drawDottedHLine(ctx, 0, m.logicalW, y);
  }

  renderWithBitmapFont(ctx, (rctx) => {
    rctx.textBaseline = "alphabetic";
    rctx.textAlign = "center";

    // Day headers
    rctx.font = pixelFont(colCount <= 5 ? 12 : 10);
    for (let c = 0; c < colCount; c++) {
      const d = dayCols[c];
      const x0 = colStartX + Math.round((gridW * c) / colCount);
      const x1 = colStartX + Math.round((gridW * (c + 1)) / colCount);
      const isHighlighted = d === wday;
      rctx.fillStyle = isHighlighted ? "#FFFFFF" : "#111111";
      const label = colCount <= 5 ? WEEKDAY_SHORT[d] : `周${WEEK_SHORT_CHAR[d]}`;
      rctx.fillText(label, Math.floor((x0 + x1) / 2), centeredBaselineY(0, m.headerH, colCount <= 5 ? 12 : 10));
    }

    if (visibleSlots.length === 0) {
      rctx.fillStyle = "#111111";
      rctx.font = pixelFont(16);
      rctx.fillText("暂无课表", colStartX + Math.floor(gridW / 2), centeredBaselineY(bodyTop, m.logicalH, 16));
      return;
    }

    // Period labels on left column
    rctx.font = pixelFont(10);
    rctx.fillStyle = "#111111";
    for (let r = 0; r < visibleSlots.length; r++) {
      const y0 = bodyTop + Math.round((bodyH * r) / rowCount);
      const y1 = bodyTop + Math.round((bodyH * (r + 1)) / rowCount);
      const label = truncateToWidth(rctx, visibleSlots[r].label.trim() || `${r + 1}`, m.dayColW - 4);
      rctx.fillText(label, Math.floor(m.dayColW / 2), centeredBaselineY(y0, y1, 10));
    }

    // Course cells (10px crisp pixel font, today's column accented when highlighted or subtle contrast)
    rctx.font = pixelFont(10);
    for (let r = 0; r < visibleSlots.length; r++) {
      const y0 = bodyTop + Math.round((bodyH * r) / rowCount);
      const y1 = bodyTop + Math.round((bodyH * (r + 1)) / rowCount);
      for (let c = 0; c < colCount; c++) {
        const d = dayCols[c];
        const cell = visibleSlots[r].days[d];
        const title = cell?.title.trim() ?? "";
        if (!title) continue;
        const x0 = colStartX + Math.round((gridW * c) / colCount) + (c > 0 ? 1 : 0);
        const x1 = colStartX + Math.round((gridW * (c + 1)) / colCount);
        const cellW = x1 - x0;
        const isToday = d === wday;
        rctx.fillStyle = cell.highlight || isToday ? accentHex : "#111111";
        const text = truncateToWidth(rctx, title, Math.max(10, cellW - 3));
        rctx.fillText(text, Math.floor((x0 + x1) / 2), centeredBaselineY(y0, y1, 10));
      }
    }
  });

  const { bwPlane, redPlane } = quantizeCanvasToBwr(canvas, m.logicalW, m.logicalH);
  return encodeBwr2PlaneRleAsset(m.logicalW, m.logicalH, bwPlane, redPlane);
}

function buildTimetableBytecode(m: TimetableTableMetrics): Uint8Array {
  const b = new BytecodeBuilder();
  const skipDrawPatch = emitDailyGuardPrologue(b);

  // Blit Asset[weekday] (0..6) at (0, 0)
  b.i8(DATE_FIELD.WEEKDAY).sys(SYSCALL.SYS_DATE_FIELD);
  b.i8(0).i8(0).i8(INK_COLOR.BLACK).sys(SYSCALL.GFX_BLIT_ASSET);

  // Overlay dynamic MM-DD in white 5x7 digits on top-right of Today header
  b.pushInt(m.dateX).pushInt(m.dateY).i8(DATE_FIELD.MONTH).sys(SYSCALL.SYS_DATE_FIELD).i8(2).i8(1).i8(INK_COLOR.WHITE);
  b.sys(SYSCALL.GFX_DRAW_NUM);
  b.pushInt(m.dateX + 13).pushInt(m.dateY + 3).i8(3).i8(INK_COLOR.WHITE).sys(SYSCALL.GFX_HLINE);
  b.pushInt(m.dateX + 18).pushInt(m.dateY).i8(DATE_FIELD.DAY).sys(SYSCALL.SYS_DATE_FIELD).i8(2).i8(1).i8(INK_COLOR.WHITE);
  b.sys(SYSCALL.GFX_DRAW_NUM);

  emitDailyGuardEpilogue(b, skipDrawPatch);
  return b.build();
}

export function buildTimetableApp(opts: TimetableAppOptions): PackedInkApp {
  const m = getTableMetrics(opts.screen);
  const mode = opts.layoutMode ?? "two_day";
  const weekendBehavior = opts.weekendBehavior ?? "next_week";
  const visibleSlots = opts.slots.slice(0, TIMETABLE_MAX_ROWS);
  const assets: InkAppAssetInput[] = [];
  for (let wday = 0; wday < 7; wday++) {
    const isWeekend = wday === 0 || wday === 6;
    const dayEmpty = !visibleSlots.some((s) => (s.days[wday]?.title ?? "").trim().length > 0);
    const useWeekView =
      mode === "week" || (mode === "two_day" && weekendBehavior === "week_overview" && isWeekend && dayEmpty);
    assets.push(useWeekView ? buildWeekGridAsset(wday, opts, m) : buildDayPairAsset(wday, opts, m));
  }

  const bytecode = buildTimetableBytecode(m);
  return packInkAppBundle({
    appVer: 1,
    bytecode,
    assets,
    flags: INKAPP_FLAG_LANDSCAPE,
  });
}
