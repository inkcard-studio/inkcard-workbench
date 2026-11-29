import {
  Badge,
  Box,
  Button,
  Card,
  Field,
  HStack,
  Heading,
  Icon,
  IconButton,
  Input,
  SimpleGrid,
  Stack,
  Switch,
  Text,
} from "@chakra-ui/react";
import { Fragment, useEffect, useMemo, useState } from "react";
import { LuChevronLeft, LuChevronRight, LuHourglass } from "react-icons/lu";
import { DateField } from "~/components/ui/date-field";
import { useApp } from "~/features/app-state/use-app";
import { buildCountdownApp } from "~/features/inkapps/countdown-app";
import type { CountdownMode, OverdueStyle } from "~/features/inkapps/countdown-app";
import { InkAppDeployActions } from "~/features/inkapps/inkapp-deploy-actions";
import { InkAppPreviewCanvas } from "~/features/inkapps/inkapp-preview-canvas";
import { InkAppStatsCard } from "~/features/inkapps/inkapp-stats";
import { useInkAppDeploy } from "~/features/inkapps/use-inkapp-deploy";
import { areBitmapFontsReady, preloadBitmapFonts } from "~/infra/canvas/bitmap-font";
import { addDaysIso, isoDateToUnixNoon, todayIsoStr } from "~/infra/inkapp/helpers";
import { runInkVmSimulator } from "~/infra/inkapp/simulator";
import { SCREEN_PROFILES } from "~/types";
import type { Orientation, ScreenProfileId } from "~/types";

const STORAGE_KEY = "inkcard_countdown_v1";

interface SavedCountdownConfig {
  mode: CountdownMode;
  title: string;
  targetDate: string;
  startDate: string;
  showProgress: boolean;
  overdueStyle: OverdueStyle;
  orientation: Orientation;
}

function defaultConfig(): SavedCountdownConfig {
  const today = todayIsoStr();
  return {
    mode: "countdown",
    title: "重要目标",
    targetDate: addDaysIso(today, 30),
    startDate: today,
    showProgress: true,
    overdueStyle: "alert",
    orientation: "landscape",
  };
}

function loadSavedConfig(): SavedCountdownConfig {
  const fallback = defaultConfig();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SavedCountdownConfig>;
    return {
      mode: parsed.mode === "anniversary" ? "anniversary" : "countdown",
      title: typeof parsed.title === "string" ? parsed.title : fallback.title,
      targetDate: typeof parsed.targetDate === "string" ? parsed.targetDate : fallback.targetDate,
      startDate: typeof parsed.startDate === "string" ? parsed.startDate : fallback.startDate,
      showProgress: typeof parsed.showProgress === "boolean" ? parsed.showProgress : fallback.showProgress,
      overdueStyle: parsed.overdueStyle === "countup" ? "countup" : "alert",
      orientation: parsed.orientation === "portrait" ? "portrait" : "landscape",
    };
  } catch {
    return fallback;
  }
}

