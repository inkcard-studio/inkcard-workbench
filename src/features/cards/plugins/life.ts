import { centeredBaselineY, drawDoubleFrame } from "~/features/cards/helpers";
import { defineCardPlugin } from "~/features/cards/registry";
import { AUTHOR_LINKS, accentColor, strVal, todayStr } from "~/features/templates/shared";
import {
  buildWifiPayload,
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
import type { CardPlugin, CardRenderContext } from "~/types";

/* -------------------------------------------------------------------------- */
/*  1. Wi-Fi 分享                                                              */
/* -------------------------------------------------------------------------- */

function renderWifiSplit(rc: CardRenderContext) {
  const { ctx, width: W, height: H, values: v, extras } = rc;
  const title = strVal(v.title).trim() || "GUEST WI-FI";
  const ssid = strVal(v.ssid).trim() || "MyHome_5G";
  const enc = strVal(v.enc, "WPA");
  const rawPwd = strVal(v.password);
  const pwd = enc === "nopass" ? "无密码 (开放)" : v.hidePwd ? "••••••（扫码连）" : rawPwd || "无密码";
  const payload = buildWifiPayload(ssid, rawPwd, enc);
  const accent = accentColor(v.theme);
  const isLand = W > H;
  const inv = Boolean(extras?.invert);

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, H);

  if (isLand) {
    const isWide = W >= 280;
    // Give QR enough room (106-112px) so Version 3/4 Wi-Fi QR hits 3px/module cleanly
    const qrCol = isWide ? 116 : 106;
    const leftW = W - qrCol;
    const barH = 24;

    // Clean full-left accent bar (no awkward vertical black line cutting into it)
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, leftW - 4, barH);
    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "left";
    const tPx = fitFontSize(ctx, title, leftW - 20, 12, 10);
    ctx.fillText(title, 10, centeredBaselineY(0, barH, tPx));

    const contentTop = barH + 6;
    const midDivY = Math.round(contentTop + (H - contentTop - 6) / 2);

    // SSID block — unified pixel16 typeface (falls back to 12/10 if long)
    ctx.fillStyle = accent;
    ctx.font = pixelFont(10);
    ctx.textAlign = "left";
    ctx.fillText("WI-FI 名称", 10, contentTop + 10);
    ctx.fillStyle = "#000000";
    const ssidPx = fitFontSize(ctx, ssid, leftW - 18, 16, 12);
    ctx.fillText(ssid, 10, centeredBaselineY(contentTop + 14, midDivY - 2, ssidPx));

    // Subtle horizontal separator between SSID and Password
    ctx.fillStyle = accent;
    ctx.fillRect(10, midDivY, leftW - 22, 1);

    // Password block — same typeface family as SSID for clean visual harmony
    ctx.fillStyle = accent;
    ctx.font = pixelFont(10);
    ctx.fillText("密码", 10, midDivY + 13);
    ctx.fillStyle = "#000000";
    const pwdPx = fitFontSize(ctx, pwd, leftW - 18, 16, 12);
    ctx.fillText(pwd, 10, centeredBaselineY(midDivY + 16, H - 6, pwdPx));

    // Right QR column — clean white quiet zone, no vertical line clutter
    const qrCx = leftW + Math.round(qrCol / 2) - 1;
    ctx.fillStyle = "#000000";
    ctx.font = pixelFont(10);
    ctx.textAlign = "center";
    ctx.fillText("扫码直连", qrCx, H - 5);

    finalizeBase(ctx, W, H, inv);
    drawCrispQR(ctx, payload, qrCx, Math.round((H - 14) / 2) + 1, isWide ? 108 : 102, 1);
  } else {
    const isTall = H >= 280;
    const barH = isTall ? 40 : 34;
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, W, barH);
    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "center";
    const tPx = fitFontSize(ctx, title, W - 14, isTall ? 16 : 12, 12);
    ctx.fillText(title, W / 2, centeredBaselineY(0, barH, tPx));

    const infoTop = H - (isTall ? 92 : 76);
    const qrCy = Math.round((barH + infoTop - 14) / 2);
    const qrSize = isTall ? 110 : 98;

    ctx.fillStyle = "#000000";
    ctx.font = pixelFont(10);
    ctx.textAlign = "center";
    ctx.fillText("扫码连接无线网", W / 2, infoTop - 5);

    ctx.fillStyle = accent;
    ctx.fillRect(10, infoTop, W - 20, 2);

    const halfInfo = Math.round((H - infoTop) / 2);
    ctx.fillStyle = "#000000";
    ctx.textAlign = "left";
    ctx.font = pixelFont(10);
    ctx.fillText("SSID", 10, infoTop + 14);
    const ssidPx = fitFontSize(ctx, ssid, W - 20, 16, 10);
    ctx.fillText(ssid, 10, infoTop + Math.min(halfInfo - 2, 34));

    const pwdStart = infoTop + halfInfo + 2;
    ctx.font = pixelFont(10);
    ctx.fillText("PASS", 10, pwdStart + 12);
    const pwdPx = fitFontSize(ctx, pwd, W - 20, 12, 10);
    ctx.fillText(pwd, 10, centeredBaselineY(pwdStart + 14, H - 4, pwdPx));
    void ssidPx;

    finalizeBase(ctx, W, H, inv);
    drawCrispQR(ctx, payload, W / 2, qrCy, qrSize, 1);
  }
}

