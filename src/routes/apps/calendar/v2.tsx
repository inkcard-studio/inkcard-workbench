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
} from "@chakra-ui/react";
import { useEffect, useMemo, useState } from "react";
import { LuCalendar } from "react-icons/lu";
import { DateField } from "~/components/ui/date-field";
import { useApp } from "~/features/app-state/use-app";
import { buildAutoCalendarV2App } from "~/features/inkapps/calendar-app";
import { InkAppDeployActions } from "~/features/inkapps/inkapp-deploy-actions";
import { InkAppOrientationField } from "~/features/inkapps/inkapp-orientation-field";
import { InkAppPreviewCanvas } from "~/features/inkapps/inkapp-preview-canvas";
import { InkAppStatsCard } from "~/features/inkapps/inkapp-stats";
import { useInkAppDeploy } from "~/features/inkapps/use-inkapp-deploy";
import { areBitmapFontsReady, preloadBitmapFonts } from "~/infra/canvas/bitmap-font";
import { addDaysIso, isoDateToUnixNoon, todayIsoStr } from "~/infra/inkapp/helpers";
import { runInkVmSimulator } from "~/infra/inkapp/simulator";
import type { Orientation } from "~/types";

function nextMonthFirstIso(baseIso: string): string {
  const [y, m] = baseIso.split("-").map(Number);
  const dt = new Date(y, m || 1, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-01`;
}

export function CalendarV2Workspace() {
  const { state, screenProfile } = useApp();
  const deploy = useInkAppDeploy();

  const [orientation, setOrientation] = useState<Orientation>("landscape");
  const [footerText, setFooterText] = useState("INKCARD · 农历日历");
  const [previewDate, setPreviewDate] = useState(() => todayIsoStr());
  const [tzOffsetMin] = useState(() => -new Date().getTimezoneOffset());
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

  const packed = useMemo(
    () =>
      buildAutoCalendarV2App({
        theme: "red",
        footerText,
        screen: screenProfile,
        orientation,
        bitmapFontsReady: fontsReady,
      }),
    [footerText, screenProfile, orientation, fontsReady],
  );

  const simResult = useMemo(() => {
    const unixTs = isoDateToUnixNoon(previewDate, tzOffsetMin);
    return runInkVmSimulator({
      bundle: packed.bundle,
      visibleW: screenProfile.visibleW,
      hwW: screenProfile.hwW,
      height: screenProfile.height,
      unixTs,
      tzOffsetMin,
    });
  }, [packed.bundle, screenProfile, previewDate, tzOffsetMin]);

  const handleDeploy = () => {
    void deploy.deployBundle(packed.bundle, "自动日历 v2", "2.2.0");
  };

  const handleDownload = () => {
    deploy.downloadBundle(packed.bundle, `inkapp-calendar-v2-${screenProfile.id}-${orientation}.inkapp`);
  };

  return (
    <SimpleGrid columns={{ base: 1, lg: 2 }} gap={{ base: "4", lg: "5" }} alignItems="start">
      <Card.Root bg="bg.surface" borderColor="border.card" rounded="lg">
        <Card.Body p="4" gap="3.5">
          <HStack justify="space-between" gap="2" flexWrap="wrap">
            <HStack gap="2">
              <Icon boxSize="15px" color="brand.solid">
                <LuCalendar />
              </Icon>
              <Heading as="h3" fontFamily="serif" size="sm" fontWeight="semibold">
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
                {screenProfile.label}
              </Badge>
            </HStack>
          </HStack>

          <InkAppPreviewCanvas
            simResult={simResult}
            screen={screenProfile}
            landscape={orientation === "landscape"}
          />

          <Stack gap="2">
            <Field.Root>
              <Field.Label fontSize="xs" color="fg.muted">
                模拟任意日期（实时执行字节码解码农历与节气）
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
                onClick={() => setPreviewDate("2025-07-25")}
              >
                闰六月
              </Button>
              <Button
                size="2xs"
                h="6"
                variant="outline"
                fontFamily="mono"
                onClick={() => setPreviewDate("2025-01-05")}
              >
                小寒节气
              </Button>
            </HStack>
          </Stack>

          <InkAppStatsCard packed={packed} simResult={simResult} tzOffsetMin={tzOffsetMin} />
        </Card.Body>
      </Card.Root>

      <Card.Root bg="bg.surface" borderColor="border.card" rounded="lg">
        <Card.Body p="4" gap="3.5">
          <Heading as="h3" fontFamily="serif" size="sm" fontWeight="semibold">
            应用配置与打包部署
          </Heading>

          <InkAppOrientationField value={orientation} onChange={setOrientation} />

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
              placeholder="INKCARD · 农历日历"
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
            appLabel="自动日历 v2"
            onDeploy={handleDeploy}
            onDownload={handleDownload}
          />
        </Card.Body>
      </Card.Root>
    </SimpleGrid>
  );
}
