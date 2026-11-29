import {
  Badge,
  Box,
  Button,
  Card,
  Checkbox,
  Field,
  Flex,
  HStack,
  Icon,
  IconButton,
  Input,
  SimpleGrid,
  Stack,
  Text,
} from "@chakra-ui/react";
import { useEffect, useRef, useState } from "react";
import { LuBluetooth, LuSend, LuTrash2, LuUsb } from "react-icons/lu";
import { SelectField } from "~/components/ui/select-field";
import { formatDeviceWithRaw } from "~/features/app-state/device-aliases";
import { useApp } from "~/features/app-state/use-app";
import {
  FFE0_SVC,
  FFE1_CHR,
  NUS_RX,
  NUS_SVC,
  NUS_TX,
  UART_BAUDS,
  chunkBytes,
  parseAtInfoLine,
  parseHexString,
  toHexSpaced,
} from "~/infra/tools/uart";

interface LogItem {
  id: number;
  ts: string;
  dir: "rx" | "tx" | "sys" | "err";
  text: string;
}

interface GattChar extends EventTarget {
  value?: DataView;
  properties?: { writeWithoutResponse?: boolean };
  startNotifications(): Promise<GattChar>;
  writeValueWithoutResponse?(v: BufferSource): Promise<void>;
  writeValueWithResponse?(v: BufferSource): Promise<void>;
  writeValue?(v: BufferSource): Promise<void>;
}

interface GattDevice extends EventTarget {
  id: string;
  name?: string;
  gatt?: {
    connected: boolean;
    connect(): Promise<{
      getPrimaryService(
        uuid: string | number,
      ): Promise<{ getCharacteristic(uuid: string | number): Promise<GattChar> }>;
    }>;
    disconnect(): void;
  };
}