function renderWifiFramed(rc: CardRenderContext) {
  const { ctx, width: W, height: H, values: v, extras } = rc;
  const title = strVal(v.title).trim() || "GUEST WI-FI";
  const ssid = strVal(v.ssid).trim() || "MyHome_5G";
  const enc = strVal(v.enc, "WPA");
  const rawPwd = strVal(v.password);
  const pwd = enc === "nopass" ? "开放网络" : v.hidePwd ? "扫码自动连接" : rawPwd || "无密码";
  const payload = buildWifiPayload(ssid, rawPwd, enc);
  const accent = accentColor(v.theme);
  const isLand = W > H;
  const inv = Boolean(extras?.invert);

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, H);
  drawDoubleFrame(ctx, W, H, accent);

  if (isLand) {
    // Give QR enough budget (100-106px) so a 29-module Wi-Fi QR cleanly hits 3px/module (87x87px)
    const qrSize = H - 22;
    const qrCx = 12 + Math.round(qrSize / 2);
    const rx = 12 + qrSize + 8;
    const rw = W - rx - 12;

    ctx.fillStyle = accent;
    ctx.textAlign = "left";
    const tPx = fitFontSize(ctx, title, rw, W >= 280 ? 16 : 12, 12);
    ctx.fillText(title, rx, centeredBaselineY(10, 32, tPx));

    ctx.fillStyle = "#000000";
    ctx.fillRect(rx, 34, rw, 2);

    const ssidPx = fitFontSize(ctx, ssid, rw, 16, 12);
    ctx.fillText(ssid, rx, centeredBaselineY(38, H - 36, ssidPx));

    ctx.fillStyle = accent;
    const pwdPx = fitFontSize(ctx, `PWD: ${pwd}`, rw, 12, 10);
    ctx.fillText(`PWD: ${pwd}`, rx, centeredBaselineY(H - 34, H - 10, pwdPx));

    finalizeBase(ctx, W, H, inv);
    drawCrispQR(ctx, payload, qrCx, Math.round(H / 2), qrSize, 1);
  } else {
    const isTall = H >= 280;
    ctx.fillStyle = accent;
    ctx.textAlign = "center";
    const tPx = fitFontSize(ctx, title, W - 24, isTall ? 16 : 12, 12);
    ctx.fillText(title, W / 2, centeredBaselineY(12, 36, tPx));

    ctx.fillStyle = "#000000";
    ctx.fillRect(14, 38, W - 28, 2);

    const botTop = H - (isTall ? 64 : 54);
    const qrCy = Math.round((42 + botTop) / 2);

    ctx.fillStyle = "#000000";
    ctx.fillRect(14, botTop, W - 28, 1);
    const ssidPx = fitFontSize(ctx, ssid, W - 24, 16, 10);
    ctx.fillText(ssid, W / 2, centeredBaselineY(botTop + 4, botTop + 28, ssidPx));
    ctx.fillStyle = accent;
    const pwdPx = fitFontSize(ctx, pwd, W - 24, 12, 10);
    ctx.fillText(pwd, W / 2, centeredBaselineY(botTop + 28, H - 10, pwdPx));

    finalizeBase(ctx, W, H, inv);
    drawCrispQR(ctx, payload, W / 2, qrCy, isTall ? 98 : 88, 1);
  }
}

