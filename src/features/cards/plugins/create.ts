import { centeredBaselineY, drawDoubleFrame } from "~/features/cards/helpers";
import { pixelArtPlugin } from "~/features/cards/plugins/pixel-art";
import { defineCardPlugin } from "~/features/cards/registry";
import { AUTHOR_LINKS, accentColor, strVal } from "~/features/templates/shared";
import {
  drawCrispQR,
  drawVerticalText,
  drawWrappedText,
  finalizeBase,
  fitFontSize,
  pixelFont,
} from "~/infra/canvas/canvas";
import type { CardPlugin, CardRenderContext, DrawStroke } from "~/types";

/* -------------------------------------------------------------------------- */
/*  1. 竖排诗词                                                                */
/* -------------------------------------------------------------------------- */

function renderPoemCard(rc: CardRenderContext, borderStyle: "double" | "minimal") {
  const { ctx, width: W, height: H, values: v, extras } = rc;
  const body = strVal(v.body).trim() || "行到水穷处\n坐看云起时";
  const author = strVal(v.author).trim();
  const seal = Array.from(strVal(v.seal).trim()).slice(0, 2);
  const isLand = W > H;

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, H);

  if (borderStyle === "double") {
    ctx.strokeStyle = "#000000";
    ctx.lineWidth = 2;
    ctx.strokeRect(5, 5, W - 10, H - 10);
    ctx.lineWidth = 1;
    ctx.strokeRect(9, 9, W - 18, H - 18);
  } else {
    ctx.strokeStyle = "#000000";
    ctx.lineWidth = 1;
    ctx.strokeRect(7, 7, W - 14, H - 14);
  }

  if (!isLand) {
    const isTall = H >= 280;
    const cols = body.split("\n").filter(Boolean).slice(0, 3);
    const maxChars = Math.max(...cols.map((c) => Array.from(c.trim()).length), 1);
    const fontPx = maxChars > 8 && !isTall ? 16 : 24;
    const stepY = fontPx === 24 ? (isTall ? 28 : 25) : 20;
    const colGap = fontPx === 24 ? 28 : 22;
    const startX = cols.length === 1 ? Math.round(W / 2) + 8 : W - 26;
    const totalColH = maxChars * stepY;
    const startY = Math.max(34, Math.round((H - totalColH) / 2) + Math.round(fontPx * 0.72));

    ctx.fillStyle = "#000000";
    ctx.font = pixelFont(fontPx);
    drawVerticalText(ctx, body, startX, startY, colGap, stepY, isTall ? 9 : 8, 3);

    if (author) {
      ctx.fillStyle = "#000000";
      ctx.font = pixelFont(12);
      drawVerticalText(ctx, author, 22, isTall ? 72 : 58, 14, 15, isTall ? 12 : 10, 1);
    }

    if (seal.length) {
      const sx = 14;
      const sh = seal.length === 2 ? 32 : 18;
      const sy = H - sh - 16;
      ctx.fillStyle = "#FF0000";
      ctx.fillRect(sx, sy, 18, sh);
      ctx.fillStyle = "#FFFFFF";
      ctx.font = pixelFont(12);
      ctx.textAlign = "center";
      ctx.fillText(seal[0], sx + 9, sy + 13);
      if (seal[1]) ctx.fillText(seal[1], sx + 9, sy + 27);
    }
  } else {
    const lines = body.split("\n").filter(Boolean).slice(0, 3);
    const isWide = W >= 280;
    const longest = lines.reduce((a, b) => (a.length > b.length ? a : b), "");
    ctx.fillStyle = "#000000";
    ctx.textAlign = "center";
    const fontPx = fitFontSize(ctx, longest, W - 36, isWide ? 24 : 24, 16);
    const lineStep = fontPx + 6;
    const footerArea = author || seal.length ? 30 : 12;
    const blockH = lines.length * lineStep;
    const startY = Math.round((12 + (H - footerArea) - blockH) / 2) + Math.round(fontPx * 0.78);

    lines.forEach((l, i) => ctx.fillText(l.trim(), Math.round(W / 2), startY + i * lineStep));

    if (author) {
      ctx.font = pixelFont(12);
      ctx.textAlign = "right";
      ctx.fillText(`—— ${author}`, seal.length ? W - 46 : W - 16, H - 17);
    }
    if (seal.length) {
      const sw = seal.length === 2 ? 28 : 18;
      const sx = W - sw - 12;
      const sy = H - 32;
      ctx.fillStyle = "#FF0000";
      ctx.fillRect(sx, sy, sw, 18);
      ctx.fillStyle = "#FFFFFF";
      ctx.font = pixelFont(12);
      ctx.textAlign = "center";
      ctx.fillText(seal.join(""), sx + Math.round(sw / 2), centeredBaselineY(sy, sy + 18, 12));
    }
  }
  finalizeBase(ctx, W, H, Boolean(extras?.invert));
}

