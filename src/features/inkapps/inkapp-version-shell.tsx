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
  Portal,
  Select,
  Stack,
  Text,
  createListCollection,
} from "@chakra-ui/react";
import type { ReactNode } from "react";
import { useMemo } from "react";
import { LuArrowLeft, LuArrowUpRight, LuBluetooth, LuRefreshCw, LuTriangleAlert } from "react-icons/lu";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useApp } from "~/features/app-state/use-app";
import {
  getCompatibleVersions,
  getNewerLockedVersion,
  resolveLatestCompatibleVersion,
} from "~/features/inkapps/registry";
import type { InkAppMeta, InkAppVersionMeta } from "~/features/inkapps/registry";
import { formatFirmwareRange, isFirmwareInRange } from "~/infra/inkapp/helpers";
import { DOT_GRID_STYLES } from "~/theme";

export interface InkAppVersionShellProps {
  app: InkAppMeta;
  renderVersion: (activeVersion: InkAppVersionMeta) => ReactNode;
}

export function InkAppVersionShell(props: InkAppVersionShellProps) {
  const { app, renderVersion } = props;
  const { ble, bleConnected, bleConnecting, firmwareVersion, screenProfile } = useApp();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const effectiveFw = firmwareVersion;
  const appSupported = Boolean(effectiveFw && isFirmwareInRange(effectiveFw, app.fwRange));
  const compatibleVersions = useMemo(
    () => (appSupported && effectiveFw ? getCompatibleVersions(app.versions, effectiveFw) : []),
    [app.versions, appSupported, effectiveFw],
  );
  const autoVersion = useMemo(
    () => (appSupported && effectiveFw ? resolveLatestCompatibleVersion(app.versions, effectiveFw) : null),
    [app.versions, appSupported, effectiveFw],
  );
  const newerLockedVersion = useMemo(
    () => (appSupported && effectiveFw ? getNewerLockedVersion(app.versions, effectiveFw) : null),
    [app.versions, appSupported, effectiveFw],
  );

  const requestedVerNum = Number(searchParams.get("v"));
  const activeVersion =
    compatibleVersions.find((v) => v.appVer === requestedVerNum) ?? autoVersion;

  const versionCollection = useMemo(
    () =>
      createListCollection({
        items: compatibleVersions.map((v) => ({
          label: v.label,
          value: String(v.appVer),
          fwRangeLabel: formatFirmwareRange(v.fwRange),
        })),
      }),
    [compatibleVersions],
  );

  const handleConnect = () => {
    void ble.toggleConnect().catch((err: unknown) => {
      console.error("BLE connect failed:", err);
    });
  };

  const handleVersionChange = (nextValue: string) => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("v", nextValue);
    setSearchParams(nextParams, { replace: true });
  };

  const handleGoOta = () => {
    void navigate("/tools/ota");
  };

  const handleRefreshInfo = () => {
    ble.readDeviceInfo();
  };

  const AppIconComp = app.icon;
  const appFwRangeLabel = formatFirmwareRange(app.fwRange);

  if (!bleConnected) {
    return (
      <Stack as="main" gap="4">
        <HStack>
          <Button asChild size="xs" variant="ghost" fontFamily="mono">
            <Link to="/apps">
              <Icon boxSize="14px">
                <LuArrowLeft />
              </Icon>
              返回离线应用
            </Link>
          </Button>
        </HStack>

        <Card.Root bg="bg.surface" borderColor="border.card" rounded="lg" overflow="hidden">
          <Card.Body p={{ base: "6", md: "8" }} alignItems="center" textAlign="center" gap="4" {...DOT_GRID_STYLES}>
            <Flex
              boxSize="12"
              align="center"
              justify="center"
              rounded="lg"
              bg="bg.inset"
              color="brand.solid"
              borderWidth="1px"
              borderColor="border.card"
            >
              <Icon boxSize="22px">
                <AppIconComp />
              </Icon>
            </Flex>
            <Stack gap="1.5" maxW="md">
              <HStack justify="center" gap="2" flexWrap="wrap">
                <Heading as="h2" fontFamily="serif" size="md" fontWeight="semibold">
                  {app.title}
                </Heading>
                <Badge size="xs" variant="outline" fontFamily="mono" rounded="sm">
                  FW {appFwRangeLabel}
                </Badge>
              </HStack>
              <Text fontSize="xs" color="fg.muted" lineHeight="relaxed">
                请先连接 InkCard 蓝牙设备，工作台将读取设备屏幕规格与固件版本，并加载对应兼容的应用界面。
              </Text>
            </Stack>
            <Button
              size="sm"
              rounded="md"
              colorPalette="red"
              fontFamily="mono"
              loading={bleConnecting}
              loadingText="连接中"
              onClick={handleConnect}
            >
              <Icon boxSize="14px">
                <LuBluetooth />
              </Icon>
              连接蓝牙设备
            </Button>
          </Card.Body>
        </Card.Root>
      </Stack>
    );
  }

  if (!effectiveFw) {
    return (
      <Stack as="main" gap="4">
        <HStack>
          <Button asChild size="xs" variant="ghost" fontFamily="mono">
            <Link to="/apps">
              <Icon boxSize="14px">
                <LuArrowLeft />
              </Icon>
              返回离线应用
            </Link>
          </Button>
        </HStack>

        <Card.Root bg="bg.surface" borderColor="border.card" rounded="lg" overflow="hidden">
          <Card.Body p={{ base: "6", md: "8" }} alignItems="center" textAlign="center" gap="4" {...DOT_GRID_STYLES}>
            <Flex
              boxSize="12"
              align="center"
              justify="center"
              rounded="lg"
              bg="bg.inset"
              color="brand.solid"
              borderWidth="1px"
              borderColor="border.card"
            >
              <Icon boxSize="22px">
                <AppIconComp />
              </Icon>
            </Flex>
            <Stack gap="1.5" maxW="md">
              <Heading as="h2" fontFamily="serif" size="md" fontWeight="semibold">
                正在读取设备固件版本…
              </Heading>
              <Text fontSize="xs" color="fg.muted" lineHeight="relaxed">
                工作台需要确认当前设备固件版本（要求 {appFwRangeLabel}）后才能加载对应应用界面。
              </Text>
            </Stack>
            <Button size="sm" rounded="md" variant="outline" fontFamily="mono" onClick={handleRefreshInfo}>
              <Icon boxSize="14px">
                <LuRefreshCw />
              </Icon>
              重新读取设备信息
            </Button>
          </Card.Body>
        </Card.Root>
      </Stack>
    );
  }

  if (!activeVersion) {
    return (
      <Stack as="main" gap="4">
        <HStack>
          <Button asChild size="xs" variant="ghost" fontFamily="mono">
            <Link to="/apps">
              <Icon boxSize="14px">
                <LuArrowLeft />
              </Icon>
              返回离线应用
            </Link>
          </Button>
        </HStack>

        <Card.Root bg="bg.surface" borderColor="border.card" rounded="lg" overflow="hidden">
          <Card.Body p={{ base: "6", md: "8" }} alignItems="center" textAlign="center" gap="4" {...DOT_GRID_STYLES}>
            <Flex
              boxSize="12"
              align="center"
              justify="center"
              rounded="lg"
              bg="bg.inset"
              color="orange.fg"
              borderWidth="1px"
              borderColor="border.card"
            >
              <Icon boxSize="22px">
                <LuTriangleAlert />
              </Icon>
            </Flex>
            <Stack gap="1.5" maxW="md">
              <Heading as="h2" fontFamily="serif" size="md" fontWeight="semibold">
                当前设备暂不支持「{app.title}」
              </Heading>
              <Text fontSize="xs" color="fg.muted" lineHeight="relaxed">
                该应用要求固件版本 {appFwRangeLabel}，当前已连接设备固件为{" "}
                <Text as="span" fontFamily="mono" fontWeight="semibold">
                  {effectiveFw ?? "未知"}
                </Text>
                。请前往 BLE OTA 页面升级固件后再试。
              </Text>
            </Stack>
            <Button size="sm" rounded="md" colorPalette="orange" fontFamily="mono" onClick={handleGoOta}>
              前往 BLE OTA 升级固件
              <Icon boxSize="14px">
                <LuArrowUpRight />
              </Icon>
            </Button>
          </Card.Body>
        </Card.Root>
      </Stack>
    );
  }

  return (
    <Stack as="main" gap="4">
      <Card.Root bg="bg.surface" borderColor="border.card" rounded="lg">
        <Card.Body p={{ base: "3.5", md: "4" }} gap="3">
          <HStack justify="space-between" align="center" gap="3" flexWrap="wrap">
            <HStack gap="2.5" minW="0">
              <Button asChild size="xs" variant="ghost" px="2" fontFamily="mono" title="返回离线应用">
                <Link to="/apps">
                  <Icon boxSize="14px">
                    <LuArrowLeft />
                  </Icon>
                </Link>
              </Button>
              <Flex
                boxSize="8"
                flexShrink={0}
                align="center"
                justify="center"
                rounded="md"
                bg="bg.inset"
                color="brand.solid"
                borderWidth="1px"
                borderColor="border.card"
              >
                <Icon boxSize="16px">
                  <AppIconComp />
                </Icon>
              </Flex>
              <Box minW="0">
                <HStack gap="1.5" flexWrap="wrap">
                  <Heading as="h2" fontFamily="serif" size="sm" fontWeight="semibold">
                    {app.title}
                  </Heading>
                  <Badge size="xs" variant="subtle" colorPalette="green" fontFamily="mono" rounded="sm">
                    {screenProfile.label}
                  </Badge>
                  {effectiveFw && (
                    <Badge size="xs" variant="subtle" colorPalette="blue" fontFamily="mono" rounded="sm">
                      FW {effectiveFw}
                    </Badge>
                  )}
                </HStack>
                <Text fontSize="xs" color="fg.muted" mt="0.5">
                  {activeVersion.summary}
                </Text>
              </Box>
            </HStack>

            {compatibleVersions.length > 1 ? (
              <Select.Root
                size="xs"
                w="210px"
                collection={versionCollection}
                value={[String(activeVersion.appVer)]}
                onValueChange={(details) => {
                  const next = details.value[0];
                  if (next) handleVersionChange(next);
                }}
                lazyMount
                unmountOnExit
              >
                <Select.HiddenSelect />
                <Select.Control>
                  <Select.Trigger rounded="md" fontFamily="mono" bg="bg.inset">
                    <Select.ValueText placeholder="选择应用版本" />
                  </Select.Trigger>
                  <Select.IndicatorGroup>
                    <Select.Indicator />
                  </Select.IndicatorGroup>
                </Select.Control>
                <Portal>
                  <Select.Positioner zIndex="popover">
                    <Select.Content>
                      {versionCollection.items.map((item) => (
                        <Select.Item key={item.value} item={item}>
                          <HStack justify="space-between" w="full" gap="2">
                            <Text fontSize="xs" fontFamily="mono">
                              {item.label}
                            </Text>
                            <Badge size="xs" variant="outline" fontFamily="mono">
                              {item.fwRangeLabel}
                            </Badge>
                          </HStack>
                          <Select.ItemIndicator />
                        </Select.Item>
                      ))}
                    </Select.Content>
                  </Select.Positioner>
                </Portal>
              </Select.Root>
            ) : (
              <Badge size="sm" variant="outline" colorPalette="purple" fontFamily="mono" rounded="md">
                {activeVersion.label}
              </Badge>
            )}
          </HStack>

          {newerLockedVersion && (
            <Alert.Root status="info" size="sm" rounded="md">
              <Alert.Indicator />
              <HStack justify="space-between" align="center" flex="1" gap="2" flexWrap="wrap">
                <Alert.Title fontSize="xs">
                  已有新版本「{newerLockedVersion.label}」，升级固件至{" "}
                  {formatFirmwareRange(newerLockedVersion.fwRange)} 后即可使用。
                </Alert.Title>
                <Button size="2xs" h="6" variant="outline" colorPalette="blue" fontFamily="mono" onClick={handleGoOta}>
                  前往 BLE OTA 升级
                  <Icon boxSize="12px">
                    <LuArrowUpRight />
                  </Icon>
                </Button>
              </HStack>
            </Alert.Root>
          )}
        </Card.Body>
      </Card.Root>

      <Box key={activeVersion.appVer}>{renderVersion(activeVersion)}</Box>
    </Stack>
  );
}
