import { centeredBaselineY, drawDoubleFrame, drawPixelCheck } from "~/features/cards/helpers";
import { defineCardPlugin } from "~/features/cards/registry";
import { accentColor, nextSaturdayStr, strVal, todayStr } from "~/features/templates/shared";
import {
  drawCondensedDigitsCentered,
  drawWrappedText,
  finalizeBase,
  fitFontSize,
  pixelFont,
} from "~/infra/canvas/canvas";
import type { CardPlugin, CardRenderContext } from "~/types";

/* -------------------------------------------------------------------------- */
/*  1. 三色撕历                                                                */
/* -------------------------------------------------------------------------- */

function renderCalendar(rc: CardRenderContext, framed: boolean) {
  const { ctx, width: W, height: H, values: v, extras } = rc;
  const dateStr = strVal(v.date);
  const d = dateStr ? new Date(dateStr + "T00:00:00") : new Date();
  const year = d.getFullYear();
  const month = d.getMonth() + 1;
  const day = d.getDate();
  const wkCN = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"][d.getDay()];
  const monEN = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"][d.getMonth()];
  const sub = strVal(v.sub).trim() || `${monEN} ${year}`;
  const quote = strVal(v.quote).trim();
  const accent = accentColor(v.theme);
  const isWeekend = d.getDay() === 0 || d.getDay() === 6;
  const isLand = W > H;

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, H);

  if (!isLand) {
    const isTall = H >= 280;
    const headerH = framed ? 42 : 48;
    if (framed) {
      drawDoubleFrame(ctx, W, H, "#000000", accent);
      ctx.fillStyle = accent;
      ctx.font = pixelFont(12);
      ctx.textAlign = "center";
      ctx.fillText(`${year} · ${String(month).padStart(2, "0")}月`, W / 2, centeredBaselineY(10, headerH, 12));
      ctx.fillStyle = "#000000";
      ctx.fillRect(14, headerH, W - 28, 1);
    } else {
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, W, headerH);
      ctx.fillStyle = "#FFFFFF";
      ctx.font = pixelFont(12);
      ctx.textAlign = "center";
      ctx.fillText(`${year} / ${String(month).padStart(2, "0")}`, W / 2, 20);
      ctx.fillText(wkCN, W / 2, 39);
    }

    const quoteTop = H - (isTall ? 88 : 74);
    const subY = quoteTop - 16;
    const numTop = headerH + 6;
    const numBot = subY - 14;

    drawCondensedDigitsCentered(
      ctx,
      String(day),
      W / 2,
      Math.round((numTop + numBot) / 2),
      W - (framed ? 26 : 16),
      Math.min(isTall ? 92 : 76, numBot - numTop),
      isWeekend ? "#FF0000" : "#000000",
    );

    ctx.fillStyle = "#000000";
    ctx.textAlign = "center";
    const subText = framed ? `${wkCN} · ${sub}` : sub;
    fitFontSize(ctx, subText, W - (framed ? 24 : 16), 12, 10);
    ctx.fillText(subText, W / 2, subY);

    ctx.fillStyle = accent;
    ctx.fillRect(18, quoteTop - 4, W - 36, 2);

    ctx.fillStyle = "#000000";
    ctx.font = pixelFont(12);
    drawWrappedText(ctx, quote, W / 2, quoteTop + 16, W - (framed ? 28 : 20), 17, isTall ? 4 : 3, "center");
  } else {
    const isWide = W >= 280;
    const leftW = isWide ? 116 : 100;
    if (framed) {
      drawDoubleFrame(ctx, W, H, "#000000", accent);
      ctx.fillStyle = accent;
      ctx.fillRect(leftW, 12, 2, H - 24);
      ctx.font = pixelFont(12);
      ctx.textAlign = "center";
      ctx.fillText(`${year}/${String(month).padStart(2, "0")}`, leftW / 2 + 4, 27);
      drawCondensedDigitsCentered(
        ctx,
        String(day),
        leftW / 2 + 4,
        Math.round(H / 2) + 2,
        leftW - 22,
        56,
        isWeekend ? "#FF0000" : "#000000",
      );
      ctx.fillStyle = "#000000";
      ctx.font = pixelFont(12);
      ctx.fillText(wkCN, leftW / 2 + 4, H - 14);
    } else {
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, leftW, H);
      ctx.fillStyle = "#FFFFFF";
      ctx.textAlign = "center";
      ctx.font = pixelFont(12);
      ctx.fillText(`${year} · ${String(month).padStart(2, "0")}月`, leftW / 2, 24);
      drawCondensedDigitsCentered(ctx, String(day), leftW / 2, Math.round(H / 2) + 2, leftW - 14, 62, "#FFFFFF");
      ctx.fillStyle = "#FFFFFF";
      ctx.font = pixelFont(12);
      ctx.fillText(wkCN, leftW / 2, H - 12);
    }

    const rx = leftW + 12;
    const rw = W - rx - (framed ? 14 : 10);
    ctx.fillStyle = accent;
    ctx.textAlign = "left";
    const subPx = fitFontSize(ctx, sub, rw, isWide ? 16 : 12, 12);
    ctx.fillText(sub, rx, centeredBaselineY(12, 38, subPx));

    ctx.fillStyle = "#000000";
    ctx.fillRect(rx, 42, rw, 2);

    ctx.font = pixelFont(12);
    drawWrappedText(ctx, quote, rx, 64, rw, 18, 3, "left");
  }

  finalizeBase(ctx, W, H, Boolean(extras?.invert));
}