export const wifiPlugin: CardPlugin = defineCardPlugin({
  id: "wifi",
  category: "life",
  icon: "wifi",
  title: "Wi-Fi 分享",
  desc: "访客扫码一键连网",
  badge: "实用",
  defaultOrientation: "landscape",
  defaults: {
    title: "GUEST WI-FI",
    ssid: "MyHome_5G",
    password: "password123",
    enc: "WPA",
    hidePwd: false,
    theme: "redTop",
  },
  fields: [
    { key: "title", label: "卡片标题", type: "text", placeholder: "GUEST WI-FI" },
    { key: "ssid", label: "Wi-Fi 名称 (SSID)", type: "text", placeholder: "无线网络名称" },
    { key: "password", label: "Wi-Fi 密码", type: "text", placeholder: "留空或选无密码" },
    {
      key: "enc",
      label: "加密方式",
      type: "select",
      options: [
        { value: "WPA", label: "WPA / WPA2 / WPA3" },
        { value: "WEP", label: "WEP" },
        { value: "nopass", label: "无密码 (开放网络)" },
      ],
    },
    {
      key: "theme",
      label: "主色调",
      type: "select",
      options: [
        { value: "redTop", label: "墨水红" },
        { value: "blackTop", label: "极简黑" },
      ],
    },
    { key: "hidePwd", label: "隐藏明文密码（仅扫码直连）", type: "checkbox" },
  ],
  layouts: [
    { id: "split", label: "经典分栏", desc: "色块顶栏 + 独立二维码栏", match: () => true, render: renderWifiSplit },
    { id: "framed", label: "双框卡片", desc: "粗红双线边框 + 极简排版", match: () => true, render: renderWifiFramed },
  ],
});

/* -------------------------------------------------------------------------- */
/*  2. 门口提示牌                                                              */
/* -------------------------------------------------------------------------- */

function renderDoorCard(rc: CardRenderContext, framed: boolean) {
  const { ctx, width: W, height: H, values: v, extras } = rc;
  const badge = strVal(v.badge).trim() || "DOOR NOTICE";
  const title = strVal(v.title).trim() || "外卖请挂门把手";
  const sub = strVal(v.sub).trim();
  const phone = strVal(v.phone).trim();
  const accent = accentColor(v.theme);
  const isLand = W > H;
  const inv = Boolean(extras?.invert);

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, H);
  if (framed) {
    drawDoubleFrame(ctx, W, H, accent);
  }

  const pad = framed ? 14 : 10;

  if (isLand) {
    const isWide = W >= 280;
    const barH = framed ? 30 : isWide ? 28 : 24;
    if (framed) {
      ctx.fillStyle = accent;
      ctx.textAlign = "center";
      const bPx = fitFontSize(ctx, badge, W - pad * 2, isWide ? 16 : 12, 10);
      ctx.fillText(badge, W / 2, centeredBaselineY(10, barH, bPx));
      ctx.fillStyle = "#000000";
      ctx.fillRect(pad, barH + 1, W - pad * 2, 1);
    } else {
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, W, barH);
      ctx.fillStyle = "#FFFFFF";
      ctx.textAlign = "center";
      const bPx = fitFontSize(ctx, badge, W - 20, isWide ? 16 : 12, 12);
      ctx.fillText(badge, W / 2, centeredBaselineY(0, barH, bPx));
    }

    const divY = phone ? H - 44 : H - 40;
    ctx.fillStyle = "#000000";
    ctx.textAlign = "center";
    const titlePx = fitFontSize(ctx, title, W - pad * 2 - 4, isWide ? 32 : 24, 16);
    ctx.fillText(title, W / 2, centeredBaselineY(barH + 4, divY, titlePx));

    ctx.fillStyle = accent;
    ctx.fillRect(pad + 10, divY, W - (pad + 10) * 2, 2);

    ctx.fillStyle = "#000000";
    ctx.font = pixelFont(12);
    if (phone) {
      if (sub) {
        drawWrappedText(ctx, sub, W / 2, divY + 16, W - pad * 2, 14, 1, "center");
      }
      ctx.fillStyle = accent;
      ctx.font = pixelFont(12);
      ctx.textAlign = "center";
      ctx.fillText(`TEL: ${formatPhoneDisplay(phone)}`, W / 2, H - (framed ? 13 : 8));
    } else if (sub) {
      drawWrappedText(ctx, sub, W / 2, divY + 18, W - pad * 2, 16, 2, "center");
    }
  } else {
    const isTall = H >= 280;
    const barH = framed ? 42 : isTall ? 46 : 40;
    if (framed) {
      ctx.fillStyle = accent;
      ctx.textAlign = "center";
      const bPx = fitFontSize(ctx, badge, W - pad * 2, 16, 12);
      ctx.fillText(badge, W / 2, centeredBaselineY(12, barH, bPx));
      ctx.fillStyle = "#000000";
      ctx.fillRect(pad, barH + 2, W - pad * 2, 1);
    } else {
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, W, barH);
      ctx.fillStyle = "#FFFFFF";
      ctx.textAlign = "center";
      const bPx = fitFontSize(ctx, badge, W - 14, 16, 12);
      ctx.fillText(badge, W / 2, centeredBaselineY(0, barH, bPx));
    }

    const phoneH = phone ? 28 : 0;
    const titleZoneBot = Math.round(barH + (H - barH - phoneH) * 0.45);
    ctx.fillStyle = "#000000";
    ctx.font = pixelFont(isTall ? 24 : 20);
    const lineH = isTall ? 28 : 24;
    const titleStartY = Math.round((barH + titleZoneBot) / 2 - 6);
    const used = drawWrappedText(ctx, title, W / 2, titleStartY, W - pad * 2, lineH, 2, "center");
    const lineY = Math.min(titleZoneBot + 10, titleStartY + used * lineH - 6);

    ctx.fillStyle = accent;
    ctx.fillRect(pad + 4, lineY, W - (pad + 4) * 2, 2);

    ctx.fillStyle = "#000000";
    ctx.font = pixelFont(12);
    drawWrappedText(ctx, sub, W / 2, lineY + 22, W - pad * 2, 18, isTall ? 5 : 4, "center");

    if (phone) {
      const boxY = H - (framed ? 36 : 30);
      ctx.fillStyle = accent;
      ctx.fillRect(pad, boxY, W - pad * 2, 22);
      ctx.fillStyle = "#FFFFFF";
      ctx.textAlign = "center";
      const pPx = fitFontSize(ctx, formatPhoneDisplay(phone), W - pad * 2 - 8, 12, 10);
      ctx.fillText(formatPhoneDisplay(phone), W / 2, centeredBaselineY(boxY, boxY + 22, pPx));
    }
  }

  finalizeBase(ctx, W, H, inv);
}

