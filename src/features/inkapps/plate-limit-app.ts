import { centeredBaselineY } from "~/features/cards/helpers";
import { pixelFont, renderWithBitmapFont } from "~/infra/canvas/canvas";
import { drawBakedDigitsCentered } from "~/infra/canvas/pixel-display-digits";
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
import type { Orientation, ScreenProfile } from "~/types";

/** Restricted tail digits (0..9) for Monday(0) .. Friday(4) */
export type WeekdayLimitRules = [string, string, string, string, string];

export interface PlateLimitAppOptions {
  plateText: string; // e.g. "川A·12346" or "京A·88881"
  myTailDigit: number; // 0..9
  cityLabel: string; // e.g. "成都" / "北京"
  rules: WeekdayLimitRules; // Mon..Fri, each string of digits like "1,6" or "16"
  orientation: Orientation;
  screen: ScreenProfile;
  bitmapFontsReady?: boolean;
}

export const WEEKDAY_SHORT = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"] as const;

export const STANDARD_LIMIT_RULES: WeekdayLimitRules = ["1,6", "2,7", "3,8", "4,9", "5,0"];

export const PLATE_CITY_PRESETS: readonly { id: string; label: string; rules: WeekdayLimitRules }[] = [
  { id: "standard", label: "通用（1/6 起）", rules: ["1,6", "2,7", "3,8", "4,9", "5,0"] },
  { id: "beijing_q1", label: "京津轮换 A", rules: ["5,0", "1,6", "2,7", "3,8", "4,9"] },
  { id: "beijing_q2", label: "京津轮换 B", rules: ["4,9", "5,0", "1,6", "2,7", "3,8"] },
  { id: "beijing_q3", label: "京津轮换 C", rules: ["3,8", "4,9", "5,0", "1,6", "2,7"] },
  { id: "beijing_q4", label: "京津轮换 D", rules: ["2,7", "3,8", "4,9", "5,0", "1,6"] },
];

export function parseRuleDigits(raw: string): number[] {
  const digits: number[] = [];
  for (const ch of raw) {
    if (ch >= "0" && ch <= "9") {
      const n = Number(ch);
      if (!digits.includes(n)) digits.push(n);
    }
  }
  return digits;
}

/** Extract last numeric digit from a license plate string; fallback to 0 (standard GB/Beijing rule for trailing letters) */
export function extractPlateTailDigit(plate: string): number | null {
  for (let i = plate.length - 1; i >= 0; i--) {
    const ch = plate[i];
    if (ch >= "0" && ch <= "9") return Number(ch);
  }
  return null;
}

/** Rotate Mon..Fri rules forward by 1 day (handy for quarterly Beijing/Tianjin rotation) */
export function rotateLimitRules(rules: WeekdayLimitRules): WeekdayLimitRules {
  return [rules[4], rules[0], rules[1], rules[2], rules[3]];
}

export function getDigitsForWeekday(wday: number, rules: WeekdayLimitRules): number[] {
  if (wday < 1 || wday > 5) return [];
  return parseRuleDigits(rules[wday - 1] ?? "");
}

interface PlateLimitMetrics {
  landscape: boolean;
  logicalW: number;
  logicalH: number;
  headerH: number;
  dateX: number;
  dateY: number;
}

function getPlateLimitMetrics(screen: ScreenProfile, orientation: Orientation): PlateLimitMetrics {
  const is290 = screen.id === "290";
  if (orientation === "landscape") {
    const logicalW = screen.height; // 250 or 296
    const logicalH = screen.visibleW; // 122 or 128
    const headerH = is290 ? 24 : 22;
    return {
      landscape: true,
      logicalW,
      logicalH,
      headerH,
      dateX: logicalW - 34,
      dateY: Math.floor((headerH - 7) / 2),
    };
  }
  const logicalW = screen.visibleW; // 122 or 128
  const logicalH = screen.height; // 250 or 296
  const headerH = is290 ? 28 : 26;
  return {
    landscape: false,
    logicalW,
    logicalH,
    headerH,
    dateX: logicalW - 34,
    dateY: Math.floor((headerH - 7) / 2),
  };
}