export const calendarPlugin: CardPlugin = defineCardPlugin({
  id: "cal",
  category: "desk",
  icon: "calendar",
  title: "三色撕历",
  desc: "桌面日历与每日格言",
  defaultOrientation: "portrait",
  defaults: {
    date: todayStr(),
    theme: "redTop",
    sub: "",
    quote: "Stay hungry, stay foolish.",
  },
  presets: [{ label: "设为今天", dynamic: () => ({ date: todayStr() }) }],
  fields: [
    { key: "date", label: "选择日期", type: "date" },
    {
      key: "theme",
      label: "主色调",
      type: "select",
      options: [
        { value: "redTop", label: "经典红" },
        { value: "blackTop", label: "极简黑" },
      ],
    },
    {
      key: "sub",
      label: "副标题 / 农历 / 节气（留空显示英文月）",
      type: "text",
      placeholder: "例如：小雪 · 宜写代码",
    },
    { key: "quote", label: "底部格言 / 今日提醒", type: "text", placeholder: "Stay hungry, stay foolish." },
  ],
  layouts: [
    {
      id: "classic",
      label: "经典撕历",
      desc: "实心色块 + 超大粗体日期",
      match: () => true,
      render: (rc) => renderCalendar(rc, false),
    },
    {
      id: "framed",
      label: "双框极简",
      desc: "白底黑红双线框日历",
      match: () => true,
      render: (rc) => renderCalendar(rc, true),
    },
  ],
});

/* -------------------------------------------------------------------------- */
/*  2. 倒数日                                                                  */
/* -------------------------------------------------------------------------- */

