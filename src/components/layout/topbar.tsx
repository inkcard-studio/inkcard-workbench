import {
  Badge,
  Box,
  Button,
  Flex,
  HStack,
  Heading,
  Icon,
  IconButton,
  Popover,
  Portal,
  SimpleGrid,
  Stack,
  Text,
} from "@chakra-ui/react";
import { useState } from "react";
import {
  LuBatteryCharging,
  LuChevronDown,
  LuChevronLeft,
  LuCpu,
  LuLayoutGrid,
  LuMonitor,
  LuPencil,
  LuPower,
  LuSettings,
  LuSmartphone,
  LuWrench,
} from "react-icons/lu";
import { useLocation, useNavigate, useParams } from "react-router";
import { DeviceAliasDialog } from "~/components/device-alias-dialog";
import { Tooltip } from "~/components/ui/tooltip";
import { useApp } from "~/features/app-state/use-app";
import { getCardById } from "~/features/cards";
import { getInkAppByPath } from "~/features/inkapps/registry";

const NAV_TABS = [
  { to: "/", label: "卡片", icon: LuLayoutGrid, match: (p: string) => p === "/" || p.startsWith("/cards/") },
  { to: "/apps", label: "应用", icon: LuCpu, match: (p: string) => p === "/apps" || p.startsWith("/apps/") },
  { to: "/tools", label: "硬件工具", icon: LuWrench, match: (p: string) => p === "/tools" || p.startsWith("/tools/") },
  { to: "/device", label: "设备", icon: LuSmartphone, match: (p: string) => p === "/device" },
] as const;

