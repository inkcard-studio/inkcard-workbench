import { defineCardPlugin } from "~/features/cards/registry";
import { accentColor, strVal } from "~/features/templates/shared";
import {
  drawCondensedDigitsCentered,
  drawCrispQR,
  drawWrappedText,
  finalizeBase,
  fitFontSize,
  formatPhoneDisplay,
  isCondensedDigitText,
  pixelFont,
  sanitizePhoneDigits,
} from "~/infra/canvas/canvas";
import type { CardRenderContext } from "~/types";

/**
 * Style 1: 扫码拨号版 (Classic Red Header + Crisp tel: QR Code)
 * Tailored separately for 2.13" (122x250) and 2.9" (128x296).
 */
function renderParkingQr213(rc: CardRenderContext) {
  const { ctx, width: W, height: H, values: v, extras } = rc;
  const header = strVal(v.header).trim() || "临时停靠 · 请多关照";
  const phoneDisp = formatPhoneDisplay(v.phone);
  const digits = sanitizePhoneDigits(v.phone);
  const note = strVal(v.note).trim();
  const accent = accentColor(v.theme);
  const isLand = W > H;
  const inv = Boolean(extras?.invert);

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, H);

  if (isLand) {
    const barH = 24;
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, W, barH);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = pixelFont(12);
    ctx.textAlign = "center";
    ctx.fillText(header, W / 2, 17);

    const qrArea = 80;
    const textW = W - qrArea;
    const cx = Math.round(textW / 2) + 2;
    const noteTop = note ? H - 26 : H - 6;

    drawPhoneInBand(ctx, phoneDisp, cx, barH + 2, noteTop - 2, textW - 10, 38);

    if (note) {
      ctx.fillStyle = "#000000";
      ctx.fillRect(10, noteTop, textW - 18, 1);
      ctx.fillStyle = accent;
      ctx.textAlign = "center";
      const notePx = fitFontSize(ctx, note, textW - 10, 12, 10);
      ctx.fillText(note, cx, centeredBaselineY(noteTop + 2, H - 2, notePx));
    }

    ctx.fillStyle = "#000000";
    ctx.font = pixelFont(10);
    ctx.textAlign = "center";
    ctx.fillText("扫码拨号", W - Math.round(qrArea / 2), H - 6);

    finalizeBase(ctx, W, H, inv);
    if (digits.length >= 3) {
      drawCrispQR(ctx, `tel:${digits}`, W - Math.round(qrArea / 2), 66, 74, 1);
    }
  } else {
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, W, 46);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = pixelFont(12);
    drawWrappedText(ctx, header, W / 2, 21, W - 14, 16, 2, "center");

    const parts = phoneDisp.split(" ");
    ctx.fillStyle = "#000000";
    ctx.textAlign = "center";
    if (parts.length === 3) {
      ctx.font = pixelFont(24);
      ctx.fillText(parts[0], W / 2, 78);
      ctx.fillText(parts[1], W / 2, 104);
      ctx.fillText(parts[2], W / 2, 130);
    } else {
      fitFontSize(ctx, phoneDisp, W - 14, 24, 10);
      ctx.fillText(phoneDisp, W / 2, 102);
    }

    const bottomText = note || "扫码一键拨号";
    ctx.fillStyle = "#000000";
    fitFontSize(ctx, bottomText, W - 10, 12, 10);
    ctx.fillText(bottomText, W / 2, H - 8);

    finalizeBase(ctx, W, H, inv);
    if (digits.length >= 3) {
      drawCrispQR(ctx, `tel:${digits}`, W / 2, 184, 86, 1);
    }
  }
}

