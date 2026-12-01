import { centeredBaselineY } from "~/features/cards/helpers";
import { defineCardPlugin } from "~/features/cards/registry";
import { strVal } from "~/features/templates/shared";
import { drawWrappedText, finalizeBase, fitFontSize, pixelFont } from "~/infra/canvas/canvas";
import type { CardPlugin, CardRenderContext, Orientation } from "~/types";

export type PixelArtCategory = "all" | "wide" | "pets" | "landscape" | "retro" | "life";

export interface PixelArtCategoryDef {
  id: PixelArtCategory;
  label: string;
}

export const PIXEL_ART_CATEGORIES: PixelArtCategoryDef[] = [
  { id: "all", label: "全部" },
  { id: "wide", label: "横屏全屏" },
  { id: "pets", label: "萌宠治愈" },
  { id: "landscape", label: "东方风景" },
  { id: "retro", label: "复古科幻" },
  { id: "life", label: "桌面生活" },
];

export interface PixelArtworkItem {
  id: string;
  label: string;
  category: Exclude<PixelArtCategory, "all">;
  orientation: Orientation;
  src: string;
  bg: "#FFFFFF" | "#000000";
}

const RAW_ASSETS = import.meta.glob<string>("../../../assets/pixel-art/*.png", {
  eager: true,
  import: "default",
});

function assetSrc(id: string): string {
  return RAW_ASSETS[`../../../assets/pixel-art/${id}.png`] ?? "";
}

interface RawArtworkMeta {
  id: string;
  label: string;
  category: Exclude<PixelArtCategory, "all">;
  orientation: Orientation;
  bg: "#FFFFFF" | "#000000";
}

