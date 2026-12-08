import { centeredBaselineY } from "~/features/cards/helpers";
import { pixelFont, renderWithBitmapFont } from "~/infra/canvas/canvas";
import { rasterizeGeometricDigit1bpp } from "~/infra/canvas/pixel-display-digits";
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
  OP,
  SYSCALL,
  encode1bppRleAsset,
  encodeBwr2PlaneRleAsset,
  packInkAppBundle,
} from "~/infra/inkapp/isa";
import type { InkAppAssetInput, PackedInkApp } from "~/infra/inkapp/isa";
import type { Orientation, ScreenProfile } from "~/types";

export type CountdownMode = "countdown" | "anniversary";
export type OverdueStyle = "alert" | "countup";

export interface CountdownAppOptions {
  mode: CountdownMode;
  title: string;
  targetDate: string; // YYYY-MM-DD
  startDate?: string; // YYYY-MM-DD (optional, for progress bar in countdown mode)
  showProgress?: boolean;
  overdueStyle?: OverdueStyle;
  theme: "red" | "black";
  orientation: Orientation;
  screen: ScreenProfile;
  bitmapFontsReady?: boolean;
}

interface CountdownMetrics {
  landscape: boolean;
  logicalW: number;
  logicalH: number;
  headerH: number;
  leftW: number;
  dateX: number;
  dateY: number;
  digitW: number;
  digitH: number;
  digitGap: number;
  digitY: number;
  barX: number;
  barY: number;
  barW: number;
  barH: number;
  footerY: number;
}

export function isoDateToEpochDay(iso: string): number {
  const parts = iso.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    const now = new Date();
    return Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);
  }
  return Math.floor(Date.UTC(parts[0], parts[1] - 1, parts[2]) / 86400000);
}

function getCountdownMetrics(screen: ScreenProfile, orientation: Orientation): CountdownMetrics {
  const is290 = screen.id === "290";
  if (orientation === "landscape") {
    const logicalW = screen.height; // 250 or 296
    const logicalH = screen.visibleW; // 122 or 128
    const leftW = is290 ? 132 : 116;
    const digitW = is290 ? 30 : 26;
    const digitH = is290 ? 44 : 40;
    const barPadX = 10;
    const barW = logicalW - leftW - barPadX * 2;
    return {
      landscape: true,
      logicalW,
      logicalH,
      headerH: 0,
      leftW,
      dateX: logicalW - 39,
      dateY: 9,
      digitW,
      digitH,
      digitGap: 2,
      digitY: is290 ? 42 : 41,
      barX: leftW + barPadX,
      barY: is290 ? 96 : 90,
      barW,
      barH: 8,
      footerY: logicalH - 12,
    };
  }

  const logicalW = screen.visibleW; // 122 or 128
  const logicalH = screen.height; // 250 or 296
  const headerH = is290 ? 30 : 26;
  const digitW = is290 ? 28 : 26;
  const digitH = is290 ? 50 : 46;
  const barW = logicalW - 18;
  return {
    landscape: false,
    logicalW,
    logicalH,
    headerH,
    leftW: 0,
    dateX: logicalW - 34,
    dateY: Math.floor((headerH - 7) / 2),
    digitW,
    digitH,
    digitGap: 3,
    digitY: is290 ? 114 : 92,
    barX: 9,
    barY: is290 ? 250 : 208,
    barW,
    barH: 7,
    footerY: is290 ? 268 : 225,
  };
}

type BgVariant = "normal" | "due_today" | "overdue_alert" | "overdue_countup";