function renderCountdownClassic(rc: CardRenderContext) {
  const { ctx, width: W, height: H, values: v, extras } = rc;
  const title = strVal(v.title).trim() || "倒数日";
  const dateStr = strVal(v.date);
  const target = dateStr ? new Date(dateStr + "T00:00:00") : new Date();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.round((target.getTime() - today.getTime()) / 86400000);
  const accent = v.color === "black" ? "#000000" : "#FF0000";
  const note = strVal(v.note).trim();

  const label = diffDays > 0 ? "还有" : diffDays < 0 ? "已经" : "就是";
  const numStr = diffDays === 0 ? "今天" : String(Math.abs(diffDays));
  const unitStr = diffDays === 0 ? "" : "DAYS";
  const isLand = W > H;

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, H);

  if (!isLand) {
    const isTall = H >= 280;
    const barH = isTall ? 52 : 46;
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, W, barH);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = pixelFont(12);
    drawWrappedText(ctx, title, W / 2, 22, W - 14, 16, 2, "center");

    const footLineY = H - (isTall ? 68 : 58);
    ctx.fillStyle = "#000000";
    ctx.font = pixelFont(12);
    ctx.textAlign = "center";
    ctx.fillText(label, W / 2, barH + 22);

    const numTop = barH + 30;
    const numBot = unitStr ? footLineY - 22 : footLineY - 8;
    if (diffDays === 0) {
      ctx.fillStyle = accent;
      ctx.font = pixelFont(32);
      ctx.fillText(numStr, W / 2, centeredBaselineY(numTop, numBot, 32));
    } else {
      drawCondensedDigitsCentered(
        ctx,
        numStr,
        W / 2,
        Math.round((numTop + numBot) / 2),
        W - 18,
        Math.min(isTall ? 84 : 68, numBot - numTop),
        accent,
      );
    }

    if (unitStr) {
      ctx.fillStyle = "#000000";
      ctx.font = pixelFont(12);
      ctx.textAlign = "center";
      ctx.fillText(unitStr, W / 2, footLineY - 8);
    }

    ctx.fillStyle = "#000000";
    ctx.fillRect(16, footLineY, W - 32, 2);
    ctx.font = pixelFont(12);
    ctx.fillText(dateStr, W / 2, footLineY + 18);
    drawWrappedText(ctx, note, W / 2, footLineY + 36, W - 16, 15, 2, "center");
  } else {
    const isWide = W >= 280;
    const barH = isWide ? 32 : 28;
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, W, barH);
    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "left";
    const tPx = fitFontSize(ctx, title, W - 110, isWide ? 16 : 12, 12);
    ctx.fillText(title, 12, centeredBaselineY(0, barH, tPx));
    ctx.textAlign = "right";
    ctx.font = pixelFont(12);
    ctx.fillText(dateStr, W - 12, centeredBaselineY(0, barH, 12));

    const noteY = note ? H - 22 : H - 4;
    const midY = Math.round((barH + noteY) / 2);

    ctx.fillStyle = "#000000";
    ctx.textAlign = "left";
    ctx.font = pixelFont(16);
    ctx.fillText(label, 14, centeredBaselineY(barH, noteY, 16));

    if (diffDays === 0) {
      ctx.fillStyle = accent;
      ctx.font = pixelFont(32);
      ctx.textAlign = "center";
      ctx.fillText(numStr, W / 2, centeredBaselineY(barH, noteY, 32));
    } else {
      drawCondensedDigitsCentered(ctx, numStr, W / 2, midY, W - 116, Math.min(60, noteY - barH - 6), accent);
    }

    if (unitStr) {
      ctx.fillStyle = "#000000";
      ctx.textAlign = "right";
      ctx.font = pixelFont(16);
      ctx.fillText(unitStr, W - 14, centeredBaselineY(barH, noteY, 16));
    }

    if (note) {
      ctx.fillStyle = "#000000";
      ctx.fillRect(14, noteY, W - 28, 1);
      ctx.textAlign = "center";
      const nPx = fitFontSize(ctx, note, W - 24, 12, 10);
      ctx.fillText(note, W / 2, centeredBaselineY(noteY + 1, H - 2, nPx));
    }
  }
  finalizeBase(ctx, W, H, Boolean(extras?.invert));
}

