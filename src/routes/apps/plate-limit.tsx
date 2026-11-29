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
  Text,
} from "@chakra-ui/react";
import { useEffect, useMemo, useState } from "react";
import { LuCar, LuChevronLeft, LuChevronRight, LuRefreshCw } from "react-icons/lu";
import { DateField } from "~/components/ui/date-field";
import { useApp } from "~/features/app-state/use-app";
import { InkAppDeployActions } from "~/features/inkapps/inkapp-deploy-actions";
import { InkAppPreviewCanvas } from "~/features/inkapps/inkapp-preview-canvas";
import { InkAppStatsCard } from "~/features/inkapps/inkapp-stats";
import {
  PLATE_CITY_PRESETS,
  STANDARD_LIMIT_RULES,
  WEEKDAY_SHORT,
  buildPlateLimitApp,
  extractPlateTailDigit,
  getDigitsForWeekday,
  rotateLimitRules,
} from "~/features/inkapps/plate-limit-app";
import type { WeekdayLimitRules } from "~/features/inkapps/plate-limit-app";
import { useInkAppDeploy } from "~/features/inkapps/use-inkapp-deploy";
import { areBitmapFontsReady, preloadBitmapFonts } from "~/infra/canvas/bitmap-font";
import {
  addDaysIso,
  isoDateForWeekday,
  isoDateToUnixNoon,
  isoDateWeekday,
  todayIsoStr,
} from "~/infra/inkapp/helpers";
import { runInkVmSimulator } from "~/infra/inkapp/simulator";
import { SCREEN_PROFILES } from "~/types";
import type { Orientation, ScreenProfileId } from "~/types";

const STORAGE_KEY = "inkcard_plate_limit_v1";
const DISPLAY_DAYS = [1, 2, 3, 4, 5, 6, 0] as const;

interface SavedPlateLimitConfig {
  plateText: string;
  myTailDigit: number;
  cityLabel: string;
  rules: WeekdayLimitRules;
  orientation: Orientation;
}

function defaultConfig(): SavedPlateLimitConfig {
  return {
    plateText: "川A·12346",
    myTailDigit: 6,
    cityLabel: "成都",
    rules: [...STANDARD_LIMIT_RULES] as WeekdayLimitRules,
    orientation: "landscape",
  };
}

function loadSavedConfig(): SavedPlateLimitConfig {
  const fallback = defaultConfig();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SavedPlateLimitConfig>;
    const validRules =
      Array.isArray(parsed.rules) &&
      parsed.rules.length === 5 &&
      parsed.rules.every((r) => typeof r === "string");
    return {
      plateText: typeof parsed.plateText === "string" ? parsed.plateText : fallback.plateText,
      myTailDigit:
        typeof parsed.myTailDigit === "number" && parsed.myTailDigit >= 0 && parsed.myTailDigit <= 9
          ? parsed.myTailDigit
          : fallback.myTailDigit,
      cityLabel: typeof parsed.cityLabel === "string" ? parsed.cityLabel : fallback.cityLabel,
      rules: validRules ? (parsed.rules as WeekdayLimitRules) : fallback.rules,
      orientation: parsed.orientation === "portrait" ? "portrait" : "landscape",
    };
  } catch {
    return fallback;
  }
}

