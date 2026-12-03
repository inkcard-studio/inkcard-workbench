import {
  Badge,
  Box,
  Button,
  Card,
  Field,
  Flex,
  HStack,
  Heading,
  Icon,
  Progress,
  SimpleGrid,
  Stack,
  Text,
} from "@chakra-ui/react";
import { useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { LuCpu, LuEraser, LuFileUp, LuRotateCcw, LuTrash2, LuUsb } from "react-icons/lu";
import { openConfirmDialog } from "~/components/ui/confirm-dialog";
import { SelectField } from "~/components/ui/select-field";
import {
  SWS_ACTIVATE_TIMES,
  SWS_BAUD_RATES,
  buildCpuStopPkt,
  buildFlashByteCmdPkts,
  buildSectorErasePkts,
  buildSoftResetPkt,
  buildSwsSpeedPkt,
  buildWriteFlashBlkPkts,
  formatHexUpper,
  isValidTelinkBin,
} from "~/infra/tools/sws";

interface WebSerialPort {
  open(options: { baudRate: number; bufferSize?: number }): Promise<void>;
  setSignals(signals: { dataTerminalReady?: boolean; requestToSend?: boolean }): Promise<void>;
  close(): Promise<void>;
  writable: WritableStream<Uint8Array> | null;
}

interface NavWithSerial extends Navigator {
  serial?: {
    requestPort(): Promise<WebSerialPort>;
  };
}

function delay(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

export function SwsFlasherPage() {
  const [baud, setBaud] = useState<number>(460800);
  const [atime, setAtime] = useState<number>(3000);
  const [opened, setOpened] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fwName, setFwName] = useState("");
  const [fwSize, setFwSize] = useState(0);
  const [status, setStatus] = useState("请先打开 USB-TTL 串口并选择 .bin 固件");
  const [progress, setProgress] = useState(0);
  const [logs, setLogs] = useState<string[]>([]);

  const portRef = useRef<WebSerialPort | null>(null);
  const writerRef = useRef<WritableStreamDefaultWriter<Uint8Array> | null>(null);
  const fwRef = useRef<ArrayBuffer | null>(null);

  useEffect(() => {
    return () => {
      const w = writerRef.current;
      const p = portRef.current;
      writerRef.current = null;
      portRef.current = null;
      void (async () => {
        try {
          if (w) await w.close();
        } catch (err) {
          console.warn("Non-fatal error:", err);
        }
        try {
          if (p) await p.close();
        } catch (err) {
          console.warn("Non-fatal error:", err);
        }
      })();
    };
  }, []);

  function addLog(msg: string) {
    const ts = new Date().toTimeString().slice(0, 8);
    setLogs((prev) => [`[${ts}] ${msg}`, ...prev].slice(0, 150));
  }

  async function writeRaw(pkt: Uint8Array) {
    if (!writerRef.current) throw new Error("串口未打开");
    await writerRef.current.write(pkt);
  }

  async function writePkts(pkts: Uint8Array[]) {
    for (const p of pkts) await writeRaw(p);
  }

  async function togglePort() {
    if (opened) {
      try {
        if (writerRef.current) {
          await writerRef.current.close();
          writerRef.current = null;
        }
        if (portRef.current) {
          await portRef.current.close();
          portRef.current = null;
        }
        setOpened(false);
        setStatus("串口已关闭");
        addLog("USB-COM 已关闭");
      } catch (err: unknown) {
        addLog(`关闭失败: ${err instanceof Error ? err.message : String(err)}`);
      }
      return;
    }

    const serial = (navigator as NavWithSerial).serial;
    if (!serial) {
      setStatus("当前浏览器不支持 Web Serial，请使用桌面版 Chrome / Edge");
      addLog("当前浏览器不支持 Web Serial API");
      return;
    }

    try {
      const port = await serial.requestPort();
      await port.open({ baudRate: baud, bufferSize: 240 });
      const writer = port.writable?.getWriter();
      if (!writer) throw new Error("无法获取串口写入流");
      await port.setSignals({ dataTerminalReady: false, requestToSend: false });
      portRef.current = port;
      writerRef.current = writer;
      setOpened(true);
      setStatus(fwRef.current ? "串口已就绪，点击写入 Flash" : "串口已打开，请选择 .bin 固件");
      addLog(`USB-COM 已打开 (${baud} bps)`);
    } catch (err: unknown) {
      addLog(`打开串口失败: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async function activateChip() {
    const port = portRef.current;
    if (!port) throw new Error("串口未打开");
    setStatus("Reset DTR/RTS (100 ms)...");
    addLog("Reset DTR/RTS (100 ms)");
    await port.setSignals({ dataTerminalReady: true, requestToSend: true });
    await delay(100);
    await port.setSignals({ dataTerminalReady: false, requestToSend: false });

    await writeRaw(buildSoftResetPkt());

    const msg = `Activate (${(atime / 1000).toFixed(1)} sec)...`;
    setStatus(msg);
    addLog(msg);
    const stopPkt = buildCpuStopPkt();
    const t0 = Date.now();
    while (Date.now() - t0 < atime) {
      await writeRaw(stopPkt);
    }
    await writeRaw(buildSwsSpeedPkt(55));
    await writeRaw(stopPkt);
    await writePkts(buildFlashByteCmdPkts(0xab)); // FlashWakeUp
  }

  async function handleFileSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const buf = await file.arrayBuffer();
    if (!isValidTelinkBin(buf)) {
      fwRef.current = null;
      setFwName("");
      setFwSize(0);
      setStatus("所选文件不是有效的 Telink 固件 (.bin)");
      addLog("校验失败：缺少 0x544C4E4B 启动头");
      return;
    }
    fwRef.current = buf;
    setFwName(file.name);
    setFwSize(buf.byteLength);
    setStatus(opened ? "固件校验通过，可以写入 Flash" : "固件已加载，请先打开串口");
    addLog(`已选择固件 ${file.name} (${buf.byteLength} bytes)`);
  }

  async function handleFlashWrite() {
    const fw = fwRef.current;
    if (!fw || !opened) return;
    setBusy(true);
    setProgress(0);
    const t0 = Date.now();
    try {
      await activateChip();
      addLog(`开始写入 ${fw.byteLength} bytes 到 Flash...`);
      const total = fw.byteLength;
      let addr = 0;
      let left = total;
      while (left > 0) {
        if ((addr & 0x0fff) === 0) {
          setStatus(`擦除扇区 0x${formatHexUpper(addr, 6)}...`);
          await writePkts(buildSectorErasePkts(addr));
          await delay(300);
        }
        const chunkLen = Math.min(256, left);
        const pct = Math.round(((addr + chunkLen) / total) * 100);
        setProgress(pct);
        setStatus(`写入 0x${formatHexUpper(addr, 6)} (${pct}%)`);
        await writePkts(buildWriteFlashBlkPkts(addr, new Uint8Array(fw.slice(addr, addr + chunkLen))));
        await delay(10);
        addr += chunkLen;
        left -= chunkLen;
      }
      await writeRaw(buildSoftResetPkt());
      const sec = ((Date.now() - t0) / 1000).toFixed(1);
      setProgress(100);
      setStatus(`烧录完成并已软复位 (${sec}s)`);
      addLog(`写入完成，耗时 ${sec}s，已发送 Soft Reset MCU`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatus(`烧录失败: ${msg}`);
      addLog(`烧录失败: ${msg}`);
    } finally {
      setBusy(false);
    }
  }

  function handleEraseAll() {
    if (!opened || busy) return;
    void openConfirmDialog({
      title: "确认整片擦除 Flash？",
      description:
        "高危操作：将清空整颗 512KB Flash（包含当前固件与 0x76000 出厂 MAC/校准区），擦除后设备需重新线刷。",
      confirmLabel: "确认擦除",
      confirmColorPalette: "red",
      requireConfirmCheck: "我已备份原厂 512KB 固件",
      onConfirm: async () => {
        setBusy(true);
        try {
          await activateChip();
          setStatus("正在整片擦除 Flash (约 3.5 秒)...");
          addLog("Flash Erase All (3.5 sec)...");
          await writePkts(buildFlashByteCmdPkts(0x06)); // Write Enable
          await writePkts(buildFlashByteCmdPkts(0x60)); // Chip Erase
          await delay(3500);
          setStatus("整片擦除完成");
          addLog("Flash 整片擦除完成");
        } catch (err: unknown) {
          addLog(`擦除失败: ${err instanceof Error ? err.message : String(err)}`);
        } finally {
          setBusy(false);
        }
      },
    });
  }

  async function handleSoftReset() {
    if (!opened) return;
    setBusy(true);
    try {
      await activateChip();
      await writeRaw(buildSoftResetPkt());
      setStatus("已软复位 MCU");
      addLog("Soft Reset MCU 完成");
    } catch (err: unknown) {
      addLog(`复位失败: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Box
      as="main"
      display="grid"
      gridTemplateColumns={{ base: "1fr", lg: "minmax(0, 1fr) minmax(0, 1fr)" }}
      alignItems="start"
      gap={{ base: "4", lg: "5" }}
    >
      <Stack gap="4">
        <Card.Root bg="bg.surface" borderColor="border.card" rounded="lg">
          <Card.Body p="4" gap="3">
            <Flex align="center" justify="space-between" gap="2">
              <Box>
                <Heading as="h2" size="sm">
                  TLSR825x SWS 串口烧录器
                </Heading>
                <Text fontSize="xs" color="fg.muted" mt="0.5">
                  仅需 USB-TTL 的 TX 接板子 SWS 引脚即可在桌面 Chrome/Edge 烧录
                </Text>
              </Box>
              <Badge size="sm" variant="subtle" colorPalette={opened ? "green" : "gray"} rounded="full" flexShrink={0}>
                {opened ? "串口已打开" : "未连接"}
              </Badge>
            </Flex>

            <SimpleGrid columns={2} gap="2.5">
              <Field.Root>
                <Field.Label fontSize="xs" color="fg.muted">
                  波特率 (Baud)
                </Field.Label>
                <SelectField
                  size="sm"
                  disabled={opened || busy}
                  value={String(baud)}
                  onChange={(v) => setBaud(Number(v))}
                  options={SWS_BAUD_RATES.map((b) => ({ label: String(b), value: String(b) }))}
                />
              </Field.Root>
              <Field.Root>
                <Field.Label fontSize="xs" color="fg.muted">
                  激活时长 (Atime)
                </Field.Label>
                <SelectField
                  size="sm"
                  disabled={busy}
                  value={String(atime)}
                  onChange={(v) => setAtime(Number(v))}
                  options={SWS_ACTIVATE_TIMES.map((a) => ({ label: a.label, value: String(a.value) }))}
                />
              </Field.Root>
            </SimpleGrid>

            <Button
              w="full"
              size="sm"
              variant={opened ? "subtle" : "solid"}
              colorPalette={opened ? "red" : "blue"}
              disabled={busy}
              onClick={() => void togglePort()}
            >
              <Icon boxSize="15px">
                <LuUsb />
              </Icon>
              {opened ? "关闭串口" : "打开 USB-COM 串口"}
            </Button>
          </Card.Body>
        </Card.Root>

        <Card.Root bg="bg.surface" borderColor="border.card" rounded="lg">
          <Card.Body p="4" gap="3">
            <Flex
              as="label"
              direction="column"
              align="center"
              justify="center"
              gap="1"
              rounded="xl"
              borderWidth="1.5px"
              borderStyle="dashed"
              borderColor="border.card"
              bg="bg.inset"
              px="4"
              py="4"
              textAlign="center"
              cursor={busy ? "not-allowed" : "pointer"}
              _hover={{ borderColor: "brand.solid" }}
            >
              <Icon boxSize="18px" color="brand.solid">
                <LuFileUp />
              </Icon>
              <Text fontSize="sm" fontWeight="bold">
                {fwName ? `${fwName} (${fwSize} B)` : "点击选择 Telink .bin 固件"}
              </Text>
              <Text fontSize="xs" color="fg.muted">
                校验通过后点击下方「写入 Flash」
              </Text>
              <input type="file" accept=".bin" hidden disabled={busy} onChange={(e) => void handleFileSelect(e)} />
            </Flex>

            <Button
              w="full"
              size="sm"
              colorPalette="red"
              disabled={!opened || !fwSize || busy}
              onClick={() => void handleFlashWrite()}
            >
              <Icon boxSize="15px">
                <LuCpu />
              </Icon>
              写入 Flash
            </Button>

            <SimpleGrid columns={2} gap="2.5">
              <Button
                size="xs"
                variant="subtle"
                colorPalette="orange"
                disabled={!opened || busy}
                onClick={handleEraseAll}
              >
                <Icon boxSize="13px">
                  <LuEraser />
                </Icon>
                整片擦除 Flash
              </Button>
              <Button size="xs" variant="subtle" disabled={!opened || busy} onClick={() => void handleSoftReset()}>
                <Icon boxSize="13px">
                  <LuRotateCcw />
                </Icon>
                软复位 MCU
              </Button>
            </SimpleGrid>

            <Progress.Root value={progress} size="sm" colorPalette="red" rounded="full">
              <Progress.Track>
                <Progress.Range />
              </Progress.Track>
            </Progress.Root>
            <Text textAlign="center" fontSize="xs" color="fg.muted">
              {status}
            </Text>
          </Card.Body>
        </Card.Root>
      </Stack>

      <Card.Root
        bg="bg.surface"
        borderColor="border.card"
        rounded="lg"
        position={{ lg: "sticky" }}
        top={{ lg: "76px" }}
      >
        <Card.Body p="4" gap="2.5">
          <HStack justify="space-between">
            <Text fontSize="xs" fontWeight="bold" color="fg.muted">
              烧录日志
            </Text>
            <Button size="xs" variant="outline" onClick={() => setLogs([])}>
              <Icon boxSize="12px">
                <LuTrash2 />
              </Icon>
              清空
            </Button>
          </HStack>
          <Box
            maxH={{ base: "48", lg: "420px" }}
            overflowY="auto"
            rounded="xl"
            borderWidth="1px"
            borderColor="border.card"
            bg="bg.inset"
            p="2.5"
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
    </Box>
  );
}
