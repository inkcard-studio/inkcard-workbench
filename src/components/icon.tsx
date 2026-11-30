import { Icon } from "@chakra-ui/react";
import {
  LuBox,
  LuCalendar,
  LuCar,
  LuClipboardList,
  LuCpu,
  LuDoorOpen,
  LuFeather,
  LuHourglass,
  LuIdCard,
  LuImage,
  LuPenTool,
  LuQrCode,
  LuRadio,
  LuSlidersHorizontal,
  LuSparkles,
  LuSquareCheck,
  LuTag,
  LuWifi,
  LuZap,
} from "react-icons/lu";
import type { IconName } from "~/types";

const ICON_MAP = {
  car: LuCar,
  wifi: LuWifi,
  door: LuDoorOpen,
  box: LuBox,
  idCard: LuIdCard,
  tag: LuTag,
  calendar: LuCalendar,
  hourglass: LuHourglass,
  clipboard: LuClipboardList,
  checkSquare: LuSquareCheck,
  feather: LuFeather,
  qrCode: LuQrCode,
  image: LuImage,
  sparkles: LuSparkles,
  penTool: LuPenTool,
  sliders: LuSlidersHorizontal,
  radio: LuRadio,
  zap: LuZap,
  cpu: LuCpu,
} as const;

interface AppIconProps {
  name: IconName;
  size?: number;
}

export function AppIcon(props: AppIconProps) {
  const { name, size = 20 } = props;
  const Comp = ICON_MAP[name];
  return (
    <Icon boxSize={`${size}px`} flexShrink={0} aria-hidden="true">
      <Comp />
    </Icon>
  );
}
