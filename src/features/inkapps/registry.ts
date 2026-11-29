import type { ComponentType } from "react";
import { LuBookOpen, LuCalendar, LuCar, LuHourglass } from "react-icons/lu";

export interface InkAppMeta {
  id: string;
  to: string;
  icon: ComponentType;
  title: string;
  shortTitle: string;
  desc: string;
  tag: string;
}

export const INKAPP_REGISTRY: readonly InkAppMeta[] = [
  {
    id: "calendar",
    to: "/apps/calendar",
    icon: LuCalendar,
    title: "自动翻页日历",
    shortTitle: "自动翻页日历",
    desc: "每日零点由芯片内部时钟自动唤醒重绘当月网格与今日高亮，支持竖屏/横屏。",
    tag: '2.13" · 2.9"',
  },
  {
    id: "timetable",
    to: "/apps/timetable",
    icon: LuBookOpen,
    title: "每日课程表（今明两天）",
    shortTitle: "每日课程表",
    desc: "横屏三列表格同屏展示今日课程与明日预告，每日零点自动切换并更新日期。",
    tag: '横屏 · 2.13" / 2.9"',
  },
  {
    id: "countdown",
    to: "/apps/countdown",
    icon: LuHourglass,
    title: "倒数日 / 纪念日",
    shortTitle: "倒数日 / 纪念日",
    desc: "每日零点自动更新剩余或累计天数，支持目标进度条、到期当天全屏反色着重提醒。",
    tag: '2.13" · 2.9"',
  },
  {
    id: "plate-limit",
    to: "/apps/plate-limit",
    icon: LuCar,
    title: "车辆限行提醒牌",
    shortTitle: "车辆限行提醒",
    desc: "每日自动显示限行尾号，限行前一天底部红条预警、限行当天全屏红底着重告警。",
    tag: '2.13" · 2.9"',
  },
];

export function getInkAppByPath(pathname: string): InkAppMeta | undefined {
  return INKAPP_REGISTRY.find((app) => app.to === pathname);
}