function buildBackgroundVariant(
  variant: BgVariant,
  opts: CountdownAppOptions,
  m: CountdownMetrics,
): InkAppAssetInput {
  const assetW = m.landscape ? m.logicalW : opts.screen.hwW;
  const assetH = m.logicalH;
  const rowBytes = (assetW + 7) >> 3;
  const planeBytes = rowBytes * assetH;
  const accentHex = opts.theme === "red" ? "#C8232C" : "#111111";
  const titleText = opts.title.trim() || (opts.mode === "countdown" ? "重要目标" : "纪念日");

  if (typeof document === "undefined") {
    const bw = new Uint8Array(planeBytes);
    const red = new Uint8Array(planeBytes);
    const target = opts.theme === "red" ? red : bw;
    if (variant === "due_today") {
      target.fill(0xff);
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

  // Variant 1: DUE TODAY — full-bleed inverted accent celebration/alert screen
  if (variant === "due_today") {
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, m.logicalW, m.logicalH);

    // Inner white crisp double frame
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 2;
    ctx.strokeRect(5, 5, m.logicalW - 10, m.logicalH - 10);

    renderWithBitmapFont(ctx, (rctx) => {
      rctx.textBaseline = "alphabetic";
      rctx.textAlign = "center";
      const cx = Math.floor(m.logicalW / 2);

      // Top badge pill (white box + accent text)
      const pillW = m.landscape ? 104 : 88;
      const pillH = 18;
      const pillY = m.landscape ? 16 : 36;
      rctx.fillStyle = "#FFFFFF";
      rctx.fillRect(cx - Math.floor(pillW / 2), pillY, pillW, pillH);
      rctx.fillStyle = accentHex;
      rctx.font = pixelFont(12);
      rctx.fillText(
        opts.mode === "countdown" ? "★ 到期提醒 ★" : "★ 纪念日当天 ★",
        cx,
        centeredBaselineY(pillY, pillY + pillH, 12),
      );

      // Center large "就是今天"
      rctx.fillStyle = "#FFFFFF";
      rctx.font = pixelFont(12);
      const midY = m.landscape ? 54 : Math.floor(m.logicalH / 2) - 10;
      rctx.fillText(truncateToWidth(rctx, titleText, m.logicalW - 24), cx, midY);

      // Bold inverted banner "就是今天 · TODAY"
      const bannerW = m.landscape ? 148 : m.logicalW - 24;
      const bannerH = 22;
      const bannerY = m.landscape ? 68 : Math.floor(m.logicalH / 2) + 8;
      rctx.fillStyle = "#111111";
      rctx.fillRect(cx - Math.floor(bannerW / 2), bannerY, bannerW, bannerH);
      rctx.fillStyle = "#FFFFFF";
      rctx.font = pixelFont(12);
      rctx.fillText("就是今天 · TODAY", cx, centeredBaselineY(bannerY, bannerY + bannerH, 12));

      // Target date at bottom
      rctx.fillStyle = "#FFFFFF";
      rctx.font = pixelFont(10);
      rctx.fillText(opts.targetDate, cx, m.logicalH - (m.landscape ? 12 : 24));
    });

    const { bwPlane, redPlane } = quantizeCanvasToBwr(canvas, assetW, assetH);
    return encodeBwr2PlaneRleAsset(assetW, assetH, bwPlane, redPlane);
  }

  // Standard / Overdue background
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, m.logicalW, m.logicalH);

  const isOverdueAlert = variant === "overdue_alert";
  const hasProgress = variant === "normal" && opts.mode === "countdown" && Boolean(opts.showProgress);

  if (m.landscape) {
    // Landscape: Left solid accent panel (big white days) + Right clean info panel
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, m.leftW, m.logicalH);

    // Overdue alert gets a prominent thick accent border around the whole screen
    if (isOverdueAlert) {
      ctx.strokeStyle = accentHex;
      ctx.lineWidth = 3;
      ctx.strokeRect(1.5, 1.5, m.logicalW - 3, m.logicalH - 3);
    }

    renderWithBitmapFont(ctx, (rctx) => {
      rctx.textBaseline = "alphabetic";
      const leftCx = Math.floor(m.leftW / 2);
      const rightW = m.logicalW - m.leftW;
      const rightCx = m.leftW + Math.floor(rightW / 2);
      const rightMaxW = rightW - 20;

      // Left panel top status label (white)
      rctx.fillStyle = "#FFFFFF";
      rctx.font = pixelFont(12);
      rctx.textAlign = "center";
      const leftSub = isOverdueAlert
        ? "已超出"
        : variant === "overdue_countup"
          ? "已过去"
          : opts.mode === "countdown"
            ? "剩余天数"
            : "已经过去";
      rctx.fillText(leftSub, leftCx, m.digitY - 14);

      // Left panel bottom unit label (white)
      rctx.font = pixelFont(12);
      rctx.fillText("DAYS · 天", leftCx, m.digitY + m.digitH + 22);

      // Right panel top bar: mode badge on left, dynamic MM-DD on right (drawn by VM)
      const topBarH = 24;
      rctx.fillStyle = isOverdueAlert ? accentHex : "#111111";
      rctx.font = pixelFont(10);
      rctx.textAlign = "left";
      const rightTag = isOverdueAlert
        ? "! 已到期"
        : variant === "overdue_countup"
          ? "已过目标"
          : opts.mode === "countdown"
            ? "倒数日"
            : "纪念日";
      rctx.fillText(rightTag, m.leftW + 10, centeredBaselineY(2, topBarH, 10));

      // Subtle divider below right panel top bar
      ctx.fillStyle = "#111111";
      ctx.fillRect(m.leftW + 10, topBarH, rightW - 20, 1);

      // Right panel title (16px if it fits, otherwise 12px)
      rctx.fillStyle = isOverdueAlert ? accentHex : "#111111";
      rctx.textAlign = "center";
      rctx.font = pixelFont(16);
      const titleFontPx = rctx.measureText(titleText).width <= rightMaxW ? 16 : 12;
      rctx.font = pixelFont(titleFontPx);

      const dateLabel =
        opts.mode === "countdown"
          ? isOverdueAlert
            ? `原定 ${opts.targetDate}`
            : `目标 ${opts.targetDate}`
          : `起始 ${opts.targetDate}`;

      if (hasProgress) {
        const is290 = m.logicalH >= 128;
        rctx.fillText(truncateToWidth(rctx, titleText, rightMaxW), rightCx, is290 ? 58 : 54);
        rctx.fillStyle = "#111111";
        rctx.font = pixelFont(12);
        rctx.fillText(truncateToWidth(rctx, dateLabel, rightMaxW), rightCx, is290 ? 81 : 76);

        // Progress bar frame
        rctx.strokeStyle = "#111111";
        rctx.lineWidth = 1;
        rctx.strokeRect(m.barX + 0.5, m.barY + 0.5, m.barW - 1, m.barH - 1);
      } else {
        const midY = Math.floor((topBarH + m.logicalH) / 2);
        rctx.fillText(truncateToWidth(rctx, titleText, rightMaxW), rightCx, midY - 4);
        rctx.fillStyle = isOverdueAlert ? accentHex : "#111111";
        rctx.font = pixelFont(12);
        rctx.fillText(truncateToWidth(rctx, dateLabel, rightMaxW), rightCx, midY + 20);
      }
    });

    const { bwPlane, redPlane } = quantizeCanvasToBwr(canvas, assetW, assetH);
    return encodeBwr2PlaneRleAsset(assetW, assetH, bwPlane, redPlane);
  }

  // Portrait: Top header bar + centered big digits + bottom bar/footer
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, m.logicalW, m.headerH);

  // Overdue alert gets a prominent thick accent border around the whole screen
  if (isOverdueAlert) {
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, m.logicalW - 3, m.logicalH - 3);
  }

  renderWithBitmapFont(ctx, (rctx) => {
    rctx.textBaseline = "alphabetic";

    // Header title (left aligned, leaves room on right for dynamic MM-DD)
    rctx.fillStyle = "#FFFFFF";
    rctx.font = pixelFont(12);
    rctx.textAlign = "left";
    const headerMaxW = m.logicalW - 44;
    const headerLabel = isOverdueAlert
      ? `! 已到期 · ${titleText}`
      : variant === "overdue_countup"
        ? `已过 · ${titleText}`
        : opts.mode === "countdown"
          ? `距 ${titleText}`
          : titleText;
    rctx.fillText(truncateToWidth(rctx, headerLabel, headerMaxW), 6, centeredBaselineY(0, m.headerH, 12));

    // Portrait subtitle above big digits
    rctx.fillStyle = isOverdueAlert ? accentHex : "#111111";
    rctx.font = pixelFont(12);
    rctx.textAlign = "center";
    const sub = isOverdueAlert
      ? "已超出目标日"
      : variant === "overdue_countup"
        ? "已过去"
        : opts.mode === "countdown"
          ? "剩余天数"
          : "已经过去";
    rctx.fillText(sub, Math.floor(m.logicalW / 2), m.digitY - 16);

    // "天" unit below digits in portrait
    rctx.font = pixelFont(12);
    rctx.fillText("DAYS · 天", Math.floor(m.logicalW / 2), m.digitY + m.digitH + 22);

    // Progress bar frame (only for normal countdown with progress enabled)
    if (hasProgress) {
      rctx.strokeStyle = "#111111";
      rctx.lineWidth = 1;
      rctx.strokeRect(m.barX + 0.5, m.barY + 0.5, m.barW - 1, m.barH - 1);
    }

    // Footer target/start date info
    rctx.fillStyle = isOverdueAlert ? accentHex : "#111111";
    rctx.font = pixelFont(10);
    rctx.textAlign = "center";
    const footerLabel =
      opts.mode === "countdown"
        ? isOverdueAlert
          ? `原定目标 ${opts.targetDate}`
          : `目标日期 ${opts.targetDate}`
        : `起始日期 ${opts.targetDate}`;
    rctx.fillText(
      truncateToWidth(rctx, footerLabel, m.logicalW - 14),
      Math.floor(m.logicalW / 2),
      centeredBaselineY(m.footerY - 2, m.logicalH - 2, 10),
    );
  });

  const { bwPlane, redPlane } = quantizeCanvasToBwr(canvas, assetW, assetH);
  return encodeBwr2PlaneRleAsset(assetW, assetH, bwPlane, redPlane);
}

