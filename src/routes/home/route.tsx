import {
  Alert,
  Badge,
  Box,
  Button,
  Card,
  Flex,
  HStack,
  Heading,
  Icon,
  IconButton,
  SimpleGrid,
  Spacer,
  Stack,
  Text,
} from "@chakra-ui/react";
import { Fragment, useMemo, useState } from "react";
import {
  LuArrowUpRight,
  LuBluetooth,
  LuBookmark,
  LuCpu,
  LuMonitor,
  LuPencil,
  LuSparkles,
  LuTrash2,
  LuWifiOff,
  LuWrench,
} from "react-icons/lu";
import { Link, useNavigate } from "react-router";
import { DeviceAliasDialog } from "~/components/device-alias-dialog";
import { AppIcon } from "~/components/icon";
import { SocialLinks } from "~/components/social-links";
import { openConfirmDialog } from "~/components/ui/confirm-dialog";
import { useApp } from "~/features/app-state/use-app";
import { CATEGORIES, getCardById, getSupportedCards, isCardSupportedOnScreen } from "~/features/cards";
import { DOT_GRID_STYLES, ZED_CARD_SHADOW } from "~/theme";
import { SCREEN_PROFILES } from "~/types";
import type { CardPlugin, SavedScheme } from "~/types";

const ENABLE_VIRTUAL_DEVICE = import.meta.env.DEV || import.meta.env.VITE_ENABLE_VIRTUAL_DEVICE === "true";

interface SavedSchemeItem {
  tpl: CardPlugin;
  scheme: SavedScheme;
}

function InkCardMockup(props: { connecting: boolean }) {
  const { connecting } = props;
  return (
    <Box
      w="224px"
      rounded="lg"
      borderWidth="1px"
      borderColor="border.emphasized"
      bg="bg.surface"
      p="2.5"
      shadow="xs"
      position="relative"
    >
      <Box rounded="sm" borderWidth="1px" borderColor="#B9BEC8" bg="#FFFFFF" overflow="hidden">
        <Flex bg="#18191D" px="2.5" py="1.5" align="center" justify="space-between">
          <Text fontFamily="mono" fontSize="9px" fontWeight="bold" letterSpacing="widest" color="white">
            INKCARD
          </Text>
          <Text fontFamily="mono" fontSize="8px" color="#EF4444">
            ● BLE 5.0
          </Text>
        </Flex>
        <Stack p="2.5" gap="1.5" textAlign="left">
          <Text fontFamily="mono" fontSize="11px" fontWeight="bold" color="#111111" lineHeight="1.2">
            {connecting ? "PAIRING..." : "READY TO CONNECT"}
          </Text>
          <Box h="1px" bg="#E5E7EB" />
          <HStack justify="space-between" fontFamily="mono" fontSize="8.5px" color="#555863">
            <Text>B / W / R</Text>
            <Text>2.13&quot; · 2.9&quot;</Text>
          </HStack>
        </Stack>
      </Box>
    </Box>
  );
}