function renderParkingQr290(rc: CardRenderContext) {
  const { ctx, width: W, height: H, values: v, extras } = rc;
  const header = strVal(v.header).trim() || "临时停靠 · 请多关照";
  const phoneDisp = formatPhoneDisplay(v.phone);
  const digits = sanitizePhoneDigits(v.phone);
  const plate = strVal(v.plate).trim();
  const note = strVal(v.note).trim();
  const accent = accentColor(v.theme);
  const isLand = W > H;
  const inv = Boolean(extras?.invert);

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, H);

  if (isLand) {
    const barH = 26;
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, W, barH);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = pixelFont(12);
    ctx.textAlign = plate ? "left" : "center";
    ctx.fillText(header, plate ? 12 : W / 2, 18);
    if (plate) {
      ctx.textAlign = "right";
      ctx.fillText(plate, W - 12, 18);
    }

    const qrArea = 92;
    const textW = W - qrArea;
    const cx = Math.round(textW / 2) + 2;
    const noteTop = note ? H - 26 : H - 6;

    ctx.fillStyle = "#000000";
    ctx.fillRect(textW, barH + 8, 1, H - barH - 16);

    drawPhoneInBand(ctx, phoneDisp, cx, barH + 2, noteTop - 2, textW - 12, 44);

    if (note) {
      ctx.fillStyle = accent;
      ctx.textAlign = "center";
      const notePx = fitFontSize(ctx, note, textW - 14, 12, 10);
      ctx.fillText(note, cx, centeredBaselineY(noteTop + 2, H - 2, notePx));
    }

    ctx.fillStyle = "#000000";
    ctx.font = pixelFont(10);
    ctx.textAlign = "center";
    ctx.fillText("扫码拨号", W - Math.round(qrArea / 2), H - 7);

    finalizeBase(ctx, W, H, inv);
    if (digits.length >= 3) {
      drawCrispQR(ctx, `tel:${digits}`, W - Math.round(qrArea / 2), 70, 78, 1);
    }
  } else {
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, W, 50);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = pixelFont(12);
    drawWrappedText(ctx, header, W / 2, 22, W - 14, 16, 2, "center");

    let yBase = 84;
    if (plate) {
      ctx.fillStyle = accent;
      ctx.font = pixelFont(12);
      ctx.textAlign = "center";
      ctx.fillText(plate, W / 2, 70);
      yBase = 98;
    }

    const parts = phoneDisp.split(" ");
    ctx.fillStyle = "#000000";
    ctx.textAlign = "center";
    if (parts.length === 3) {
      ctx.font = pixelFont(24);
      ctx.fillText(parts[0], W / 2, yBase);
      ctx.fillText(parts[1], W / 2, yBase + 28);
      ctx.fillText(parts[2], W / 2, yBase + 56);
    } else {
      fitFontSize(ctx, phoneDisp, W - 14, 24, 10);
      ctx.fillText(phoneDisp, W / 2, yBase + 24);
    }

    const bottomText = note || "扫码一键拨号";
    ctx.fillStyle = "#000000";
    fitFontSize(ctx, bottomText, W - 12, 12, 10);
    ctx.fillText(bottomText, W / 2, H - 10);

    finalizeBase(ctx, W, H, inv);
    if (digits.length >= 3) {
      drawCrispQR(ctx, `tel:${digits}`, W / 2, H - 72, 92, 1);
    }
  }
}

/**
 * Compute visual baseline Y so a bitmap font of size `px` is truly vertically centered
 * between `topY` and `bottomY` (fusion12/10 cap height is ~0.75 * px above baseline).
 */
function centeredBaselineY(topY: number, bottomY: number, fontPx: number): number {
  const capH = Math.round(fontPx * 0.72);
  return Math.round((topY + bottomY) / 2 + capH / 2);
}