function renderCountdownSplit(rc: CardRenderContext) {
  const { ctx, width: W, height: H, values: v, extras } = rc;
  const title = strVal(v.title).trim() || "倒数日";
  const dateStr = strVal(v.date);
  const target = dateStr ? new Date(dateStr + "T00:00:00") : new Date();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.round((target.getTime() - today.getTime()) / 86400000);
  const accent = v.color === "black" ? "#000000" : "#FF0000";
  const note = strVal(v.note).trim();
  const label = diffDays > 0 ? "还有" : diffDays < 0 ? "已经" : "就是";
  const numStr = diffDays === 0 ? "0" : String(Math.abs(diffDays));
  const isLand = W > H;

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, H);
  drawDoubleFrame(ctx, W, H, accent);

  if (isLand) {
    const leftW = W >= 280 ? 114 : 96;
    ctx.fillStyle = accent;
    ctx.fillRect(11, 11, leftW - 11, H - 22);

    ctx.fillStyle = "#FFFFFF";
    ctx.font = pixelFont(12);
    ctx.textAlign = "center";
    const leftCx = 11 + Math.round((leftW - 11) / 2);
    ctx.fillText(label, leftCx, 27);
    drawCondensedDigitsCentered(ctx, numStr, leftCx, Math.round(H / 2) + 4, leftW - 22, 52, "#FFFFFF");
    ctx.fillStyle = "#FFFFFF";
    ctx.font = pixelFont(10);
    ctx.fillText("DAYS", leftCx, H - 15);

    const rx = leftW + 10;
    const rw = W - rx - 12;
    ctx.fillStyle = "#000000";
    ctx.textAlign = "left";
    const tPx = fitFontSize(ctx, title, rw, W >= 280 ? 20 : 16, 12);
    ctx.fillText(title, rx, centeredBaselineY(12, 46, tPx));

    ctx.fillStyle = accent;
    ctx.fillRect(rx, 48, rw, 2);

    ctx.fillStyle = "#000000";
    ctx.font = pixelFont(12);
    ctx.fillText(`目标：${dateStr}`, rx, 68);
    if (note) {
      drawWrappedText(ctx, note, rx, 90, rw, 16, 2, "left");
    }
  } else {
    const topH = Math.round(H * 0.48);
    ctx.fillStyle = accent;
    ctx.fillRect(11, 11, W - 22, topH - 11);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = pixelFont(12);
    ctx.textAlign = "center";
    ctx.fillText(label, W / 2, 30);
    drawCondensedDigitsCentered(ctx, numStr, W / 2, Math.round((34 + topH - 18) / 2), W - 34, 62, "#FFFFFF");
    ctx.fillStyle = "#FFFFFF";
    ctx.font = pixelFont(10);
    ctx.fillText("DAYS", W / 2, topH - 8);

    ctx.fillStyle = "#000000";
    ctx.textAlign = "center";
    fitFontSize(ctx, title, W - 26, 16, 12);
    ctx.fillText(title, W / 2, topH + 26);
    ctx.fillStyle = accent;
    ctx.font = pixelFont(12);
    ctx.fillText(dateStr, W / 2, topH + 48);
    if (note) {
      ctx.fillStyle = "#000000";
      drawWrappedText(ctx, note, W / 2, topH + 72, W - 26, 16, 3, "center");
    }
  }
  finalizeBase(ctx, W, H, Boolean(extras?.invert));
}

export const countdownPlugin: CardPlugin = defineCardPlugin({
  id: "cd",
  category: "desk",
  icon: "hourglass",
  title: "倒数日",
  desc: "纪念日与目标日提醒",
  defaultOrientation: "portrait",
  defaults: {
    title: "距离周末",
    date: nextSaturdayStr(),
    color: "red",
    note: "每一天都值得期待",
  },
  fields: [
    { key: "title", label: "事件名称", type: "text", placeholder: "距离周末" },
    { key: "date", label: "目标日期", type: "date" },
    {
      key: "color",
      label: "强调色",
      type: "select",
      options: [
        { value: "red", label: "经典红" },
        { value: "black", label: "极简黑" },
      ],
    },
    { key: "note", label: "底部备注", type: "text", placeholder: "每一天都值得期待" },
  ],
  layouts: [
    {
      id: "classic",
      label: "居中大数版",
      desc: "顶部标题 + 超大居中天数",
      match: () => true,
      render: renderCountdownClassic,
    },
    {
      id: "split",
      label: "里程碑铭牌",
      desc: "双线框 + 色块天数面板",
      match: () => true,
      render: renderCountdownSplit,
    },
  ],
});

/* -------------------------------------------------------------------------- */
/*  3. 工位桌牌                                                                */
/* -------------------------------------------------------------------------- */