export function HomePage() {
  const navigate = useNavigate();
  const {
    state,
    screenProfile,
    ble,
    bleConnected,
    bleConnecting,
    isVirtualDevice,
    connectVirtualDevice,
    disconnectDevice,
    bleName,
    deviceAlias,
    deviceDisplayName,
    setDeviceAlias,
    battery,
    firmwareVersion,
    toastMsg,
    toastKind,
    applyScheme,
    deleteScheme,
  } = useApp();

  const [aliasDialogOpen, setAliasDialogOpen] = useState(false);

  function handleDeleteScheme(tplId: string, schemeId: string, schemeName: string) {
    void openConfirmDialog({
      title: `确认删除方案「${schemeName}」？`,
      description: "删除后该卡片方案将从本机浏览器移除，无法恢复。",
      confirmLabel: "确认删除",
      confirmColorPalette: "red",
      onConfirm: () => deleteScheme(tplId, schemeId),
    });
  }

  const supportedTemplates = useMemo(() => getSupportedCards(screenProfile), [screenProfile]);

  const allSavedSchemes = useMemo<SavedSchemeItem[]>(() => {
    const list: SavedSchemeItem[] = [];
    for (const [tplId, schemes] of Object.entries(state.savedSchemes)) {
      const tpl = getCardById(tplId);
      if (!tpl || !Array.isArray(schemes)) continue;
      if (!isCardSupportedOnScreen(tpl, screenProfile)) continue;
      for (const scheme of schemes) {
        list.push({ tpl, scheme });
      }
    }
    return list;
  }, [state.savedSchemes, screenProfile]);

  function handleOpenScheme(item: SavedSchemeItem) {
    applyScheme(item.tpl, item.scheme);
    void navigate(`/cards/${item.tpl.id}`);
  }

  if (!bleConnected) {
    return (
      <Flex as="main" direction="column" flex="1" w="full" align="center" gap={{ base: "5", md: "6" }} pt={{ md: "6" }}>
        {/* Mobile (< md): Edge-to-edge editorial layout without a nested outer card */}
        <Flex direction="column" w="full" gap="5" display={{ base: "flex", md: "none" }}>
          <Flex
            mx="-3"
            mt="-3.5"
            py="7"
            px="4"
            direction="column"
            align="center"
            justify="center"
            gap="3.5"
            borderBottomWidth="1px"
            borderColor="border.card"
            bg="bg.surface"
            {...DOT_GRID_STYLES}
          >
            <InkCardMockup connecting={bleConnecting} />
            <HStack wrap="wrap" justify="center" gap="1.5">
              {Object.values(SCREEN_PROFILES).map((profile) => (
                <Badge
                  key={profile.id}
                  size="xs"
                  variant="outline"
                  bg="bg.surface"
                  fontFamily="mono"
                  rounded="sm"
                  px="2"
                >
                  <Icon boxSize="11px" mr="1">
                    <LuMonitor />
                  </Icon>
                  {profile.label}
                </Badge>
              ))}
            </HStack>
          </Flex>

          <Stack gap="4" px="1">
            <Stack gap="1.5">
              <Heading as="h2" fontFamily="serif" size="xl" fontWeight="semibold" letterSpacing="-0.02em">
                {bleConnecting ? "正在扫描并连接设备..." : "连接你的墨水屏价签"}
              </Heading>
              <Text fontSize="sm" color="fg.muted" lineHeight="relaxed">
                蓝牙连接后自动识别墨水屏价签型号与分辨率，即刻编辑并无线推送黑白红三色画面。
              </Text>
            </Stack>

            <Button
              w="full"
              h="11"
              size="md"
              colorPalette="red"
              rounded="md"
              fontFamily="mono"
              loading={bleConnecting}
              loadingText="正在连接..."
              onClick={() => void ble.toggleConnect()}
            >
              <Icon boxSize="16px">
                <LuBluetooth />
              </Icon>
              连接蓝牙设备
            </Button>

            {ENABLE_VIRTUAL_DEVICE && (
              <SimpleGrid columns={2} gap="2">
                {Object.values(SCREEN_PROFILES).map((profile) => (
                  <Button
                    key={profile.id}
                    size="sm"
                    h="9"
                    rounded="md"
                    fontFamily="mono"
                    variant="outline"
                    bg="bg.surface"
                    onClick={() => connectVirtualDevice(profile.id)}
                  >
                    <Icon boxSize="13px">
                      <LuMonitor />
                    </Icon>
                    体验虚拟 {profile.shortLabel}
                  </Button>
                ))}
              </SimpleGrid>
            )}

            {toastKind === "err" && toastMsg && (
              <Alert.Root status="error" variant="subtle" rounded="md">
                <Alert.Indicator />
                <Alert.Content>
                  <Alert.Description fontFamily="mono" fontSize="xs">
                    {toastMsg}
                  </Alert.Description>
                </Alert.Content>
              </Alert.Root>
            )}

            <SimpleGrid columns={3} gap="2" pt="1">
              {[
                { icon: LuCpu, label: "自动识屏" },
                { icon: LuSparkles, label: "三色抖动" },
                { icon: LuWifiOff, label: "离线可用" },
              ].map((feat) => {
                const FeatIcon = feat.icon;
                return (
                  <Flex
                    key={feat.label}
                    direction="column"
                    align="center"
                    gap="1"
                    rounded="md"
                    borderWidth="1px"
                    borderColor="border.card"
                    bg="bg.surface"
                    py="2.5"
                    px="2"
                  >
                    <Icon boxSize="14px" color="brand.solid">
                      <FeatIcon />
                    </Icon>
                    <Text fontFamily="mono" fontSize="11px" color="fg.muted">
                      {feat.label}
                    </Text>
                  </Flex>
                );
              })}
            </SimpleGrid>

            <Flex
              asChild
              align="center"
              justify="space-between"
              gap="3"
              rounded="md"
              borderWidth="1px"
              borderColor="border.card"
              bg="bg.surface"
              px="3.5"
              py="3"
              transition="border-color 0.15s"
              _hover={{ borderColor: "border.emphasized" }}
            >
              <Link to="/tools">
                <HStack gap="2.5" minW="0">
                  <Flex
                    boxSize="8"
                    flexShrink={0}
                    align="center"
                    justify="center"
                    rounded="md"
                    bg="bg.inset"
                    borderWidth="1px"
                    borderColor="border.card"
                    color="fg.muted"
                  >
                    <Icon boxSize="14px">
                      <LuWrench />
                    </Icon>
                  </Flex>
                  <Box minW="0">
                    <Text fontSize="xs" fontWeight="semibold">
                      硬件工具箱
                    </Text>
                    <Text fontSize="11px" color="fg.muted" truncate>
                      无线 OTA 升级 · SWS 线刷 · 串口调试
                    </Text>
                  </Box>
                </HStack>
                <Icon boxSize="14px" color="fg.subtle" flexShrink={0}>
                  <LuArrowUpRight />
                </Icon>
              </Link>
            </Flex>
          </Stack>
        </Flex>

        {/* Desktop (md+): Flanked serif heading + framed showcase card + bottom-pinned footer */}
        <Flex display={{ base: "none", md: "flex" }} w="full" align="center" justify="center" gap="5">
          <Box
            flex="1"
            h="1px"
            bg="border.emphasized"
            position="relative"
            _after={{
              content: '""',
              position: "absolute",
              right: 0,
              top: "50%",
              transform: "translateY(-50%)",
              h: "5",
              w: "1px",
              bg: "border.emphasized",
            }}
          />
          <Heading
            as="h2"
            fontFamily="serif"
            fontWeight="medium"
            fontSize="2xl"
            letterSpacing="0.02em"
            textAlign="center"
          >
            {bleConnecting ? "正在扫描 InkCard 设备..." : "为墨水屏价签而生"}
          </Heading>
          <Box
            flex="1"
            h="1px"
            bg="border.emphasized"
            position="relative"
            _after={{
              content: '""',
              position: "absolute",
              left: 0,
              top: "50%",
              transform: "translateY(-50%)",
              h: "5",
              w: "1px",
              bg: "border.emphasized",
            }}
          />
        </Flex>

        <Card.Root
          display={{ base: "none", md: "flex" }}
          w="full"
          maxW="560px"
          bg="bg.surface"
          borderColor="border.card"
          rounded="lg"
          overflow="hidden"
          {...ZED_CARD_SHADOW}
        >
          <Flex
            direction="column"
            align="center"
            justify="center"
            gap="3.5"
            py="9"
            px="5"
            borderBottomWidth="1px"
            borderColor="border.card"
            {...DOT_GRID_STYLES}
          >
            <InkCardMockup connecting={bleConnecting} />
            <HStack wrap="wrap" justify="center" gap="1.5">
              {Object.values(SCREEN_PROFILES).map((profile) => (
                <Badge
                  key={profile.id}
                  size="xs"
                  variant="outline"
                  bg="bg.surface"
                  fontFamily="mono"
                  rounded="sm"
                  px="2"
                >
                  <Icon boxSize="11px" mr="1">
                    <LuMonitor />
                  </Icon>
                  {profile.label}
                </Badge>
              ))}
            </HStack>
          </Flex>

          <Card.Body p="6" gap="4" alignItems="center" textAlign="center">
            <Stack gap="1.5">
              <Heading as="h2" fontFamily="serif" size="lg" fontWeight="semibold" letterSpacing="-0.02em">
                {bleConnecting ? "正在扫描并连接设备..." : "连接你的 InkCard 墨水屏价签"}
              </Heading>
              <Text fontSize="xs" color="fg.muted" lineHeight="relaxed" maxW="400px">
                连接蓝牙后自动识别墨水屏价签型号与屏幕规格，仅呈现适配当前屏幕的卡片模板与专属功能。
              </Text>
            </Stack>

            <Button
              w="full"
              size="md"
              colorPalette="red"
              rounded="md"
              fontFamily="mono"
              loading={bleConnecting}
              loadingText="正在连接..."
              onClick={() => void ble.toggleConnect()}
            >
              <Icon boxSize="16px">
                <LuBluetooth />
              </Icon>
              连接蓝牙设备
            </Button>

            {ENABLE_VIRTUAL_DEVICE && (
              <HStack w="full" justify="space-between" gap="2" flexWrap="wrap">
                <Text fontSize="xs" color="fg.muted">
                  无硬件？使用虚拟设备体验：
                </Text>
                <HStack gap="1.5">
                  {Object.values(SCREEN_PROFILES).map((profile) => (
                    <Button
                      key={profile.id}
                      size="xs"
                      h="7"
                      rounded="md"
                      fontFamily="mono"
                      variant="outline"
                      onClick={() => connectVirtualDevice(profile.id)}
                    >
                      <Icon boxSize="12px">
                        <LuMonitor />
                      </Icon>
                      虚拟 {profile.shortLabel}
                    </Button>
                  ))}
                </HStack>
              </HStack>
            )}

            {toastKind === "err" && toastMsg && (
              <Alert.Root status="error" variant="subtle" rounded="md" textAlign="left">
                <Alert.Indicator />
                <Alert.Content>
                  <Alert.Description fontFamily="mono" fontSize="xs">
                    {toastMsg}
                  </Alert.Description>
                </Alert.Content>
              </Alert.Root>
            )}

            <Flex
              w="full"
              pt="3"
              borderTopWidth="1px"
              borderColor="border.card"
              align="center"
              justify="space-between"
              gap="2"
            >
              <Text fontSize="xs" color="fg.subtle">
                需要刷固件、无线 OTA 或串口调试？
              </Text>
              <Button asChild size="xs" h="7" variant="ghost" fontFamily="mono">
                <Link to="/tools">
                  <Icon boxSize="13px">
                    <LuWrench />
                  </Icon>
                  硬件工具箱
                  <Icon boxSize="12px">
                    <LuArrowUpRight />
                  </Icon>
                </Link>
              </Button>
            </Flex>
          </Card.Body>
        </Card.Root>

        <Spacer display={{ base: "none", md: "block" }} />

        <Stack
          as="footer"
          display={{ base: "none", md: "flex" }}
          w="full"
          gap="2.5"
          pt="4"
          textAlign="center"
          align="center"
        >
          <SocialLinks align="center" />
          <Text fontFamily="mono" fontSize="11px" color="fg.subtle">
            INKCARD v{__APP_VERSION__} · 墨水屏价签助手
          </Text>
        </Stack>
      </Flex>
    );
  }

  return (
    <Stack as="main" gap="6">
      <Card.Root bg="bg.surface" borderColor="border.card" rounded="lg" overflow="hidden">
        <Card.Body p={{ base: "3.5", md: "4" }} {...DOT_GRID_STYLES}>
          <Flex wrap="wrap" align="center" justify="space-between" gap="3">
            <HStack gap="3" minW="0">
              <Flex
                boxSize="9"
                flexShrink={0}
                align="center"
                justify="center"
                rounded="md"
                bg="bg.surface"
                borderWidth="1px"
                borderColor="border.card"
              >
                <Box boxSize="2" rounded="full" bg={battery?.low ? "red.500" : "green.500"} />
              </Flex>
              <Box minW="0">
                <HStack gap="2" flexWrap="wrap">
                  <Text fontFamily={deviceAlias ? undefined : "mono"} fontSize="sm" fontWeight="bold" truncate>
                    {deviceDisplayName || "InkCard"}
                  </Text>
                  {deviceAlias && bleName && (
                    <Text fontFamily="mono" fontSize="xs" color="fg.muted">
                      {bleName}
                    </Text>
                  )}
                  {!isVirtualDevice && bleName && (
                    <IconButton
                      aria-label="编辑设备备注"
                      title="编辑本地备注名称"
                      size="2xs"
                      h="5"
                      w="5"
                      minW="5"
                      variant="ghost"
                      color="fg.muted"
                      onClick={() => setAliasDialogOpen(true)}
                    >
                      <Icon boxSize="12px">
                        <LuPencil />
                      </Icon>
                    </IconButton>
                  )}
                  {isVirtualDevice && (
                    <Badge size="xs" variant="subtle" colorPalette="orange" fontFamily="mono" rounded="sm">
                      虚拟测试
                    </Badge>
                  )}
                  <Badge size="xs" variant="outline" colorPalette="red" fontFamily="mono" rounded="sm">
                    {screenProfile.label}
                  </Badge>
                  {firmwareVersion && (
                    <Badge size="xs" variant="outline" colorPalette="gray" fontFamily="mono" rounded="sm">
                      FW {firmwareVersion}
                    </Badge>
                  )}
                  {battery && (
                    <Badge
                      size="xs"
                      variant="subtle"
                      colorPalette={battery.low ? "red" : "green"}
                      fontFamily="mono"
                      rounded="sm"
                    >
                      {(battery.mv / 1000).toFixed(2)}V · {battery.pct}%
                    </Badge>
                  )}
                </HStack>
                <Text fontSize="xs" color="fg.muted" mt="0.5">
                  {isVirtualDevice
                    ? `虚拟预览模式（不支持真实蓝牙推送），共 ${supportedTemplates.length} 套适配模板`
                    : `已匹配当前硬件，共 ${supportedTemplates.length} 套可用卡片模板`}
                </Text>
              </Box>
            </HStack>
            <Button
              size="xs"
              h="7"
              rounded="md"
              fontFamily="mono"
              variant="outline"
              colorPalette="red"
              onClick={() => void disconnectDevice()}
            >
              {isVirtualDevice ? "退出虚拟设备" : "断开连接"}
            </Button>
          </Flex>
        </Card.Body>
      </Card.Root>

      <DeviceAliasDialog
        open={aliasDialogOpen}
        rawName={bleName}
        initialAlias={deviceAlias}
        onClose={() => setAliasDialogOpen(false)}
        onSave={setDeviceAlias}
      />

      {allSavedSchemes.length > 0 && (
        <Stack as="section" gap="2.5">
          <HStack justify="space-between" px="0.5">
            <HStack gap="1.5">
              <Icon boxSize="14px" color="brand.solid">
                <LuBookmark />
              </Icon>
              <Heading as="h2" fontFamily="serif" size="sm" fontWeight="semibold">
                我的方案
              </Heading>
              <Badge size="xs" variant="outline" fontFamily="mono" rounded="sm">
                {allSavedSchemes.length}
              </Badge>
            </HStack>
            <Text fontFamily="mono" fontSize="11px" color="fg.subtle">
              QUICK LAUNCH
            </Text>
          </HStack>

          <SimpleGrid columns={{ base: 1, md: 2, lg: 3 }} gap="2.5">
            {allSavedSchemes.map((item) => (
              <Card.Root
                key={`${item.tpl.id}-${item.scheme.id}`}
                size="sm"
                bg="bg.surface"
                borderColor="border.card"
                rounded="lg"
                transition="border-color 0.15s"
                _hover={{ borderColor: "border.emphasized" }}
              >
                <Flex align="center" gap="2.5" p="2.5">
                  <Flex
                    as="button"
                    flex="1"
                    minW="0"
                    align="center"
                    gap="2.5"
                    textAlign="left"
                    cursor="pointer"
                    onClick={() => handleOpenScheme(item)}
                  >
                    <Flex
                      boxSize="9"
                      flexShrink={0}
                      align="center"
                      justify="center"
                      rounded="md"
                      bg="bg.inset"
                      color="fg"
                      borderWidth="1px"
                      borderColor="border.card"
                    >
                      <AppIcon name={item.tpl.icon} size={16} />
                    </Flex>
                    <Box minW="0" flex="1">
                      <Text fontSize="sm" fontWeight="semibold" truncate>
                        {item.scheme.name}
                      </Text>
                      <HStack gap="1.5" fontFamily="mono" fontSize="11px" color="fg.muted">
                        <Text truncate>{item.tpl.title}</Text>
                        <Text>·</Text>
                        <Text flexShrink={0}>{item.scheme.orientation === "portrait" ? "竖屏" : "横屏"}</Text>
                        {item.scheme.invert && (
                          <Fragment>
                            <Text>·</Text>
                            <Text flexShrink={0}>反色</Text>
                          </Fragment>
                        )}
                      </HStack>
                    </Box>
                  </Flex>
                  <IconButton
                    aria-label={`删除方案 ${item.scheme.name}`}
                    title="删除方案"
                    size="xs"
                    h="7"
                    w="7"
                    variant="ghost"
                    colorPalette="red"
                    onClick={() => handleDeleteScheme(item.tpl.id, item.scheme.id, item.scheme.name)}
                  >
                    <Icon boxSize="14px">
                      <LuTrash2 />
                    </Icon>
                  </IconButton>
                </Flex>
              </Card.Root>
            ))}
          </SimpleGrid>
        </Stack>
      )}

      {CATEGORIES.map((cat) => {
        const list = supportedTemplates.filter((t) => t.category === cat.id);
        if (list.length === 0) return null;
        return (
          <Stack as="section" key={cat.id} gap="2.5">
            <HStack justify="space-between" px="0.5" borderBottomWidth="1px" borderColor="border.card" pb="1.5">
              <Heading as="h2" fontFamily="serif" size="sm" fontWeight="semibold">
                {cat.title}
              </Heading>
              <Text fontFamily="mono" fontSize="11px" color="fg.subtle">
                {cat.desc}
              </Text>
            </HStack>

            <SimpleGrid columns={{ base: 2, md: 3, lg: 4 }} gap={{ base: "2.5", md: "3" }}>
              {list.map((tpl) => (
                <Card.Root
                  key={tpl.id}
                  asChild
                  className="odd-full-card"
                  bg="bg.surface"
                  borderColor="border.card"
                  rounded="lg"
                  transition="all 0.14s ease"
                  _hover={{ borderColor: "brand.solid", transform: "translateY(-1px)", shadow: "xs" }}
                  _active={{ transform: "scale(0.99)" }}
                >
                  <Link to={`/cards/${tpl.id}`}>
                    <Card.Body p="3" gap="2.5" display="flex" flexDirection="row" alignItems="center">
                      <Flex
                        boxSize="9"
                        flexShrink={0}
                        align="center"
                        justify="center"
                        rounded="md"
                        bg="bg.inset"
                        color="fg"
                        borderWidth="1px"
                        borderColor="border.card"
                      >
                        <AppIcon name={tpl.icon} size={17} />
                      </Flex>
                      <Box minW="0" flex="1">
                        <Text fontSize="sm" fontWeight="semibold" letterSpacing="-0.01em" truncate>
                          {tpl.title}
                        </Text>
                        <Text fontSize="xs" color="fg.muted" truncate>
                          {tpl.desc}
                        </Text>
                      </Box>
                    </Card.Body>
                  </Link>
                </Card.Root>
              ))}
            </SimpleGrid>
          </Stack>
        );
      })}
    </Stack>
  );
}