export const doorPlugin: CardPlugin = defineCardPlugin({
  id: "door",
  category: "life",
  icon: "door",
  title: "门口提示牌",
  desc: "外卖挂门把 · 勿敲门",
  defaultOrientation: "landscape",
  defaults: {
    badge: "外卖提示",
    title: "请挂门把手",
    sub: "辛苦小哥，放好发消息即可，祝一路顺风！",
    phone: "",
    theme: "redTop",
  },
  presets: [
    {
      label: "外卖挂门把",
      values: { badge: "外卖提示", title: "请挂门把手", sub: "无需敲门 · 放好发消息即可 · 辛苦了！", theme: "redTop" },
    },
    {
      label: "宝宝睡觉",
      values: { badge: "请勿敲门", title: "宝宝正在睡觉", sub: "快递/外卖请放门口，请勿按门铃！", theme: "redTop" },
    },
    {
      label: "快递放门口",
      values: { badge: "快递提示", title: "快递请放门口", sub: "家中有人不便开门，放鞋柜上即可", theme: "blackTop" },
    },
    {
      label: "外出休假",
      values: { badge: "AWAY", title: "家中暂无人", sub: "快递请放驿站或代收点，谢谢！", theme: "blackTop" },
    },
  ],
  fields: [
    { key: "badge", label: "顶部小标题", type: "text", placeholder: "外卖提示 / 请勿敲门" },
    { key: "title", label: "醒目主提示", type: "text", placeholder: "外卖请挂门把手" },
    { key: "sub", label: "详细说明", type: "textarea", placeholder: "补充说明..." },
    { key: "phone", label: "联系电话（可选，留空不显示）", type: "text", placeholder: "例如 13800138000" },
    {
      key: "theme",
      label: "主色调",
      type: "select",
      options: [
        { value: "redTop", label: "警示红" },
        { value: "blackTop", label: "极简黑" },
      ],
    },
  ],
  layouts: [
    {
      id: "banner",
      label: "色块横幅",
      desc: "醒目色块顶栏 + 居中大字",
      match: () => true,
      render: (rc) => renderDoorCard(rc, false),
    },
    {
      id: "framed",
      label: "双框门牌",
      desc: "粗红双线边框 + 门牌质感",
      match: () => true,
      render: (rc) => renderDoorCard(rc, true),
    },
  ],
});

/* -------------------------------------------------------------------------- */
/*  3. 收纳标签                                                                */
/* -------------------------------------------------------------------------- */