function drawPhoneInBand(
  ctx: CanvasRenderingContext2D,
  phoneDisp: string,
  cx: number,
  topY: number,
  bottomY: number,
  maxW: number,
  maxH: number,
) {
  const centerY = Math.round((topY + bottomY) / 2);
  if (isCondensedDigitText(phoneDisp)) {
    drawCondensedDigitsCentered(ctx, phoneDisp, cx, centerY, maxW, Math.min(maxH, bottomY - topY - 8), "#000000");
    return;
  }
  ctx.fillStyle = "#000000";
  ctx.textAlign = "center";
  const chosenPx = fitFontSize(ctx, phoneDisp, maxW, 36, 12);
  ctx.fillText(phoneDisp, cx, centeredBaselineY(topY, bottomY, chosenPx));
}

/**
 * Style 2: 极简大字版 (Maximum Legibility Giant Phone Number, No QR)
 * Designed for 3m+ readability through a car windshield.
 */
function renderParkingBold(rc: CardRenderContext) {
  const { ctx, width: W, height: H, values: v, extras } = rc;
  const header = strVal(v.header).trim() || "临时停靠 · 请多关照";
  const phoneDisp = formatPhoneDisplay(v.phone);
  const plate = strVal(v.plate).trim();
  const note = strVal(v.note).trim();
  const accent = accentColor(v.theme);
  const isLand = W > H;
  const inv = Boolean(extras?.invert);

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, H);

  if (isLand) {
    const barH = W >= 280 ? 28 : 24;
    const headerPx = W >= 280 ? 16 : 12;
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, W, barH);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = pixelFont(headerPx);
    ctx.textAlign = plate ? "left" : "center";
    ctx.fillText(header, plate ? 10 : W / 2, centeredBaselineY(0, barH, headerPx));
    if (plate) {
      ctx.textAlign = "right";
      ctx.fillText(plate, W - 10, centeredBaselineY(0, barH, headerPx));
    }

    const noteTop = note ? H - 24 : H - 6;
    drawPhoneInBand(ctx, phoneDisp, W / 2, barH + 2, noteTop - 2, W - 14, 56);

    if (note) {
      ctx.fillStyle = accent;
      ctx.fillRect(16, noteTop, W - 32, 1);
      ctx.fillStyle = "#000000";
      ctx.textAlign = "center";
      const notePx = fitFontSize(ctx, note, W - 16, 12, 10);
      ctx.fillText(note, W / 2, centeredBaselineY(noteTop + 2, H - 2, notePx));
    }
  } else {
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, W, 50);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = pixelFont(12);
    drawWrappedText(ctx, header, W / 2, 22, W - 14, 16, 2, "center");

    const parts = phoneDisp.split(" ");
    const footerTop = plate || note ? H - 56 : H - 10;
    const midY = Math.round((50 + footerTop) / 2);
    ctx.fillStyle = "#000000";
    ctx.textAlign = "center";
    if (parts.length === 3 && isCondensedDigitText(phoneDisp)) {
      const bandH = Math.floor((footerTop - 58) / 3);
      drawCondensedDigitsCentered(ctx, parts[0], W / 2, 54 + Math.round(bandH * 0.5), W - 18, bandH - 8, "#000000");
      drawCondensedDigitsCentered(ctx, parts[1], W / 2, 54 + Math.round(bandH * 1.5), W - 18, bandH - 8, "#000000");
      drawCondensedDigitsCentered(ctx, parts[2], W / 2, 54 + Math.round(bandH * 2.5), W - 18, bandH - 8, "#000000");
    } else if (parts.length === 3) {
      const lineStep = 30;
      ctx.font = pixelFont(24);
      ctx.fillText(parts[0], W / 2, midY - lineStep + 9);
      ctx.fillText(parts[1], W / 2, midY + 9);
      ctx.fillText(parts[2], W / 2, midY + lineStep + 9);
    } else {
      drawPhoneInBand(ctx, phoneDisp, W / 2, 54, footerTop - 4, W - 14, 36);
    }

    if (plate || note) {
      ctx.fillStyle = accent;
      ctx.fillRect(14, footerTop, W - 28, 2);
      ctx.fillStyle = "#000000";
      ctx.font = pixelFont(12);
      drawWrappedText(ctx, plate ? `${plate}\n${note}` : note, W / 2, footerTop + 20, W - 16, 16, 2, "center");
    }
  }

  finalizeBase(ctx, W, H, inv);
}

