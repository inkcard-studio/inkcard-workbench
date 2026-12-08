import {
  Badge,
  Box,
  Button,
  Card,
  Flex,
  HStack,
  Heading,
  Icon,
  Progress,
  SimpleGrid,
  Stack,
  Text,
} from "@chakra-ui/react";
import { useRef, useState } from "react";
import type { ChangeEvent } from "react";
import {
  LuArrowUpRight,
  LuClock,
  LuCpu,
  LuFileUp,
  LuPlay,
  LuPower,
  LuRefreshCw,
  LuTrash2,
} from "react-icons/lu";
import { Link } from "react-router";
import { openConfirmDialog } from "~/components/ui/confirm-dialog";
import { toaster } from "~/components/ui/toaster";
import { useApp } from "~/features/app-state/use-app";
import { INKAPP_REGISTRY, resolveLatestCompatibleVersion } from "~/features/inkapps/registry";
import type { InkAppSlotInfo } from "~/infra/ble/ble";
import {
  formatFirmwareRange,
  getMinFirmwareForFormat,
  isFirmwareCompatible,
  isFirmwareInRange,
  validateInkAppBundle,
} from "~/infra/inkapp/helpers";
import { simUnixToDate } from "~/infra/inkapp/simulator";
import { DOT_GRID_STYLES } from "~/theme";

const APP_STATE_LABELS: Record<number, { label: string; color: string }> = {
  0: { label: "空槽位", color: "gray" },
  1: { label: "已就绪", color: "green" },
  2: { label: "运行中", color: "green" },
  3: { label: "已停用", color: "orange" },
  4: { label: "上传中", color: "blue" },
};