function renderLabelList(rc: CardRenderContext) {
  const { ctx, width: W, height: H, values: v, extras } = rc;
  const code = strVal(v.code).trim() || "TAG";
  const title = strVal(v.title).trim() || "收纳箱";
  const items = strVal(v.items)
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  const date = strVal(v.date).trim();
  const accent = accentColor(v.theme);
  const isLand = W > H;
  const inv = Boolean(extras?.invert);

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 2;
  ctx.strokeRect(2, 2, W - 4, H - 4);

  if (isLand) {
    const barH = W >= 280 ? 32 : 28;
    ctx.fillStyle = accent;
    ctx.fillRect(2, 2, W - 4, barH);
    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "left";
    const tPx = fitFontSize(ctx, title, W - 88, 16, 12);
    ctx.fillText(title, 10, centeredBaselineY(2, 2 + barH, tPx));

    ctx.font = pixelFont(10);
    ctx.textAlign = "right";
    ctx.fillText(code, W - 10, centeredBaselineY(2, 2 + barH, 10));

    const maxRows = 4;
    const startY = barH + 18;
    const stepY = Math.floor((H - startY - 6) / maxRows);
    ctx.fillStyle = "#000000";
    ctx.textAlign = "left";
    items.slice(0, maxRows).forEach((line, idx) => {
      fitFontSize(ctx, line, W - 22, 12, 10);
      ctx.fillText(line, 10, startY + idx * Math.max(16, stepY));
    });

    if (date) {
      ctx.fillStyle = accent;
      ctx.font = pixelFont(10);
      ctx.textAlign = "right";
      ctx.fillText(date, W - 8, H - 7);
    }
  } else {
    const isTall = H >= 280;
    const barH = 52;
    ctx.fillStyle = accent;
    ctx.fillRect(2, 2, W - 4, barH);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = pixelFont(10);
    ctx.textAlign = "left";
    ctx.fillText(code, 10, 18);
    const tPx = fitFontSize(ctx, title, W - 18, 16, 12);
    ctx.fillText(title, 10, centeredBaselineY(22, 2 + barH, tPx));

    const maxRows = isTall ? 9 : 7;
    const listBot = date ? H - 28 : H - 8;
    const rowStep = Math.max(18, Math.floor((listBot - (barH + 14)) / maxRows));
    ctx.fillStyle = "#000000";
    ctx.textAlign = "left";
    items.slice(0, maxRows).forEach((line, idx) => {
      fitFontSize(ctx, line, W - 18, 12, 10);
      ctx.fillText(line, 9, barH + 20 + idx * rowStep);
    });

    if (date) {
      ctx.fillStyle = "#000000";
      ctx.fillRect(10, H - 24, W - 20, 1);
      ctx.fillStyle = accent;
      ctx.font = pixelFont(10);
      ctx.textAlign = "center";
      ctx.fillText(date, W / 2, centeredBaselineY(H - 23, H - 3, 10));
    }
  }
  finalizeBase(ctx, W, H, inv);
}

function renderLabelBigTitle(rc: CardRenderContext) {
  const { ctx, width: W, height: H, values: v, extras } = rc;
  const code = strVal(v.code).trim() || "BOX-01";
  const title = strVal(v.title).trim() || "收纳箱";
  const firstItem =
    strVal(v.items)
      .split("\n")
      .map((s) => s.replace(/^[·•-]\s*/, "").trim())
      .filter(Boolean)
      .slice(0, 2)
      .join(" / ") || "";
  const date = strVal(v.date).trim();
  const accent = accentColor(v.theme);
  const inv = Boolean(extras?.invert);

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 2;
  ctx.strokeRect(2, 2, W - 4, H - 4);

  const barH = 26;
  ctx.fillStyle = accent;
  ctx.fillRect(2, 2, W - 4, barH);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = pixelFont(12);
  ctx.textAlign = "left";
  ctx.fillText(code, 10, centeredBaselineY(2, 2 + barH, 12));
  if (date) {
    ctx.font = pixelFont(10);
    ctx.textAlign = "right";
    ctx.fillText(date, W - 10, centeredBaselineY(2, 2 + barH, 10));
  }

  const botY = firstItem ? H - 28 : H - 6;
  ctx.fillStyle = "#000000";
  ctx.textAlign = "center";
  const tPx = fitFontSize(ctx, title, W - 18, W > H ? 32 : 24, 16);
  ctx.fillText(title, W / 2, centeredBaselineY(barH + 4, botY, tPx));

  if (firstItem) {
    ctx.fillStyle = accent;
    ctx.fillRect(14, botY, W - 28, 1);
    ctx.fillStyle = "#000000";
    const sPx = fitFontSize(ctx, firstItem, W - 20, 12, 10);
    ctx.fillText(firstItem, W / 2, centeredBaselineY(botY + 2, H - 4, sPx));
  }

  finalizeBase(ctx, W, H, inv);
}

