import {
  Alert,
  Badge,
  Box,
  Button,
  Card,
  Field,
  Flex,
  HStack,
  Heading,
  Icon,
  Input,
  Progress,
  SimpleGrid,
  Stack,
  Text,
} from "@chakra-ui/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { LuCalendar, LuDownload, LuUpload } from "react-icons/lu";
import { DateField } from "~/components/ui/date-field";
import { toaster } from "~/components/ui/toaster";
import { useApp } from "~/features/app-state/use-app";
import { areBitmapFontsReady, preloadBitmapFonts } from "~/infra/canvas/bitmap-font";
import { buildAutoCalendarApp } from "~/infra/inkapp/calendar-app";
import { INKAPP_SLOT_MAX_BYTES } from "~/infra/inkapp/isa";
import { renderSimFbToCanvas, runInkVmSimulator, simUnixToDate } from "~/infra/inkapp/simulator";
import { DOT_GRID_STYLES } from "~/theme";
import { SCREEN_PROFILES } from "~/types";
import type { Orientation, ScreenProfileId } from "~/types";

function todayIsoStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function addDaysIso(baseIso: string, deltaDays: number): string {
  const [y, m, d] = baseIso.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + deltaDays);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

function nextMonthFirstIso(baseIso: string): string {
  const [y, m] = baseIso.split("-").map(Number);
  const dt = new Date(y, m || 1, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-01`;
}

function isoDateToUnixNoon(iso: string, tzOffsetMin: number): number {
  const parts = iso.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return Math.floor(Date.now() / 1000);
  }
  const utcMs = Date.UTC(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
  return Math.floor(utcMs / 1000) - tzOffsetMin * 60;
}

export function CalendarAppPage() {
  const { state, ble, bleConnected, isVirtualDevice, screenProfile, uploading } = useApp();
  const canSendBle = bleConnected && !isVirtualDevice;

  const [theme, setTheme] = useState<"red" | "black">("red");
  const [orientation, setOrientation] = useState<Orientation>("portrait");
  const [footerText, setFooterText] = useState("INKCARD · 每日自动翻页");
  const [previewDate, setPreviewDate] = useState(() => todayIsoStr());
  const [tzOffsetMin] = useState(() => -new Date().getTimezoneOffset());
  const [manualScreenId, setManualScreenId] = useState<ScreenProfileId>(screenProfile.id);
  const [fontsReady, setFontsReady] = useState(() => areBitmapFontsReady());

  const [busyText, setBusyText] = useState("");
  const [deployPct, setDeployPct] = useState(0);
  const [deploying, setDeploying] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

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

  useEffect(() => {
    if (canvasRef.current && simResult.err === 0) {
      renderSimFbToCanvas(simResult.fb, canvasRef.current);
    }
  }, [simResult]);

  const nextWakeLabel = useMemo(() => {
    if (!simResult.wakeUpdated || simResult.nextWakeTs === 0) return "未预约";
    const d = simUnixToDate(simResult.nextWakeTs, tzOffsetMin);
    return `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")} ${String(d.hour).padStart(2, "0")}:${String(d.minute).padStart(2, "0")}:${String(d.second).padStart(2, "0")}`;
  }, [simResult.wakeUpdated, simResult.nextWakeTs, tzOffsetMin]);

  async function handleDeploy() {
    if (!canSendBle || deploying || uploading) return;
    setDeploying(true);
    setDeployPct(2);
    setBusyText("同步当前时间与时区...");
    try {
      await ble.syncTime();
      await ble.uploadAppBundle(packed.bundle, (pct, text) => {
        setDeployPct(pct);
        setBusyText(text);
      });
      setBusyText("触发 VM 首次运行并刷新屏幕...");
      const runRes = await ble.runInstalledApp();
      toaster.create({
        title: runRes.refreshRequested
          ? "自动日历已部署并开始刷屏（约 15 秒），次日 00:00 自动翻页"
          : "自动日历已部署到卡片应用槽",
        type: "success",
        duration: 4000,
        closable: true,
      });
    } catch (err) {
      toaster.create({
        title: err instanceof Error ? err.message : String(err),
        type: "error",
        duration: 4500,
        closable: true,
      });
    } finally {
      setDeploying(false);
      setBusyText("");
      setDeployPct(0);
    }
  }

  function handleDownloadBundle() {
    const blob = new Blob([packed.bundle.slice()], { type: "application/octet-stream" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `inkapp-calendar-${activeScreen.id}-${orientation}.inkapp`;
    a.click();
    URL.revokeObjectURL(url);
  }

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
              {canSendBle && state.flip180 && (
                <Badge size="xs" variant="subtle" colorPalette="orange" fontFamily="mono" rounded="sm">
                  设备 180° 翻转
                </Badge>
              )}
              <Badge size="xs" variant="subtle" colorPalette="green" fontFamily="mono" rounded="sm">
                {activeScreen.label}
              </Badge>
            </HStack>
          </HStack>

          <Flex
            justify="center"
            align="center"
            py="5"
            px="3"
            rounded="md"
            borderWidth="1px"
            borderColor="border.card"
            bg="bg.inset"
            {...DOT_GRID_STYLES}
          >
            <Box p="2" rounded="md" bg="bg.surface" borderWidth="1px" borderColor="border.emphasized" shadow="sm" maxW="full">
              <canvas
                ref={canvasRef}
                className="epd-canvas"
                style={{
                  width:
                    orientation === "landscape"
                      ? `min(100%, ${Math.round(activeScreen.height * 1.6)}px)`
                      : `${activeScreen.visibleW * 2}px`,
                  aspectRatio:
                    orientation === "landscape"
                      ? `${activeScreen.height} / ${activeScreen.visibleW}`
                      : `${activeScreen.visibleW} / ${activeScreen.height}`,
                  display: "block",
                  borderRadius: "2px",
                }}
              />
            </Box>
          </Flex>

          <Stack gap="2">
            <Field.Root>
              <Field.Label fontSize="xs" color="fg.muted">
                模拟任意日期（实时执行字节码渲染）
              </Field.Label>
              <DateField size="sm" value={previewDate} onChange={(v) => setPreviewDate(v || todayIsoStr())} />
            </Field.Root>
            <HStack gap="1.5" flexWrap="wrap">
              <Button size="2xs" h="6" variant="outline" fontFamily="mono" onClick={() => setPreviewDate(todayIsoStr())}>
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

          <SimpleGrid columns={3} gap="2" rounded="md" borderWidth="1px" borderColor="border.card" bg="bg.inset" p="2.5">
            <Stack gap="0.5">
              <Text fontSize="10px" color="fg.subtle">
                包体大小
              </Text>
              <Text fontFamily="mono" fontSize="xs" fontWeight="semibold">
                {(packed.bundle.length / 1024).toFixed(2)} KB
              </Text>
            </Stack>
            <Stack gap="0.5">
              <Text fontSize="10px" color="fg.subtle">
                字节码 / 素材
              </Text>
              <Text fontFamily="mono" fontSize="xs" fontWeight="semibold">
                {packed.codeLen}B / {packed.assetCount}
              </Text>
            </Stack>
            <Stack gap="0.5">
              <Text fontSize="10px" color="fg.subtle">
                VM 执行步数
              </Text>
              <Text fontFamily="mono" fontSize="xs" fontWeight="semibold">
                {simResult.stepsExecuted} 步
              </Text>
            </Stack>
          </SimpleGrid>

          <Text fontFamily="mono" fontSize="11px" color="fg.subtle">
            预约下次自动翻页：{nextWakeLabel} · 占应用槽{" "}
            {((packed.bundle.length / INKAPP_SLOT_MAX_BYTES) * 100).toFixed(1)}%
          </Text>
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
                竖屏（Portrait）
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
                横屏（Landscape）
              </Button>
            </SimpleGrid>
          </Stack>

          <Stack gap="1.5">
            <Text fontSize="xs" color="fg.muted">
              顶栏配色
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

          {deploying && (
            <Stack gap="1.5">
              <HStack justify="space-between" fontSize="xs" fontFamily="mono">
                <Text color="fg.muted">{busyText || "部署中..."}</Text>
                <Text fontWeight="bold">{deployPct}%</Text>
              </HStack>
              <Progress.Root value={deployPct} size="sm" colorPalette="red">
                <Progress.Track rounded="full">
                  <Progress.Range />
                </Progress.Track>
              </Progress.Root>
            </Stack>
          )}

          <HStack gap="2">
            <Button
              flex="1"
              size="sm"
              rounded="md"
              fontFamily="mono"
              colorPalette="red"
              loading={deploying}
              loadingText="部署中"
              disabled={!canSendBle || deploying || uploading}
              onClick={() => void handleDeploy()}
            >
              <Icon boxSize="14px">
                <LuUpload />
              </Icon>
              一键部署并运行
            </Button>
            <Button
              size="sm"
              rounded="md"
              fontFamily="mono"
              variant="outline"
              onClick={handleDownloadBundle}
              title="导出 .inkapp 二进制文件"
            >
              <Icon boxSize="14px">
                <LuDownload />
              </Icon>
              导出
            </Button>
          </HStack>

          {!canSendBle && (
            <Alert.Root status="info" size="sm" rounded="md">
              <Alert.Indicator />
              <Alert.Title fontSize="xs">
                {isVirtualDevice
                  ? "虚拟测试设备不支持写入真实 Flash，请连接真实 InkCard 设备后部署。"
                  : "请先在顶部连接蓝牙设备，即可一键同步时钟并部署离线日历应用。"}
              </Alert.Title>
            </Alert.Root>
          )}
        </Card.Body>
      </Card.Root>
    </SimpleGrid>
  );
}