export function AppsPage() {
  const { ble, bleConnected, isVirtualDevice, uploading, firmwareVersion } = useApp();
  const canSendBle = bleConnected && !isVirtualDevice;

  const [slotInfo, setSlotInfo] = useState<InkAppSlotInfo | null>(null);
  const [deviceTimeText, setDeviceTimeText] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [uploadText, setUploadText] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  async function handleRefreshSlot() {
    if (!canSendBle || actionBusy || uploading) return;
    setActionBusy(true);
    try {
      const info = await ble.readAppInfo();
      setSlotInfo(info);
      const time = await ble.readDeviceTime();
      if (time.synced) {
        const d = simUnixToDate(time.unixTs, time.tzOffsetMin);
        setDeviceTimeText(
          `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")} ${String(d.hour).padStart(2, "0")}:${String(d.minute).padStart(2, "0")}:${String(d.second).padStart(2, "0")}`,
        );
      } else {
        setDeviceTimeText("未校时");
      }
      toaster.create({ title: "已刷新应用槽与设备时钟状态", type: "success", duration: 2000, closable: true });
    } catch (err) {
      toaster.create({
        title: err instanceof Error ? err.message : String(err),
        type: "error",
        duration: 4000,
        closable: true,
      });
    } finally {
      setActionBusy(false);
    }
  }

  async function handleSyncTimeOnly() {
    if (!canSendBle || actionBusy || uploading) return;
    setActionBusy(true);
    try {
      const t = await ble.syncTime();
      const d = simUnixToDate(t.unixTs, t.tzOffsetMin);
      const formatted = `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")} ${String(d.hour).padStart(2, "0")}:${String(d.minute).padStart(2, "0")}:${String(d.second).padStart(2, "0")}`;
      setDeviceTimeText(formatted);
      toaster.create({ title: `设备校时成功：${formatted}`, type: "success", duration: 2500, closable: true });
    } catch (err) {
      toaster.create({
        title: err instanceof Error ? err.message : String(err),
        type: "error",
        duration: 4000,
        closable: true,
      });
    } finally {
      setActionBusy(false);
    }
  }

  async function handleRunNow() {
    if (!canSendBle || actionBusy || uploading) return;
    setActionBusy(true);
    try {
      const res = await ble.runInstalledApp();
      toaster.create({
        title: res.refreshRequested ? "VM 执行成功，正在刷新墨水屏..." : "VM 执行完成（当日无需重绘）",
        type: "success",
        duration: 3000,
        closable: true,
      });
    } catch (err) {
      toaster.create({
        title: err instanceof Error ? err.message : String(err),
        type: "error",
        duration: 4000,
        closable: true,
      });
    } finally {
      setActionBusy(false);
    }
  }

  function handleClearSlot() {
    if (!canSendBle || actionBusy || uploading) return;
    void openConfirmDialog({
      title: "确认清空应用槽？",
      description: "将擦除设备内已安装的离线应用，清空后如需继续使用请重新部署。",
      confirmLabel: "确认清空",
      confirmColorPalette: "red",
      onConfirm: () => handleCtrl("clear"),
    });
  }

  async function handleCtrl(action: "disable" | "enable" | "clear") {
    if (!canSendBle || actionBusy || uploading) return;
    setActionBusy(true);
    try {
      await ble.controlApp(action);
      const info = await ble.readAppInfo();
      setSlotInfo(info);
      const msg = action === "clear" ? "已清空应用槽" : action === "enable" ? "已启用离线应用" : "已停用离线应用";
      toaster.create({ title: msg, type: "success", duration: 2500, closable: true });
    } catch (err) {
      toaster.create({
        title: err instanceof Error ? err.message : String(err),
        type: "error",
        duration: 4000,
        closable: true,
      });
    } finally {
      setActionBusy(false);
    }
  }

  async function handleTestMidnightFlip() {
    if (!canSendBle || actionBusy || uploading) return;
    setActionBusy(true);
    try {
      const now = new Date();
      const nearMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 30);
      const ts = Math.floor(nearMidnight.getTime() / 1000);
      const tz = -now.getTimezoneOffset();
      const t = await ble.syncTime(ts, tz);
      const d = simUnixToDate(t.unixTs, t.tzOffsetMin);
      const formatted = `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")} ${String(d.hour).padStart(2, "0")}:${String(d.minute).padStart(2, "0")}:${String(d.second).padStart(2, "0")}`;
      setDeviceTimeText(formatted);
      toaster.create({
        title: "已将卡片时钟设为 23:59:30！请断开蓝牙等待约 1 分钟，观察自动翻到明天（测完记得点「同步时间」恢复）",
        type: "success",
        duration: 6000,
        closable: true,
      });
    } catch (err) {
      toaster.create({
        title: err instanceof Error ? err.message : String(err),
        type: "error",
        duration: 4000,
        closable: true,
      });
    } finally {
      setActionBusy(false);
    }
  }

  async function handleImportInkAppFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !canSendBle || actionBusy || uploading) return;

    const buf = new Uint8Array(await file.arrayBuffer());
    const check = validateInkAppBundle(buf);
    if (!check.ok) {
      toaster.create({ title: check.error, type: "error", duration: 4000, closable: true });
      return;
    }
    const requiredMinFw = getMinFirmwareForFormat(check.formatVer);
    if (!firmwareVersion) {
      toaster.create({
        title: "尚未读取到设备固件版本，请先稍候或刷新设备信息后再导入应用包",
        type: "error",
        duration: 4500,
        closable: true,
      });
      return;
    }
    if (!isFirmwareCompatible(firmwareVersion, requiredMinFw)) {
      toaster.create({
        title: `该应用包（格式 v${check.formatVer}）需要固件 v${requiredMinFw} 及以上（当前设备为 ${firmwareVersion}），请先在「BLE OTA」升级固件`,
        type: "error",
        duration: 5000,
        closable: true,
      });
      return;
    }

    setActionBusy(true);
    setUploadPct(2);
    setUploadText("同步时间并上传 .inkapp...");
    try {
      await ble.syncTime();
      await ble.uploadAppBundle(buf, (pct, text) => {
        setUploadPct(pct);
        setUploadText(text);
      });
      await ble.runInstalledApp();
      const info = await ble.readAppInfo();
      setSlotInfo(info);
      toaster.create({ title: `已部署 ${file.name} 并触发运行`, type: "success", duration: 3500, closable: true });
    } catch (err) {
      toaster.create({
        title: err instanceof Error ? err.message : String(err),
        type: "error",
        duration: 4500,
        closable: true,
      });
    } finally {
      setActionBusy(false);
      setUploadPct(0);
      setUploadText("");
    }
  }

  const slotBadge = slotInfo ? (APP_STATE_LABELS[slotInfo.state] ?? { label: "未知", color: "gray" }) : null;

  return (
    <Stack as="main" gap="5">
      <Card.Root bg="bg.surface" borderColor="border.card" rounded="lg" overflow="hidden">
        <Card.Body p={{ base: "4", md: "5" }} gap="1.5" {...DOT_GRID_STYLES}>
          <HStack gap="2" flexWrap="wrap">
            <Heading as="h2" fontFamily="serif" size="lg" fontWeight="semibold" letterSpacing="-0.02em">
              离线应用
            </Heading>
            <Badge size="xs" variant="outline" colorPalette="red" fontFamily="mono" rounded="sm">
              INKVM · 128 KB SLOT
            </Badge>
          </HStack>
          <Text fontSize="xs" color="fg.muted" lineHeight="relaxed">
            上传极简字节码与点阵素材到卡片独立应用槽（<Text as="span" fontFamily="mono">0x40000</Text>
            ），脱离手机后由芯片内置沙箱虚拟机定时唤醒并自动更新画面。
          </Text>
        </Card.Body>
      </Card.Root>

      {/* App Catalog Grid */}
      <Stack gap="2.5">
        <Heading as="h3" fontFamily="serif" size="sm" fontWeight="semibold" px="0.5">
          可用应用
        </Heading>
        <SimpleGrid columns={{ base: 1, sm: 2, lg: 3 }} gap={{ base: "3", md: "4" }}>
          {INKAPP_REGISTRY.map((app) => {
            const AppIconComp = app.icon;
            const connectedFw = bleConnected ? firmwareVersion : null;
            const supported = !connectedFw || isFirmwareInRange(connectedFw, app.fwRange);
            const matchedVer = supported ? resolveLatestCompatibleVersion(app.versions, connectedFw) : null;
            return (
              <Card.Root
                key={app.id}
                asChild
                bg="bg.surface"
                borderColor="border.card"
                rounded="lg"
                transition="all 0.14s ease"
                _hover={{ borderColor: "brand.solid", transform: "translateY(-1px)", shadow: "xs" }}
                _active={{ transform: "scale(0.99)" }}
              >
                <Link to={app.to}>
                  <Card.Body p="4" gap="3">
                    <HStack justify="space-between" align="flex-start">
                      <Flex
                        boxSize="10"
                        flexShrink={0}
                        align="center"
                        justify="center"
                        rounded="md"
                        bg="bg.inset"
                        color="brand.solid"
                        borderWidth="1px"
                        borderColor="border.card"
                      >
                        <Icon boxSize="19px">
                          <AppIconComp />
                        </Icon>
                      </Flex>
                      <Icon boxSize="15px" color="fg.subtle">
                        <LuArrowUpRight />
                      </Icon>
                    </HStack>
                    <Box>
                      <Text fontSize="sm" fontWeight="semibold" letterSpacing="-0.01em">
                        {app.title}
                      </Text>
                      <Text fontSize="xs" color="fg.muted" mt="1" lineHeight="relaxed">
                        {app.desc}
                      </Text>
                    </Box>
                    <HStack gap="1.5" flexWrap="wrap">
                      <Badge size="xs" variant="outline" fontFamily="mono" rounded="sm">
                        {app.tag}
                      </Badge>
                      <Badge size="xs" variant="outline" fontFamily="mono" rounded="sm">
                        FW {formatFirmwareRange(app.fwRange)}
                      </Badge>
                      {matchedVer ? (
                        <Badge size="xs" variant="subtle" colorPalette="purple" fontFamily="mono" rounded="sm">
                          v{matchedVer.appVer}
                        </Badge>
                      ) : (
                        <Badge size="xs" variant="subtle" colorPalette="orange" fontFamily="mono" rounded="sm">
                          当前固件不可用
                        </Badge>
                      )}
                    </HStack>
                  </Card.Body>
                </Link>
              </Card.Root>
            );
          })}

          {/* Import local .inkapp card */}
          <Card.Root
            bg="bg.surface"
            borderColor="border.card"
            borderStyle="dashed"
            rounded="lg"
            cursor={canSendBle ? "pointer" : "default"}
            opacity={canSendBle ? 1 : 0.75}
            transition="all 0.14s ease"
            _hover={canSendBle ? { borderColor: "brand.solid" } : undefined}
            onClick={() => {
              if (canSendBle && !actionBusy && !uploading) {
                fileInputRef.current?.click();
              }
            }}
          >
            <Card.Body p="4" gap="3">
              <input
                ref={fileInputRef}
                type="file"
                accept=".inkapp,application/octet-stream"
                style={{ display: "none" }}
                onChange={(e) => void handleImportInkAppFile(e)}
              />
              <HStack justify="space-between" align="flex-start">
                <Flex
                  boxSize="10"
                  flexShrink={0}
                  align="center"
                  justify="center"
                  rounded="md"
                  bg="bg.inset"
                  color="fg.muted"
                  borderWidth="1px"
                  borderColor="border.card"
                >
                  <Icon boxSize="19px">
                    <LuFileUp />
                  </Icon>
                </Flex>
              </HStack>
              <Box>
                <Text fontSize="sm" fontWeight="semibold" letterSpacing="-0.01em">
                  导入本地 .inkapp
                </Text>
                <Text fontSize="xs" color="fg.muted" mt="1" lineHeight="relaxed">
                  {canSendBle
                    ? "点击选择自定义打包的 .inkapp 二进制文件，直接写入设备应用槽并运行。"
                    : "连接真实 InkCard 设备后可直接导入自定义 .inkapp 应用包。"}
                </Text>
              </Box>
              <Badge size="xs" variant="outline" fontFamily="mono" rounded="sm" alignSelf="flex-start">
                CUSTOM BUNDLE
              </Badge>
            </Card.Body>
          </Card.Root>
        </SimpleGrid>
      </Stack>

      {/* Device App Slot & Clock Management */}
      <Card.Root bg="bg.surface" borderColor="border.card" rounded="lg">
        <Card.Body p="4" gap="3">
          <HStack justify="space-between" gap="2" flexWrap="wrap">
            <HStack gap="2">
              <Icon boxSize="14px" color="brand.solid">
                <LuCpu />
              </Icon>
              <Heading as="h3" fontFamily="serif" size="sm" fontWeight="semibold">
                卡片应用槽与时钟管理
              </Heading>
            </HStack>
            <Button
              size="xs"
              h="7"
              rounded="md"
              fontFamily="mono"
              variant="outline"
              disabled={!canSendBle || actionBusy || uploading}
              onClick={() => void handleRefreshSlot()}
            >
              <Icon boxSize="12px">
                <LuRefreshCw />
              </Icon>
              读取状态
            </Button>
          </HStack>

          {uploadPct > 0 && (
            <Stack gap="1.5">
              <HStack justify="space-between" fontSize="xs" fontFamily="mono">
                <Text color="fg.muted">{uploadText}</Text>
                <Text fontWeight="bold">{uploadPct}%</Text>
              </HStack>
              <Progress.Root value={uploadPct} size="sm" colorPalette="red">
                <Progress.Track rounded="full">
                  <Progress.Range />
                </Progress.Track>
              </Progress.Root>
            </Stack>
          )}

          <SimpleGrid columns={{ base: 1, md: 2 }} gap="2.5">
            <HStack
              justify="space-between"
              rounded="md"
              borderWidth="1px"
              borderColor="border.card"
              bg="bg.inset"
              px="3"
              py="2.5"
              fontSize="xs"
            >
              <Text color="fg.muted">应用槽状态</Text>
              {slotBadge ? (
                <Badge size="xs" variant="subtle" colorPalette={slotBadge.color} fontFamily="mono" rounded="sm">
                  {slotBadge.label}
                  {slotInfo && slotInfo.totalLen > 0 ? ` · ${(slotInfo.totalLen / 1024).toFixed(2)}KB` : ""}
                </Badge>
              ) : (
                <Text fontFamily="mono" color="fg.subtle">
                  未读取
                </Text>
              )}
            </HStack>
            <HStack
              justify="space-between"
              rounded="md"
              borderWidth="1px"
              borderColor="border.card"
              bg="bg.inset"
              px="3"
              py="2.5"
              fontSize="xs"
            >
              <Text color="fg.muted">卡片内部时钟</Text>
              <Text fontFamily="mono" color={deviceTimeText ? "fg" : "fg.subtle"}>
                {deviceTimeText || "未读取"}
              </Text>
            </HStack>
          </SimpleGrid>

          <SimpleGrid columns={{ base: 2, md: 5 }} gap="2">
            <Button
              size="xs"
              h="8"
              rounded="md"
              fontFamily="mono"
              variant="outline"
              disabled={!canSendBle || actionBusy || uploading}
              onClick={() => void handleSyncTimeOnly()}
            >
              <Icon boxSize="12px">
                <LuClock />
              </Icon>
              同步时间
            </Button>
            <Button
              size="xs"
              h="8"
              rounded="md"
              fontFamily="mono"
              variant="outline"
              disabled={!canSendBle || actionBusy || uploading}
              onClick={() => void handleRunNow()}
            >
              <Icon boxSize="12px">
                <LuPlay />
              </Icon>
              立即运行
            </Button>
            <Button
              size="xs"
              h="8"
              rounded="md"
              fontFamily="mono"
              variant="outline"
              disabled={!canSendBle || actionBusy || uploading}
              onClick={() => void handleCtrl(slotInfo?.enabled ? "disable" : "enable")}
            >
              <Icon boxSize="12px">
                <LuPower />
              </Icon>
              {slotInfo?.enabled ? "停用应用" : "启用应用"}
            </Button>
            <Button
              size="xs"
              h="8"
              rounded="md"
              fontFamily="mono"
              variant="outline"
              colorPalette="red"
              disabled={!canSendBle || actionBusy || uploading}
              onClick={handleClearSlot}
            >
              <Icon boxSize="12px">
                <LuTrash2 />
              </Icon>
              清空应用槽
            </Button>
            <Button
              size="xs"
              h="8"
              rounded="md"
              fontFamily="mono"
              variant="subtle"
              colorPalette="orange"
              gridColumn={{ base: "1 / -1", md: "auto" }}
              disabled={!canSendBle || actionBusy || uploading}
              onClick={() => void handleTestMidnightFlip()}
            >
              <Icon boxSize="12px">
                <LuClock />
              </Icon>
              测跨天翻页
            </Button>
          </SimpleGrid>
        </Card.Body>
      </Card.Root>
    </Stack>
  );
}
