import {
  Alert,
  Badge,
  Box,
  Button,
  Card,
  Code,
  Flex,
  HStack,
  Heading,
  Icon,
  Input,
  Progress,
  SimpleGrid,
  Stack,
  Switch,
  Text,
} from "@chakra-ui/react";
import { useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { LuBluetooth, LuCheck, LuCopy, LuFileUp, LuRefreshCw, LuTrash2 } from "react-icons/lu";
import { toaster } from "~/components/ui/toaster";
import { formatDeviceWithRaw } from "~/features/app-state/device-aliases";
import { useApp } from "~/features/app-state/use-app";
import {
  TELINK_OTA_CHAR,
  TELINK_OTA_SERVICE,
  buildOtaBlockHex,
  buildOtaDeviceOptions,
  buildOtaEndHex,
  hexToBytes,
  parseTelinkFirmware,
} from "~/infra/tools/ota";

interface OtaGattChar {
  properties?: { write?: boolean; writeWithoutResponse?: boolean };
  readValue(): Promise<DataView>;
  writeValueWithoutResponse?(value: BufferSource): Promise<void>;
  writeValueWithResponse?(value: BufferSource): Promise<void>;
  writeValue?(value: BufferSource): Promise<void>;
}

interface OtaDevice extends EventTarget {
  name?: string;
  gatt?: {
    connected: boolean;
    connect(): Promise<{
      getPrimaryService(uuid: string): Promise<{ getCharacteristic(uuid: string): Promise<OtaGattChar> }>;
    }>;
    disconnect(): void;
  };
}

interface NavWithBt extends Navigator {
  bluetooth?: {
    requestDevice(options: unknown): Promise<OtaDevice>;
  };
}

function delay(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

export function BleOtaPage() {
  const { ble, getDeviceAlias } = useApp();
  const [namePrefix, setNamePrefix] = useState("");
  const [hideUnknown, setHideUnknown] = useState(false);
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [hasDevice, setHasDevice] = useState(false);
  const [deviceName, setDeviceName] = useState("");
  const [status, setStatus] = useState("等待连接 Telink BLE 设备");
  const [progress, setProgress] = useState(0);
  const [flashing, setFlashing] = useState(false);
  const [otaMode, setOtaMode] = useState<"fast" | "reliable">("reliable");
  const [logs, setLogs] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);

  async function handleCopyLogs() {
    if (!logs.length) return;
    try {
      await navigator.clipboard.writeText(logs.join("\n"));
      setCopied(true);
      toaster.create({ title: "OTA 日志已复制", type: "success", duration: 1800 });
      setTimeout(() => setCopied(false), 1500);
    } catch (err) {
      console.warn("Non-fatal error:", err);
    }
  }

  const devRef = useRef<OtaDevice | null>(null);
  const charRef = useRef<OtaGattChar | null>(null);

  useEffect(() => {
    // Release main InkCard BLE connection if still open so OTA can hold exclusive GATT link
    if (ble.isConnected()) {
      void ble.toggleConnect();
    }
    return () => {
      try {
        if (devRef.current?.gatt?.connected) devRef.current.gatt.disconnect();
      } catch (err) {
        console.warn("Non-fatal error:", err);
      }
    };
  }, [ble]);

  function addLog(msg: string) {
    const ts = new Date().toTimeString().slice(0, 8);
    setLogs((prev) => [`[${ts}] ${msg}`, ...prev].slice(0, 120));
  }

  async function writeOtaHex(hex: string, withResponse = false) {
    const ch = charRef.current;
    if (!ch) throw new Error("未连接 OTA 特征");
    const payload = hexToBytes(hex);
    const props = ch.properties ?? {};
    if (withResponse && props.write && ch.writeValueWithResponse) {
      await ch.writeValueWithResponse(payload);
    } else if (props.writeWithoutResponse && ch.writeValueWithoutResponse) {
      await ch.writeValueWithoutResponse(payload);
    } else if (props.write && ch.writeValueWithResponse) {
      await ch.writeValueWithResponse(payload);
    } else if (ch.writeValueWithResponse) {
      await ch.writeValueWithResponse(payload);
    } else if (ch.writeValue) {
      await ch.writeValue(payload);
    } else {
      throw new Error("当前浏览器不支持 GATT 写入");
    }
  }

  async function doConnect(dev: OtaDevice) {
    setStatus("正在连接 GATT...");
    const server = await dev.gatt!.connect();
    const svc = await server.getPrimaryService(TELINK_OTA_SERVICE);
    const ch = await svc.getCharacteristic(TELINK_OTA_CHAR);
    charRef.current = ch;
    setConnected(true);
    setDeviceName(dev.name || "Telink Device");
    setStatus("已连接，请选择 .bin 固件开始升级");
    addLog(`已连接 ${dev.name || "设备"}，找到 OTA 服务`);
  }

  async function handleConnect() {
    const bt = (navigator as NavWithBt).bluetooth;
    if (!bt) {
      addLog(
        "当前浏览器不支持 Web Bluetooth，请使用 Chrome / Edge 或 iOS Safari + beacio 插件（不支持 iOS 主屏幕 PWA）",
      );
      return;
    }
    try {
      setConnecting(true);
      if (devRef.current?.gatt?.connected) devRef.current.gatt.disconnect();
      charRef.current = null;
      setConnected(false);
      addLog("正在扫描 BLE 设备...");
      const dev = await bt.requestDevice(buildOtaDeviceOptions(namePrefix, hideUnknown));
      devRef.current = dev;
      setHasDevice(true);
      dev.addEventListener("gattserverdisconnected", () => {
        charRef.current = null;
        setConnected(false);
        setFlashing(false);
        addLog("设备已断开连接");
      });
      await doConnect(dev);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("No Services matching")) {
        setStatus("该设备不包含 Telink OTA 服务");
        addLog("该设备不包含 Telink OTA 服务 (00010203-...1912)");
      } else {
        setStatus("连接失败或取消");
        addLog(`连接失败: ${msg}`);
      }
    } finally {
      setConnecting(false);
    }
  }

  async function handleReconnect() {
    if (!devRef.current) {
      addLog("尚无已选设备，请先点击连接");
      return;
    }
    try {
      setConnecting(true);
      if (devRef.current.gatt?.connected) devRef.current.gatt.disconnect();
      charRef.current = null;
      setConnected(false);
      await doConnect(devRef.current);
    } catch (err: unknown) {
      addLog(`重连失败: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setConnecting(false);
    }
  }

  async function handleFileSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const buf = await file.arrayBuffer();
    const parsed = parseTelinkFirmware(buf);
    if (!parsed.ok) {
      setStatus(parsed.error || "无效固件");
      addLog(parsed.error || "无效固件");
      return;
    }

    addLog(`已选固件 ${file.name}（${parsed.rawSize} B，共 ${parsed.blockCount} 块）`);
    setFlashing(true);
    setProgress(0);
    const startTime = Date.now();

    let stage = "准备连接";
    try {
      // Auto-reconnect if GATT link dropped while user was picking the .bin file
      if (!devRef.current?.gatt?.connected || !charRef.current) {
        if (!devRef.current) throw new Error("请先连接蓝牙设备");
        addLog("检测到连接已断开，正在自动重连...");
        await doConnect(devRef.current);
      }
      const supportsWriteRsp = Boolean(charRef.current?.properties?.write && charRef.current?.writeValueWithResponse);
      const useWriteRsp = otaMode === "reliable" && supportsWriteRsp;
      addLog(
        `OTA 写入模式: ${
          useWriteRsp ? "稳定模式 · WriteWithResponse (逐块硬件确认)" : "快速模式 · WriteWithoutResponse (48ms 节流)"
        }`,
      );
      stage = "发送 00ff";
      setStatus("发送 OTA 启动指令 (00ff / 01ff)...");
      await delay(200);
      await writeOtaHex("00ff", useWriteRsp);
      stage = "发送 01ff";
      await writeOtaHex("01ff", useWriteRsp);
      await delay(250);

      for (let blk = 0; blk < parsed.blockCount; blk++) {
        stage = `发送块 #${blk}`;
        const pct = Math.floor((blk / parsed.blockCount) * 100);
        const sec = ((Date.now() - startTime) / 1000).toFixed(1);
        setProgress(pct);
        setStatus(`正在发送 ${blk + 1} / ${parsed.blockCount} 块 (${pct}%) · ${sec}s`);
        await writeOtaHex(buildOtaBlockHex(parsed.paddedHex, blk), useWriteRsp);
        if (!useWriteRsp) {
          await delay(48);
        }
      }

      stage = "发送 02ff 结束";
      if (!useWriteRsp) {
        await delay(150);
      }
      // Telink otaWrite calls ota_set_flag() + start_reboot() synchronously inside 02ff
      // before an ATT Write Response can be sent, so always send 02ff without waiting for response.
      await writeOtaHex(buildOtaEndHex(parsed.blockCount), false);
      const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
      setProgress(100);
      setStatus(`升级完成！耗时 ${elapsed}s，设备正在重启`);
      addLog(`OTA 升级完成，耗时 ${elapsed}s`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatus(`升级失败（${stage}）: ${msg}`);
      addLog(`OTA 失败 [${stage}]: ${msg}`);
    } finally {
      setFlashing(false);
    }
  }

  return (
    <SimpleGrid as="main" columns={{ base: 1, lg: 2 }} alignItems="stretch" gap={{ base: "4", lg: "5" }}>
      <Stack gap="4">
        <Card.Root bg="bg.surface" borderColor="border.card" rounded="lg">
          <Card.Body p="4" gap="3.5">
            <Flex align="flex-start" justify="space-between" gap="2">
              <Stack gap="0.5">
                <HStack gap="2">
                  <Badge size="xs" variant="outline" colorPalette="red" fontFamily="mono" rounded="sm">
                    STEP 1
                  </Badge>
                  <Heading as="h2" fontFamily="serif" size="sm" fontWeight="semibold">
                    连接目标设备
                  </Heading>
                </HStack>
                <Text fontSize="xs" color="fg.muted">
                  无线向 TLSR825x / TLSR8359 推送 .bin 固件（16B 分块 + CRC16）
                </Text>
              </Stack>
              <Badge
                size="xs"
                variant="subtle"
                colorPalette={connected ? "green" : connecting ? "orange" : "gray"}
                fontFamily="mono"
                rounded="sm"
                flexShrink={0}
              >
                {connected
                  ? `已连接 · ${formatDeviceWithRaw(deviceName, getDeviceAlias(deviceName), "已连接")}`
                  : connecting
                    ? "连接中..."
                    : "未连接"}
              </Badge>
            </Flex>

            <Stack gap="2.5" rounded="md" borderWidth="1px" borderColor="border.card" bg="bg.inset" p="3">
              <Input
                size="sm"
                bg="bg.surface"
                value={namePrefix}
                onChange={(e) => setNamePrefix(e.target.value)}
                placeholder="设备名称前缀过滤（可选，逗号分隔，如 InkCard_,ZK_）"
              />
              <HStack justify="space-between">
                <Text fontSize="xs" color="fg.muted">
                  隐藏无名称未知设备
                </Text>
                <Switch.Root
                  size="sm"
                  colorPalette="red"
                  checked={hideUnknown}
                  onCheckedChange={(e) => setHideUnknown(e.checked)}
                >
                  <Switch.HiddenInput />
                  <Switch.Control>
                    <Switch.Thumb />
                  </Switch.Control>
                </Switch.Root>
              </HStack>
            </Stack>

            <SimpleGrid columns={2} gap="2.5">
              <Button
                size="sm"
                rounded="md"
                fontFamily="mono"
                colorPalette="red"
                loading={connecting}
                loadingText="连接中..."
                disabled={flashing}
                onClick={() => void handleConnect()}
              >
                <Icon boxSize="14px">
                  <LuBluetooth />
                </Icon>
                连接设备
              </Button>
              <Button
                size="sm"
                rounded="md"
                fontFamily="mono"
                variant="outline"
                disabled={flashing || connecting || !hasDevice}
                onClick={() => void handleReconnect()}
              >
                <Icon boxSize="13px">
                  <LuRefreshCw />
                </Icon>
                重连上次设备
              </Button>
            </SimpleGrid>
          </Card.Body>
        </Card.Root>

        <Card.Root bg="bg.surface" borderColor="border.card" rounded="lg" flex="1">
          <Card.Body p="4" gap="3.5">
            <HStack gap="2">
              <Badge size="xs" variant="outline" colorPalette="red" fontFamily="mono" rounded="sm">
                STEP 2
              </Badge>
              <Heading as="h2" fontFamily="serif" size="sm" fontWeight="semibold">
                选择模式与刷写固件
              </Heading>
            </HStack>

            <SimpleGrid columns={2} gap="2.5">
              <Button
                h="auto"
                py="2.5"
                px="3"
                rounded="md"
                justifyContent="flex-start"
                textAlign="left"
                variant={otaMode === "reliable" ? "subtle" : "outline"}
                colorPalette={otaMode === "reliable" ? "green" : "gray"}
                disabled={flashing}
                onClick={() => setOtaMode("reliable")}
              >
                <Stack gap="0.5">
                  <Text fontSize="xs" fontWeight="semibold">
                    稳定模式（推荐）
                  </Text>
                  <Text fontSize="11px" color="fg.muted" fontWeight="normal">
                    逐块硬件 ACK，零丢包
                  </Text>
                </Stack>
              </Button>
              <Button
                h="auto"
                py="2.5"
                px="3"
                rounded="md"
                justifyContent="flex-start"
                textAlign="left"
                variant={otaMode === "fast" ? "subtle" : "outline"}
                colorPalette={otaMode === "fast" ? "blue" : "gray"}
                disabled={flashing}
                onClick={() => setOtaMode("fast")}
              >
                <Stack gap="0.5">
                  <Text fontSize="xs" fontWeight="semibold">
                    快速模式（约 2 分钟）
                  </Text>
                  <Text fontSize="11px" color="fg.muted" fontWeight="normal">
                    无响应队列 + 48ms 节流
                  </Text>
                </Stack>
              </Button>
            </SimpleGrid>

            <Flex
              as="label"
              direction="column"
              align="center"
              justify="center"
              gap="1.5"
              rounded="md"
              borderWidth="1.5px"
              borderStyle="dashed"
              borderColor={connected && !flashing ? "brand.solid" : "border.card"}
              bg="bg.inset"
              px="4"
              py="6"
              textAlign="center"
              cursor={connected && !flashing ? "pointer" : "not-allowed"}
              opacity={connected && !flashing ? 1 : 0.6}
              transition="border-color 0.15s"
              _hover={connected && !flashing ? { borderColor: "brand.solid" } : undefined}
            >
              <Icon boxSize="20px" color={connected ? "brand.solid" : "fg.subtle"}>
                <LuFileUp />
              </Icon>
              <Text fontSize="sm" fontWeight="semibold">
                {flashing ? "正在刷写固件..." : connected ? "选择 .bin 固件并立即开始 OTA" : "请先在上方连接设备"}
              </Text>
              <Text fontFamily="mono" fontSize="11px" color="fg.muted">
                自动校验 Telink 启动头 (0x544C4E4B)
              </Text>
              <input
                type="file"
                accept=".bin"
                hidden
                disabled={!connected || flashing}
                onChange={(e) => void handleFileSelect(e)}
              />
            </Flex>

            <Alert.Root status="warning" variant="subtle" rounded="md">
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Description fontSize="xs">
                  请确认刷入对应芯片与引脚的 Telink <Code size="xs">.bin</Code> 固件，刷错固件可能需要 SWS 线刷恢复。
                </Alert.Description>
              </Alert.Content>
            </Alert.Root>
          </Card.Body>
        </Card.Root>
      </Stack>

      <Card.Root bg="bg.surface" borderColor="border.card" rounded="lg" h="full">
        <Card.Body p="4" gap="3" display="flex" flexDirection="column">
          <Flex align="center" justify="space-between" gap="2">
            <HStack gap="2">
              <Heading as="h2" fontFamily="serif" size="sm" fontWeight="semibold">
                升级进度与日志
              </Heading>
              <Badge
                size="xs"
                variant="outline"
                colorPalette={progress === 100 ? "green" : flashing ? "red" : "gray"}
                fontFamily="mono"
                rounded="sm"
              >
                {progress}%
              </Badge>
            </HStack>
            <HStack gap="1.5">
              <Button
                size="xs"
                h="7"
                rounded="md"
                fontFamily="mono"
                variant="outline"
                disabled={!logs.length}
                onClick={() => void handleCopyLogs()}
              >
                <Icon boxSize="12px" color={copied ? "green.500" : undefined}>
                  {copied ? <LuCheck /> : <LuCopy />}
                </Icon>
                {copied ? "已复制" : "复制"}
              </Button>
              <Button
                size="xs"
                h="7"
                rounded="md"
                fontFamily="mono"
                variant="outline"
                disabled={!logs.length}
                onClick={() => setLogs([])}
              >
                <Icon boxSize="12px">
                  <LuTrash2 />
                </Icon>
                清空
              </Button>
            </HStack>
          </Flex>

          <Stack gap="2" rounded="md" borderWidth="1px" borderColor="border.card" bg="bg.inset" p="3">
            <Progress.Root value={progress} size="sm" colorPalette={progress === 100 ? "green" : "red"} rounded="full">
              <Progress.Track>
                <Progress.Range />
              </Progress.Track>
            </Progress.Root>
            <Text fontFamily="mono" fontSize="xs" color="fg.muted">
              {status}
            </Text>
          </Stack>

          <Box
            flex="1"
            minH={{ base: "48", lg: "320px" }}
            maxH={{ base: "64", lg: "460px" }}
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
          >
            {logs.length ? logs.join("\n") : "暂无日志"}
          </Box>
        </Card.Body>
      </Card.Root>
    </SimpleGrid>
  );
}