const ARTWORK_META: RawArtworkMeta[] = [
  /* 横屏全屏宽幅 (12) */
  { id: "wide_greatwall", label: "万里长城", category: "wide", orientation: "landscape", bg: "#FFFFFF" },
  { id: "wide_train", label: "海面列车", category: "wide", orientation: "landscape", bg: "#000000" },
  { id: "wide_cats", label: "屋顶双猫", category: "wide", orientation: "landscape", bg: "#FFFFFF" },
  { id: "wide_desert", label: "沙漠驼队", category: "wide", orientation: "landscape", bg: "#FFFFFF" },
  { id: "wide_cyber", label: "赛博都市", category: "wide", orientation: "landscape", bg: "#000000" },
  { id: "wide_wave", label: "沧海红日", category: "wide", orientation: "landscape", bg: "#FFFFFF" },
  { id: "wide_camp", label: "山谷露营", category: "wide", orientation: "landscape", bg: "#000000" },
  { id: "wide_dino_run", label: "恐龙跑酷", category: "wide", orientation: "landscape", bg: "#FFFFFF" },
  { id: "wide_space", label: "太空舰队", category: "wide", orientation: "landscape", bg: "#000000" },
  { id: "wide_koi_pair", label: "双鲤戏水", category: "wide", orientation: "landscape", bg: "#000000" },
  { id: "wide_bamboo", label: "竹林长卷", category: "wide", orientation: "landscape", bg: "#FFFFFF" },
  { id: "wide_cafe", label: "深夜咖啡馆", category: "wide", orientation: "landscape", bg: "#000000" },

  /* 萌宠治愈 (12) */
  { id: "cat", label: "红围巾黑猫", category: "pets", orientation: "portrait", bg: "#FFFFFF" },
  { id: "shiba", label: "红领巾柴犬", category: "pets", orientation: "portrait", bg: "#FFFFFF" },
  { id: "corgi", label: "爱心柯基", category: "pets", orientation: "portrait", bg: "#FFFFFF" },
  { id: "fox", label: "坐姿红狐狸", category: "pets", orientation: "portrait", bg: "#FFFFFF" },
  { id: "panda", label: "灯笼熊猫", category: "pets", orientation: "portrait", bg: "#FFFFFF" },
  { id: "penguin", label: "红帽企鹅", category: "pets", orientation: "portrait", bg: "#FFFFFF" },
  { id: "whale", label: "红心蓝鲸", category: "pets", orientation: "portrait", bg: "#000000" },
  { id: "owl", label: "红月猫头鹰", category: "pets", orientation: "portrait", bg: "#000000" },
  { id: "rabbit", label: "提灯玉兔", category: "pets", orientation: "portrait", bg: "#FFFFFF" },
  { id: "koi", label: "红白锦鲤", category: "pets", orientation: "portrait", bg: "#000000" },
  { id: "frog", label: "荷叶青蛙", category: "pets", orientation: "portrait", bg: "#FFFFFF" },
  { id: "dragon", label: "东方小红龙", category: "pets", orientation: "portrait", bg: "#000000" },

  /* 东方风景 (12) */
  { id: "greatwall", label: "雄关红日", category: "landscape", orientation: "portrait", bg: "#FFFFFF" },
  { id: "pavilion", label: "山水古亭", category: "landscape", orientation: "portrait", bg: "#FFFFFF" },
  { id: "pagoda", label: "五重塔落日", category: "landscape", orientation: "portrait", bg: "#FFFFFF" },
  { id: "bridge", label: "柳岸红拱桥", category: "landscape", orientation: "portrait", bg: "#FFFFFF" },
  { id: "lighthouse", label: "夜海灯塔", category: "landscape", orientation: "portrait", bg: "#000000" },
  { id: "windmill", label: "夕阳风车", category: "landscape", orientation: "portrait", bg: "#FFFFFF" },
  { id: "camping", label: "星空红帐篷", category: "landscape", orientation: "portrait", bg: "#000000" },
  { id: "city", label: "深夜都市", category: "landscape", orientation: "portrait", bg: "#000000" },
  { id: "bamboo", label: "墨竹红印", category: "landscape", orientation: "portrait", bg: "#FFFFFF" },
  { id: "bonsai", label: "红枫盆景", category: "landscape", orientation: "portrait", bg: "#FFFFFF" },
  { id: "lantern", label: "屋檐红灯笼", category: "landscape", orientation: "portrait", bg: "#000000" },
  { id: "umbrella", label: "雨中红油伞", category: "landscape", orientation: "portrait", bg: "#FFFFFF" },

  /* 复古科幻 (12) */
  { id: "astronaut", label: "星空宇航员", category: "retro", orientation: "portrait", bg: "#000000" },
  { id: "rocket", label: "升空火箭", category: "retro", orientation: "portrait", bg: "#000000" },
  { id: "ufo", label: "外星飞碟", category: "retro", orientation: "portrait", bg: "#000000" },
  { id: "saturn", label: "土星红环", category: "retro", orientation: "portrait", bg: "#000000" },
  { id: "robot", label: "红心机器人", category: "retro", orientation: "portrait", bg: "#FFFFFF" },
  { id: "gameboy", label: "复古掌机", category: "retro", orientation: "portrait", bg: "#FFFFFF" },
  { id: "arcade", label: "太空侵略者", category: "retro", orientation: "portrait", bg: "#000000" },
  { id: "ghost", label: "迷宫红幽灵", category: "retro", orientation: "portrait", bg: "#000000" },
  { id: "dino", label: "像素小恐龙", category: "retro", orientation: "portrait", bg: "#FFFFFF" },
  { id: "sword", label: "勇者之剑", category: "retro", orientation: "portrait", bg: "#000000" },
  { id: "cassette", label: "复古磁带", category: "retro", orientation: "portrait", bg: "#FFFFFF" },
  { id: "floppy", label: "经典软盘", category: "retro", orientation: "portrait", bg: "#FFFFFF" },

  /* 桌面生活 (12) */
  { id: "coffee", label: "爱心热咖啡", category: "life", orientation: "portrait", bg: "#FFFFFF" },
  { id: "boba", label: "珍珠奶茶", category: "life", orientation: "portrait", bg: "#FFFFFF" },
  { id: "ramen", label: "深夜拉面", category: "life", orientation: "portrait", bg: "#FFFFFF" },
  { id: "pizza", label: "意式披萨", category: "life", orientation: "portrait", bg: "#FFFFFF" },
  { id: "cactus", label: "开花仙人掌", category: "life", orientation: "portrait", bg: "#FFFFFF" },
  { id: "sakura", label: "红梅枝头", category: "life", orientation: "portrait", bg: "#FFFFFF" },
  { id: "rose", label: "像素红玫瑰", category: "life", orientation: "portrait", bg: "#FFFFFF" },
  { id: "vinyl", label: "黑胶唱片", category: "life", orientation: "portrait", bg: "#FFFFFF" },
  { id: "camera", label: "复古相机", category: "life", orientation: "portrait", bg: "#FFFFFF" },
  { id: "hourglass", label: "红沙漏", category: "life", orientation: "portrait", bg: "#FFFFFF" },
  { id: "skull", label: "耳机骷髅", category: "life", orientation: "portrait", bg: "#000000" },
  { id: "potion", label: "生命红药水", category: "life", orientation: "portrait", bg: "#FFFFFF" },
];