export function PlateLimitAppPage() {
  const { state, bleConnected, screenProfile } = useApp();
  const deploy = useInkAppDeploy();

  const [cfg, setCfg] = useState<SavedPlateLimitConfig>(() => loadSavedConfig());
  const [previewDate, setPreviewDate] = useState(() => todayIsoStr());
  const [tzOffsetMin] = useState(() => -new Date().getTimezoneOffset());
  const [manualScreenId, setManualScreenId] = useState<ScreenProfileId>(screenProfile.id);
  const [fontsReady, setFontsReady] = useState(() => areBitmapFontsReady());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
    } catch (err) {
      console.warn("Failed to save plate limit config:", err);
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
      buildPlateLimitApp({
        plateText: cfg.plateText,
        myTailDigit: cfg.myTailDigit,
        cityLabel: cfg.cityLabel,
        rules: cfg.rules,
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

  const previewWday = isoDateWeekday(previewDate);

  function updateCfg(patch: Partial<SavedPlateLimitConfig>) {
    setCfg((prev) => ({ ...prev, ...patch }));
  }

  function handlePlateInputChange(val: string) {
    const extracted = extractPlateTailDigit(val);
    setCfg((prev) => ({
      ...prev,
      plateText: val,
      myTailDigit: extracted !== null ? extracted : prev.myTailDigit,
    }));
  }

  function updateRuleDay(idx: number, val: string) {
    setCfg((prev) => {
      const next = [...prev.rules] as WeekdayLimitRules;
      next[idx] = val;
      return { ...prev, rules: next };
    });
  }

  return (
    <SimpleGrid as="main" columns={{ base: 1, lg: 2 }} gap={{ base: "4", lg: "5" }} alignItems="start">
      {/* Left: Live InkVM Preview */}
      <Card.Root bg="bg.surface" borderColor="border.card" rounded="lg">
        <Card.Body p="4" gap="3.5">
          <HStack justify="space-between" gap="2" flexWrap="wrap">
            <HStack gap="2">
              <Icon boxSize="15px" color="brand.solid">
                <LuCar />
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
              <Button
                size="xs"
                h="8"
                variant="outline"
                rounded="md"
                fontFamily="mono"
                onClick={() => setPreviewDate(todayIsoStr())}
              >
                今天
              </Button>
            </HStack>

            <SimpleGrid columns={7} gap="1">
              {DISPLAY_DAYS.map((d) => {
                const isRestricted = getDigitsForWeekday(d, cfg.rules).includes(cfg.myTailDigit);
                const isSelected = previewWday === d;
                return (
                  <Button
                    key={d}
                    size="2xs"
                    h="7"
                    px="1"
                    rounded="md"
                    fontFamily="mono"
                    variant={isSelected ? "solid" : "outline"}
                    colorPalette={isRestricted ? "red" : isSelected ? "gray" : "gray"}
                    onClick={() => setPreviewDate(isoDateForWeekday(d))}
                    title={isRestricted ? `${WEEKDAY_SHORT[d]}限行你的尾号 ${cfg.myTailDigit}` : `${WEEKDAY_SHORT[d]}可通行`}
                  >
                    {WEEKDAY_SHORT[d]}
                    {isRestricted ? "·限" : ""}
                  </Button>
                );
              })}
            </SimpleGrid>
          </Stack>

          <InkAppStatsCard packed={packed} simResult={simResult} tzOffsetMin={tzOffsetMin} assetUnit="天" />
        </Card.Body>
      </Card.Root>

      {/* Right: Plate & Restriction Rule Config */}
      <Card.Root bg="bg.surface" borderColor="border.card" rounded="lg">
        <Card.Body p="4" gap="3.5">
          <Heading as="h2" fontFamily="serif" size="sm" fontWeight="semibold">
            车辆与限行规则配置
          </Heading>

          <SimpleGrid columns={{ base: 1, sm: 2 }} gap="3">
            <Field.Root>
              <Field.Label fontSize="xs" color="fg.muted">
                我的车牌号（自动提取尾号）
              </Field.Label>
              <Input
                size="sm"
                rounded="md"
                bg="bg.inset"
                fontFamily="mono"
                maxLength={12}
                value={cfg.plateText}
                placeholder="例如：川A·12346"
                onChange={(e) => handlePlateInputChange(e.target.value)}
              />
            </Field.Root>

            <Field.Root>
              <Field.Label fontSize="xs" color="fg.muted">
                城市名称（选填）
              </Field.Label>
              <Input
                size="sm"
                rounded="md"
                bg="bg.inset"
                maxLength={6}
                value={cfg.cityLabel}
                placeholder="例如：成都 / 北京"
                onChange={(e) => updateCfg({ cityLabel: e.target.value })}
              />
            </Field.Root>
          </SimpleGrid>

          <Stack gap="1.5">
            <Text fontSize="xs" color="fg.muted">
              我的限行尾号（车牌末位为字母时可手动指定）
            </Text>
            <SimpleGrid columns={10} gap="1">
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((digit) => (
                <Button
                  key={digit}
                  size="xs"
                  h="7"
                  px="0"
                  rounded="md"
                  fontFamily="mono"
                  variant={cfg.myTailDigit === digit ? "solid" : "outline"}
                  colorPalette={cfg.myTailDigit === digit ? "red" : "gray"}
                  onClick={() => updateCfg({ myTailDigit: digit })}
                >
                  {digit}
                </Button>
              ))}
            </SimpleGrid>
          </Stack>

          <Stack gap="2">
            <HStack justify="space-between" gap="2" flexWrap="wrap">
              <Text fontSize="xs" color="fg.muted">
                周一 ~ 周五限行尾号规则（周六日默认不限行）
              </Text>
              <Button
                size="2xs"
                h="6"
                variant="outline"
                fontFamily="mono"
                onClick={() => updateCfg({ rules: rotateLimitRules(cfg.rules) })}
                title="将周一至周五限行尾号顺延轮换一轮（适用于京津季度轮换）"
              >
                <Icon boxSize="11px">
                  <LuRefreshCw />
                </Icon>
                顺延轮换
              </Button>
            </HStack>

            <HStack gap="1" flexWrap="wrap">
              {PLATE_CITY_PRESETS.map((preset) => (
                <Button
                  key={preset.id}
                  size="2xs"
                  h="6"
                  variant="outline"
                  fontFamily="mono"
                  onClick={() => updateCfg({ rules: [...preset.rules] as WeekdayLimitRules })}
                >
                  {preset.label}
                </Button>
              ))}
            </HStack>

            <SimpleGrid columns={5} gap="1.5">
              {(["周一", "周二", "周三", "周四", "周五"] as const).map((label, idx) => {
                const hit = getDigitsForWeekday(idx + 1, cfg.rules).includes(cfg.myTailDigit);
                return (
                  <Stack key={label} gap="1">
                    <Text
                      fontSize="11px"
                      fontFamily="mono"
                      fontWeight={hit ? "bold" : "medium"}
                      color={hit ? "red.fg" : "fg.muted"}
                      textAlign="center"
                    >
                      {label}
                      {hit ? "·限" : ""}
                    </Text>
                    <Input
                      size="xs"
                      textAlign="center"
                      fontFamily="mono"
                      rounded="md"
                      bg={hit ? "red.subtle" : "bg.inset"}
                      borderColor={hit ? "red.emphasized" : undefined}
                      value={cfg.rules[idx]}
                      placeholder="1,6"
                      onChange={(e) => updateRuleDay(idx, e.target.value)}
                    />
                  </Stack>
                );
              })}
            </SimpleGrid>
          </Stack>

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
            appLabel="车辆限行提醒"
            onDeploy={() => void deploy.deployBundle(packed.bundle, "车辆限行提醒")}
            onDownload={() =>
              deploy.downloadBundle(packed.bundle, `inkapp-plate-limit-${activeScreen.id}-${cfg.orientation}.inkapp`)
            }
          />
        </Card.Body>
      </Card.Root>
    </SimpleGrid>
  );
}