/**
 * Emit bytecode to draw a non-negative integer in local[numLocal] (clamped 0..9999)
 * using big ESL digit assets 3..12, horizontally centered on screen.
 */
function emitDrawBigCenteredDays(
  b: BytecodeBuilder,
  m: CountdownMetrics,
  numLocal: number,
  colorLocal: number,
): void {
  // Clamp local[numLocal] to [0, 9999]
  b.load(numLocal).i8(0).op(OP.LT);
  const notNeg = b.jmpPlaceholder(OP.JZ);
  b.i8(0).store(numLocal);
  b.patchTarget(notNeg);

  b.load(numLocal).i16(9999).op(OP.GT);
  const notOver = b.jmpPlaceholder(OP.JZ);
  b.i16(9999).store(numLocal);
  b.patchTarget(notOver);

  // Determine digit count in local[10] (1..4)
  b.i8(1).store(10);
  b.load(numLocal).i8(10).op(OP.GE);
  const lt10 = b.jmpPlaceholder(OP.JZ);
  b.i8(2).store(10);
  b.patchTarget(lt10);

  b.load(numLocal).i8(100).op(OP.GE);
  const lt100 = b.jmpPlaceholder(OP.JZ);
  b.i8(3).store(10);
  b.patchTarget(lt100);

  b.load(numLocal).i16(1000).op(OP.GE);
  const lt1000 = b.jmpPlaceholder(OP.JZ);
  b.i8(4).store(10);
  b.patchTarget(lt1000);

  // totalDigitsW = count * digitW + (count - 1) * digitGap
  // Landscape centers inside left panel (0..leftW); portrait centers across full width
  const containerW = m.landscape ? m.leftW : m.logicalW;
  // startX = (containerW - totalDigitsW) / 2 -> local[11]
  b.pushInt(containerW);
  b.load(10).pushInt(m.digitW + m.digitGap).op(OP.MUL).pushInt(m.digitGap).op(OP.SUB);
  b.op(OP.SUB).i8(2).op(OP.DIV).store(11);

  // Draw from right to left: idx = count - 1 down to 0 (local[12]), rem = num (local[13])
  b.load(10).i8(1).op(OP.SUB).store(12);
  b.load(numLocal).store(13);

  const loopStart = b.length;
  b.load(12).i8(0).op(OP.LT);
  const loopDone = b.jmpPlaceholder(OP.JNZ);

  // assetId = 3 + (rem % 10)
  b.i8(3).load(13).i8(10).op(OP.MOD).op(OP.ADD);
  // x = startX + idx * (digitW + digitGap)
  b.load(11).load(12).pushInt(m.digitW + m.digitGap).op(OP.MUL).op(OP.ADD);
  // y = m.digitY, color = local[colorLocal]
  b.pushInt(m.digitY).load(colorLocal).sys(SYSCALL.GFX_BLIT_ASSET);

  // rem /= 10; idx -= 1
  b.load(13).i8(10).op(OP.DIV).store(13);
  b.load(12).i8(1).op(OP.SUB).store(12);
  b.jmp(loopStart);

  b.patchTarget(loopDone);
}