export const PIXEL_ARTWORKS: PixelArtworkItem[] = ARTWORK_META.map((item) => ({
  ...item,
  src: assetSrc(item.id),
}));

const imageCache = new Map<string, HTMLImageElement>();
const loadListeners = new Set<() => void>();

export function subscribePixelArtLoad(listener: () => void): () => void {
  loadListeners.add(listener);
  return () => {
    loadListeners.delete(listener);
  };
}

function getArtworkMeta(id: string): PixelArtworkItem {
  return PIXEL_ARTWORKS.find((item) => item.id === id) ?? PIXEL_ARTWORKS[0];
}

function getOrLoadPixelArt(item: PixelArtworkItem): HTMLImageElement | null {
  const existing = imageCache.get(item.id);
  if (existing) {
    return existing.complete && existing.naturalWidth > 0 ? existing : null;
  }
  if (typeof Image === "undefined" || !item.src) {
    return null;
  }
  const img = new Image();
  img.decoding = "async";
  img.addEventListener(
    "load",
    () => {
      for (const listener of loadListeners) {
        listener();
      }
    },
    { once: true },
  );
  img.src = item.src;
  imageCache.set(item.id, img);
  return img.complete && img.naturalWidth > 0 ? img : null;
}

function getCategoryLabel(cat: Exclude<PixelArtCategory, "all">): string {
  return PIXEL_ART_CATEGORIES.find((c) => c.id === cat)?.label ?? "像素画";
}

function drawArtworkInBox(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  bg: "#FFFFFF" | "#000000",
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  fit: string,
) {
  ctx.fillStyle = bg;
  ctx.fillRect(boxX, boxY, boxW, boxH);

  if (!img) {
    ctx.fillStyle = bg === "#000000" ? "#FFFFFF" : "#000000";
    ctx.textAlign = "center";
    const px = fitFontSize(ctx, "加载中...", boxW - 8, 12, 12);
    ctx.fillText("加载中...", Math.round(boxX + boxW / 2), centeredBaselineY(boxY, boxY + boxH, px));
    return;
  }

  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  ctx.save();
  ctx.beginPath();
  ctx.rect(boxX, boxY, boxW, boxH);
  ctx.clip();
  ctx.imageSmoothingEnabled = true;

  if (fit === "contain") {
    const scale = Math.min(boxW / iw, boxH / ih);
    const dw = Math.round(iw * scale);
    const dh = Math.round(ih * scale);
    const dx = boxX + Math.round((boxW - dw) / 2);
    const dy = boxY + Math.round((boxH - dh) / 2);
    ctx.drawImage(img, 0, 0, iw, ih, dx, dy, dw, dh);
  } else {
    const scale = Math.max(boxW / iw, boxH / ih);
    const sw = boxW / scale;
    const sh = boxH / scale;
    const sx = (iw - sw) / 2;
    const sy = (ih - sh) / 2;
    ctx.drawImage(img, sx, sy, sw, sh, boxX, boxY, boxW, boxH);
  }
  ctx.restore();
}