export function Topbar() {
  const { pathname } = useLocation();
  const { templateId } = useParams();
  const navigate = useNavigate();
  const {
    ble,
    bleConnected,
    bleConnecting,
    isVirtualDevice,
    setVirtualScreenSize,
    setVirtualFirmwareVersion,
    disconnectDevice,
    bleName,
    deviceAlias,
    deviceDisplayName,
    setDeviceAlias,
    battery,
    firmwareVersion,
    screenProfile,
  } = useApp();
  const [devicePopoverOpen, setDevicePopoverOpen] = useState(false);
  const [aliasDialogOpen, setAliasDialogOpen] = useState(false);

  const isTopLevel = pathname === "/" || pathname === "/apps" || pathname === "/tools" || pathname === "/device";
  const isAppSubRoute = pathname.startsWith("/apps/");
  const isToolSubRoute = pathname.startsWith("/tools/");
  const isToolsSection = pathname === "/tools" || isToolSubRoute;

  let pageTitle = "";
  const inkAppMeta = getInkAppByPath(pathname);
  if (inkAppMeta) {
    pageTitle = inkAppMeta.shortTitle;
  } else if (pathname === "/tools/ota") {
    pageTitle = "Telink BLE OTA 升级";
  } else if (pathname === "/tools/sws") {
    pageTitle = "SWS 串口单线烧录器";
  } else if (pathname === "/tools/uart") {
    pageTitle = "BLE-UART 双通道上位机";
  } else if (templateId) {
    pageTitle = getCardById(templateId)?.title ?? "编辑卡片";
  }

  const blePalette = bleConnected ? (battery?.low ? "red" : "green") : bleConnecting ? "orange" : "red";

  function handleDisconnect() {
    setDevicePopoverOpen(false);
    void disconnectDevice();
  }

  function handleGoDevice() {
    setDevicePopoverOpen(false);
    void navigate("/device");
  }

  function handleOpenAliasDialog() {
    setDevicePopoverOpen(false);
    setAliasDialogOpen(true);
  }

  return (
    <Box
      as="header"
      className="topbar-safe"
      position="sticky"
      top="0"
      zIndex={40}
      w="full"
      px={{ base: "0", md: "4", lg: "6" }}
      borderBottomWidth="1px"
      borderColor="border.card"
      bg="bg.nav"
    >
      <Flex
        mx="auto"
        maxW="1120px"
        h="57px"
        align="center"
        justify="space-between"
        gap="2"
        px={{ base: "3", sm: "5", lg: "8" }}
        borderInlineWidth={{ base: "0", md: "1px" }}
        borderColor="border.card"
        position="relative"
      >
        {/* Top seam diamond markers sit on header's own bottom border so they are never clipped */}
        <Box
          display={{ base: "none", md: "block" }}
          position="absolute"
          bottom="-3.5px"
          left="-3.5px"
          zIndex={1}
          boxSize="6px"
          transform="rotate(45deg)"
          borderWidth="1px"
          borderColor="border.emphasized"
          bg="bg.surface"
          pointerEvents="none"
        />
        <Box
          display={{ base: "none", md: "block" }}
          position="absolute"
          bottom="-3.5px"
          right="-3.5px"
          zIndex={1}
          boxSize="6px"
          transform="rotate(45deg)"
          borderWidth="1px"
          borderColor="border.emphasized"
          bg="bg.surface"
          pointerEvents="none"
        />

        <HStack minW="0" gap="5">
          {isTopLevel ? (
            <HStack minW="0" gap="2.5">
              <Flex
                boxSize="7"
                flexShrink={0}
                align="center"
                justify="center"
                rounded="md"
                bg="brand.solid"
                color="white"
                fontFamily="mono"
                fontSize="10px"
                fontWeight="bold"
                letterSpacing="wider"
              >
                INK
              </Flex>
              <Heading as="h1" fontFamily="serif" size="md" fontWeight="semibold" letterSpacing="-0.02em" truncate>
                InkCard
              </Heading>
            </HStack>
          ) : (
            <HStack minW="0" gap="2">
              <IconButton
                aria-label="返回"
                title="返回"
                size="xs"
                h="7"
                w="7"
                variant="ghost"
                onClick={() => navigate(isToolSubRoute ? "/tools" : isAppSubRoute ? "/apps" : "/")}
              >
                <Icon boxSize="17px">
                  <LuChevronLeft />
                </Icon>
              </IconButton>
              <Heading as="h1" fontFamily="serif" size="sm" fontWeight="semibold" truncate>
                {pageTitle}
              </Heading>
            </HStack>
          )}

          {/* Zed.dev-style flat top navigation links (no segmented pill container) */}
          {isTopLevel && (
            <HStack as="nav" aria-label="主导航" display={{ base: "none", md: "flex" }} gap="1" h="57px">
              {NAV_TABS.map((tab) => {
                const active = tab.match(pathname);
                return (
                  <Button
                    key={tab.to}
                    variant="plain"
                    h="57px"
                    px="3"
                    rounded="none"
                    fontSize="sm"
                    fontWeight={active ? "semibold" : "normal"}
                    color={active ? "fg" : "fg.muted"}
                    position="relative"
                    _hover={{ color: "fg" }}
                    _after={
                      active
                        ? {
                            content: '""',
                            position: "absolute",
                            left: "3",
                            right: "3",
                            bottom: "0",
                            h: "2px",
                            bg: "brand.solid",
                          }
                        : undefined
                    }
                    onClick={() => navigate(tab.to)}
                  >
                    {tab.label}
                  </Button>
                );
              })}
            </HStack>
          )}
        </HStack>

        <HStack flexShrink={0} gap="1.5">
          {!isToolsSection &&
            (bleConnected ? (
              <Popover.Root
                open={devicePopoverOpen}
                onOpenChange={(e) => setDevicePopoverOpen(e.open)}
                positioning={{ placement: "bottom-end", gutter: 8 }}
              >
                <Popover.Trigger asChild>
                  <Button
                    size="xs"
                    h="7"
                    rounded="md"
                    fontFamily="mono"
                    variant="subtle"
                    colorPalette={blePalette}
                    px="2.5"
                    title={deviceAlias ? `${deviceAlias} (${bleName})` : bleName || "已连接"}
                  >
                    <Box boxSize="2" rounded="full" flexShrink={0} bg={battery?.low ? "red.500" : "green.500"} />
                    <Text maxW="104px" truncate>
                      {deviceDisplayName || "已连接"}
                    </Text>
                    {battery && (
                      <Badge size="xs" variant="solid" colorPalette={battery.low ? "red" : "green"} rounded="sm">
                        {battery.pct}%
                      </Badge>
                    )}
                    <Icon boxSize="12px" opacity={0.7}>
                      <LuChevronDown />
                    </Icon>
                  </Button>
                </Popover.Trigger>
                <Portal>
                  <Popover.Positioner>
                    <Popover.Content
                      w="276px"
                      rounded="lg"
                      borderWidth="1px"
                      borderColor="border.card"
                      bg="bg.surface"
                      shadow="lg"
                      p="0"
                    >
                      <Popover.Body p="3.5">
                        <Stack gap="3">
                          <HStack justify="space-between" align="flex-start" gap="2">
                            <HStack gap="2" minW="0" align="flex-start">
                              <Box
                                boxSize="2"
                                mt="1.5"
                                rounded="full"
                                flexShrink={0}
                                bg={battery?.low ? "red.500" : "green.500"}
                              />
                              <Box minW="0">
                                <HStack gap="1" minW="0">
                                  <Text fontFamily={deviceAlias ? undefined : "mono"} fontSize="sm" fontWeight="bold" truncate>
                                    {deviceDisplayName || "InkCard"}
                                  </Text>
                                  {!isVirtualDevice && bleName && (
                                    <IconButton
                                      aria-label="编辑设备备注"
                                      title="编辑设备备注"
                                      size="2xs"
                                      h="5"
                                      w="5"
                                      minW="5"
                                      variant="ghost"
                                      color="fg.muted"
                                      onClick={handleOpenAliasDialog}
                                    >
                                      <Icon boxSize="11px">
                                        <LuPencil />
                                      </Icon>
                                    </IconButton>
                                  )}
                                </HStack>
                                {deviceAlias && bleName && (
                                  <Text fontFamily="mono" fontSize="11px" color="fg.muted" truncate>
                                    {bleName}
                                  </Text>
                                )}
                              </Box>
                            </HStack>
                            <Badge
                              size="xs"
                              variant="subtle"
                              colorPalette={isVirtualDevice ? "orange" : "green"}
                              fontFamily="mono"
                              rounded="sm"
                              flexShrink={0}
                            >
                              {isVirtualDevice ? "虚拟测试" : "已连接"}
                            </Badge>
                          </HStack>

                          <Stack gap="2" rounded="md" borderWidth="1px" borderColor="border.card" bg="bg.inset" p="2.5">
                            <HStack justify="space-between" fontSize="xs">
                              <HStack gap="1.5" color="fg.muted">
                                <Icon boxSize="13px">
                                  <LuMonitor />
                                </Icon>
                                <Text>屏幕规格</Text>
                              </HStack>
                              <Text fontFamily="mono" fontWeight="medium">
                                {screenProfile.label}
                              </Text>
                            </HStack>
                            <HStack justify="space-between" fontSize="xs">
                              <HStack gap="1.5" color="fg.muted">
                                <Icon boxSize="13px">
                                  <LuBatteryCharging />
                                </Icon>
                                <Text>电池状态</Text>
                              </HStack>
                              <Text fontFamily="mono" fontWeight="medium" color={battery?.low ? "red.500" : undefined}>
                                {battery ? `${(battery.mv / 1000).toFixed(2)}V · ${battery.pct}%` : "未读取"}
                              </Text>
                            </HStack>
                            <HStack justify="space-between" fontSize="xs">
                              <HStack gap="1.5" color="fg.muted">
                                <Icon boxSize="13px">
                                  <LuCpu />
                                </Icon>
                                <Text>固件版本</Text>
                              </HStack>
                              <Text fontFamily="mono" fontWeight="medium">
                                {firmwareVersion || "未读取"}
                              </Text>
                            </HStack>
                            {import.meta.env.DEV && isVirtualDevice && (
                              <Stack gap="1.5" pt="0.5">
                                <HStack justify="space-between" fontSize="xs">
                                  <Text color="fg.muted">模拟屏幕</Text>
                                  <HStack gap="1">
                                    {(["213", "290"] as const).map((id) => (
                                      <Button
                                        key={id}
                                        size="2xs"
                                        h="5"
                                        px="1.5"
                                        fontFamily="mono"
                                        variant={screenProfile.id === id ? "solid" : "outline"}
                                        colorPalette={screenProfile.id === id ? "red" : "gray"}
                                        onClick={() => setVirtualScreenSize(id)}
                                      >
                                        {id === "213" ? '2.13"' : '2.9"'}
                                      </Button>
                                    ))}
                                  </HStack>
                                </HStack>
                                <HStack justify="space-between" fontSize="xs">
                                  <Text color="fg.muted">模拟固件</Text>
                                  <HStack gap="1">
                                    {(["v1.9", "v2.1.1", "v2.2.0"] as const).map((ver) => (
                                      <Button
                                        key={ver}
                                        size="2xs"
                                        h="5"
                                        px="1.5"
                                        fontFamily="mono"
                                        variant={firmwareVersion === ver ? "solid" : "outline"}
                                        colorPalette={firmwareVersion === ver ? "red" : "gray"}
                                        onClick={() => setVirtualFirmwareVersion(ver)}
                                      >
                                        {ver}
                                      </Button>
                                    ))}
                                  </HStack>
                                </HStack>
                              </Stack>
                            )}
                          </Stack>

                          <SimpleGrid columns={2} gap="2">
                            <Button
                              size="xs"
                              h="7"
                              rounded="md"
                              fontFamily="mono"
                              variant="outline"
                              onClick={handleGoDevice}
                            >
                              <Icon boxSize="12px">
                                <LuSettings />
                              </Icon>
                              设备管理
                            </Button>
                            <Button
                              size="xs"
                              h="7"
                              rounded="md"
                              fontFamily="mono"
                              variant="outline"
                              colorPalette="red"
                              onClick={handleDisconnect}
                            >
                              <Icon boxSize="12px">
                                <LuPower />
                              </Icon>
                              断开连接
                            </Button>
                          </SimpleGrid>
                        </Stack>
                      </Popover.Body>
                    </Popover.Content>
                  </Popover.Positioner>
                </Portal>
              </Popover.Root>
            ) : (
              <Tooltip content="连接 InkCard 蓝牙设备">
                <Button
                  size="xs"
                  h="7"
                  rounded="md"
                  fontFamily="mono"
                  variant={bleConnecting ? "subtle" : "outline"}
                  colorPalette={blePalette}
                  loading={bleConnecting}
                  loadingText="连接中"
                  onClick={() => void ble.toggleConnect()}
                  px="2.5"
                >
                  <Box boxSize="2" rounded="full" flexShrink={0} bg={bleConnecting ? "orange.500" : "brand.solid"} />
                  <Text>连接蓝牙</Text>
                </Button>
              </Tooltip>
            ))}
        </HStack>
      </Flex>

      <DeviceAliasDialog
        open={aliasDialogOpen}
        rawName={bleName}
        initialAlias={deviceAlias}
        onClose={() => setAliasDialogOpen(false)}
        onSave={setDeviceAlias}
      />
    </Box>
  );
}