interface SerialPortLike {
  open(opts: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
}

interface NavDual extends Navigator {
  bluetooth?: { requestDevice(opts: unknown): Promise<GattDevice> };
  serial?: { requestPort(): Promise<SerialPortLike> };
}

const enc = new TextEncoder();
const dec = new TextDecoder("utf-8", { fatal: false });

function nowTs() {
  const d = new Date();
  return `${d.toTimeString().slice(0, 8)}.${String(d.getMilliseconds()).padStart(3, "0")}`;
}

export function BleUartPage() {
  const { getDeviceAlias } = useApp();
  /* BLE State */
  const [bleConnected, setBleConnected] = useState(false);
  const [bleName, setBleName] = useState("");
  const [bleLogs, setBleLogs] = useState<LogItem[]>([]);
  const [bleInput, setBleInput] = useState("");
  const [bleHexView, setBleHexView] = useState(false);
  const [bleHexSend, setBleHexSend] = useState(false);
  const [bleCrlf, setBleCrlf] = useState(true);
  const [bleStats, setBleStats] = useState({ rx: 0, tx: 0 });

  /* Serial State */
  const [serConnected, setSerConnected] = useState(false);
  const [serBaud, setSerBaud] = useState<number>(115200);
  const [serLogs, setSerLogs] = useState<LogItem[]>([]);
  const [serInput, setSerInput] = useState("");
  const [serHexView, setSerHexView] = useState(false);
  const [serHexSend, setSerHexSend] = useState(false);
  const [serCrlf, setSerCrlf] = useState(true);
  const [serStats, setSerStats] = useState({ rx: 0, tx: 0 });

  /* AT Config State */
  const [uartMode, setUartMode] = useState<"at" | "transparent">("at");
  const [vbat, setVbat] = useState("-- mV");
  const [mtu, setMtu] = useState("--");
  const [cfgName, setCfgName] = useState("");
  const [cfgBaud, setCfgBaud] = useState("115200");
  const [cfgTxPwr, setCfgTxPwr] = useState("3");
  const [cfgAdvInt, setCfgAdvInt] = useState("100");
  const [cfgEcho, setCfgEcho] = useState("0");
  const [cfgLog, setCfgLog] = useState("1");

  const logIdRef = useRef(0);
  const bleDevRef = useRef<GattDevice | null>(null);
  const bleRxRef = useRef<GattChar | null>(null);
  const bleHexViewRef = useRef(false);
  const serHexViewRef = useRef(false);
  const serPortRef = useRef<SerialPortLike | null>(null);
  const serReaderRef = useRef<ReadableStreamDefaultReader<Uint8Array> | null>(null);
  const serWriterRef = useRef<WritableStreamDefaultWriter<Uint8Array> | null>(null);
  const serReadingRef = useRef(false);
  const serLineBufRef = useRef("");

  useEffect(() => {
    bleHexViewRef.current = bleHexView;
  }, [bleHexView]);

  useEffect(() => {
    serHexViewRef.current = serHexView;
  }, [serHexView]);

  useEffect(() => {
    return () => {
      serReadingRef.current = false;
      const reader = serReaderRef.current;
      const writer = serWriterRef.current;
      const port = serPortRef.current;
      const dev = bleDevRef.current;
      serReaderRef.current = null;
      serWriterRef.current = null;
      serPortRef.current = null;
      bleDevRef.current = null;
      bleRxRef.current = null;
      try {
        if (dev?.gatt?.connected) dev.gatt.disconnect();
      } catch (err) {
        console.warn("Non-fatal error:", err);
      }
      void (async () => {
        try {
          if (reader) await reader.cancel();
        } catch (err) {
          console.warn("Non-fatal error:", err);
        }
        try {
          writer?.releaseLock();
        } catch (err) {
          console.warn("Non-fatal error:", err);
        }
        try {
          await port?.close();
        } catch (err) {
          console.warn("Non-fatal error:", err);
        }
      })();
    };
  }, []);

  function pushLog(setter: typeof setBleLogs, dir: LogItem["dir"], text: string) {
    const id = ++logIdRef.current;
    setter((prev) => [...prev.slice(-240), { id, ts: nowTs(), dir, text }]);
  }

  /* ---------- BLE ---------- */
  async function connectBle() {
    const bt = (navigator as NavDual).bluetooth;
    if (!bt) {
      pushLog(
        setBleLogs,
        "err",
        "当前浏览器不支持 Web Bluetooth，请使用 Chrome / Edge 或 iOS Safari + beacio 插件（不支持 iOS 主屏幕 PWA）",
      );
      return;
    }
    try {
      pushLog(setBleLogs, "sys", "正在扫描 BLE 透传设备 (NUS / 0xFFE0)...");
      const dev = await bt.requestDevice({
        filters: [{ services: [NUS_SVC] }, { services: [FFE0_SVC] }],
        optionalServices: [NUS_SVC, FFE0_SVC],
      });
      bleDevRef.current = dev;
      dev.addEventListener("gattserverdisconnected", () => {
        bleRxRef.current = null;
        setBleConnected(false);
        setBleName("");
        setUartMode("at");
        pushLog(setBleLogs, "sys", "BLE 连接已断开");
      });
      const server = await dev.gatt!.connect();
      let txChar: GattChar;
      try {
        const svc = await server.getPrimaryService(NUS_SVC);
        bleRxRef.current = await svc.getCharacteristic(NUS_RX);
        txChar = await svc.getCharacteristic(NUS_TX);
        pushLog(setBleLogs, "sys", `已连接 ${dev.name || dev.id} (Nordic UART)`);
      } catch {
        const svc = await server.getPrimaryService(FFE0_SVC);
        bleRxRef.current = txChar = await svc.getCharacteristic(FFE1_CHR);
        pushLog(setBleLogs, "sys", `已连接 ${dev.name || dev.id} (0xFFE0/0xFFE1)`);
      }
      await txChar.startNotifications();
      txChar.addEventListener("characteristicvaluechanged", (ev) => {
        const v = (ev.target as GattChar | null)?.value;
        if (!v) return;
        const bytes = new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
        setBleStats((s) => ({ ...s, rx: s.rx + bytes.length }));
        pushLog(setBleLogs, "rx", bleHexViewRef.current ? toHexSpaced(bytes) : dec.decode(bytes));
      });
      setBleConnected(true);
      setBleName(dev.name || "已连接");
      setUartMode("transparent");
    } catch (err: unknown) {
      pushLog(setBleLogs, "err", `连接失败: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async function bleSendBytes(bytes: Uint8Array) {
    const ch = bleRxRef.current;
    if (!ch || !bytes.length) return;
    try {
      for (const slice of chunkBytes(bytes, 200)) {
        if (ch.properties?.writeWithoutResponse && ch.writeValueWithoutResponse) {
          await ch.writeValueWithoutResponse(slice);
        } else if (ch.writeValueWithResponse) {
          await ch.writeValueWithResponse(slice);
        } else if (ch.writeValue) {
          await ch.writeValue(slice);
        }
      }
      setBleStats((s) => ({ ...s, tx: s.tx + bytes.length }));
      pushLog(setBleLogs, "tx", bleHexView ? toHexSpaced(bytes) : dec.decode(bytes));
    } catch (err: unknown) {
      pushLog(setBleLogs, "err", `发送失败: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  function handleBleSend() {
    if (!bleInput) return;
    if (bleHexSend) {
      const bytes = parseHexString(bleInput);
      if (!bytes) {
        pushLog(setBleLogs, "err", "HEX 格式错误（需偶数位 0-9A-F）");
        return;
      }
      void bleSendBytes(bytes);
    } else {
      void bleSendBytes(enc.encode(bleInput + (bleCrlf ? "\r\n" : "")));
    }
  }

  /* ---------- Web Serial ---------- */
  function handleAtLine(line: string) {
    const evt = parseAtInfoLine(line);
    if (!evt) return;
    switch (evt.type) {
      case "mode":
        setUartMode(evt.mode);
        break;
      case "name":
        setCfgName(evt.value);
        break;
      case "baud":
        setCfgBaud(evt.value);
        break;
      case "txpwr":
        setCfgTxPwr(evt.value);
        break;
      case "advint":
        setCfgAdvInt(evt.value);
        break;
      case "echo":
        setCfgEcho(evt.value);
        break;
      case "log":
        setCfgLog(evt.value);
        break;
      case "vbat":
        setVbat(evt.value);
        break;
      case "mtu":
        setMtu(evt.value);
        break;
    }
  }

  async function serReadLoop(port: SerialPortLike) {
    if (!port.readable) return;
    const reader = port.readable.getReader();
    serReaderRef.current = reader;
    try {
      while (serReadingRef.current) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value && value.length) {
          setSerStats((s) => ({ ...s, rx: s.rx + value.length }));
          const text = dec.decode(value);
          pushLog(setSerLogs, "rx", serHexViewRef.current ? toHexSpaced(value) : text);
          serLineBufRef.current += text;
          const parts = serLineBufRef.current.split(/\r?\n/);
          serLineBufRef.current = parts.pop() ?? "";
          parts.forEach(handleAtLine);
        }
      }
    } catch (err: unknown) {
      if (serReadingRef.current) {
        pushLog(setSerLogs, "err", `串口读取异常: ${err instanceof Error ? err.message : String(err)}`);
      }
    } finally {
      try {
        reader.releaseLock();
      } catch (err) {
        console.warn("Non-fatal error:", err);
      }
    }
  }

  async function connectSerial() {
    const serial = (navigator as NavDual).serial;
    if (!serial) {
      pushLog(setSerLogs, "err", "当前浏览器不支持 Web Serial，请使用桌面版 Chrome / Edge");
      return;
    }
    try {
      const port = await serial.requestPort();
      await port.open({ baudRate: serBaud });
      const writer = port.writable?.getWriter();
      if (!writer) throw new Error("无法打开串口写入流");
      serPortRef.current = port;
      serWriterRef.current = writer;
      serReadingRef.current = true;
      setSerConnected(true);
      setUartMode(bleConnected ? "transparent" : "at");
      pushLog(setSerLogs, "sys", `串口已打开 (${serBaud} 8N1)`);
      void serReadLoop(port);
    } catch (err: unknown) {
      pushLog(setSerLogs, "err", `打开串口失败: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async function disconnectSerial() {
    serReadingRef.current = false;
    try {
      if (serReaderRef.current) await serReaderRef.current.cancel();
    } catch (err) {
      console.warn("Non-fatal error:", err);
    }
    try {
      serWriterRef.current?.releaseLock();
    } catch (err) {
      console.warn("Non-fatal error:", err);
    }
    try {
      await serPortRef.current?.close();
    } catch (err) {
      console.warn("Non-fatal error:", err);
    }
    serPortRef.current = null;
    serReaderRef.current = null;
    serWriterRef.current = null;
    setSerConnected(false);
    pushLog(setSerLogs, "sys", "串口已关闭");
  }

  async function serSendBytes(bytes: Uint8Array) {
    if (!serWriterRef.current || !bytes.length) return;
    try {
      await serWriterRef.current.write(bytes);
      setSerStats((s) => ({ ...s, tx: s.tx + bytes.length }));
      pushLog(setSerLogs, "tx", serHexView ? toHexSpaced(bytes) : dec.decode(bytes));
    } catch (err: unknown) {
      pushLog(setSerLogs, "err", `串口发送失败: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async function sendAt(cmd: string) {
    if (uartMode === "transparent") {
      pushLog(setSerLogs, "sys", "当前处于透传模式，自动发送 +++ 切入 AT 模式...");
      await serSendBytes(enc.encode("+++"));
      await new Promise((r) => setTimeout(r, 80));
    }
    await serSendBytes(enc.encode(`${cmd}\r\n`));
  }

  function handleSerSend() {
    if (!serInput) return;
    if (serHexSend) {
      const bytes = parseHexString(serInput);
      if (!bytes) {
        pushLog(setSerLogs, "err", "HEX 格式错误");
        return;
      }
      void serSendBytes(bytes);
    } else {
      void serSendBytes(enc.encode(serInput + (serCrlf ? "\r\n" : "")));
    }
  }

  const logColor = (d: LogItem["dir"]) =>
    d === "rx" ? "green.400" : d === "tx" ? "blue.400" : d === "err" ? "red.400" : "fg.muted";
  const logPrefix = (d: LogItem["dir"]) => (d === "rx" ? "<< " : d === "tx" ? ">> " : d === "err" ? "!! " : "-- ");

  return (
    <Stack as="main" gap="4">
      <Flex wrap="wrap" gap="1.5" fontFamily="mono">
        <Badge size="sm" variant="subtle" colorPalette={bleConnected ? "green" : "gray"} rounded="full">
          BLE: {bleConnected ? formatDeviceWithRaw(bleName, getDeviceAlias(bleName), "已连接") : "未连接"}
        </Badge>
        <Badge size="sm" variant="subtle" colorPalette={serConnected ? "green" : "gray"} rounded="full">
          UART: {serConnected ? `${serBaud}` : "未连接"}
        </Badge>
        <Badge size="sm" variant="subtle" colorPalette={uartMode === "at" ? "orange" : "green"} rounded="full">
          {uartMode === "at" ? "AT 模式" : "纯透传"}
        </Badge>
        <Badge size="sm" variant="outline" rounded="full">
          VBAT: {vbat}
        </Badge>
        <Badge size="sm" variant="outline" rounded="full">
          MTU: {mtu}
        </Badge>
      </Flex>

      <SimpleGrid columns={{ base: 1, lg: 2 }} gap="4">
        <Card.Root bg="bg.surface" borderColor="border.card" rounded="lg">
          <Card.Body p="3.5" gap="2.5">
            <Flex wrap="wrap" align="center" justify="space-between" gap="2">
              <HStack gap="1.5">
                <Icon boxSize="15px" color="blue.400">
                  <LuBluetooth />
                </Icon>
                <Text fontSize="sm" fontWeight="bold">
                  BLE 蓝牙通道 (NUS / 0xFFE0)
                </Text>
              </HStack>
              <HStack gap="1.5">
                {!bleConnected ? (
                  <Button size="xs" h="8" fontFamily="mono" colorPalette="blue" onClick={() => void connectBle()}>
                    连接蓝牙
                  </Button>
                ) : (
                  <Button
                    size="xs"
                    h="8"
                    fontFamily="mono"
                    variant="subtle"
                    colorPalette="red"
                    onClick={() => bleDevRef.current?.gatt?.disconnect()}
                  >
                    断开
                  </Button>
                )}
                <IconButton
                  aria-label="清空 BLE 日志"
                  size="xs"
                  h="8"
                  w="8"
                  variant="outline"
                  onClick={() => {
                    setBleLogs([]);
                    setBleStats({ rx: 0, tx: 0 });
                  }}
                >
                  <Icon boxSize="13px">
                    <LuTrash2 />
                  </Icon>
                </IconButton>
              </HStack>
            </Flex>

            <Box
              h="44"
              overflowY="auto"
              rounded="md"
              borderWidth="1px"
              borderColor="border.card"
              bg="bg.inset"
              p="2.5"
              fontFamily="mono"
              fontSize="11.5px"
              whiteSpace="pre-wrap"
              wordBreak="break-all"
            >
              {bleLogs.map((l) => (
                <Box key={l.id}>
                  <Text as="span" mr="1.5" color="fg.subtle">
                    [{l.ts}]
                  </Text>
                  <Text as="span" color={logColor(l.dir)}>
                    {logPrefix(l.dir)}
                    {l.text}
                  </Text>
                </Box>
              ))}
            </Box>

            <HStack gap="2">
              <Input
                size="sm"
                h="9"
                bg="bg.inset"
                fontFamily="mono"
                placeholder="发送数据 (BLE -> UART)..."
                value={bleInput}
                onChange={(e) => setBleInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleBleSend()}
              />
              <Button
                size="sm"
                h="9"
                fontFamily="mono"
                colorPalette="blue"
                flexShrink={0}
                disabled={!bleConnected}
                onClick={handleBleSend}
              >
                <Icon boxSize="13px">
                  <LuSend />
                </Icon>
                发送
              </Button>
            </HStack>

            <Flex wrap="wrap" align="center" justify="space-between" gap="2" fontSize="xs" color="fg.muted">
              <HStack gap="3">
                <Checkbox.Root
                  size="sm"
                  checked={bleHexView}
                  onCheckedChange={(e) => setBleHexView(Boolean(e.checked))}
                >
                  <Checkbox.HiddenInput />
                  <Checkbox.Control />
                  <Checkbox.Label fontSize="xs">HEX 显示</Checkbox.Label>
                </Checkbox.Root>
                <Checkbox.Root
                  size="sm"
                  checked={bleHexSend}
                  onCheckedChange={(e) => setBleHexSend(Boolean(e.checked))}
                >
                  <Checkbox.HiddenInput />
                  <Checkbox.Control />
                  <Checkbox.Label fontSize="xs">HEX 发送</Checkbox.Label>
                </Checkbox.Root>
                <Checkbox.Root size="sm" checked={bleCrlf} onCheckedChange={(e) => setBleCrlf(Boolean(e.checked))}>
                  <Checkbox.HiddenInput />
                  <Checkbox.Control />
                  <Checkbox.Label fontSize="xs">\r\n</Checkbox.Label>
                </Checkbox.Root>
              </HStack>
              <HStack gap="2">
                <Button
                  size="xs"
                  h="7"
                  fontFamily="mono"
                  variant="outline"
                  disabled={!bleConnected}
                  onClick={() => void bleSendBytes(enc.encode("0123456789".repeat(10) + "\r\n"))}
                >
                  发 100B
                </Button>
                <Text fontFamily="mono" fontSize="11px">
                  RX:{bleStats.rx}B | TX:{bleStats.tx}B
                </Text>
              </HStack>
            </Flex>
          </Card.Body>
        </Card.Root>

        <Card.Root bg="bg.surface" borderColor="border.card" rounded="lg">
          <Card.Body p="3.5" gap="2.5">
            <Flex wrap="wrap" align="center" justify="space-between" gap="2">
              <HStack gap="1.5">
                <Icon boxSize="15px" color="orange.400">
                  <LuUsb />
                </Icon>
                <Text fontSize="sm" fontWeight="bold">
                  硬件串口通道 (Web Serial)
                </Text>
              </HStack>
              <HStack gap="1.5">
                <SelectField
                  size="xs"
                  w="28"
                  disabled={serConnected}
                  value={String(serBaud)}
                  onChange={(v) => setSerBaud(Number(v))}
                  options={UART_BAUDS.map((b) => ({ label: String(b), value: String(b) }))}
                />
                {!serConnected ? (
                  <Button size="xs" h="8" fontFamily="mono" colorPalette="orange" onClick={() => void connectSerial()}>
                    打开串口
                  </Button>
                ) : (
                  <Button
                    size="xs"
                    h="8"
                    fontFamily="mono"
                    variant="subtle"
                    colorPalette="red"
                    onClick={() => void disconnectSerial()}
                  >
                    关闭
                  </Button>
                )}
                <IconButton
                  aria-label="清空串口日志"
                  size="xs"
                  h="8"
                  w="8"
                  variant="outline"
                  onClick={() => {
                    setSerLogs([]);
                    setSerStats({ rx: 0, tx: 0 });
                  }}
                >
                  <Icon boxSize="13px">
                    <LuTrash2 />
                  </Icon>
                </IconButton>
              </HStack>
            </Flex>

            <Box
              h="44"
              overflowY="auto"
              rounded="md"
              borderWidth="1px"
              borderColor="border.card"
              bg="bg.inset"
              p="2.5"
              fontFamily="mono"
              fontSize="11.5px"
              whiteSpace="pre-wrap"
              wordBreak="break-all"
            >
              {serLogs.map((l) => (
                <Box key={l.id}>
                  <Text as="span" mr="1.5" color="fg.subtle">
                    [{l.ts}]
                  </Text>
                  <Text as="span" color={logColor(l.dir)}>
                    {logPrefix(l.dir)}
                    {l.text}
                  </Text>
                </Box>
              ))}
            </Box>

            <HStack gap="2">
              <Input
                size="sm"
                h="9"
                bg="bg.inset"
                fontFamily="mono"
                placeholder="输入 AT 指令或 UART -> BLE 透传数据..."
                value={serInput}
                onChange={(e) => setSerInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSerSend()}
              />
              <Button
                size="sm"
                h="9"
                fontFamily="mono"
                colorPalette="orange"
                flexShrink={0}
                disabled={!serConnected}
                onClick={handleSerSend}
              >
                <Icon boxSize="13px">
                  <LuSend />
                </Icon>
                发送
              </Button>
            </HStack>

            <Flex wrap="wrap" align="center" justify="space-between" gap="2" fontSize="xs" color="fg.muted">
              <HStack gap="3">
                <Checkbox.Root
                  size="sm"
                  checked={serHexView}
                  onCheckedChange={(e) => setSerHexView(Boolean(e.checked))}
                >
                  <Checkbox.HiddenInput />
                  <Checkbox.Control />
                  <Checkbox.Label fontSize="xs">HEX 显示</Checkbox.Label>
                </Checkbox.Root>
                <Checkbox.Root
                  size="sm"
                  checked={serHexSend}
                  onCheckedChange={(e) => setSerHexSend(Boolean(e.checked))}
                >
                  <Checkbox.HiddenInput />
                  <Checkbox.Control />
                  <Checkbox.Label fontSize="xs">HEX 发送</Checkbox.Label>
                </Checkbox.Root>
                <Checkbox.Root size="sm" checked={serCrlf} onCheckedChange={(e) => setSerCrlf(Boolean(e.checked))}>
                  <Checkbox.HiddenInput />
                  <Checkbox.Control />
                  <Checkbox.Label fontSize="xs">\r\n</Checkbox.Label>
                </Checkbox.Root>
              </HStack>
              <HStack gap="1.5">
                <Button
                  size="xs"
                  h="7"
                  fontFamily="mono"
                  variant="outline"
                  disabled={!serConnected}
                  onClick={() => void serSendBytes(enc.encode("+++"))}
                >
                  +++
                </Button>
                <Button
                  size="xs"
                  h="7"
                  fontFamily="mono"
                  variant="outline"
                  disabled={!serConnected}
                  onClick={() => void sendAt("AT+EXIT")}
                >
                  AT+EXIT
                </Button>
                <Text fontFamily="mono" fontSize="11px">
                  RX:{serStats.rx}B | TX:{serStats.tx}B
                </Text>
              </HStack>
            </Flex>
          </Card.Body>
        </Card.Root>
      </SimpleGrid>

      <Card.Root bg="bg.surface" borderColor="border.card" rounded="lg">
        <Card.Body p="3.5" gap="3">
          <Flex wrap="wrap" align="center" justify="space-between" gap="2">
            <Text fontSize="sm" fontWeight="bold">
              AT 可视化配置（掉电保存 Flash）
            </Text>
            <Flex wrap="wrap" gap="1.5">
              <Button
                size="xs"
                h="8"
                fontFamily="mono"
                colorPalette="red"
                disabled={!serConnected}
                onClick={() => void sendAt("AT+INFO?")}
              >
                读取 INFO
              </Button>
              <Button
                size="xs"
                h="8"
                fontFamily="mono"
                variant="outline"
                disabled={!serConnected}
                onClick={() => void sendAt("AT+VBAT?")}
              >
                测电压
              </Button>
              <Button
                size="xs"
                h="8"
                fontFamily="mono"
                variant="outline"
                disabled={!serConnected}
                onClick={() => void sendAt("AT+DISC")}
              >
                断开 BLE
              </Button>
              <Button
                size="xs"
                h="8"
                fontFamily="mono"
                variant="outline"
                disabled={!serConnected}
                onClick={() => void sendAt("AT+RESET")}
              >
                重启
              </Button>
              <Button
                size="xs"
                h="8"
                fontFamily="mono"
                variant="outline"
                colorPalette="red"
                disabled={!serConnected}
                onClick={() => void sendAt("AT+DEFAULT")}
              >
                恢复出厂
              </Button>
            </Flex>
          </Flex>

          <SimpleGrid columns={{ base: 1, sm: 2 }} gap="2.5">
            <Field.Root rounded="md" borderWidth="1px" borderColor="border.card" bg="bg.inset" p="2.5">
              <Field.Label fontSize="11px" color="fg.muted">
                蓝牙广播名 (AT+NAME=)
              </Field.Label>
              <HStack w="full" gap="1.5">
                <Input
                  size="xs"
                  h="8"
                  bg="bg.surface"
                  maxLength={20}
                  placeholder="ZK_UART_A49F"
                  value={cfgName}
                  onChange={(e) => setCfgName(e.target.value)}
                />
                <Button
                  size="xs"
                  h="8"
                  fontFamily="mono"
                  variant="outline"
                  flexShrink={0}
                  disabled={!serConnected || !cfgName.trim()}
                  onClick={() => void sendAt(`AT+NAME=${cfgName.trim()}`)}
                >
                  设置
                </Button>
              </HStack>
            </Field.Root>

            <Field.Root rounded="md" borderWidth="1px" borderColor="border.card" bg="bg.inset" p="2.5">
              <Field.Label fontSize="11px" color="fg.muted">
                串口波特率 (AT+BAUD=)
              </Field.Label>
              <HStack w="full" gap="1.5">
                <SelectField
                  size="xs"
                  value={cfgBaud}
                  onChange={setCfgBaud}
                  options={UART_BAUDS.map((b) => ({ value: String(b), label: String(b) }))}
                />
                <Button
                  size="xs"
                  h="8"
                  fontFamily="mono"
                  variant="outline"
                  flexShrink={0}
                  disabled={!serConnected}
                  onClick={() => void sendAt(`AT+BAUD=${cfgBaud}`)}
                >
                  设置
                </Button>
              </HStack>
            </Field.Root>

            <Field.Root rounded="md" borderWidth="1px" borderColor="border.card" bg="bg.inset" p="2.5">
              <Field.Label fontSize="11px" color="fg.muted">
                发射功率 (AT+TXPWR=)
              </Field.Label>
              <HStack w="full" gap="1.5">
                <SelectField
                  size="xs"
                  value={cfgTxPwr}
                  onChange={setCfgTxPwr}
                  options={[
                    { value: "0", label: "0 (-9.9 dBm)" },
                    { value: "1", label: "1 (-3.6 dBm)" },
                    { value: "2", label: "2 (0.0 dBm)" },
                    { value: "3", label: "3 (+3.0 dBm)" },
                    { value: "4", label: "4 (+10.3 dBm)" },
                  ]}
                />
                <Button
                  size="xs"
                  h="8"
                  fontFamily="mono"
                  variant="outline"
                  flexShrink={0}
                  disabled={!serConnected}
                  onClick={() => void sendAt(`AT+TXPWR=${cfgTxPwr}`)}
                >
                  设置
                </Button>
              </HStack>
            </Field.Root>

            <Field.Root rounded="md" borderWidth="1px" borderColor="border.card" bg="bg.inset" p="2.5">
              <Field.Label fontSize="11px" color="fg.muted">
                广播间隔 ms (AT+ADVINT=)
              </Field.Label>
              <HStack w="full" gap="1.5">
                <Input
                  size="xs"
                  h="8"
                  bg="bg.surface"
                  type="number"
                  min={20}
                  max={2000}
                  value={cfgAdvInt}
                  onChange={(e) => setCfgAdvInt(e.target.value)}
                />
                <Button
                  size="xs"
                  h="8"
                  fontFamily="mono"
                  variant="outline"
                  flexShrink={0}
                  disabled={!serConnected}
                  onClick={() => void sendAt(`AT+ADVINT=${cfgAdvInt}`)}
                >
                  设置
                </Button>
              </HStack>
            </Field.Root>

            <Field.Root rounded="md" borderWidth="1px" borderColor="border.card" bg="bg.inset" p="2.5">
              <Field.Label fontSize="11px" color="fg.muted">
                BLE 接收回显 (AT+ECHO=)
              </Field.Label>
              <HStack w="full" gap="1.5">
                <SelectField
                  size="xs"
                  value={cfgEcho}
                  onChange={setCfgEcho}
                  options={[
                    { value: "0", label: "0 - 关闭 (纯透传)" },
                    { value: "1", label: "1 - 开启 (自动回显)" },
                  ]}
                />
                <Button
                  size="xs"
                  h="8"
                  fontFamily="mono"
                  variant="outline"
                  flexShrink={0}
                  disabled={!serConnected}
                  onClick={() => void sendAt(`AT+ECHO=${cfgEcho}`)}
                >
                  设置
                </Button>
              </HStack>
            </Field.Root>

            <Field.Root rounded="md" borderWidth="1px" borderColor="border.card" bg="bg.inset" p="2.5">
              <Field.Label fontSize="11px" color="fg.muted">
                串口状态日志 (AT+LOG=)
              </Field.Label>
              <HStack w="full" gap="1.5">
                <SelectField
                  size="xs"
                  value={cfgLog}
                  onChange={setCfgLog}
                  options={[
                    { value: "1", label: "1 - 开启 (+CONNECTED)" },
                    { value: "0", label: "0 - 关闭 (纯净透传)" },
                  ]}
                />
                <Button
                  size="xs"
                  h="8"
                  fontFamily="mono"
                  variant="outline"
                  flexShrink={0}
                  disabled={!serConnected}
                  onClick={() => void sendAt(`AT+LOG=${cfgLog}`)}
                >
                  设置
                </Button>
              </HStack>
            </Field.Root>
          </SimpleGrid>
        </Card.Body>
      </Card.Root>
    </Stack>
  );
}