function renderMemoChecklist(rc: CardRenderContext) {
  const { ctx, width: W, height: H, values: v, extras } = rc;
  const tag = strVal(v.tag).trim() || "NOTE";
  const title = strVal(v.title).trim();
  const body = strVal(v.body);
  const accent = v.color === "black" ? "#000000" : "#FF0000";

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, H);

  const barH = W > H ? (W >= 280 ? 28 : 26) : 36;
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, W, barH);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = pixelFont(12);
  ctx.textAlign = "left";
  ctx.fillText(tag, 10, centeredBaselineY(0, barH, 12));

  let y = barH + 22;
  if (title) {
    ctx.fillStyle = "#000000";
    ctx.textAlign = "left";
    const tPx = fitFontSize(ctx, title, W - 20, W > H ? 20 : 16, 12);
    ctx.fillText(title, 10, y);
    y += Math.round(tPx * 0.4) + 6;
    ctx.fillStyle = accent;
    ctx.fillRect(10, y, W - 20, 2);
    y += 18;
  }

  const lines = body.split("\n");
  ctx.font = pixelFont(12);
  for (const rawLine of lines) {
    if (y > H - 6) break;
    const l = rawLine.trim();
    if (!l) continue;
    if (l.startsWith("[x]") || l.startsWith("[X]") || l.startsWith("[ ]")) {
      const checked = l[1] !== " ";
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = 2;
      ctx.strokeRect(10, y - 10, 11, 11);
      if (checked) {
        ctx.fillStyle = accent;
        ctx.fillRect(13, y - 7, 5, 5);
      }
      ctx.fillStyle = "#000000";
      ctx.textAlign = "left";
      ctx.fillText(l.slice(3).trim(), 27, y);
      y += 19;
    } else {
      ctx.fillStyle = "#000000";
      const n = drawWrappedText(ctx, l, 10, y, W - 20, 17, 4, "left");
      y += Math.max(1, n) * 17 + 2;
    }
  }
  finalizeBase(ctx, W, H, Boolean(extras?.invert));
}

function renderMemoStatusBoard(rc: CardRenderContext) {
  const { ctx, width: W, height: H, values: v, extras } = rc;
  const tag = strVal(v.tag).trim() || "FOCUS";
  const title = strVal(v.title).trim() || "专注编码中";
  const body = strVal(v.body).trim();
  const accent = v.color === "black" ? "#000000" : "#FF0000";

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, H);
  drawDoubleFrame(ctx, W, H, accent);

  const barH = 30;
  ctx.fillStyle = accent;
  ctx.fillRect(11, 11, W - 22, barH);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = pixelFont(16);
  ctx.textAlign = "center";
  ctx.fillText(tag, W / 2, centeredBaselineY(11, 11 + barH, 16));

  const bodyTop = body ? H - 36 : H - 12;
  ctx.fillStyle = "#000000";
  ctx.textAlign = "center";
  const tPx = fitFontSize(ctx, title, W - 28, W > H ? 32 : 24, 16);
  ctx.fillText(title, W / 2, centeredBaselineY(11 + barH + 2, bodyTop, tPx));

  if (body) {
    ctx.fillStyle = "#000000";
    ctx.fillRect(16, bodyTop, W - 32, 1);
    ctx.fillStyle = accent;
    ctx.font = pixelFont(12);
    const singleLine = body.replace(/\n+/g, " · ");
    const bPx = fitFontSize(ctx, singleLine, W - 28, 12, 10);
    ctx.fillText(singleLine, W / 2, centeredBaselineY(bodyTop + 2, H - 10, bPx));
  }

  finalizeBase(ctx, W, H, Boolean(extras?.invert));
}

