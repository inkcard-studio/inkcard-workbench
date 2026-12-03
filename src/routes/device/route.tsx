import {
  Badge,
  Box,
  Button,
  Card,
  HStack,
  Heading,
  Icon,
  IconButton,
  SimpleGrid,
  Stack,
  Switch,
  Text,
} from "@chakra-ui/react";
import { useTheme } from "next-themes";
import { useMemo, useState } from "react";
import { LuCheck, LuCopy, LuMonitor, LuMoon, LuPencil, LuRefreshCw, LuSun, LuTrash2 } from "react-icons/lu";
import { DeviceAliasDialog } from "~/components/device-alias-dialog";
import { SocialLinks } from "~/components/social-links";
import { openConfirmDialog } from "~/components/ui/confirm-dialog";
import { toaster } from "~/components/ui/toaster";
import { PWA_UPDATE_TOAST_ID } from "~/components/web-update-notice";
import { formatDeviceWithRaw } from "~/features/app-state/device-aliases";
import { useApp } from "~/features/app-state/use-app";
import { applyPwaUpdate, checkForPwaUpdate } from "~/infra/pwa/update";

const SHOW_DEV_ACTIONS = import.meta.env.DEV;

const THEME_OPTIONS = [
  { value: "light", label: "浅色", icon: LuSun },
  { value: "dark", label: "深色", icon: LuMoon },
  { value: "system", label: "跟随系统", icon: LuMonitor },
] as const;

