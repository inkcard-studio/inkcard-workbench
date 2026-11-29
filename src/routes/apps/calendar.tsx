import {
  Badge,
  Button,
  Card,
  Field,
  HStack,
  Heading,
  Icon,
  Input,
  SimpleGrid,
  Stack,
  Text,
} from "@chakra-ui/react";
import { useEffect, useMemo, useState } from "react";
import { LuCalendar } from "react-icons/lu";
import { DateField } from "~/components/ui/date-field";
import { useApp } from "~/features/app-state/use-app";
import { buildAutoCalendarApp } from "~/features/inkapps/calendar-app";
import { InkAppDeployActions } from "~/features/inkapps/inkapp-deploy-actions";
import { InkAppPreviewCanvas } from "~/features/inkapps/inkapp-preview-canvas";
import { InkAppStatsCard } from "~/features/inkapps/inkapp-stats";
import { useInkAppDeploy } from "~/features/inkapps/use-inkapp-deploy";
import { areBitmapFontsReady, preloadBitmapFonts } from "~/infra/canvas/bitmap-font";
import { addDaysIso, isoDateToUnixNoon, todayIsoStr } from "~/infra/inkapp/helpers";
import { runInkVmSimulator } from "~/infra/inkapp/simulator";
import { SCREEN_PROFILES } from "~/types";
import type { Orientation, ScreenProfileId } from "~/types";

