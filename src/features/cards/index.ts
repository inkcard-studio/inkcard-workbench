import { CREATE_PLUGINS } from "~/features/cards/plugins/create";
import { DESK_PLUGINS } from "~/features/cards/plugins/desk";
import { LIFE_PLUGINS } from "~/features/cards/plugins/life";
import { parkingPlugin } from "~/features/cards/plugins/parking";
import {
  CardRegistry,
  cardRegistry,
  defineCardPlugin,
  fromLegacyTemplate,
  getCardFields,
  getMatchingLayouts,
  isCardSupportedOnScreen,
  matchesScreen,
  resolveCardLayout,
  resolveCardOrientation,
} from "~/features/cards/registry";
import { AUTHOR_LINKS } from "~/features/templates/shared";
import type { CardPlugin, CategoryDef, ScreenProfile, ToolLinkDef } from "~/types";

export {
  AUTHOR_LINKS,
  CardRegistry,
  cardRegistry,
  defineCardPlugin,
  fromLegacyTemplate,
  getCardFields,
  getMatchingLayouts,
  isCardSupportedOnScreen,
  matchesScreen,
  resolveCardLayout,
  resolveCardOrientation,
};

export const CATEGORIES: CategoryDef[] = [
  { id: "life", title: "生活实用", desc: "挪车、Wi-Fi、门口、收纳与防丢" },
  { id: "desk", title: "桌面效率", desc: "日历、倒数日、桌牌与打卡" },
  { id: "create", title: "创意与工具", desc: "诗词、二维码、图片与涂鸦" },
];

export const TOOL_LINKS: ToolLinkDef[] = [
  {
    to: "/tools/uart",
    icon: "radio",
    title: "BLE-UART 双通道上位机",
    desc: "蓝牙透传 + 硬件串口 AT 可视化配置",
    tag: "BLE + Serial",
  },
  {
    to: "/tools/ota",
    icon: "zap",
    title: "Telink BLE OTA 升级",
    desc: "通过蓝牙无线推送 .bin 固件镜像",
    tag: "BLE OTA",
  },
  {
    to: "/tools/sws",
    icon: "cpu",
    title: "SWS 串口单线烧录器",
    desc: "浏览器 USB-TTL 烧录 / 擦除 Flash",
    tag: "Web Serial",
  },
];

const BUILTIN_PLUGINS: CardPlugin[] = [parkingPlugin, ...LIFE_PLUGINS, ...DESK_PLUGINS, ...CREATE_PLUGINS];

cardRegistry.registerAll(BUILTIN_PLUGINS);

export function getAllCards(): CardPlugin[] {
  return cardRegistry.getAll();
}

export function getSupportedCards(screen: ScreenProfile): CardPlugin[] {
  return cardRegistry.getSupportedForScreen(screen);
}

export function getCardById(id: string | undefined): CardPlugin | undefined {
  return cardRegistry.getById(id);
}