function buildWeekdayAsset(
  wday: number,
  opts: PlateLimitAppOptions,
  m: PlateLimitMetrics,
): InkAppAssetInput {
  const assetW = m.landscape ? m.logicalW : opts.screen.hwW;
  const assetH = m.logicalH;
  const rowBytes = (assetW + 7) >> 3;
  const planeBytes = rowBytes * assetH;

  const todayDigits = getDigitsForWeekday(wday, opts.rules);
  const tomorrow = (wday + 1) % 7;
  const tomorrowDigits = getDigitsForWeekday(tomorrow, opts.rules);

  const todayRestricted = todayDigits.includes(opts.myTailDigit);
  const tomorrowRestricted = tomorrowDigits.includes(opts.myTailDigit);

  if (typeof document === "undefined") {
    const bw = new Uint8Array(planeBytes);
    const red = new Uint8Array(planeBytes);
    if (todayRestricted) {
      red.fill(0xff);
    } else if (tomorrowRestricted) {
      red.fill(0xff, 0, rowBytes * m.headerH);
    } else {
      bw.fill(0xff, 0, rowBytes * m.headerH);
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

  const plateDisplay = opts.plateText.trim() || `尾号 ${opts.myTailDigit}`;
  const tomorrowSummary =
    tomorrowDigits.length > 0
      ? tomorrowRestricted
        ? `! 明日限行你的车牌 (${tomorrowDigits.join("/")})`
        : `明日·${WEEKDAY_SHORT[tomorrow]} 限行 ${tomorrowDigits.join("/")}`
      : `明日·${WEEKDAY_SHORT[tomorrow]} 不限行`;

  const cx = Math.floor(m.logicalW / 2);

  // STATE 1: TODAY RESTRICTED — Full-bleed RED alert screen!
  if (todayRestricted) {
    ctx.fillStyle = "#C8232C";
    ctx.fillRect(0, 0, m.logicalW, m.logicalH);

    // Top darker header strip so dynamic white MM-DD stands out cleanly
    ctx.fillStyle = "#111111";
    ctx.fillRect(0, 0, m.logicalW, m.headerH);

    // Inner white alert frame below header
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 2;
    ctx.strokeRect(5, m.headerH + 4, m.logicalW - 10, m.logicalH - m.headerH - 9);

    renderWithBitmapFont(ctx, (rctx) => {
      rctx.textBaseline = "alphabetic";

      // Header left: ! 今日限行·周X (landscape) / 今日限行·周X (portrait, avoids colliding with MM-DD)
      rctx.fillStyle = "#FFFFFF";
      rctx.font = pixelFont(12);
      rctx.textAlign = "left";
      const alertHeader = m.landscape
        ? `! 今日限行·${WEEKDAY_SHORT[wday]}`
        : `限行·${WEEKDAY_SHORT[wday]}`;
      rctx.fillText(
        truncateToWidth(rctx, alertHeader, m.dateX - 10),
        6,
        centeredBaselineY(0, m.headerH, 12),
      );

      if (m.landscape) {
        // Big white banner "今日限行 · 请勿驾车" (16px) + plate (16px) + tomorrow (12px)
        const frameTop = m.headerH + 6;
        const frameBottom = m.logicalH - 7;
        const bannerW = m.logicalW - 22;
        const bannerH = 26;
        const bannerY = frameTop + 6;
        rctx.fillStyle = "#FFFFFF";
        rctx.fillRect(11, bannerY, bannerW, bannerH);
        rctx.fillStyle = "#C8232C";
        rctx.font = pixelFont(16);
        rctx.textAlign = "center";
        rctx.fillText("今日限行 · 请勿驾车", cx, centeredBaselineY(bannerY, bannerY + bannerH, 16));

        // Bottom: tomorrow summary (12px) anchored inside frame bottom
        const bottomBaseY = frameBottom - 6;
        // Center: plate + tail digits (16px) vertically centered between banner and bottom summary
        const midBaseY = centeredBaselineY(bannerY + bannerH, bottomBaseY - 12, 16);
        rctx.fillStyle = "#FFFFFF";
        rctx.font = pixelFont(16);
        rctx.fillText(
          truncateToWidth(rctx, `${plateDisplay} 限尾号 ${todayDigits.join("/")}`, m.logicalW - 20),
          cx,
          midBaseY,
        );

        rctx.font = pixelFont(12);
        rctx.fillText(truncateToWidth(rctx, tomorrowSummary, m.logicalW - 20), cx, bottomBaseY);
      } else {
        // Portrait alert: banner at top of frame, summary at bottom, digits+info centered in middle
        const frameTop = m.headerH + 6;
        const frameBottom = m.logicalH - 7;
        const bannerW = m.logicalW - 20;
        const bannerH = 24;
        const bannerY = frameTop + 14;
        rctx.fillStyle = "#FFFFFF";
        rctx.fillRect(10, bannerY, bannerW, bannerH);
        rctx.fillStyle = "#C8232C";
        rctx.font = pixelFont(12);
        rctx.textAlign = "center";
        rctx.fillText("今日限行", cx, centeredBaselineY(bannerY, bannerY + bannerH, 12));

        const bottomBaseY = frameBottom - 10;
        const midTop = bannerY + bannerH;
        const midBottom = bottomBaseY - 12;
        const midY = Math.floor((midTop + midBottom) / 2);

        // Big white digits of restricted tail numbers (block: digits 46px + plate + notice = ~92px)
        const alertDigitY = midY - 18;
        if (todayDigits.length === 2) {
          const is290 = m.logicalW >= 128;
          const dW = is290 ? 32 : 30;
          const dH = is290 ? 48 : 44;
          const halfOffset = is290 ? 24 : 22;
          drawBakedDigitsCentered(ctx, String(todayDigits[0]), cx - halfOffset, alertDigitY, dW, dH, "#FFFFFF");
          rctx.fillStyle = "#FFFFFF";
          rctx.fillRect(cx - 2, alertDigitY - 2, 4, 4);
          drawBakedDigitsCentered(ctx, String(todayDigits[1]), cx + halfOffset, alertDigitY, dW, dH, "#FFFFFF");
        } else {
          drawBakedDigitsCentered(
            ctx,
            todayDigits.join(""),
            cx,
            alertDigitY,
            m.logicalW - 28,
            48,
            "#FFFFFF",
          );
        }

        rctx.fillStyle = "#FFFFFF";
        rctx.font = pixelFont(12);
        rctx.fillText(truncateToWidth(rctx, plateDisplay, m.logicalW - 18), cx, midY + 26);
        rctx.font = pixelFont(10);
        rctx.fillText("请勿驾车出行", cx, midY + 44);

        rctx.fillText(truncateToWidth(rctx, tomorrowSummary, m.logicalW - 18), cx, bottomBaseY);
      }
    });

    const { bwPlane, redPlane } = quantizeCanvasToBwr(canvas, assetW, assetH);
    return encodeBwr2PlaneRleAsset(assetW, assetH, bwPlane, redPlane);
  }

  // STATE 2 & 3: TODAY ALLOWED (Normal or Tomorrow-Warning)
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, m.logicalW, m.logicalH);

  // Header bar (Black for calm allowed state; Red if tomorrow will be restricted!)
  ctx.fillStyle = tomorrowRestricted ? "#C8232C" : "#111111";
  ctx.fillRect(0, 0, m.logicalW, m.headerH);

  const footerH = m.landscape ? 20 : 22;
  const footerY = m.logicalH - footerH;

  // Footer bar: solid RED warning if tomorrow is restricted, otherwise thin divider
  if (tomorrowRestricted) {
    ctx.fillStyle = "#C8232C";
    ctx.fillRect(0, footerY, m.logicalW, footerH);
  } else {
    ctx.fillStyle = "#111111";
    ctx.fillRect(6, footerY, m.logicalW - 12, 1);
  }

  renderWithBitmapFont(ctx, (rctx) => {
    rctx.textBaseline = "alphabetic";

    // Header title (portrait omits redundant "可通行" since body displays status)
    rctx.fillStyle = "#FFFFFF";
    rctx.font = pixelFont(12);
    rctx.textAlign = "left";
    const cityPrefix = opts.cityLabel.trim() ? `${opts.cityLabel.trim()}·` : "";
    const normalHeader = m.landscape
      ? `${cityPrefix}${WEEKDAY_SHORT[wday]} 可通行`
      : `${cityPrefix}${WEEKDAY_SHORT[wday]}`;
    rctx.fillText(
      truncateToWidth(rctx, normalHeader, m.dateX - 10),
      6,
      centeredBaselineY(0, m.headerH, 12),
    );

    const bodyTop = m.headerH + 2;
    const bodyBottom = footerY - 2;
    const bodyMidY = Math.floor((bodyTop + bodyBottom) / 2);

    if (todayDigits.length === 0) {
      // Weekend / no restriction
      rctx.fillStyle = "#111111";
      rctx.textAlign = "center";
      if (m.landscape) {
        rctx.font = pixelFont(24);
        rctx.fillText("今日不限行", cx, bodyMidY - 2);
        rctx.font = pixelFont(16);
        rctx.fillText(truncateToWidth(rctx, `${plateDisplay} · 安心出行`, m.logicalW - 16), cx, bodyMidY + 24);
      } else {
        rctx.font = pixelFont(20);
        rctx.fillText("今日不限行", cx, bodyMidY - 12);
        rctx.font = pixelFont(12);
        rctx.fillText(truncateToWidth(rctx, plateDisplay, m.logicalW - 14), cx, bodyMidY + 14);
        rctx.fillText("周末安心出行", cx, bodyMidY + 34);
      }
    } else if (m.landscape) {
      // Landscape: left side big restricted digits, right side status & my plate (both vertically centered)
      const splitX = Math.floor(m.logicalW * 0.48);
      const midX = Math.floor(splitX / 2);
      const labelBaseY = bodyMidY - 18;
      const digitY = bodyMidY + 9;

      // Label above digits
      rctx.fillStyle = "#111111";
      rctx.font = pixelFont(12);
      rctx.textAlign = "center";
      rctx.fillText("今日限行尾号", midX, labelBaseY);

      // Draw each restricted digit large & crisp
      if (todayDigits.length === 2) {
        const dBoxW = 30;
        const dBoxH = 44;
        drawBakedDigitsCentered(ctx, String(todayDigits[0]), midX - 22, digitY, dBoxW, dBoxH, "#111111");
        rctx.fillStyle = "#C8232C";
        rctx.fillRect(midX - 2, digitY - 2, 4, 4);
        drawBakedDigitsCentered(ctx, String(todayDigits[1]), midX + 22, digitY, dBoxW, dBoxH, "#111111");
      } else {
        drawBakedDigitsCentered(
          ctx,
          todayDigits.join(""),
          midX,
          digitY,
          splitX - 16,
          44,
          "#111111",
        );
      }

      // Vertical divider
      ctx.fillStyle = "#111111";
      ctx.fillRect(splitX, bodyTop + 8, 1, bodyBottom - bodyTop - 16);

      // Right side: bold status (24px) & plate (16px), vertically centered in body
      const rightCx = splitX + Math.floor((m.logicalW - splitX) / 2);
      const rightMaxW = m.logicalW - splitX - 12;
      rctx.fillStyle = "#111111";
      rctx.font = pixelFont(24);
      rctx.textAlign = "center";
      rctx.fillText("正常通行", rightCx, bodyMidY - 1);
      rctx.font = pixelFont(16);
      rctx.fillText(truncateToWidth(rctx, plateDisplay, rightMaxW), rightCx, bodyMidY + 23);
    } else {
      // Portrait: stacked layout vertically centered in [bodyTop, bodyBottom]
      rctx.fillStyle = "#111111";
      rctx.font = pixelFont(12);
      rctx.textAlign = "center";
      rctx.fillText("今日限行尾号", cx, bodyMidY - 46);

      const digitY = bodyMidY - 12;
      if (todayDigits.length === 2) {
        drawBakedDigitsCentered(ctx, String(todayDigits[0]), cx - 24, digitY, 32, 48, "#111111");
        rctx.fillStyle = "#C8232C";
        rctx.fillRect(cx - 2, digitY - 2, 4, 4);
        drawBakedDigitsCentered(ctx, String(todayDigits[1]), cx + 24, digitY, 32, 48, "#111111");
      } else {
        drawBakedDigitsCentered(ctx, todayDigits.join(""), cx, digitY, m.logicalW - 20, 48, "#111111");
      }

      rctx.fillStyle = "#111111";
      rctx.font = pixelFont(12);
      rctx.fillText("我的车牌可通行", cx, bodyMidY + 34);
      rctx.font = pixelFont(12);
      rctx.fillText(truncateToWidth(rctx, plateDisplay, m.logicalW - 14), cx, bodyMidY + 54);
    }

    // Footer text (12px in landscape for readability, 10px in narrow portrait)
    const footerFontPx = m.landscape ? 12 : 10;
    rctx.fillStyle = tomorrowRestricted ? "#FFFFFF" : "#111111";
    rctx.font = pixelFont(footerFontPx);
    rctx.textAlign = "center";
    rctx.fillText(
      truncateToWidth(rctx, tomorrowSummary, m.logicalW - 10),
      cx,
      centeredBaselineY(footerY, m.logicalH, footerFontPx),
    );
  });

  const { bwPlane, redPlane } = quantizeCanvasToBwr(canvas, assetW, assetH);
  return encodeBwr2PlaneRleAsset(assetW, assetH, bwPlane, redPlane);
}

function buildPlateLimitBytecode(m: PlateLimitMetrics): Uint8Array {
  const b = new BytecodeBuilder();
  const skipDrawPatch = emitDailyGuardPrologue(b);

  // Blit Asset[weekday] (0..6) at (0, 0)
  b.i8(DATE_FIELD.WEEKDAY).sys(SYSCALL.SYS_DATE_FIELD);
  b.i8(0).i8(0).i8(INK_COLOR.BLACK).sys(SYSCALL.GFX_BLIT_ASSET);

  // Overlay dynamic MM-DD in white 5x7 digits on top-right of header bar
  b.pushInt(m.dateX).pushInt(m.dateY).i8(DATE_FIELD.MONTH).sys(SYSCALL.SYS_DATE_FIELD).i8(2).i8(1).i8(INK_COLOR.WHITE);
  b.sys(SYSCALL.GFX_DRAW_NUM);
  b.pushInt(m.dateX + 13).pushInt(m.dateY + 3).i8(3).i8(INK_COLOR.WHITE).sys(SYSCALL.GFX_HLINE);
  b.pushInt(m.dateX + 18).pushInt(m.dateY).i8(DATE_FIELD.DAY).sys(SYSCALL.SYS_DATE_FIELD).i8(2).i8(1).i8(INK_COLOR.WHITE);
  b.sys(SYSCALL.GFX_DRAW_NUM);

  emitDailyGuardEpilogue(b, skipDrawPatch);
  return b.build();
}

export function buildPlateLimitApp(opts: PlateLimitAppOptions): PackedInkApp {
  const m = getPlateLimitMetrics(opts.screen, opts.orientation);
  const assets: InkAppAssetInput[] = [];
  for (let wday = 0; wday < 7; wday++) {
    assets.push(buildWeekdayAsset(wday, opts, m));
  }

  const bytecode = buildPlateLimitBytecode(m);
  return packInkAppBundle({
    appVer: 1,
    bytecode,
    assets,
    flags: m.landscape ? INKAPP_FLAG_LANDSCAPE : 0,
  });
}