function renderPixelArtCard(rc: CardRenderContext, framed: boolean) {
  const { ctx, width: W, height: H, values: v, extras } = rc;
  const art = getArtworkMeta(strVal(v.artwork, "cat"));
  const artIndex = Math.max(
    0,
    PIXEL_ARTWORKS.findIndex((item) => item.id === art.id),
  );
  const fit = strVal(v.fit, "cover");
  const caption = strVal(v.caption).trim();
  const redSens = parseFloat(strVal(v.redSens, "1.0")) || 1.0;
  const img = getOrLoadPixelArt(art);
  const screenOri: Orientation = W > H ? "landscape" : "portrait";

  /* Case 1: Native orientation match (portrait+portrait OR landscape+wide) -> true full-screen! */
  if (art.orientation === screenOri) {
    ctx.fillStyle = framed ? "#FFFFFF" : art.bg;
    ctx.fillRect(0, 0, W, H);

    const captionH = caption ? (screenOri === "landscape" ? 20 : 22) : 0;
    const pad = framed ? 6 : 0;
    const boxX = pad;
    const boxY = pad;
    const boxW = W - pad * 2;
    const boxH = H - pad * 2 - captionH;

    drawArtworkInBox(ctx, img, art.bg, boxX, boxY, boxW, boxH, fit);

    if (framed) {
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = 2;
      ctx.strokeRect(boxX - 1, boxY - 1, boxW + 2, boxH + 2);
    }

    if (caption) {
      const barY = H - captionH;
      const darkBar = art.bg === "#FFFFFF";
      ctx.fillStyle = darkBar ? "#000000" : "#FFFFFF";
      ctx.fillRect(0, barY, W, captionH);
      ctx.fillStyle = darkBar ? "#FFFFFF" : "#000000";
      ctx.textAlign = "center";
      const cPx = fitFontSize(ctx, caption, W - 12, 12, 12);
      ctx.fillText(caption, Math.round(W / 2), centeredBaselineY(barY, H, cPx));
    }

    finalizeBase(ctx, W, H, Boolean(extras?.invert), false, redSens);
    return;
  }

  /* Case 2: Landscape screen + Portrait artwork -> left-art / right-typography gallery split */
  if (screenOri === "landscape") {
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, W, H);

    const pad = framed ? 6 : 0;
    const innerX = pad;
    const innerY = pad;
    const innerW = W - pad * 2;
    const innerH = H - pad * 2;

    const artW = Math.round(innerH * (fit === "cover" ? 0.68 : 0.6));
    drawArtworkInBox(ctx, img, art.bg, innerX, innerY, artW, innerH, fit);

    const divX = innerX + artW;
    ctx.fillStyle = "#000000";
    ctx.fillRect(divX, innerY, framed ? 2 : 1, innerH);

    const rx = divX + (framed ? 10 : 9);
    const rw = innerX + innerW - rx - 8;
    const catLabel = getCategoryLabel(art.category);
    const numLabel = `#${String(artIndex + 1).padStart(2, "0")}`;

    const tagY = innerY + (framed ? 8 : 10);
    const tagH = 18;
    const tagW = Math.min(rw - 30, 56);
    ctx.fillStyle = "#FF0000";
    ctx.fillRect(rx, tagY, tagW, tagH);
    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "center";
    const tagPx = fitFontSize(ctx, catLabel, tagW - 6, 12, 12);
    ctx.fillText(catLabel, rx + Math.round(tagW / 2), centeredBaselineY(tagY, tagY + tagH, tagPx));

    ctx.fillStyle = "#000000";
    ctx.font = pixelFont(12);
    ctx.textAlign = "right";
    ctx.fillText(numLabel, rx + rw, centeredBaselineY(tagY, tagY + tagH, 12));

    const mainText = caption || art.label;
    const footerY = innerY + innerH - (framed ? 18 : 20);
    const midTop = tagY + tagH + 6;
    const midBot = footerY - 6;

    ctx.fillStyle = "#000000";
    if (Array.from(mainText).length <= 8) {
      ctx.textAlign = "left";
      const titlePx = fitFontSize(ctx, mainText, rw, 24, 16);
      ctx.fillText(mainText, rx, centeredBaselineY(midTop, midBot, titlePx));
    } else {
      ctx.font = pixelFont(16);
      drawWrappedText(ctx, mainText, rx, midTop + 16, rw, 20, 2, "left");
    }

    ctx.fillStyle = "#000000";
    ctx.fillRect(rx, footerY - 4, rw, 1);
    ctx.fillStyle = "#FF0000";
    ctx.fillRect(rx, footerY - 4, 20, 2);

    const subText = caption ? `${art.label} · 8-BIT` : "INKCARD PIXEL ART";
    ctx.fillStyle = "#000000";
    ctx.textAlign = "left";
    const subPx = fitFontSize(ctx, subText, rw, 12, 12);
    ctx.fillText(subText, rx, centeredBaselineY(footerY, innerY + innerH - 2, subPx));

    if (framed) {
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = 2;
      ctx.strokeRect(innerX - 1, innerY - 1, innerW + 2, innerH + 2);
    }

    finalizeBase(ctx, W, H, Boolean(extras?.invert), false, redSens);
    return;
  }

  /* Case 3: Portrait screen + Widescreen artwork -> top-art / bottom-typography poster card */
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, H);

  const pad = framed ? 6 : 0;
  const innerX = pad;
  const innerY = pad;
  const innerW = W - pad * 2;
  const innerH = H - pad * 2;

  const artH = Math.round(innerW * 0.62);
  drawArtworkInBox(ctx, img, art.bg, innerX, innerY, innerW, artH, fit);

  const divY = innerY + artH;
  ctx.fillStyle = "#000000";
  ctx.fillRect(innerX, divY, innerW, framed ? 2 : 1);

  const tx = innerX + 8;
  const tw = innerW - 16;
  const tagY = divY + 12;
  const tagH = 18;
  const tagW = 58;
  ctx.fillStyle = "#FF0000";
  ctx.fillRect(tx, tagY, tagW, tagH);
  ctx.fillStyle = "#FFFFFF";
  ctx.textAlign = "center";
  const tagPx = fitFontSize(ctx, "宽幅画作", tagW - 6, 12, 12);
  ctx.fillText("宽幅画作", tx + Math.round(tagW / 2), centeredBaselineY(tagY, tagY + tagH, tagPx));

  ctx.fillStyle = "#000000";
  ctx.font = pixelFont(12);
  ctx.textAlign = "right";
  ctx.fillText(`#${String(artIndex + 1).padStart(2, "0")}`, tx + tw, centeredBaselineY(tagY, tagY + tagH, 12));

  const mainText = caption || art.label;
  const footY = innerY + innerH - 22;
  const midTop = tagY + tagH + 10;
  const midBot = footY - 8;

  ctx.fillStyle = "#000000";
  if (Array.from(mainText).length <= 6) {
    ctx.textAlign = "left";
    const titlePx = fitFontSize(ctx, mainText, tw, 24, 16);
    ctx.fillText(mainText, tx, centeredBaselineY(midTop, midBot, titlePx));
  } else {
    ctx.font = pixelFont(16);
    drawWrappedText(ctx, mainText, tx, midTop + 18, tw, 22, 3, "left");
  }

  ctx.fillStyle = "#000000";
  ctx.fillRect(tx, footY - 4, tw, 1);
  ctx.fillStyle = "#FF0000";
  ctx.fillRect(tx, footY - 4, 24, 2);
  ctx.fillStyle = "#000000";
  ctx.textAlign = "left";
  const subText = caption ? art.label : "建议切换横屏全屏欣赏";
  const subPx = fitFontSize(ctx, subText, tw, 12, 12);
  ctx.fillText(subText, tx, centeredBaselineY(footY, innerY + innerH - 2, subPx));

  if (framed) {
    ctx.strokeStyle = "#000000";
    ctx.lineWidth = 2;
    ctx.strokeRect(innerX - 1, innerY - 1, innerW + 2, innerH + 2);
  }

  finalizeBase(ctx, W, H, Boolean(extras?.invert), false, redSens);
}