export const memoPlugin: CardPlugin = defineCardPlugin({
  id: "memo",
  category: "desk",
  icon: "clipboard",
  title: "工位桌牌",
  desc: "专注状态与待办清单",
  defaultOrientation: "landscape",
  defaults: {
    tag: "FOCUS",
    color: "red",
    title: "专注编码中",
    body: "请勿打扰 · 有事请留言",
  },
  presets: [
    { label: "专注中", values: { tag: "FOCUS", color: "red", title: "专注编码中", body: "请勿打扰 · 有事请留言" } },
    { label: "会议中", values: { tag: "MEETING", color: "red", title: "正在会议中", body: "预计 30 分钟后结束" } },
    {
      label: "马上回来",
      values: { tag: "AWAY", color: "black", title: "马上回来", body: "去接杯咖啡\n有急事请发消息" },
    },
    { label: "请勿打扰", values: { tag: "DND", color: "red", title: "请勿打扰", body: "深度工作时间" } },
    {
      label: "待办清单",
      values: {
        tag: "TODO",
        color: "black",
        title: "今日待办",
        body: "[x] 刷入三色固件\n[ ] 测试蓝牙刷图\n[ ] 喝够 8 杯水",
      },
    },
  ],
  fields: [
    { key: "tag", label: "顶部标签", type: "text", placeholder: "STATUS" },
    {
      key: "color",
      label: "主题色",
      type: "select",
      options: [
        { value: "red", label: "墨水红" },
        { value: "black", label: "极简黑" },
      ],
    },
    { key: "title", label: "主标题", type: "text", placeholder: "专注编码中" },
    { key: "body", label: "正文 / 待办（支持 [x] / [ ] 勾选框）", type: "textarea" },
  ],
  layouts: [
    {
      id: "checklist",
      label: "清单便签版",
      desc: "支持 [x]/[ ] 勾选框与多行内容",
      match: () => true,
      render: renderMemoChecklist,
    },
    {
      id: "status",
      label: "大字状态牌",
      desc: "居中超大状态主标题 + 双线框",
      match: () => true,
      render: renderMemoStatusBoard,
    },
  ],
});

/* -------------------------------------------------------------------------- */
/*  4. 习惯打卡                                                                */
/* -------------------------------------------------------------------------- */

function renderHabitCard(rc: CardRenderContext) {
  const { ctx, width: W, height: H, values: v, extras } = rc;
  const title = strVal(v.title).trim() || "每日打卡";
  const bits = strVal(v.days, "0000000").padEnd(7, "0");
  const doneCount = bits.split("").filter((c) => c === "1").length;
  const streak = strVal(v.streak).trim() || `本周 ${doneCount}/7`;
  const note = strVal(v.note).trim();
  const accent = accentColor(v.theme);
  const labels = ["一", "二", "三", "四", "五", "六", "日"];
  const isLand = W > H;

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, H);

  if (isLand) {
    const isWide = W >= 280;
    const barH = isWide ? 30 : 28;
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, W, barH);
    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "left";
    const tPx = fitFontSize(ctx, title, W - 76, isWide ? 16 : 12, 12);
    ctx.fillText(title, 10, centeredBaselineY(0, barH, tPx));
    ctx.font = pixelFont(12);
    ctx.textAlign = "right";
    ctx.fillText(`${doneCount}/7`, W - 10, centeredBaselineY(0, barH, 12));

    // Dynamically size 7-day boxes to fill the full width cleanly on both 2.13" and 2.9"
    const gap = isWide ? 6 : 5;
    const boxW = Math.floor((W - 20 - 6 * gap) / 7);
    const boxH = isWide ? 44 : 40;
    const totalW = 7 * boxW + 6 * gap;
    const startX = Math.round((W - totalW) / 2);
    const footerTop = H - 24;
    const y = Math.round((barH + footerTop - boxH) / 2);

    for (let i = 0; i < 7; i++) {
      const x = startX + i * (boxW + gap);
      const checked = bits[i] === "1";
      ctx.fillStyle = checked ? accent : "#FFFFFF";
      ctx.fillRect(x, y, boxW, boxH);
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, boxW, boxH);

      ctx.fillStyle = checked ? "#FFFFFF" : "#000000";
      ctx.font = pixelFont(12);
      ctx.textAlign = "center";
      ctx.fillText(labels[i], x + boxW / 2, y + 17);
      if (checked) {
        drawPixelCheck(ctx, x + boxW / 2, y + boxH - 12);
      } else {
        ctx.fillRect(Math.round(x + boxW / 2 - 1), y + boxH - 13, 2, 2);
      }
    }

    ctx.fillStyle = "#000000";
    ctx.fillRect(10, footerTop, W - 20, 1);
    ctx.font = pixelFont(12);
    ctx.textAlign = "left";
    ctx.fillText(streak, 10, centeredBaselineY(footerTop + 1, H - 2, 12));
    if (note) {
      ctx.textAlign = "right";
      const nPx = fitFontSize(ctx, note, W - 110, 12, 10);
      ctx.fillText(note, W - 10, centeredBaselineY(footerTop + 1, H - 2, nPx));
    }
  } else {
    const isTall = H >= 280;
    const barH = 46;
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, W, barH);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = pixelFont(12);
    drawWrappedText(ctx, title, W / 2, 22, W - 14, 17, 2, "center");

    drawCondensedDigitsCentered(ctx, `${doneCount}/7`, W / 2, barH + 26, W - 20, 34, accent);

    const gridTop = barH + 50;
    const bw = Math.floor((W - 22 - 3 * 5) / 4);
    const bh = isTall ? 40 : 34;
    const g = 5;
    for (let i = 0; i < 7; i++) {
      const col = i < 4 ? i : i - 4;
      const row = i < 4 ? 0 : 1;
      const countInRow = row === 0 ? 4 : 3;
      const rx = Math.round((W - (countInRow * bw + (countInRow - 1) * g)) / 2) + col * (bw + g);
      const ry = gridTop + row * (bh + 8);
      const checked = bits[i] === "1";
      ctx.fillStyle = checked ? accent : "#FFFFFF";
      ctx.fillRect(rx, ry, bw, bh);
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = 2;
      ctx.strokeRect(rx, ry, bw, bh);
      ctx.fillStyle = checked ? "#FFFFFF" : "#000000";
      ctx.font = pixelFont(12);
      ctx.textAlign = "center";
      ctx.fillText(labels[i], rx + bw / 2, ry + 15);
      if (checked) {
        drawPixelCheck(ctx, rx + bw / 2, ry + bh - 10);
      } else {
        ctx.fillRect(Math.round(rx + bw / 2 - 1), ry + bh - 11, 2, 2);
      }
    }

    const lineY = H - (isTall ? 68 : 58);
    ctx.fillStyle = accent;
    ctx.fillRect(14, lineY, W - 28, 2);
    ctx.fillStyle = "#000000";
    ctx.font = pixelFont(12);
    ctx.textAlign = "center";
    ctx.fillText(streak, W / 2, lineY + 20);
    drawWrappedText(ctx, note, W / 2, lineY + 40, W - 14, 15, 2, "center");
  }
  finalizeBase(ctx, W, H, Boolean(extras?.invert));
}