export function DevicePage() {
  const { theme = "light", setTheme } = useTheme();
  const {
    state,
    setFlip180,
    savingFlip180,
    setAutoSyncTime,
    screenProfile,
    ble,
    bleConnected,
    isVirtualDevice,
    bleName,
    deviceAlias,
    getDeviceAlias,
    setDeviceAlias,
    removeDeviceAlias,
    battery,
    firmwareVersion,
    bleLog,
    uploading,
  } = useApp();
  const canSendBle = bleConnected && !isVirtualDevice;

  const [copiedLog, setCopiedLog] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [aliasDialogTarget, setAliasDialogTarget] = useState<string | null>(null);
  const browserCaps = useMemo(() => {
    if (typeof navigator === "undefined") return { ble: false, serial: false };
    const nav = navigator as Navigator & { bluetooth?: unknown; serial?: unknown };
    return { ble: Boolean(nav.bluetooth), serial: Boolean(nav.serial) };
  }, []);

  function handleRemoveDeviceAlias(rawName: string, alias: string) {
    void openConfirmDialog({
      title: `确认删除设备备注「${alias}」？`,
      description: `将移除设备 ${rawName} 的本地备注名称，设备本身不受影响。`,
      confirmLabel: "确认删除",
      confirmColorPalette: "red",
      onConfirm: () => removeDeviceAlias(rawName),
    });
  }

  const savedAliases = Object.entries(state.deviceAliases);
  const currentBadgeLabel = formatDeviceWithRaw(bleName, deviceAlias, "已连接");

  async function handleCopyBleLog() {
    if (!bleLog) return;
    try {
      await navigator.clipboard.writeText(bleLog);
      setCopiedLog(true);
      toaster.create({ title: "蓝牙日志已复制到剪贴板", type: "success", duration: 1800, closable: true });
      setTimeout(() => setCopiedLog(false), 1500);
    } catch (err) {
      console.warn("Non-fatal error:", err);
      toaster.create({ title: "复制失败，请检查剪贴板权限", type: "error", duration: 2500, closable: true });
    }
  }

  async function handleCheckUpdate() {
    if (checkingUpdate) return;
    setCheckingUpdate(true);
    try {
      const result = await checkForPwaUpdate();
      if (result === "updated") {
        toaster.create({
          id: PWA_UPDATE_TOAST_ID,
          type: "info",
          title: "发现新版本",
          description: "新版本资源已下载完成，点击刷新即可立即启用",
          duration: Infinity,
          closable: true,
          action: {
            label: "立即刷新",
            onClick: () => {
              if (uploading) {
                toaster.create({
                  title: "蓝牙传输中，请等待刷图完成后再刷新",
                  type: "warning",
                  duration: 2800,
                  closable: true,
                });
                return;
              }
              void applyPwaUpdate();
            },
          },
        });
      } else if (result === "dev") {
        toaster.create({
          title: `当前为本地开发模式（v${__APP_VERSION__}）`,
          type: "info",
          duration: 2400,
          closable: true,
        });
      } else if (result === "unsupported") {
        toaster.create({
          title: "当前浏览器环境未启用 Service Worker 离线更新",
          type: "info",
          duration: 2600,
          closable: true,
        });
      } else if (result === "latest") {
        toaster.create({
          title: `当前已是最新版本（v${__APP_VERSION__}）`,
          type: "success",
          duration: 2400,
          closable: true,
        });
      } else {
        toaster.create({
          title: "检查更新失败，请检查网络连接后重试",
          type: "error",
          duration: 3000,
          closable: true,
        });
      }
    } finally {
      setCheckingUpdate(false);
    }
  }

  return (
    <SimpleGrid as="main" columns={{ base: 1, lg: 2 }} gap={{ base: "4", lg: "5" }} alignItems="stretch">
      <Card.Root bg="bg.surface" borderColor="border.card" rounded="lg" h="full">
        <Card.Body p="4" gap="3">
          <HStack justify="space-between" gap="2">
            <Heading as="h2" fontFamily="serif" size="sm" fontWeight="semibold">
              设备与外观设置
            </Heading>
            {bleConnected && (
              <Badge size="xs" variant="subtle" colorPalette="green" fontFamily="mono" rounded="sm" maxW="65%" truncate>
                {currentBadgeLabel}
                {battery ? ` · ${(battery.mv / 1000).toFixed(2)}V (${battery.pct}%)` : ""}
              </Badge>
            )}
          </HStack>

          <HStack justify="space-between" rounded="md" borderWidth="1px" borderColor="border.card" bg="bg.inset" p="3">
            <Text fontSize="xs" fontWeight="medium">
              屏幕规格（硬件自动识别）
            </Text>
            <Badge
              size="xs"
              variant="outline"
              colorPalette={bleConnected ? "red" : "gray"}
              fontFamily="mono"
              rounded="sm"
            >
              {bleConnected ? screenProfile.label : "未连接"}
            </Badge>
          </HStack>

          <HStack justify="space-between" rounded="md" borderWidth="1px" borderColor="border.card" bg="bg.inset" p="3">
            <Text fontSize="xs" fontWeight="medium">
              固件版本
            </Text>
            <Badge
              size="xs"
              variant="outline"
              colorPalette={bleConnected && firmwareVersion ? "green" : "gray"}
              fontFamily="mono"
              rounded="sm"
            >
              {bleConnected ? firmwareVersion || "未读取" : "未连接"}
            </Badge>
          </HStack>

          <Stack gap="2" rounded="md" borderWidth="1px" borderColor="border.card" bg="bg.inset" p="3">
            <HStack justify="space-between" gap="2">
              <Stack gap="0.5" minW="0">
                <Text fontSize="xs" fontWeight="medium">
                  设备备注名称
                </Text>
                <Text fontSize="11px" color="fg.subtle">
                  {canSendBle && bleName
                    ? deviceAlias
                      ? `${deviceAlias} (${bleName})`
                      : `未设置 · ${bleName}`
                    : isVirtualDevice
                      ? "虚拟测试设备不支持设置备注名称"
                      : "仅保存在本机浏览器，不修改设备蓝牙名称"}
                </Text>
              </Stack>
              {canSendBle && bleName && (
                <Button
                  size="xs"
                  h="7"
                  px="2.5"
                  rounded="md"
                  fontFamily="mono"
                  variant="outline"
                  flexShrink={0}
                  onClick={() => setAliasDialogTarget(bleName)}
                >
                  <Icon boxSize="12px">
                    <LuPencil />
                  </Icon>
                  {deviceAlias ? "修改备注" : "设置备注"}
                </Button>
              )}
            </HStack>

            {savedAliases.length > 0 && (
              <Stack gap="1.5" pt="2" borderTopWidth="1px" borderColor="border.card">
                <Text fontSize="11px" fontWeight="medium" color="fg.muted">
                  已保存的设备备注（{savedAliases.length}）
                </Text>
                {savedAliases.map(([rawName, alias]) => {
                  const isCurrent = canSendBle && bleName === rawName;
                  return (
                    <HStack
                      key={rawName}
                      justify="space-between"
                      gap="2"
                      rounded="sm"
                      borderWidth="1px"
                      borderColor="border.card"
                      bg="bg.surface"
                      px="2.5"
                      py="1.5"
                    >
                      <HStack gap="2" minW="0" flex="1">
                        <Text fontSize="xs" fontWeight="semibold" truncate>
                          {alias}
                        </Text>
                        <Text fontFamily="mono" fontSize="11px" color="fg.muted" flexShrink={0}>
                          {rawName}
                        </Text>
                        {isCurrent && (
                          <Badge size="xs" variant="subtle" colorPalette="green" fontFamily="mono" rounded="sm">
                            当前
                          </Badge>
                        )}
                      </HStack>
                      <HStack gap="1" flexShrink={0}>
                        <IconButton
                          aria-label={`编辑 ${rawName} 备注`}
                          title="编辑备注"
                          size="2xs"
                          h="6"
                          w="6"
                          variant="ghost"
                          color="fg.muted"
                          onClick={() => setAliasDialogTarget(rawName)}
                        >
                          <Icon boxSize="12px">
                            <LuPencil />
                          </Icon>
                        </IconButton>
                        <IconButton
                          aria-label={`删除 ${rawName} 备注`}
                          title="删除备注"
                          size="2xs"
                          h="6"
                          w="6"
                          variant="ghost"
                          color="fg.muted"
                          _hover={{ color: "red.500" }}
                          onClick={() => handleRemoveDeviceAlias(rawName, alias)}
                        >
                          <Icon boxSize="12px">
                            <LuTrash2 />
                          </Icon>
                        </IconButton>
                      </HStack>
                    </HStack>
                  );
                })}
              </Stack>
            )}
          </Stack>

          <HStack
            justify="space-between"
            gap="3"
            rounded="md"
            borderWidth="1px"
            borderColor="border.card"
            bg="bg.inset"
            p="3"
            opacity={canSendBle ? 1 : 0.7}
          >
            <Stack gap="0.5" minW="0">
              <Text fontSize="xs" fontWeight="medium">
                画面 180° 上下翻转（适应支架方向）
              </Text>
              {!canSendBle && (
                <Text fontSize="11px" color="fg.subtle">
                  {isVirtualDevice ? "虚拟测试设备不支持修改设备级翻转设置" : "连接真实设备后可调整（直接保存至设备）"}
                </Text>
              )}
            </Stack>
            <Switch.Root
              size="sm"
              colorPalette="red"
              disabled={!canSendBle || savingFlip180 || uploading}
              checked={canSendBle ? state.flip180 : false}
              onCheckedChange={(e) => setFlip180(e.checked)}
            >
              <Switch.HiddenInput />
              <Switch.Control>
                <Switch.Thumb />
              </Switch.Control>
            </Switch.Root>
          </HStack>

          <HStack
            justify="space-between"
            gap="3"
            rounded="md"
            borderWidth="1px"
            borderColor="border.card"
            bg="bg.inset"
            p="3"
          >
            <Stack gap="0.5" minW="0">
              <Text fontSize="xs" fontWeight="medium">
                连接时自动校时
              </Text>
              <Text fontSize="11px" color="fg.subtle">
                开启后，每次连接真实设备自动将本机时间同步至卡片（默认关闭）
              </Text>
            </Stack>
            <Switch.Root
              size="sm"
              colorPalette="red"
              checked={state.autoSyncTime}
              onCheckedChange={(e) => setAutoSyncTime(e.checked)}
            >
              <Switch.HiddenInput />
              <Switch.Control>
                <Switch.Thumb />
              </Switch.Control>
            </Switch.Root>
          </HStack>
        </Card.Body>
      </Card.Root>

      <Card.Root bg="bg.surface" borderColor="border.card" rounded="lg" h="full">
        <Card.Body p="4" gap="3" display="flex" flexDirection="column">
          <HStack justify="space-between" gap="2" flexWrap="wrap">
            <Heading as="h2" fontFamily="serif" size="sm" fontWeight="semibold">
              蓝牙通信日志
            </Heading>
            <HStack gap="1.5">
              <Button
                size="xs"
                h="7"
                rounded="md"
                fontFamily="mono"
                variant="outline"
                disabled={!canSendBle}
                onClick={() => ble.readDeviceInfo()}
              >
                <Icon boxSize="12px">
                  <LuRefreshCw />
                </Icon>
                读取电量与信息
              </Button>
              <Button
                size="xs"
                h="7"
                rounded="md"
                fontFamily="mono"
                variant="outline"
                disabled={!bleLog}
                onClick={() => void handleCopyBleLog()}
              >
                <Icon boxSize="12px" color={copiedLog ? "green.500" : undefined}>
                  {copiedLog ? <LuCheck /> : <LuCopy />}
                </Icon>
                {copiedLog ? "已复制" : "复制"}
              </Button>
            </HStack>
          </HStack>

          <Box flex="1" minH={{ base: "48", lg: "0" }} position="relative">
            <Box
              position={{ base: "static", lg: "absolute" }}
              inset={{ lg: "0" }}
              minH={{ base: "48", lg: "0" }}
              maxH={{ base: "60", lg: "none" }}
              overflow="auto"
              rounded="md"
              borderWidth="1px"
              borderColor="border.card"
              bg="bg.inset"
              p="3"
              fontFamily="mono"
              fontSize="11px"
              lineHeight="relaxed"
              color="fg.muted"
              whiteSpace="pre"
            >
              {bleLog || "暂无日志"}
            </Box>
          </Box>

          {SHOW_DEV_ACTIONS && (
            <HStack justify="space-between" gap="2" pt="1">
              <HStack gap="1.5">
                <Badge size="xs" variant="subtle" colorPalette="orange" fontFamily="mono" rounded="sm">
                  DEV
                </Badge>
                <Text fontSize="11px" color="fg.subtle">
                  {canSendBle ? "开发模式硬件测试指令" : "连接真实设备后可执行"}
                </Text>
              </HStack>
              <Button
                size="xs"
                h="7"
                rounded="md"
                fontFamily="mono"
                variant="outline"
                colorPalette="red"
                disabled={!canSendBle}
                onClick={() => ble.triggerLowBatteryScreen()}
              >
                预览低电提示页
              </Button>
            </HStack>
          )}
        </Card.Body>
      </Card.Root>

      <Card.Root bg="bg.surface" borderColor="border.card" rounded="lg" h="full">
        <Card.Body p="4" gap="3" justifyContent="space-between">
          <Stack gap="2.5">
            <Heading as="h2" fontFamily="serif" size="sm" fontWeight="semibold">
              界面外观
            </Heading>
            <Text fontSize="xs" color="fg.muted">
              切换工作台的浅色、深色或跟随系统外观（仅影响当前浏览器界面）。
            </Text>
            <SimpleGrid columns={3} gap="2" pt="0.5">
              {THEME_OPTIONS.map((opt) => {
                const active = theme === opt.value;
                const OptIcon = opt.icon;
                return (
                  <Button
                    key={opt.value}
                    size="xs"
                    h="8"
                    rounded="md"
                    fontFamily="mono"
                    variant={active ? "solid" : "outline"}
                    colorPalette={active ? "red" : "gray"}
                    onClick={() => setTheme(opt.value)}
                  >
                    <Icon boxSize="13px">
                      <OptIcon />
                    </Icon>
                    {opt.label}
                  </Button>
                );
              })}
            </SimpleGrid>
          </Stack>
        </Card.Body>
      </Card.Root>

      <Card.Root bg="bg.surface" borderColor="border.card" rounded="lg" h="full">
        <Card.Body p="4" gap="3" justifyContent="space-between">
          <Stack gap="2.5">
            <HStack justify="space-between" gap="2" flexWrap="wrap">
              <HStack gap="2">
                <Heading as="h2" fontFamily="serif" size="sm" fontWeight="semibold">
                  关于 InkCard
                </Heading>
                <Badge size="xs" variant="outline" fontFamily="mono" rounded="sm">
                  v{__APP_VERSION__}
                </Badge>
              </HStack>
              <Button
                size="xs"
                h="7"
                rounded="md"
                fontFamily="mono"
                variant="outline"
                loading={checkingUpdate}
                loadingText="检查中"
                onClick={() => void handleCheckUpdate()}
              >
                <Icon boxSize="12px">
                  <LuRefreshCw />
                </Icon>
                检查更新
              </Button>
            </HStack>
            <Text fontSize="xs" lineHeight="relaxed" color="fg.muted">
              InkCard 是面向多硬件黑白红三色墨水屏价签（2.13&quot; / 2.9&quot;）的离线卡片助手，内置 15
              套实用与创意模板，所有数据仅保存在本机浏览器中。
            </Text>
            <Stack gap="1.5" rounded="md" borderWidth="1px" borderColor="border.card" bg="bg.inset" p="2.5">
              <HStack justify="space-between" gap="2" flexWrap="wrap">
                <Text fontSize="11px" fontWeight="medium" color="fg.muted">
                  当前浏览器能力
                </Text>
                <HStack gap="1.5">
                  <Badge
                    size="xs"
                    variant="subtle"
                    colorPalette={browserCaps.ble ? "green" : "red"}
                    fontFamily="mono"
                    rounded="sm"
                  >
                    Web Bluetooth {browserCaps.ble ? "支持" : "不支持"}
                  </Badge>
                  <Badge
                    size="xs"
                    variant="subtle"
                    colorPalette={browserCaps.serial ? "green" : "gray"}
                    fontFamily="mono"
                    rounded="sm"
                  >
                    Web Serial {browserCaps.serial ? "支持" : "不支持"}
                  </Badge>
                </HStack>
              </HStack>
              <Text fontSize="11px" lineHeight="1.5" color="fg.subtle">
                桌面 / Android 推荐 Chrome 或 Edge；iOS / iPadOS 请在 Safari 启用 beacio 插件或使用 SHX Browser（iOS
                主屏幕 PWA 无法启用蓝牙插件）。
              </Text>
            </Stack>
          </Stack>
          <SocialLinks align="left" />
        </Card.Body>
      </Card.Root>

      <DeviceAliasDialog
        open={aliasDialogTarget !== null}
        rawName={aliasDialogTarget ?? ""}
        initialAlias={aliasDialogTarget ? getDeviceAlias(aliasDialogTarget) : ""}
        onClose={() => setAliasDialogTarget(null)}
        onSave={setDeviceAlias}
      />
    </SimpleGrid>
  );
}
