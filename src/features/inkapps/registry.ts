import type { ComponentType } from "react";
import { LuBookOpen, LuCalendar, LuCar, LuHourglass } from "react-icons/lu";
import { isFirmwareInRange } from "~/infra/inkapp/helpers";
import type { FirmwareRange } from "~/infra/inkapp/helpers";

export interface InkAppVersionMeta {
  appVer: number;
  formatVer: number;
  fwRange: FirmwareRange;
  label: string;
  summary: string;
}

export interface InkAppMeta {
  id: string;
  to: string;
  icon: ComponentType;
  title: string;
  shortTitle: string;
  desc: string;
  tag: string;
  fwRange: FirmwareRange;
  versions: readonly InkAppVersionMeta[];
}

export const CALENDAR_APP_VERSIONS: readonly InkAppVersionMeta[] = [
  {
    appVer: 1,
    formatVer: 1,
    fwRange: { min: "2.0.0" },
    label: "v1 · 基础公历",
    summary: "公历大字、星期与当月网格，兼容所有 v2.0.0+ 固件",
  },
  {
    appVer: 2,
    formatVer: 2,
    fwRange: { min: "2.2.0" },
    label: "v2 · 农历 + 节气",
    summary: "内置 1901–2100 农历（含闰月）与二十四节气，需固件 v2.2.0+",
  },
];

export const INKAPP_REGISTRY: readonly InkAppMeta[] = [
  {
    id: "calendar",
    to: "/apps/calendar",
    icon: LuCalendar,
    title: "自动翻页日历",
    shortTitle: "自动翻页日历",
    desc: "每日零点由芯片内部时钟自动唤醒重绘当月网格、农历与二十四节气，支持竖屏/横屏。",
    tag: '2.13" · 2.9"',
    fwRange: { min: "2.0.0" },
    versions: CALENDAR_APP_VERSIONS,
  },
  {
    id: "timetable",
    to: "/apps/timetable",
    icon: LuBookOpen,
    title: "每日课程表（今明两天）",
    shortTitle: "每日课程表",
    desc: "横屏三列表格同屏展示今日课程与明日预告，每日零点自动切换并更新日期。",
    tag: '横屏 · 2.13" / 2.9"',
    fwRange: { min: "2.0.0" },
    versions: [
      {
        appVer: 1,
        formatVer: 1,
        fwRange: { min: "2.0.0" },
        label: "v1",
        summary: "每日课程表标准版，兼容所有 v2.0.0+ 固件",
      },
    ],
  },
  {
    id: "countdown",
    to: "/apps/countdown",
    icon: LuHourglass,
    title: "倒数日 / 纪念日",
    shortTitle: "倒数日 / 纪念日",
    desc: "每日零点自动更新剩余或累计天数，支持目标进度条、到期当天全屏反色着重提醒。",
    tag: '2.13" · 2.9"',
    fwRange: { min: "2.0.0" },
    versions: [
      {
        appVer: 1,
        formatVer: 1,
        fwRange: { min: "2.0.0" },
        label: "v1",
        summary: "倒数日 / 纪念日标准版，兼容所有 v2.0.0+ 固件",
      },
    ],
  },
  {
    id: "plate-limit",
    to: "/apps/plate-limit",
    icon: LuCar,
    title: "车辆限行提醒牌",
    shortTitle: "车辆限行提醒",
    desc: "每日自动显示限行尾号，限行前一天底部红条预警、限行当天全屏红底着重告警。",
    tag: '2.13" · 2.9"',
    fwRange: { min: "2.0.0" },
    versions: [
      {
        appVer: 1,
        formatVer: 1,
        fwRange: { min: "2.0.0" },
        label: "v1",
        summary: "车辆限行提醒标准版，兼容所有 v2.0.0+ 固件",
      },
    ],
  },
];

export function getInkAppById(id: string): InkAppMeta {
  const found = INKAPP_REGISTRY.find((app) => app.id === id);
  if (!found) throw new Error(`Unknown InkApp id: ${id}`);
  return found;
}

export function getInkAppByPath(pathname: string): InkAppMeta | undefined {
  return INKAPP_REGISTRY.find((app) => app.to === pathname);
}

/** Return versions whose fwRange accepts `deviceFw` (all versions when `deviceFw` is null). */
export function getCompatibleVersions(
  versions: readonly InkAppVersionMeta[],
  deviceFw: string | null | undefined,
): InkAppVersionMeta[] {
  if (!deviceFw) {
    return [...versions];
  }
  return versions.filter((v) => isFirmwareInRange(deviceFw, v.fwRange));
}

/** Pick the newest compatible version for `deviceFw`, or null if none is compatible. */
export function resolveLatestCompatibleVersion(
  versions: readonly InkAppVersionMeta[],
  deviceFw: string | null | undefined,
): InkAppVersionMeta | null {
  const compatible = getCompatibleVersions(versions, deviceFw);
  return compatible.length > 0 ? compatible[compatible.length - 1] : null;
}

/** Return the latest version if it is outside `deviceFw`'s compatibility range, else null. */
export function getNewerLockedVersion(
  versions: readonly InkAppVersionMeta[],
  deviceFw: string | null | undefined,
): InkAppVersionMeta | null {
  if (!deviceFw || versions.length === 0) return null;
  const latest = versions[versions.length - 1];
  return isFirmwareInRange(deviceFw, latest.fwRange) ? null : latest;
}