export const poemPlugin: CardPlugin = defineCardPlugin({
  id: "poem",
  category: "create",
  icon: "feather",
  title: "竖排诗词",
  desc: "古风竖排与红色印章",
  badge: "高颜值",
  defaultOrientation: "portrait",
  defaults: {
    body: "行到水穷处\n坐看云起时",
    author: "王维 · 终南别业",
    seal: "清欢",
  },
  presets: [
    { label: "终南别业", values: { body: "行到水穷处\n坐看云起时", author: "王维 · 终南别业", seal: "清欢" } },
    { label: "定风波", values: { body: "竹杖芒鞋轻胜马\n一蓑烟雨任平生", author: "苏轼 · 定风波", seal: "自在" } },
    { label: "静夜思", values: { body: "举头望明月\n低头思故乡", author: "李白 · 静夜思", seal: "明月" } },
    { label: "极客铭", values: { body: "保持饥饿\n保持愚蠢", author: "STAY FOOLISH", seal: "极客" } },
  ],
  fields: [
    { key: "body", label: "诗词 / 格言正文（换行分列）", type: "textarea" },
    { key: "author", label: "落款 / 作者", type: "text", placeholder: "王维 · 终南别业" },
    { key: "seal", label: "红色印章字（1~2 字）", type: "text", placeholder: "清欢" },
  ],
  layouts: [
    {
      id: "double",
      label: "古籍双线框",
      desc: "传统双线边框 + 朱红印章",
      match: () => true,
      render: (rc) => renderPoemCard(rc, "double"),
    },
    {
      id: "minimal",
      label: "极简细框",
      desc: "单细线留白 + 禅意排版",
      match: () => true,
      render: (rc) => renderPoemCard(rc, "minimal"),
    },
  ],
});

/* -------------------------------------------------------------------------- */
/*  2. 万能二维码                                                              */
/* -------------------------------------------------------------------------- */

function renderQrCard(rc: CardRenderContext, framed: boolean) {
  const { ctx, width: W, height: H, values: v, extras } = rc;
  const title = strVal(v.title).trim() || "QR CODE";
  const content = strVal(v.content).trim() || AUTHOR_LINKS.bilibili;
  const footer = strVal(v.footer).trim();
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
    const headerH = framed ? 42 : 44;
    if (framed) {
      ctx.fillStyle = accent;
      ctx.textAlign = "center";
      const tPx = fitFontSize(ctx, title, W - 24, 16, 12);
      ctx.fillText(title, W / 2, centeredBaselineY(10, headerH, tPx));
      ctx.fillStyle = "#000000";
      ctx.fillRect(14, headerH, W - 28, 1);
    } else {
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, W, headerH);
      ctx.fillStyle = "#FFFFFF";
      ctx.textAlign = "center";
      const tPx = fitFontSize(ctx, title, W - 14, 16, 12);
      ctx.fillText(title, W / 2, centeredBaselineY(0, headerH, tPx));
    }

    const footTop = footer ? H - (framed ? 34 : 30) : H - (framed ? 12 : 6);
    if (footer) {
      ctx.fillStyle = "#000000";
      ctx.textAlign = "center";
      const fPx = fitFontSize(ctx, footer, W - (framed ? 24 : 14), 12, 10);
      ctx.fillText(footer, W / 2, centeredBaselineY(footTop, H - (framed ? 8 : 2), fPx));
    }

    const qrCy = Math.round((headerH + footTop) / 2);
    const qrSize = isTall ? (framed ? 104 : 114) : framed ? 96 : 106;

    finalizeBase(ctx, W, H, inv);
    drawCrispQR(ctx, content, W / 2, qrCy, qrSize, 1);
  } else {
    const isWide = W >= 280;
    const pad = framed ? 12 : 8;
    const qrBox = isWide ? 106 : 98;
    const rx = pad + qrBox + 8;
    const rw = W - rx - pad;

    if (framed) {
      ctx.fillStyle = accent;
      ctx.textAlign = "left";
      const tPx = fitFontSize(ctx, title, rw, isWide ? 20 : 16, 12);
      ctx.fillText(title, rx, centeredBaselineY(12, 40, tPx));
      ctx.fillStyle = "#000000";
      ctx.fillRect(rx, 42, rw, 2);
    } else {
      ctx.fillStyle = accent;
      ctx.fillRect(rx, 10, rw, 30);
      ctx.fillStyle = "#FFFFFF";
      ctx.textAlign = "left";
      const tPx = fitFontSize(ctx, title, rw - 12, isWide ? 16 : 12, 12);
      ctx.fillText(title, rx + 6, centeredBaselineY(10, 40, tPx));
    }

    if (footer) {
      ctx.fillStyle = "#000000";
      ctx.font = pixelFont(12);
      drawWrappedText(ctx, footer, rx + 2, 62, rw - 4, 18, 3, "left");
    }

    finalizeBase(ctx, W, H, inv);
    drawCrispQR(ctx, content, pad + Math.round(qrBox / 2), Math.round(H / 2), qrBox - (framed ? 8 : 2), 1);
  }
}