function nextMonthFirstIso(baseIso: string): string {
  const [y, m] = baseIso.split("-").map(Number);
  const dt = new Date(y, m || 1, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-01`;
}

export function CalendarAppPage() {
  const { state, bleConnected, screenProfile } = useApp();
  const deploy = useInkAppDeploy();

  const [theme, setTheme] = useState<"red" | "black">("red");
  const [orientation, setOrientation] = useState<Orientation>("portrait");
  const [footerText, setFooterText] = useState("INKCARD · 每日自动翻页");
  const [previewDate, setPreviewDate] = useState(() => todayIsoStr());
  const [tzOffsetMin] = useState(() => -new Date().getTimezoneOffset());
  const [manualScreenId, setManualScreenId] = useState<ScreenProfileId>(screenProfile.id);
  const [fontsReady, setFontsReady] = useState(() => areBitmapFontsReady());

  useEffect(() => {
    if (fontsReady) return;
    let cancelled = false;
    void preloadBitmapFonts().then((ok) => {
      if (!cancelled && ok) setFontsReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [fontsReady]);

  const activeScreen = bleConnected ? screenProfile : (SCREEN_PROFILES[manualScreenId] ?? SCREEN_PROFILES["213"]);

  const packed = useMemo(
    () =>
      buildAutoCalendarApp({
        theme,
        footerText,
        screen: activeScreen,
        orientation,
        bitmapFontsReady: fontsReady,
      }),
    [theme, footerText, activeScreen, orientation, fontsReady],
  );

  const simResult = useMemo(() => {
    const unixTs = isoDateToUnixNoon(previewDate, tzOffsetMin);
    return runInkVmSimulator({
      bundle: packed.bundle,
      visibleW: activeScreen.visibleW,
      hwW: activeScreen.hwW,
      height: activeScreen.height,
      unixTs,
      tzOffsetMin,
    });
  }, [packed.bundle, activeScreen, previewDate, tzOffsetMin]);

  return (
    <SimpleGrid as="main" columns={{ base: 1, lg: 2 }} gap={{ base: "4", lg: "5" }} alignItems="start">
      {/* Left: Live InkVM Simulator Preview */}
      <Card.Root bg="bg.surface" borderColor="border.card" rounded="lg">
        <Card.Body p="4" gap="3.5">
          <HStack justify="space-between" gap="2" flexWrap="wrap">
            <HStack gap="2">
              <Icon boxSize="15px" color="brand.solid">
                <LuCalendar />
              </Icon>
              <Heading as="h2" fontFamily="serif" size="sm" fontWeight="semibold">
                VM 实时模拟预览
              </Heading>
            </HStack>
            <HStack gap="1.5">
              {deploy.canSendBle && state.flip180 && (
                <Badge size="xs" variant="subtle" colorPalette="orange" fontFamily="mono" rounded="sm">
                  设备 180° 翻转
                </Badge>
              )}
              <Badge size="xs" variant="subtle" colorPalette="green" fontFamily="mono" rounded="sm">
                {activeScreen.label}
              </Badge>
            </HStack>
          </HStack>

          <InkAppPreviewCanvas
            simResult={simResult}
            screen={activeScreen}
            landscape={orientation === "landscape"}
          />

          <Stack gap="2">
            <Field.Root>
              <Field.Label fontSize="xs" color="fg.muted">
                模拟任意日期（实时执行字节码渲染）
              </Field.Label>
              <DateField size="sm" value={previewDate} onChange={(v) => setPreviewDate(v || todayIsoStr())} />
            </Field.Root>
            <HStack gap="1.5" flexWrap="wrap">
              <Button
                size="2xs"
                h="6"
                variant="outline"
                fontFamily="mono"
                onClick={() => setPreviewDate(todayIsoStr())}
              >
                今天
              </Button>
              <Button
                size="2xs"
                h="6"
                variant="outline"
                fontFamily="mono"
                onClick={() => setPreviewDate(addDaysIso(previewDate, 1))}
              >
                +1 天
              </Button>
              <Button
                size="2xs"
                h="6"
                variant="outline"
                fontFamily="mono"
                onClick={() => setPreviewDate(nextMonthFirstIso(previewDate))}
              >
                下月 1 日
              </Button>
              <Button
                size="2xs"
                h="6"
                variant="outline"
                fontFamily="mono"
                onClick={() => setPreviewDate("2024-02-29")}
              >
                闰年 2/29
              </Button>
            </HStack>
          </Stack>

          <InkAppStatsCard packed={packed} simResult={simResult} tzOffsetMin={tzOffsetMin} />
        </Card.Body>
      </Card.Root>

      {/* Right: Config & Deploy */}
      <Card.Root bg="bg.surface" borderColor="border.card" rounded="lg">
        <Card.Body p="4" gap="3.5">
          <Heading as="h2" fontFamily="serif" size="sm" fontWeight="semibold">
            应用配置与打包部署
          </Heading>

          {!bleConnected && (
            <Stack gap="1.5">
              <Text fontSize="xs" color="fg.muted">
                目标屏幕规格（未连接时可手动切换预览）
              </Text>
              <SimpleGrid columns={2} gap="2">
                {(["213", "290"] as const).map((id) => (
                  <Button
                    key={id}
                    size="xs"
                    h="7"
                    rounded="md"
                    fontFamily="mono"
                    variant={manualScreenId === id ? "solid" : "outline"}
                    colorPalette={manualScreenId === id ? "red" : "gray"}
                    onClick={() => setManualScreenId(id)}
                  >
                    {SCREEN_PROFILES[id].label}
                  </Button>
                ))}
              </SimpleGrid>
            </Stack>
          )}

          <Stack gap="1.5">
            <Text fontSize="xs" color="fg.muted">
              显示方向
            </Text>
            <SimpleGrid columns={2} gap="2">
              <Button
                size="xs"
                h="7"
                rounded="md"
                fontFamily="mono"
                variant={orientation === "portrait" ? "solid" : "outline"}
                colorPalette={orientation === "portrait" ? "red" : "gray"}
                onClick={() => setOrientation("portrait")}
              >
                竖屏（立放）
              </Button>
              <Button
                size="xs"
                h="7"
                rounded="md"
                fontFamily="mono"
                variant={orientation === "landscape" ? "solid" : "outline"}
                colorPalette={orientation === "landscape" ? "red" : "gray"}
                onClick={() => setOrientation("landscape")}
              >
                横屏（横放）
              </Button>
            </SimpleGrid>
          </Stack>

          <Stack gap="1.5">
            <Text fontSize="xs" color="fg.muted">
              主题配色
            </Text>
            <SimpleGrid columns={2} gap="2">
              <Button
                size="xs"
                h="7"
                rounded="md"
                fontFamily="mono"
                variant={theme === "red" ? "solid" : "outline"}
                colorPalette={theme === "red" ? "red" : "gray"}
                onClick={() => setTheme("red")}
              >
                经典朱红
              </Button>
              <Button
                size="xs"
                h="7"
                rounded="md"
                fontFamily="mono"
                variant={theme === "black" ? "solid" : "outline"}
                colorPalette={theme === "black" ? "red" : "gray"}
                onClick={() => setTheme("black")}
              >
                极简纯黑
              </Button>
            </SimpleGrid>
          </Stack>

          <Field.Root>
            <Field.Label fontSize="xs" color="fg.muted">
              底部标语（静态烘焙至背景素材）
            </Field.Label>
            <Input
              size="sm"
              rounded="md"
              bg="bg.inset"
              maxLength={20}
              value={footerText}
              placeholder="INKCARD · 每日自动翻页"
              onChange={(e) => setFooterText(e.target.value)}
            />
          </Field.Root>

          <InkAppDeployActions
            canSendBle={deploy.canSendBle}
            isVirtualDevice={deploy.isVirtualDevice}
            uploading={deploy.uploading}
            deploying={deploy.deploying}
            deployPct={deploy.deployPct}
            busyText={deploy.busyText}
            appLabel="自动日历"
            onDeploy={() => void deploy.deployBundle(packed.bundle, "自动日历")}
            onDownload={() =>
              deploy.downloadBundle(packed.bundle, `inkapp-calendar-${activeScreen.id}-${orientation}.inkapp`)
            }
          />
        </Card.Body>
      </Card.Root>
    </SimpleGrid>
  );
}