export const labelPlugin: CardPlugin = defineCardPlugin({
  id: "label",
  category: "life",
  icon: "box",
  title: "收纳标签",
  desc: "箱盒药箱分类清单",
  defaultOrientation: "landscape",
  defaults: {
    code: "BOX-01",
    title: "数码线材与充电器",
    items: "· Type-C 快充线 ×4\n· 氮化镓充电头\n· 读卡器 / 转接头\n· 备用电池",
    date: todayStr(),
    theme: "blackTop",
  },
  presets: [
    {
      label: "线材盒",
      values: {
        code: "CABLE-01",
        title: "数码线材与充电器",
        items: "· Type-C 快充线 ×4\n· 氮化镓充电头\n· 读卡器 / 转接头\n· 备用电池",
        theme: "blackTop",
      },
    },
    {
      label: "家庭药箱",
      values: {
        code: "MED-A",
        title: "常备感冒退烧药",
        items: "· 布洛芬缓释胶囊\n· 体温计 / 酒精棉\n· 创可贴 / 碘伏\n· 有效期内请定期检查",
        theme: "redTop",
      },
    },
    {
      label: "电子元件",
      values: {
        code: "DEV-03",
        title: "TLSR8250 开发配件",
        items: "· 2.13寸三色墨水屏\n· CH340 USB-TTL\n· 杜邦线 / 排针\n· 焊锡丝 / 助焊剂",
        theme: "blackTop",
      },
    },
  ],
  fields: [
    { key: "code", label: "编号 / 位置码", type: "text", placeholder: "BOX-01" },
    { key: "title", label: "分类大标题", type: "text", placeholder: "数码线材与充电器" },
    { key: "items", label: "物品清单（每行一项）", type: "textarea" },
    { key: "date", label: "整理 / 有效期日期", type: "date" },
    {
      key: "theme",
      label: "主色调",
      type: "select",
      options: [
        { value: "blackTop", label: "极简黑标" },
        { value: "redTop", label: "警示红标" },
      ],
    },
  ],
  layouts: [
    { id: "list", label: "明细清单版", desc: "编号顶栏 + 多行物品明细", match: () => true, render: renderLabelList },
    {
      id: "big-title",
      label: "大字分类牌",
      desc: "远距醒目大标题 + 精简摘要",
      match: () => true,
      render: renderLabelBigTitle,
    },
  ],
});

/* -------------------------------------------------------------------------- */
/*  4. 个人名片                                                                */
/* -------------------------------------------------------------------------- */

function renderNameCard(rc: CardRenderContext, framed: boolean) {
  const { ctx, width: W, height: H, values: v, extras } = rc;
  const name = strVal(v.name).trim() || "InkCard";
  const bio = strVal(v.bio).trim();
  const qrText = strVal(v.qrText).trim() || AUTHOR_LINKS.github;
  const footer = strVal(v.footer).trim() || "扫码联系我";
  const accent = accentColor(v.theme);
  const isLand = W > H;
  const inv = Boolean(extras?.invert);

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, H);
  if (framed) {
    drawDoubleFrame(ctx, W, H, accent);
  }

  if (!isLand) {
    const isTall = H >= 280;
    const headerH = framed ? 58 : 56;
    if (framed) {
      ctx.fillStyle = accent;
      ctx.textAlign = "center";
      const nPx = fitFontSize(ctx, name, W - 24, 20, 12);
      ctx.fillText(name, W / 2, 32);
      if (bio) {
        ctx.fillStyle = "#000000";
        const bPx = fitFontSize(ctx, bio, W - 24, 12, 10);
        ctx.fillText(bio, W / 2, 50);
        void bPx;
      }
      ctx.fillStyle = "#000000";
      ctx.fillRect(14, headerH, W - 28, 1);
      void nPx;
    } else {
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, W, headerH);
      ctx.fillStyle = "#FFFFFF";
      ctx.textAlign = "center";
      fitFontSize(ctx, name, W - 16, 20, 12);
      ctx.fillText(name, W / 2, bio ? 27 : centeredBaselineY(0, headerH, 20));
      if (bio) {
        fitFontSize(ctx, bio, W - 14, 12, 10);
        ctx.fillText(bio, W / 2, 47);
      }
    }

    const footerLineY = H - (framed ? 36 : 32);
    ctx.fillStyle = "#000000";
    ctx.fillRect(16, footerLineY, W - 32, 2);
    ctx.fillStyle = accent;
    ctx.textAlign = "center";
    const fPx = fitFontSize(ctx, footer, W - 20, 12, 10);
    ctx.fillText(footer, W / 2, centeredBaselineY(footerLineY + 2, H - (framed ? 8 : 2), fPx));

    const qrCy = Math.round((headerH + footerLineY) / 2);
    const qrSize = isTall ? (framed ? 104 : 114) : framed ? 96 : 104;

    finalizeBase(ctx, W, H, inv);
    drawCrispQR(ctx, qrText, W / 2, qrCy, qrSize, 1);
  } else {
    const isWide = W >= 280;
    const pad = framed ? 12 : 8;
    const qrArea = isWide ? 104 : 96;
    const rx = pad + qrArea + 8;
    const rw = W - rx - pad;

    if (framed) {
      ctx.fillStyle = accent;
      ctx.textAlign = "left";
      const nPx = fitFontSize(ctx, name, rw, isWide ? 24 : 20, 12);
      ctx.fillText(name, rx, centeredBaselineY(12, 38, nPx));
      ctx.fillStyle = "#000000";
      ctx.fillRect(rx, 40, rw, 2);
    } else {
      ctx.fillStyle = accent;
      ctx.fillRect(rx, 10, rw, 28);
      ctx.fillStyle = "#FFFFFF";
      ctx.textAlign = "left";
      const nPx = fitFontSize(ctx, name, rw - 12, 20, 12);
      ctx.fillText(name, rx + 6, centeredBaselineY(10, 38, nPx));
    }

    ctx.fillStyle = "#000000";
    ctx.font = pixelFont(12);
    drawWrappedText(ctx, bio, rx + 2, 58, rw - 4, 18, 2, "left");

    const footLineY = H - (framed ? 32 : 28);
    ctx.fillStyle = accent;
    ctx.fillRect(rx, footLineY, rw, 2);
    ctx.fillStyle = "#000000";
    ctx.textAlign = "left";
    const fPx = fitFontSize(ctx, footer, rw - 4, 12, 10);
    ctx.fillText(footer, rx + 2, centeredBaselineY(footLineY + 2, H - (framed ? 8 : 2), fPx));

    finalizeBase(ctx, W, H, inv);
    drawCrispQR(ctx, qrText, pad + Math.round(qrArea / 2), Math.round(H / 2), qrArea - (framed ? 8 : 2), 1);
  }
}