export const qrcodePlugin: CardPlugin = defineCardPlugin({
  id: "qrcode",
  category: "create",
  icon: "qrCode",
  title: "万能二维码",
  desc: "链接生成 · 截图识别重绘",
  defaultOrientation: "portrait",
  capabilities: { qrDecodeField: "content" },
  defaults: {
    title: "扫码支持 / 联系",
    content: AUTHOR_LINKS.bilibili,
    footer: "微信 / 浏览器扫一扫",
    theme: "redTop",
  },
  presets: [
    {
      label: "B站主页",
      values: { title: "Bilibili 主页", content: AUTHOR_LINKS.bilibili, footer: "欢迎三连关注", theme: "redTop" },
    },
    {
      label: "GitHub",
      values: { title: "开源项目", content: AUTHOR_LINKS.github, footer: "扫码 Star 支持", theme: "blackTop" },
    },
    { label: "收款牌", values: { title: "扫码支付", footer: "感谢惠顾 · 扫码付款", theme: "redTop" } },
  ],
  fields: [
    { key: "title", label: "顶部标题", type: "text", placeholder: "扫码支持 / 收款" },
    { key: "content", label: "二维码内容（可手动输入或从截图识别）", type: "text", placeholder: "https://..." },
    { key: "footer", label: "底部引导语", type: "text", placeholder: "微信 / 浏览器扫一扫" },
    {
      key: "theme",
      label: "主色调",
      type: "select",
      options: [
        { value: "redTop", label: "醒目红" },
        { value: "blackTop", label: "商务黑" },
      ],
    },
  ],
  layouts: [
    {
      id: "classic",
      label: "色块顶栏",
      desc: "实心标题栏 + 居中高清大码",
      match: () => true,
      render: (rc) => renderQrCard(rc, false),
    },
    {
      id: "framed",
      label: "双框台牌",
      desc: "双线边框 + 收款/展示台牌风",
      match: () => true,
      render: (rc) => renderQrCard(rc, true),
    },
  ],
});

/* -------------------------------------------------------------------------- */
/*  3. 图片刷图                                                                */
/* -------------------------------------------------------------------------- */

function renderPhotoCard(rc: CardRenderContext) {
  const { ctx, width: W, height: H, values: v, extras } = rc;
  const img = extras?.photo;
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, H);

  if (!img) {
    ctx.strokeStyle = "#000000";
    ctx.lineWidth = 2;
    ctx.strokeRect(8, 8, W - 16, H - 16);
    ctx.fillStyle = "#FF0000";
    ctx.font = pixelFont(16);
    ctx.textAlign = "center";
    ctx.fillText("请选择图片", Math.round(W / 2), Math.round(H / 2 - 4));
    ctx.fillStyle = "#000000";
    ctx.font = pixelFont(12);
    ctx.fillText(`${W} × ${H} px`, Math.round(W / 2), Math.round(H / 2 + 18));
    finalizeBase(ctx, W, H, Boolean(extras?.invert));
    return;
  }

  const fit = strVal(v.fit, "cover");
  const zoom = parseFloat(strVal(v.zoom, "1.0")) || 1.0;
  const posX = parseFloat(strVal(v.posX, "0")) || 0;
  const posY = parseFloat(strVal(v.posY, "0")) || 0;
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;

  if (fit === "cover") {
    const scale = Math.max(W / iw, H / ih) * zoom;
    const sw = W / scale;
    const sh = H / scale;
    const maxShiftX = Math.max(0, (iw - sw) / 2);
    const maxShiftY = Math.max(0, (ih - sh) / 2);
    const sx = (iw - sw) / 2 - (posX / 100) * maxShiftX;
    const sy = (ih - sh) / 2 - (posY / 100) * maxShiftY;
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, W, H);
  } else {
    const scale = Math.min(W / iw, H / ih) * zoom;
    const dw = iw * scale;
    const dh = ih * scale;
    const dx = (W - dw) / 2 + (posX / 100) * (W / 2);
    const dy = (H - dh) / 2 + (posY / 100) * (H / 2);
    ctx.drawImage(img, 0, 0, iw, ih, dx, dy, dw, dh);
  }

  const bright = parseInt(strVal(v.bright, "0"), 10) || 0;
  const contrast = parseInt(strVal(v.contrast, "10"), 10) || 0;
  const factor = (259 * (contrast + 255)) / (255 * (259 - contrast));
  const imgData = ctx.getImageData(0, 0, W, H);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i] = Math.max(0, Math.min(255, factor * (d[i] - 128) + 128 + bright));
    d[i + 1] = Math.max(0, Math.min(255, factor * (d[i + 1] - 128) + 128 + bright));
    d[i + 2] = Math.max(0, Math.min(255, factor * (d[i + 2] - 128) + 128 + bright));
  }
  ctx.putImageData(imgData, 0, 0);

  finalizeBase(ctx, W, H, Boolean(extras?.invert), v.dither !== "none", parseFloat(strVal(v.redSens, "1.0")) || 1.0);
}

