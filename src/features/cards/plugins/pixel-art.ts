import { centeredBaselineY } from "~/features/cards/helpers";
import { defineCardPlugin } from "~/features/cards/registry";
import { strVal } from "~/features/templates/shared";
import { finalizeBase, fitFontSize } from "~/infra/canvas/canvas";
import type { CardPlugin, CardRenderContext } from "~/types";

export type PixelArtCategory = "all" | "pets" | "landscape" | "retro" | "life";

export interface PixelArtCategoryDef {
  id: PixelArtCategory;
  label: string;
}

export const PIXEL_ART_CATEGORIES: PixelArtCategoryDef[] = [
  { id: "all", label: "全部" },
  { id: "pets", label: "萌宠治愈" },
  { id: "landscape", label: "东方风景" },
  { id: "retro", label: "复古科幻" },
  { id: "life", label: "桌面生活" },
];

export interface PixelArtworkItem {
  id: string;
  label: string;
  category: Exclude<PixelArtCategory, "all">;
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
  bg: "#FFFFFF" | "#000000";
}

const ARTWORK_META: RawArtworkMeta[] = [
  /* 萌宠治愈 (12) */
  { id: "cat", label: "红围巾黑猫", category: "pets", bg: "#FFFFFF" },
  { id: "shiba", label: "红领巾柴犬", category: "pets", bg: "#FFFFFF" },
  { id: "corgi", label: "爱心柯基", category: "pets", bg: "#FFFFFF" },
  { id: "fox", label: "坐姿红狐狸", category: "pets", bg: "#FFFFFF" },
  { id: "panda", label: "灯笼熊猫", category: "pets", bg: "#FFFFFF" },
  { id: "penguin", label: "红帽企鹅", category: "pets", bg: "#FFFFFF" },
  { id: "whale", label: "红心蓝鲸", category: "pets", bg: "#000000" },
  { id: "owl", label: "红月猫头鹰", category: "pets", bg: "#000000" },
  { id: "rabbit", label: "提灯玉兔", category: "pets", bg: "#FFFFFF" },
  { id: "koi", label: "红白锦鲤", category: "pets", bg: "#000000" },
  { id: "frog", label: "荷叶青蛙", category: "pets", bg: "#FFFFFF" },
  { id: "dragon", label: "东方小红龙", category: "pets", bg: "#000000" },

  /* 东方风景 (12) */
  { id: "fuji", label: "红日富士山", category: "landscape", bg: "#FFFFFF" },
  { id: "torii", label: "朱红鸟居", category: "landscape", bg: "#FFFFFF" },
  { id: "pagoda", label: "五重塔落日", category: "landscape", bg: "#FFFFFF" },
  { id: "bridge", label: "柳岸红拱桥", category: "landscape", bg: "#FFFFFF" },
  { id: "lighthouse", label: "夜海灯塔", category: "landscape", bg: "#000000" },
  { id: "windmill", label: "夕阳风车", category: "landscape", bg: "#FFFFFF" },
  { id: "camping", label: "星空红帐篷", category: "landscape", bg: "#000000" },
  { id: "city", label: "深夜都市", category: "landscape", bg: "#000000" },
  { id: "bamboo", label: "墨竹红印", category: "landscape", bg: "#FFFFFF" },
  { id: "bonsai", label: "红枫盆景", category: "landscape", bg: "#FFFFFF" },
  { id: "lantern", label: "屋檐红灯笼", category: "landscape", bg: "#000000" },
  { id: "umbrella", label: "雨中红油伞", category: "landscape", bg: "#FFFFFF" },

  /* 复古科幻 (12) */
  { id: "astronaut", label: "星空宇航员", category: "retro", bg: "#000000" },
  { id: "rocket", label: "升空火箭", category: "retro", bg: "#000000" },
  { id: "ufo", label: "外星飞碟", category: "retro", bg: "#000000" },
  { id: "saturn", label: "土星红环", category: "retro", bg: "#000000" },
  { id: "robot", label: "红心机器人", category: "retro", bg: "#FFFFFF" },
  { id: "gameboy", label: "复古掌机", category: "retro", bg: "#FFFFFF" },
  { id: "arcade", label: "太空侵略者", category: "retro", bg: "#000000" },
  { id: "ghost", label: "迷宫红幽灵", category: "retro", bg: "#000000" },
  { id: "dino", label: "像素小恐龙", category: "retro", bg: "#FFFFFF" },
  { id: "sword", label: "勇者之剑", category: "retro", bg: "#000000" },
  { id: "cassette", label: "复古磁带", category: "retro", bg: "#FFFFFF" },
  { id: "floppy", label: "经典软盘", category: "retro", bg: "#FFFFFF" },

  /* 桌面生活 (12) */
  { id: "coffee", label: "爱心热咖啡", category: "life", bg: "#FFFFFF" },
  { id: "boba", label: "珍珠奶茶", category: "life", bg: "#FFFFFF" },
  { id: "ramen", label: "深夜拉面", category: "life", bg: "#FFFFFF" },
  { id: "pizza", label: "意式披萨", category: "life", bg: "#FFFFFF" },
  { id: "cactus", label: "开花仙人掌", category: "life", bg: "#FFFFFF" },
  { id: "sakura", label: "红梅枝头", category: "life", bg: "#FFFFFF" },
  { id: "rose", label: "像素红玫瑰", category: "life", bg: "#FFFFFF" },
  { id: "vinyl", label: "黑胶唱片", category: "life", bg: "#FFFFFF" },
  { id: "camera", label: "复古相机", category: "life", bg: "#FFFFFF" },
  { id: "hourglass", label: "红沙漏", category: "life", bg: "#FFFFFF" },
  { id: "skull", label: "耳机骷髅", category: "life", bg: "#000000" },
  { id: "potion", label: "生命红药水", category: "life", bg: "#FFFFFF" },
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

function renderPixelArtCard(rc: CardRenderContext, framed: boolean) {
  const { ctx, width: W, height: H, values: v, extras } = rc;
  const art = getArtworkMeta(strVal(v.artwork, "cat"));
  const fit = strVal(v.fit, "cover");
  const caption = strVal(v.caption).trim();
  const redSens = parseFloat(strVal(v.redSens, "1.0")) || 1.0;

  ctx.fillStyle = framed ? "#FFFFFF" : art.bg;
  ctx.fillRect(0, 0, W, H);

  const captionH = caption ? 22 : 0;
  const pad = framed ? 6 : 0;
  const boxX = pad;
  const boxY = pad;
  const boxW = W - pad * 2;
  const boxH = H - pad * 2 - captionH;

  ctx.fillStyle = art.bg;
  ctx.fillRect(boxX, boxY, boxW, boxH);

  const img = getOrLoadPixelArt(art);
  if (img) {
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
  } else {
    ctx.fillStyle = art.bg === "#000000" ? "#FFFFFF" : "#000000";
    ctx.textAlign = "center";
    const px = fitFontSize(ctx, "加载像素画...", boxW - 12, 12, 12);
    ctx.fillText("加载像素画...", Math.round(W / 2), centeredBaselineY(boxY, boxY + boxH, px));
  }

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

  /* Strict 3-color threshold quantization (no dithering) for razor-sharp pixel art */
  finalizeBase(ctx, W, H, Boolean(extras?.invert), false, redSens);
}

export const pixelArtPlugin: CardPlugin = defineCardPlugin({
  id: "pixel-art",
  category: "create",
  icon: "sparkles",
  title: "三色像素画",
  desc: "48 款精选黑白红 8-bit 像素插画",
  badge: "48 款",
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
    { key: "caption", label: "底部配文（可选，留空为纯画）", type: "text", placeholder: "例如：晚安 / STAY CALM" },
    { key: "redSens", label: "红色灵敏度", type: "range", min: 0.6, max: 1.6, step: 0.1 },
  ],
  layouts: [
    {
      id: "full",
      label: "全屏壁纸",
      desc: "无边框满屏三色像素画",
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