export const habitPlugin: CardPlugin = defineCardPlugin({
  id: "habit",
  category: "desk",
  icon: "checkSquare",
  title: "习惯打卡",
  desc: "周打卡格子 · 周期记录",
  defaultOrientation: "landscape",
  defaults: {
    title: "每日运动 30 分钟",
    days: "1110100",
    streak: "已坚持 12 天",
    note: "上次更新：" + todayStr(),
    theme: "redTop",
  },
  presets: [
    { label: "运动打卡", values: { title: "每日运动 30 分钟", streak: "本周目标 5 天", note: "保持节奏，贵在坚持" } },
    {
      label: "绿植浇水",
      values: { title: "阳台多肉浇水记录", streak: "每 7 天一次", note: "上次浇水：" + todayStr() },
    },
    { label: "更换滤芯", values: { title: "饮水机滤芯更换", streak: "周期 90 天", note: "上次更换：" + todayStr() } },
  ],
  fields: [
    { key: "title", label: "习惯 / 事项名称", type: "text", placeholder: "每日运动 30 分钟" },
    { key: "days", label: "本周打卡（点击切换一~日）", type: "weekdays" },
    { key: "streak", label: "进度 / 周期说明", type: "text", placeholder: "已坚持 12 天" },
    { key: "note", label: "底部备注 / 上次日期", type: "text", placeholder: "上次更新：..." },
    {
      key: "theme",
      label: "主色调",
      type: "select",
      options: [
        { value: "redTop", label: "活力红" },
        { value: "blackTop", label: "极简黑" },
      ],
    },
  ],
  layouts: [
    {
      id: "weekly",
      label: "周打卡面板",
      desc: "自适应 7 日格子 + 进度统计",
      match: () => true,
      render: renderHabitCard,
    },
  ],
});

export const DESK_PLUGINS: CardPlugin[] = [calendarPlugin, countdownPlugin, memoPlugin, habitPlugin];
