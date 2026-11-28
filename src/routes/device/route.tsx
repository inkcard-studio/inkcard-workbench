import { Badge, Box, Button, Card, HStack, Heading, Icon, SimpleGrid, Stack, Switch, Text } from "@chakra-ui/react";
import { useTheme } from "next-themes";
import { useState } from "react";
import { LuCheck, LuCopy, LuMonitor, LuMoon, LuSun } from "react-icons/lu";
import { SocialLinks } from "~/components/social-links";
import { toaster } from "~/components/ui/toaster";
import { useApp } from "~/features/app-state/use-app";

const THEME_OPTIONS = [
  { value: "light", label: "浅色", icon: LuSun },
  { value: "dark", label: "深色", icon: LuMoon },
  { value: "system", label: "跟随系统", icon: LuMonitor },
] as const;

export function DevicePage() {
  const { theme = "light", setTheme } = useTheme();
  const { state, setFlip180, screenProfile, ble, bleConnected, isVirtualDevice, bleName, battery, bleLog } = useApp();
  const canSendBle = bleConnected && !isVirtualDevice;

  const [copiedLog, setCopiedLog] = useState(false);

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

  return (
    <SimpleGrid as="main" columns={{ base: 1, lg: 2 }} gap={{ base: "4", lg: "5" }} alignItems="stretch">
      <Card.Root bg="bg.surface" borderColor="border.card" rounded="lg" h="full">
        <Card.Body p="4" gap="3">
          <HStack justify="space-between" gap="2">
            <Heading as="h2" fontFamily="serif" size="sm" fontWeight="semibold">
              设备与外观设置
            </Heading>
            {bleConnected && (
              <Badge size="xs" variant="subtle" colorPalette="green" fontFamily="mono" rounded="sm">
                {bleName || "已连接"}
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

          <Stack gap="2" rounded="md" borderWidth="1px" borderColor="border.card" bg="bg.inset" p="3">
            <Text fontSize="xs" fontWeight="medium">
              界面外观
            </Text>
            <SimpleGrid columns={3} gap="1.5">
              {THEME_OPTIONS.map((opt) => {
                const active = theme === opt.value;
                const OptIcon = opt.icon;
                return (
                  <Button
                    key={opt.value}
                    size="xs"
                    h="7"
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

          <HStack justify="space-between" rounded="md" borderWidth="1px" borderColor="border.card" bg="bg.inset" p="3">
            <Text fontSize="xs" fontWeight="medium">
              画面 180° 上下翻转（适应支架方向）
            </Text>
            <Switch.Root
              size="sm"
              colorPalette="red"
              checked={state.flip180}
              onCheckedChange={(e) => setFlip180(e.checked)}
            >
              <Switch.HiddenInput />
              <Switch.Control>
                <Switch.Thumb />
              </Switch.Control>
            </Switch.Root>
          </HStack>

          <Stack gap="2">
            <SimpleGrid columns={2} gap="2.5">
              <Button
                size="sm"
                rounded="md"
                fontFamily="mono"
                variant="outline"
                disabled={!canSendBle}
                onClick={() => ble.readDeviceInfo()}
              >
                读取电量与信息
              </Button>
              <Button
                size="sm"
                rounded="md"
                fontFamily="mono"
                variant="outline"
                colorPalette="red"
                disabled={!canSendBle}
                onClick={() => ble.triggerLowBatteryScreen()}
              >
                预览低电提示页
              </Button>
            </SimpleGrid>
            {!canSendBle && (
              <Text fontFamily="mono" fontSize="11px" color="fg.subtle">
                {isVirtualDevice ? "虚拟测试设备不支持真实蓝牙硬件指令" : "请先在顶部连接蓝牙设备以执行硬件指令"}
              </Text>
            )}
          </Stack>
        </Card.Body>
      </Card.Root>

      <Card.Root bg="bg.surface" borderColor="border.card" rounded="lg" h="full">
        <Card.Body p="4" gap="3" display="flex" flexDirection="column">
          <HStack justify="space-between">
            <Heading as="h2" fontFamily="serif" size="sm" fontWeight="semibold">
              蓝牙通信日志
            </Heading>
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

          <Box
            flex="1"
            minH="48"
            maxH={{ base: "60", lg: "280px" }}
            overflowY="auto"
            rounded="md"
            borderWidth="1px"
            borderColor="border.card"
            bg="bg.inset"
            p="3"
            fontFamily="mono"
            fontSize="11px"
            lineHeight="relaxed"
            color="fg.muted"
            whiteSpace="pre-wrap"
            wordBreak="break-all"
          >
            {bleLog || "暂无日志"}
          </Box>
        </Card.Body>
      </Card.Root>

      <Card.Root bg="bg.surface" borderColor="border.card" rounded="lg" h="full" gridColumn={{ lg: "1 / -1" }}>
        <Card.Body p="4" gap="3" justifyContent="space-between">
          <Stack gap="2.5">
            <HStack justify="space-between" gap="2">
              <Heading as="h2" fontFamily="serif" size="sm" fontWeight="semibold">
                关于 InkCard
              </Heading>
              <Badge size="xs" variant="outline" fontFamily="mono" rounded="sm">
                v{__APP_VERSION__}
              </Badge>
            </HStack>
            <Text fontSize="xs" lineHeight="relaxed" color="fg.muted">
              InkCard 是面向多硬件黑白红三色墨水屏价签（2.13&quot; / 2.9&quot;）的离线卡片助手，内置 14
              套实用与创意模板，所有数据仅保存在本机浏览器中。
            </Text>
          </Stack>
          <SocialLinks align="left" />
        </Card.Body>
      </Card.Root>
    </SimpleGrid>
  );
}