export const cardPlugin: CardPlugin = defineCardPlugin({
  id: "card",
  category: "life",
  icon: "idCard",
  title: "个人名片",
  desc: "主页与社交二维码",
  defaultOrientation: "portrait",
  capabilities: { qrDecodeField: "qrText" },
  defaults: {
    name: "hungtcs",
    bio: "硬件折腾 · 开源玩家",
    qrText: AUTHOR_LINKS.github,
    footer: "扫码访问主页",
    theme: "redTop",
  },
  fields: [
    { key: "name", label: "姓名 / 昵称", type: "text", placeholder: "你的名字或 ID" },
    { key: "bio", label: "头衔 / 一句话简介", type: "text", placeholder: "例如：工程师 · 创客" },
    { key: "qrText", label: "二维码内容（网址 / 微信链接 / 文本）", type: "text", placeholder: "https://..." },
    { key: "footer", label: "底部引导语", type: "text", placeholder: "扫码联系我" },
    {
      key: "theme",
      label: "主色调",
      type: "select",
      options: [
        { value: "redTop", label: "墨水红" },
        { value: "blackTop", label: "商务黑" },
      ],
    },
  ],
  layouts: [
    {
      id: "classic",
      label: "经典色块",
      desc: "实心顶栏 + 居中高清二维码",
      match: () => true,
      render: (rc) => renderNameCard(rc, false),
    },
    {
      id: "framed",
      label: "极客双框",
      desc: "白底双线框 + 轻量名片风格",
      match: () => true,
      render: (rc) => renderNameCard(rc, true),
    },
  ],
});

/* -------------------------------------------------------------------------- */
/*  5. 防丢 / 宠物牌                                                           */
/* -------------------------------------------------------------------------- */