export const photoPlugin: CardPlugin = defineCardPlugin({
  id: "photo",
  category: "create",
  icon: "image",
  title: "图片刷图",
  desc: "相册选图与三色抖动",
  defaultOrientation: "portrait",
  capabilities: { photo: true },
  defaults: {
    fit: "cover",
    dither: "fs",
    zoom: "1.0",
    posX: "0",
    posY: "0",
    bright: "0",
    contrast: "10",
    redSens: "1.0",
  },
  fields: [
    {
      key: "fit",
      label: "缩放方式",
      type: "select",
      options: [
        { value: "cover", label: "铺满裁切 (Cover)" },
        { value: "contain", label: "完整留白 (Contain)" },
      ],
    },
    {
      key: "dither",
      label: "抖动算法",
      type: "select",
      options: [
        { value: "fs", label: "Floyd-Steinberg" },
        { value: "none", label: "阈值锐化（无抖动）" },
      ],
    },
    {
      key: "zoom",
      label: "缩放倍率",
      type: "range",
      min: 1.0,
      max: 3.0,
      step: 0.05,
      fmt: (x) => `${Number(x).toFixed(2).replace(/0$/, "")}x`,
    },
    { key: "posX", label: "水平位置 X", type: "range", min: -100, max: 100, step: 1, fmt: (x) => `${String(x)}%` },
    { key: "posY", label: "垂直位置 Y", type: "range", min: -100, max: 100, step: 1, fmt: (x) => `${String(x)}%` },
    { key: "bright", label: "亮度", type: "range", min: -80, max: 80, step: 1 },
    { key: "contrast", label: "对比度", type: "range", min: -60, max: 80, step: 1 },
    { key: "redSens", label: "红色灵敏度", type: "range", min: 0.5, max: 1.8, step: 0.1 },
  ],
  layouts: [
    { id: "default", label: "全屏刷图", desc: "支持拖拽定位与三色抖动", match: () => true, render: renderPhotoCard },
  ],
});

/* -------------------------------------------------------------------------- */
/*  4. 三色涂鸦                                                                */
/* -------------------------------------------------------------------------- */

function renderDrawCard(rc: CardRenderContext) {
  const { ctx, width: W, height: H, values: v, extras } = rc;
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, H);

  const strokes = Array.isArray(v.strokes) ? (v.strokes as DrawStroke[]) : [];
  if (!strokes.length) {
    ctx.strokeStyle = "#000000";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(8, 8, W - 16, H - 16);
    ctx.setLineDash([]);
    ctx.fillStyle = "#000000";
    ctx.font = pixelFont(12);
    ctx.textAlign = "center";
    ctx.fillText("直接在画布上涂鸦或签名", Math.round(W / 2), centeredBaselineY(0, H, 12));
  } else {
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const st of strokes) {
      if (!st.pts || !st.pts.length) continue;
      ctx.strokeStyle = st.color || "#000000";
      ctx.fillStyle = st.color || "#000000";
      ctx.lineWidth = Number(st.size) || 3;
      if (st.pts.length === 1) {
        ctx.beginPath();
        ctx.arc(st.pts[0][0] * W, st.pts[0][1] * H, (Number(st.size) || 3) / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(st.pts[0][0] * W, st.pts[0][1] * H);
        for (let i = 1; i < st.pts.length; i++) {
          ctx.lineTo(st.pts[i][0] * W, st.pts[i][1] * H);
        }
        ctx.stroke();
      }
    }
  }
  finalizeBase(ctx, W, H, Boolean(extras?.invert));
}

export const drawPlugin: CardPlugin = defineCardPlugin({
  id: "draw",
  category: "create",
  icon: "penTool",
  title: "三色涂鸦",
  desc: "手指自由手绘与签名",
  badge: "好玩",
  defaultOrientation: "landscape",
  capabilities: { draw: true },
  defaults: {
    brushColor: "#000000",
    brushSize: "3",
    strokes: [],
  },
  fields: [],
  layouts: [
    { id: "canvas", label: "自由画布", desc: "支持黑/红/白三色自由手绘", match: () => true, render: renderDrawCard },
  ],
});

export const CREATE_PLUGINS: CardPlugin[] = [poemPlugin, pixelArtPlugin, qrcodePlugin, photoPlugin, drawPlugin];