/**
 * Style 3: 警示铭牌风 (Bold Parking Badge [P] + Double Frame + High-Contrast Spec Card)
 */
function renderParkingBadgeCard(rc: CardRenderContext) {
  const { ctx, width: W, height: H, values: v, extras } = rc;
  const header = strVal(v.header).trim() || "临时停靠 · 请多关照";
  const phoneDisp = formatPhoneDisplay(v.phone);
  const plate = strVal(v.plate).trim();
  const note = strVal(v.note).trim() || "来电即挪 · 感谢理解";
  const accent = accentColor(v.theme);
  const isLand = W > H;
  const inv = Boolean(extras?.invert);

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, H);

  // Outer bold frame + inner hairline
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.strokeRect(3, 3, W - 6, H - 6);
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 1;
  ctx.strokeRect(7, 7, W - 14, H - 14);

  if (isLand) {
    const badgeX = 11;
    const badgeW = 34;
    ctx.fillStyle = accent;
    ctx.fillRect(badgeX, 11, badgeW, H - 22);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = pixelFont(36);
    ctx.textAlign = "center";
    ctx.fillText("P", badgeX + Math.round(badgeW / 2), centeredBaselineY(11, H - 11, 36));

    const contentX = badgeX + badgeW + 7;
    const contentW = W - contentX - 11;
    const contentCx = contentX + Math.round(contentW / 2);

    // Top row: crisp 16px header on 2.9", 12px on 2.13"
    const divY = W >= 280 ? 33 : 29;
    const headerMaxPx = W >= 280 && !plate ? 16 : 12;
    ctx.fillStyle = accent;
    if (plate) {
      ctx.font = pixelFont(12);
      ctx.textAlign = "left";
      ctx.fillText(header, contentX + 2, centeredBaselineY(10, divY, 12));
      ctx.fillStyle = "#000000";
      ctx.textAlign = "right";
      ctx.fillText(plate, W - 13, centeredBaselineY(10, divY, 12));
    } else {
      ctx.textAlign = "center";
      const hPx = fitFontSize(ctx, header, contentW - 4, headerMaxPx, 12);
      ctx.fillText(header, contentCx, centeredBaselineY(10, divY, hPx));
    }

    ctx.fillStyle = "#000000";
    ctx.fillRect(contentX, divY, contentW, 2);

    // Bottom note band
    const noteTop = H - 26;
    ctx.fillStyle = "#000000";
    ctx.fillRect(contentX, noteTop, contentW, 1);
    ctx.fillStyle = accent;
    ctx.textAlign = "center";
    const notePx = fitFontSize(ctx, note, contentW - 4, 12, 10);
    ctx.fillText(note, contentCx, centeredBaselineY(noteTop + 1, H - 9, notePx));

    // Giant condensed bold phone number — fills the middle band cleanly!
    drawPhoneInBand(ctx, phoneDisp, contentCx, divY + 2, noteTop - 1, contentW - 6, 52);
  } else {
    ctx.fillStyle = accent;
    ctx.fillRect(11, 11, W - 22, 40);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = pixelFont(24);
    ctx.textAlign = "center";
    ctx.fillText("P · 挪车", W / 2, centeredBaselineY(11, 51, 24));

    ctx.fillStyle = "#000000";
    ctx.font = pixelFont(12);
    drawWrappedText(ctx, header, W / 2, 70, W - 24, 16, 2, "center");

    const topDivY = 94;
    const botDivY = H - 54;
    ctx.fillStyle = accent;
    ctx.fillRect(16, topDivY, W - 32, 2);

    const parts = phoneDisp.split(" ");
    if (parts.length === 3 && isCondensedDigitText(phoneDisp)) {
      const bandH = Math.floor((botDivY - topDivY - 10) / 3);
      drawCondensedDigitsCentered(ctx, parts[0], W / 2, topDivY + 5 + Math.round(bandH * 0.5), W - 28, bandH - 6);
      drawCondensedDigitsCentered(ctx, parts[1], W / 2, topDivY + 5 + Math.round(bandH * 1.5), W - 28, bandH - 6);
      drawCondensedDigitsCentered(ctx, parts[2], W / 2, topDivY + 5 + Math.round(bandH * 2.5), W - 28, bandH - 6);
    } else {
      drawPhoneInBand(ctx, phoneDisp, W / 2, topDivY + 4, botDivY - 4, W - 24, 36);
    }

    ctx.fillStyle = "#000000";
    ctx.fillRect(16, botDivY, W - 32, 1);
    ctx.fillStyle = accent;
    ctx.font = pixelFont(11);
    drawWrappedText(ctx, plate ? `${plate}\n${note}` : note, W / 2, botDivY + 18, W - 24, 15, 2, "center");
  }

  finalizeBase(ctx, W, H, inv);
}