export const pixelArtPlugin: CardPlugin = defineCardPlugin({
  id: "pixel-art",
  category: "create",
  icon: "sparkles",
  title: "三色像素画",
  desc: "60 款黑白红 8-bit 像素插画（含横屏全屏）",
  badge: "60 款",
  defaultOrientation: "portrait",
  defaults: {
    artwork: "cat",
    fit: "cover",
    caption: "",
    redSens: "1.0",
  },
  fields: [
    {
      key: "fit",
      label: "画面适配",
      type: "select",
      options: [
        { value: "cover", label: "铺满裁切 (Cover)" },
        { value: "contain", label: "完整留白 (Contain)" },
      ],
    },
    { key: "caption", label: "配文（可选；同向放底部，异向作主标）", type: "text", placeholder: "例如：晚安 / STAY CALM" },
    { key: "redSens", label: "红色灵敏度", type: "range", min: 0.6, max: 1.6, step: 0.1 },
  ],
  layouts: [
    {
      id: "full",
      label: "全屏壁纸",
      desc: "同向满屏铺满，异向自动图文画廊",
      match: () => true,
      render: (rc) => renderPixelArtCard(rc, false),
    },
    {
      id: "framed",
      label: "装裱画框",
      desc: "四周留白 + 黑色像素细框",
      match: () => true,
      render: (rc) => renderPixelArtCard(rc, true),
    },
  ],
});