function renderLostCard(rc: CardRenderContext, withQr: boolean) {
  const { ctx, width: W, height: H, values: v, extras } = rc;
  const header = strVal(v.header).trim() || "如果我走丢了 · 请联系";
  const item = strVal(v.item).trim() || "随身物品";
  const phoneDisp = formatPhoneDisplay(v.phone);
  const digits = sanitizePhoneDigits(v.phone);
  const note = strVal(v.note).trim();
  const accent = accentColor(v.theme);
  const isLand = W > H;
  const hasQr = withQr && digits.length >= 3;
  const inv = Boolean(extras?.invert);

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, H);

  if (isLand) {
    const isWide = W >= 280;
    const barH = isWide ? 26 : 24;
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, W, barH);
    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "center";
    const hPx = fitFontSize(ctx, header, W - 16, isWide ? 16 : 12, 12);
    ctx.fillText(header, W / 2, centeredBaselineY(0, barH, hPx));

    const qrArea = hasQr ? (isWide ? 88 : 80) : 0;
    const textW = W - qrArea;
    const cx = Math.round(textW / 2);

    if (hasQr) {
      ctx.fillStyle = "#000000";
      ctx.fillRect(textW, barH + 6, 1, H - barH - 12);
    }

    // Item name
    ctx.fillStyle = "#000000";
    ctx.textAlign = "center";
    fitFontSize(ctx, item, textW - 14, isWide ? 16 : 12, 12);
    ctx.fillText(item, cx, barH + 18);

    const noteTop = note ? H - 22 : H - 4;
    // Bold condensed phone number
    if (isCondensedDigitText(phoneDisp)) {
      drawCondensedDigitsCentered(
        ctx,
        phoneDisp,
        cx,
        Math.round((barH + 22 + noteTop) / 2),
        textW - 14,
        Math.min(44, noteTop - barH - 26),
        accent,
      );
    } else {
      ctx.fillStyle = accent;
      const pPx = fitFontSize(ctx, phoneDisp, textW - 12, 24, 12);
      ctx.fillText(phoneDisp, cx, centeredBaselineY(barH + 22, noteTop, pPx));
    }

    if (note) {
      ctx.fillStyle = "#000000";
      ctx.textAlign = "center";
      const nPx = fitFontSize(ctx, note, textW - 14, 12, 10);
      ctx.fillText(note, cx, centeredBaselineY(noteTop, H - 2, nPx));
    }

    finalizeBase(ctx, W, H, inv);
    if (hasQr) {
      drawCrispQR(ctx, `tel:${digits}`, textW + Math.round(qrArea / 2), Math.round((barH + H) / 2), qrArea - 10, 1);
    }
  } else {
    const isTall = H >= 280;
    const barH = 44;
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, W, barH);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = pixelFont(12);
    drawWrappedText(ctx, header, W / 2, 20, W - 14, 16, 2, "center");

    ctx.fillStyle = "#000000";
    ctx.textAlign = "center";
    fitFontSize(ctx, item, W - 14, 16, 12);
    ctx.fillText(item, W / 2, barH + 22);

    if (isCondensedDigitText(phoneDisp)) {
      drawCondensedDigitsCentered(ctx, phoneDisp, W / 2, barH + 46, W - 12, 26, accent);
    } else {
      ctx.fillStyle = accent;
      fitFontSize(ctx, phoneDisp, W - 12, 20, 10);
      ctx.fillText(phoneDisp, W / 2, barH + 52);
    }

    const divY = barH + 64;
    ctx.fillStyle = "#000000";
    ctx.fillRect(14, divY, W - 28, 2);

    if (hasQr) {
      const botY = H - 22;
      ctx.font = pixelFont(12);
      ctx.fillText(note || "扫码拨号", W / 2, H - 8);
      finalizeBase(ctx, W, H, inv);
      drawCrispQR(ctx, `tel:${digits}`, W / 2, Math.round((divY + botY) / 2), isTall ? 104 : 88, 1);
    } else {
      ctx.font = pixelFont(12);
      drawWrappedText(ctx, note || "拾获归还 · 必有重谢", W / 2, divY + 26, W - 18, 18, 4, "center");
      finalizeBase(ctx, W, H, inv);
    }
  }
}

export const lostPlugin: CardPlugin = defineCardPlugin({
  id: "lost",
  category: "life",
  icon: "tag",
  title: "防丢 / 宠物牌",
  desc: "背包与宠物联系卡",
  defaultOrientation: "landscape",
  defaults: {
    header: "如果我走丢了 · 请联系",
    item: "我的背包 / 小橘猫",
    phone: "13800138000",
    note: "拾获归还 · 必有重谢",
    theme: "redTop",
  },
  presets: [
    {
      label: "背包防丢",
      values: { header: "物品防丢卡 · 拾获请联系", item: "我的随身背包", note: "内有重要物品 · 必有重谢" },
    },
    {
      label: "宠物铭牌",
      values: { header: "我走丢了 · 帮我回家", item: "小橘 · 很乖不咬人", note: "请联系主人 · 感激不尽" },
    },
    { label: "行李牌", values: { header: "LUGGAGE TAG", item: "托运行李 · 勿错拿", note: "如误拿请致电联系" } },
  ],
  fields: [
    { key: "header", label: "顶部警示语", type: "text", placeholder: "如果我走丢了 · 请联系" },
    { key: "item", label: "物品 / 宠物名称", type: "text", placeholder: "例如：小橘 / 随身背包" },
    { key: "phone", label: "联系电话", type: "text", placeholder: "13800138000" },
    { key: "note", label: "酬谢 / 备注", type: "text", placeholder: "拾获归还 · 必有重谢" },
    {
      key: "theme",
      label: "主色调",
      type: "select",
      options: [
        { value: "redTop", label: "醒目红" },
        { value: "blackTop", label: "极简黑" },
      ],
    },
  ],
  layouts: [
    {
      id: "qr",
      label: "扫码联系版",
      desc: "粗体号码 + 一键扫码拨号",
      match: () => true,
      render: (rc) => renderLostCard(rc, true),
    },
    {
      id: "bold",
      label: "大字铭牌版",
      desc: "无二维码，最大化展示号码",
      match: () => true,
      render: (rc) => renderLostCard(rc, false),
    },
  ],
});

export const LIFE_PLUGINS: CardPlugin[] = [wifiPlugin, doorPlugin, labelPlugin, cardPlugin, lostPlugin];