export function CountdownAppPage() {
  const { state, bleConnected, screenProfile } = useApp();
  const deploy = useInkAppDeploy();

  const [cfg, setCfg] = useState<SavedCountdownConfig>(() => loadSavedConfig());
  const [previewDate, setPreviewDate] = useState(() => todayIsoStr());
  const [tzOffsetMin] = useState(() => -new Date().getTimezoneOffset());
  const [manualScreenId, setManualScreenId] = useState<ScreenProfileId>(screenProfile.id);
  const [fontsReady, setFontsReady] = useState(() => areBitmapFontsReady());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
    } catch (err) {
      console.warn("Failed to save countdown config:", err);
    }
  }, [cfg]);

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
      buildCountdownApp({
        mode: cfg.mode,
        title: cfg.title,
        targetDate: cfg.targetDate,
        startDate: cfg.startDate,
        showProgress: cfg.showProgress,
        overdueStyle: cfg.overdueStyle,
        theme: "red",
        orientation: cfg.orientation,
        screen: activeScreen,
        bitmapFontsReady: fontsReady,
      }),
    [cfg, activeScreen, fontsReady],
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

  function updateCfg(patch: Partial<SavedCountdownConfig>) {
    setCfg((prev) => ({ ...prev, ...patch }));
  }

  function applyQuickPreset(preset: "newyear" | "deadline" | "anniversary") {
    const today = todayIsoStr();
    const year = new Date().getFullYear();
    if (preset === "newyear") {
      updateCfg({
        mode: "countdown",
        title: `${year + 1} 元旦`,
        targetDate: `${year + 1}-01-01`,
        startDate: `${year}-01-01`,
        showProgress: true,
        overdueStyle: "alert",
      });
      setPreviewDate(today);
    } else if (preset === "deadline") {
      updateCfg({
        mode: "countdown",
        title: "项目截止日",
        targetDate: addDaysIso(today, 14),
        startDate: today,
        showProgress: true,
        overdueStyle: "alert",
      });
      setPreviewDate(today);
    } else {
      updateCfg({
        mode: "anniversary",
        title: "在一起纪念日",
        targetDate: addDaysIso(today, -100),
        showProgress: false,
      });
      setPreviewDate(today);
    }
  }

  return (
    <SimpleGrid as="main" columns={{ base: 1, lg: 2 }} gap={{ base: "4", lg: "5" }} alignItems="start">
      {/* Left: Live InkVM Preview & Expiration State Tester */}
      <Card.Root bg="bg.surface" borderColor="border.card" rounded="lg">
        <Card.Body p="4" gap="3.5">
          <HStack justify="space-between" gap="2" flexWrap="wrap">
            <HStack gap="2">
              <Icon boxSize="15px" color="brand.solid">
                <LuHourglass />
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
                {cfg.orientation === "landscape" ? "横屏" : "竖屏"} · {activeScreen.shortLabel}
              </Badge>
            </HStack>
          </HStack>

          <InkAppPreviewCanvas
            simResult={simResult}
            screen={activeScreen}
            landscape={cfg.orientation === "landscape"}
          />

          <Stack gap="2">
            <HStack gap="1.5">
              <IconButton
                aria-label="前一天"
                size="xs"
                variant="outline"
                rounded="md"
                onClick={() => setPreviewDate(addDaysIso(previewDate, -1))}
              >
                <LuChevronLeft />
              </IconButton>
              <Box flex="1">
                <DateField size="sm" value={previewDate} onChange={(v) => setPreviewDate(v || todayIsoStr())} />
              </Box>
              <IconButton
                aria-label="后一天"
                size="xs"
                variant="outline"
                rounded="md"
                onClick={() => setPreviewDate(addDaysIso(previewDate, 1))}
              >
                <LuChevronRight />
              </IconButton>
            </HStack>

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
                colorPalette="red"
                fontFamily="mono"
                onClick={() => setPreviewDate(cfg.targetDate)}
              >
                模拟到期当天
              </Button>
              {cfg.mode === "countdown" && (
                <Fragment>
                  <Button
                    size="2xs"
                    h="6"
                    variant="outline"
                    fontFamily="mono"
                    onClick={() => setPreviewDate(addDaysIso(cfg.targetDate, 3))}
                  >
                    模拟过期 3 天
                  </Button>
                  <Button
                    size="2xs"
                    h="6"
                    variant="outline"
                    fontFamily="mono"
                    onClick={() => setPreviewDate(addDaysIso(cfg.targetDate, -7))}
                  >
                    提前 7 天
                  </Button>
                </Fragment>
              )}
              {cfg.mode === "anniversary" && (
                <Button
                  size="2xs"
                  h="6"
                  variant="outline"
                  fontFamily="mono"
                  onClick={() => setPreviewDate(addDaysIso(cfg.targetDate, 100))}
                >
                  模拟第 100 天
                </Button>
              )}
            </HStack>
          </Stack>

          <InkAppStatsCard packed={packed} simResult={simResult} tzOffsetMin={tzOffsetMin} />
        </Card.Body>
      </Card.Root>

      {/* Right: Configuration & Deploy */}
      <Card.Root bg="bg.surface" borderColor="border.card" rounded="lg">
        <Card.Body p="4" gap="3.5">
          <HStack justify="space-between" gap="2" flexWrap="wrap">
            <Heading as="h2" fontFamily="serif" size="sm" fontWeight="semibold">
              倒数日 / 纪念日配置
            </Heading>
            <HStack gap="1">
              <Button size="2xs" h="6" variant="outline" fontFamily="mono" onClick={() => applyQuickPreset("newyear")}>
                元旦
              </Button>
              <Button size="2xs" h="6" variant="outline" fontFamily="mono" onClick={() => applyQuickPreset("deadline")}>
                截止日
              </Button>
              <Button
                size="2xs"
                h="6"
                variant="outline"
                fontFamily="mono"
                onClick={() => applyQuickPreset("anniversary")}
              >
                纪念日
              </Button>
            </HStack>
          </HStack>

          <Stack gap="1.5">
            <Text fontSize="xs" color="fg.muted">
              计时模式
            </Text>
            <SimpleGrid columns={2} gap="2">
              <Button
                size="xs"
                h="7"
                rounded="md"
                fontFamily="mono"
                variant={cfg.mode === "countdown" ? "solid" : "outline"}
                colorPalette={cfg.mode === "countdown" ? "red" : "gray"}
                onClick={() => updateCfg({ mode: "countdown" })}
              >
                倒数日（剩余天数）
              </Button>
              <Button
                size="xs"
                h="7"
                rounded="md"
                fontFamily="mono"
                variant={cfg.mode === "anniversary" ? "solid" : "outline"}
                colorPalette={cfg.mode === "anniversary" ? "red" : "gray"}
                onClick={() => updateCfg({ mode: "anniversary" })}
              >
                纪念日（累计天数）
              </Button>
            </SimpleGrid>
          </Stack>

          <Field.Root>
            <Field.Label fontSize="xs" color="fg.muted">
              事件名称
            </Field.Label>
            <Input
              size="sm"
              rounded="md"
              bg="bg.inset"
              maxLength={16}
              value={cfg.title}
              placeholder={cfg.mode === "countdown" ? "例如：考研初试 / 项目上线" : "例如：在一起 / 坚持早起"}
              onChange={(e) => updateCfg({ title: e.target.value })}
            />
          </Field.Root>

          <SimpleGrid columns={cfg.mode === "countdown" && cfg.showProgress ? { base: 1, sm: 2 } : 1} gap="3">
            <Field.Root>
              <Field.Label fontSize="xs" color="fg.muted">
                {cfg.mode === "countdown" ? "目标日期" : "起始日期"}
              </Field.Label>
              <DateField
                size="sm"
                value={cfg.targetDate}
                onChange={(v) => v && updateCfg({ targetDate: v })}
              />
            </Field.Root>

            {cfg.mode === "countdown" && cfg.showProgress && (
              <Field.Root>
                <Field.Label fontSize="xs" color="fg.muted">
                  进度条起始日
                </Field.Label>
                <DateField
                  size="sm"
                  value={cfg.startDate}
                  onChange={(v) => v && updateCfg({ startDate: v })}
                />
              </Field.Root>
            )}
          </SimpleGrid>

          {cfg.mode === "countdown" && (
            <Stack gap="2.5">
              <Stack gap="1.5">
                <Text fontSize="xs" color="fg.muted">
                  到期后显示方式（到期当天自动全屏反色着重提醒）
                </Text>
                <SimpleGrid columns={2} gap="2">
                  <Button
                    size="xs"
                    h="7"
                    rounded="md"
                    fontFamily="mono"
                    variant={cfg.overdueStyle === "alert" ? "solid" : "outline"}
                    colorPalette={cfg.overdueStyle === "alert" ? "red" : "gray"}
                    onClick={() => updateCfg({ overdueStyle: "alert" })}
                  >
                    粗红框着重提醒（已超出）
                  </Button>
                  <Button
                    size="xs"
                    h="7"
                    rounded="md"
                    fontFamily="mono"
                    variant={cfg.overdueStyle === "countup" ? "solid" : "outline"}
                    colorPalette={cfg.overdueStyle === "countup" ? "red" : "gray"}
                    onClick={() => updateCfg({ overdueStyle: "countup" })}
                  >
                    平滑转为已过去天数
                  </Button>
                </SimpleGrid>
              </Stack>

              <HStack justify="space-between" rounded="md" borderWidth="1px" borderColor="border.card" px="3" py="2">
                <Text fontSize="xs" color="fg.muted">
                  显示目标进度条
                </Text>
                <Switch.Root
                  size="sm"
                  colorPalette="red"
                  checked={cfg.showProgress}
                  onCheckedChange={(e) => updateCfg({ showProgress: e.checked })}
                >
                  <Switch.HiddenInput />
                  <Switch.Control />
                </Switch.Root>
              </HStack>
            </Stack>
          )}

          <SimpleGrid columns={!bleConnected ? 2 : 1} gap="2">
            <Stack gap="1">
              <Text fontSize="xs" color="fg.muted">
                显示方向
              </Text>
              <HStack gap="1.5">
                <Button
                  flex="1"
                  size="xs"
                  h="7"
                  rounded="md"
                  fontFamily="mono"
                  variant={cfg.orientation === "landscape" ? "solid" : "outline"}
                  colorPalette={cfg.orientation === "landscape" ? "red" : "gray"}
                  onClick={() => updateCfg({ orientation: "landscape" })}
                >
                  横屏
                </Button>
                <Button
                  flex="1"
                  size="xs"
                  h="7"
                  rounded="md"
                  fontFamily="mono"
                  variant={cfg.orientation === "portrait" ? "solid" : "outline"}
                  colorPalette={cfg.orientation === "portrait" ? "red" : "gray"}
                  onClick={() => updateCfg({ orientation: "portrait" })}
                >
                  竖屏
                </Button>
              </HStack>
            </Stack>

            {!bleConnected && (
              <Stack gap="1">
                <Text fontSize="xs" color="fg.muted">
                  预览屏幕
                </Text>
                <HStack gap="1.5">
                  {(["213", "290"] as const).map((id) => (
                    <Button
                      key={id}
                      flex="1"
                      size="xs"
                      h="7"
                      rounded="md"
                      fontFamily="mono"
                      variant={manualScreenId === id ? "solid" : "outline"}
                      colorPalette={manualScreenId === id ? "red" : "gray"}
                      onClick={() => setManualScreenId(id)}
                    >
                      {SCREEN_PROFILES[id].shortLabel}
                    </Button>
                  ))}
                </HStack>
              </Stack>
            )}
          </SimpleGrid>

          <InkAppDeployActions
            canSendBle={deploy.canSendBle}
            isVirtualDevice={deploy.isVirtualDevice}
            uploading={deploy.uploading}
            deploying={deploy.deploying}
            deployPct={deploy.deployPct}
            busyText={deploy.busyText}
            appLabel="倒数日"
            onDeploy={() => void deploy.deployBundle(packed.bundle, "倒数日")}
            onDownload={() =>
              deploy.downloadBundle(packed.bundle, `inkapp-countdown-${activeScreen.id}-${cfg.orientation}.inkapp`)
            }
          />
        </Card.Body>
      </Card.Root>
    </SimpleGrid>
  );
}