function buildCountdownBytecode(opts: CountdownAppOptions, m: CountdownMetrics): Uint8Array {
  const b = new BytecodeBuilder();
  const skipDrawPatch = emitDailyGuardPrologue(b);

  const targetDay = isoDateToEpochDay(opts.targetDate);
  const startDay = opts.startDate ? isoDateToEpochDay(opts.startDate) : targetDay - 30;
  const totalSpan = Math.max(1, targetDay - startDay);
  const accentInk = opts.theme === "red" ? INK_COLOR.RED : INK_COLOR.BLACK;
  const isOverdueAlert = (opts.overdueStyle ?? "alert") === "alert";

  // local[1] = localDay = (SYS_UNIX_TIME + SYS_TZ_OFFSET * 60) / 86400
  b.sys(SYSCALL.SYS_UNIX_TIME);
  b.sys(SYSCALL.SYS_TZ_OFFSET).i8(60).op(OP.MUL).op(OP.ADD);
  b.i32(86400).op(OP.DIV).store(1);

  // local[2] = delta = targetDay - localDay
  b.pushInt(targetDay).load(1).op(OP.SUB).store(2);

  // Check delta == 0 -> Due Today special screen (Asset 1)
  b.load(2).i8(0).op(OP.EQ);
  const notDueToday = b.jmpPlaceholder(OP.JZ);

  // Blit Asset 1 (full-bleed due-today celebration/alert)
  b.i8(1).i8(0).i8(0).i8(INK_COLOR.BLACK).sys(SYSCALL.GFX_BLIT_ASSET);
  const drawDoneFromToday = b.jmpPlaceholder(OP.JMP);

  b.patchTarget(notDueToday);

  if (opts.mode === "countdown") {
    // Check delta < 0 -> Overdue!
    b.load(2).i8(0).op(OP.LT);
    const notOverdue = b.jmpPlaceholder(OP.JZ);

    // Overdue branch: Blit Asset 2 (overdue background), draw |delta|
    b.i8(2).i8(0).i8(0).i8(INK_COLOR.BLACK).sys(SYSCALL.GFX_BLIT_ASSET);
    b.load(2).op(OP.NEG).store(3);
    b.pushInt(m.landscape ? INK_COLOR.WHITE : isOverdueAlert ? accentInk : INK_COLOR.BLACK).store(4);
    emitDrawBigCenteredDays(b, m, 3, 4);
    const drawDoneFromOverdue = b.jmpPlaceholder(OP.JMP);

    // Normal countdown branch (delta > 0): Blit Asset 0, draw delta
    b.patchTarget(notOverdue);
    b.i8(0).i8(0).i8(0).i8(INK_COLOR.BLACK).sys(SYSCALL.GFX_BLIT_ASSET);
    b.load(2).store(3);
    b.pushInt(m.landscape ? INK_COLOR.WHITE : accentInk).store(4);
    emitDrawBigCenteredDays(b, m, 3, 4);

    // Optional progress bar fill
    if (opts.showProgress) {
      // elapsed = localDay - startDay -> local[5]
      b.load(1).pushInt(startDay).op(OP.SUB).store(5);
      b.load(5).i8(0).op(OP.LT);
      const elNotNeg = b.jmpPlaceholder(OP.JZ);
      b.i8(0).store(5);
      b.patchTarget(elNotNeg);

      b.load(5).pushInt(totalSpan).op(OP.GT);
      const elNotOver = b.jmpPlaceholder(OP.JZ);
      b.pushInt(totalSpan).store(5);
      b.patchTarget(elNotOver);

      // fillW = elapsed * (barW - 2) / totalSpan -> local[6]
      const innerW = Math.max(1, m.barW - 2);
      b.load(5).pushInt(innerW).op(OP.MUL).pushInt(totalSpan).op(OP.DIV).store(6);
      b.load(6).i8(0).op(OP.GT);
      const skipFill = b.jmpPlaceholder(OP.JZ);
      b.pushInt(m.barX + 1).pushInt(m.barY + 1).load(6).pushInt(m.barH - 2).pushInt(accentInk);
      b.sys(SYSCALL.GFX_FILL_RECT);
      b.patchTarget(skipFill);
    }

    b.patchTarget(drawDoneFromOverdue);
  } else {
    // Anniversary / count-up mode: days = |localDay - targetDay|
    b.i8(0).i8(0).i8(0).i8(INK_COLOR.BLACK).sys(SYSCALL.GFX_BLIT_ASSET);
    b.load(1).pushInt(targetDay).op(OP.SUB).store(3);
    b.load(3).i8(0).op(OP.LT);
    const notFuture = b.jmpPlaceholder(OP.JZ);
    b.load(3).op(OP.NEG).store(3);
    b.patchTarget(notFuture);

    // Milestone highlight: every 100 days (days > 0 && days % 100 == 0) -> accentInk (white on landscape left panel)
    b.pushInt(m.landscape ? INK_COLOR.WHITE : INK_COLOR.BLACK).store(4);
    if (!m.landscape) {
      b.load(3).i8(0).op(OP.GT);
      b.load(3).i8(100).op(OP.MOD).i8(0).op(OP.EQ).op(OP.AND);
      const notMilestone = b.jmpPlaceholder(OP.JZ);
      b.pushInt(accentInk).store(4);
      b.patchTarget(notMilestone);
    }

    emitDrawBigCenteredDays(b, m, 3, 4);
  }

  // Overlay dynamic MM-DD in 5x7 digits on top-right (black on white right panel in landscape; white on header in portrait)
  const dateInk = m.landscape ? INK_COLOR.BLACK : INK_COLOR.WHITE;
  b.pushInt(m.dateX).pushInt(m.dateY).i8(DATE_FIELD.MONTH).sys(SYSCALL.SYS_DATE_FIELD).i8(2).i8(1).i8(dateInk);
  b.sys(SYSCALL.GFX_DRAW_NUM);
  b.pushInt(m.dateX + 13).pushInt(m.dateY + 3).i8(3).i8(dateInk).sys(SYSCALL.GFX_HLINE);
  b.pushInt(m.dateX + 18).pushInt(m.dateY).i8(DATE_FIELD.DAY).sys(SYSCALL.SYS_DATE_FIELD).i8(2).i8(1).i8(dateInk);
  b.sys(SYSCALL.GFX_DRAW_NUM);

  b.patchTarget(drawDoneFromToday);

  emitDailyGuardEpilogue(b, skipDrawPatch);
  return b.build();
}

export function buildCountdownApp(opts: CountdownAppOptions): PackedInkApp {
  const m = getCountdownMetrics(opts.screen, opts.orientation);
  const assets: InkAppAssetInput[] = [];

  // Asset 0: Normal background
  assets.push(buildBackgroundVariant("normal", opts, m));
  // Asset 1: Due-today full-bleed alert/celebration background
  assets.push(buildBackgroundVariant("due_today", opts, m));
  // Asset 2: Overdue background (alert or countup)
  const overdueVariant: BgVariant = (opts.overdueStyle ?? "alert") === "alert" ? "overdue_alert" : "overdue_countup";
  assets.push(buildBackgroundVariant(overdueVariant, opts, m));

  // Assets 3..12: pre-baked rounded 1bpp digits '0'..'9'
  for (let d = 0; d <= 9; d++) {
    const raw = rasterizeGeometricDigit1bpp(String(d), m.digitW, m.digitH);
    assets.push(encode1bppRleAsset(m.digitW, m.digitH, raw));
  }

  const bytecode = buildCountdownBytecode(opts, m);
  return packInkAppBundle({
    appVer: 1,
    bytecode,
    assets,
    flags: m.landscape ? INKAPP_FLAG_LANDSCAPE : 0,
  });
}