export const parkingPlugin = defineCardPlugin({
  id: "parking",
  category: "life",
  icon: "car",
  title: "挪车电话",
  desc: "大字号手机 · 扫码拨号",
  badge: "热门",
  defaultOrientation: "landscape",
  defaults: {
    header: "临时停靠 · 请多关照",
    phone: "13800138000",
    plate: "",
    note: "来电即挪 · 感谢理解",
    theme: "redTop",
  },
  fields: [
    { key: "header", label: "顶部提示语", type: "text", placeholder: "临时停靠 · 请多关照" },
    { key: "phone", label: "手机号码", type: "text", placeholder: "输入 11 位手机号，自动分段" },
    { key: "note", label: "底部备注", type: "text", placeholder: "来电即挪 · 感谢理解" },
    {
      key: "theme",
      label: "主色调",
      type: "select",
      options: [
        { value: "redTop", label: "墨水红（醒目）" },
        { value: "blackTop", label: "极简黑" },
      ],
    },
  ],
  layouts: [
    {
      id: "213-qr",
      label: "扫码拨号版",
      desc: "经典红顶 + 一键扫码拨号",
      match: ["213"],
      defaultOrientation: "landscape",
      render: renderParkingQr213,
    },
    {
      id: "213-bold",
      label: "极简大字版",
      desc: "无二维码，最大化电话字号",
      match: ["213"],
      defaultOrientation: "landscape",
      render: renderParkingBold,
    },
    {
      id: "213-badge",
      label: "P 字警示牌",
      desc: "粗红双边框 + 醒目 P 徽章",
      match: ["213"],
      defaultOrientation: "landscape",
      render: renderParkingBadgeCard,
    },
    {
      id: "290-qr",
      label: "宽屏扫码版",
      desc: "独立二维码栏 + 顶部车牌",
      match: ["290"],
      defaultOrientation: "landscape",
      extraFields: [{ key: "plate", label: "车牌号（可选）", type: "text", placeholder: "例如：粤B·88888" }],
      render: renderParkingQr290,
    },
    {
      id: "290-bold",
      label: "宽屏大字版",
      desc: "无二维码，远距高可读号码",
      match: ["290"],
      defaultOrientation: "landscape",
      extraFields: [{ key: "plate", label: "车牌号（可选）", type: "text", placeholder: "例如：粤B·88888" }],
      render: renderParkingBold,
    },
    {
      id: "290-badge",
      label: "P 字警示牌",
      desc: "双线边框 + 左侧 P 徽章铭牌",
      match: ["290"],
      defaultOrientation: "landscape",
      extraFields: [{ key: "plate", label: "车牌号（可选）", type: "text", placeholder: "例如：粤B·88888" }],
      render: renderParkingBadgeCard,
    },
  ],
});
