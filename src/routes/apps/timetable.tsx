import {
  Alert,
  Badge,
  Box,
  Button,
  Card,
  CloseButton,
  Dialog,
  Field,
  Flex,
  HStack,
  Heading,
  Icon,
  IconButton,
  Input,
  Menu,
  Portal,
  Progress,
  SimpleGrid,
  Stack,
  Table,
  Text,
} from "@chakra-ui/react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  LuArrowDown,
  LuArrowUp,
  LuBookOpen,
  LuChevronLeft,
  LuChevronRight,
  LuDownload,
  LuFolderOpen,
  LuPlus,
  LuSave,
  LuStar,
  LuTrash2,
  LuUpload,
  LuX,
} from "react-icons/lu";
import { DateField } from "~/components/ui/date-field";
import { toaster } from "~/components/ui/toaster";
import { useApp } from "~/features/app-state/use-app";
import { areBitmapFontsReady, preloadBitmapFonts } from "~/infra/canvas/bitmap-font";
import { INKAPP_SLOT_MAX_BYTES } from "~/infra/inkapp/isa";
import { renderSimFbToCanvas, runInkVmSimulator, simUnixToDate } from "~/infra/inkapp/simulator";
import {
  DEFAULT_TIMETABLE_SLOTS,
  SCHOOL_TIMETABLE_SLOTS,
  TIMETABLE_MAX_ROWS,
  WEEKDAY_SHORT,
  buildTimetableApp,
} from "~/infra/inkapp/timetable-app";
import type { TimetableCell, TimetableSlot, WeekCells } from "~/infra/inkapp/timetable-app";
import { DOT_GRID_STYLES } from "~/theme";
import { SCREEN_PROFILES } from "~/types";
import type { ScreenProfileId } from "~/types";

const STORAGE_KEY = "inkcard_timetable_grid_v1";
const SAVED_LIST_KEY = "inkcard_timetable_saved_v1";

interface SavedTimetable {
  id: string;
  name: string;
  updatedAt: number;
  slots: TimetableSlot[];
}

// Display order: Mon(1)..Sat(6), Sun(0)
const DISPLAY_DAYS = [1, 2, 3, 4, 5, 6, 0] as const;

type EditableSlotRow = TimetableSlot & { id: number };

let nextRowId = 1;

function cloneToEditableRows(slots: TimetableSlot[]): EditableSlotRow[] {
  return slots.map((s) => ({
    id: nextRowId++,
    label: s.label,
    days: s.days.map((c) => ({ title: c.title, highlight: Boolean(c.highlight) })) as WeekCells,
  }));
}

function createEmptyRow(label: string): EditableSlotRow {
  return {
    id: nextRowId++,
    label,
    days: [
      { title: "", highlight: false },
      { title: "", highlight: false },
      { title: "", highlight: false },
      { title: "", highlight: false },
      { title: "", highlight: false },
      { title: "", highlight: false },
      { title: "", highlight: false },
    ],
  };
}

function todayIsoStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function addDaysIso(baseIso: string, deltaDays: number): string {
  const parts = baseIso.split("-").map(Number);
  const dt = new Date(parts[0] || 2026, (parts[1] || 1) - 1, (parts[2] || 1) + deltaDays);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

function isoDateWeekday(iso: string): number {
  const parts = iso.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return new Date().getDay();
  }
  return new Date(parts[0], parts[1] - 1, parts[2]).getDay();
}

function isoDateForWeekday(targetWday: number): string {
  const d = new Date();
  const diff = (targetWday - d.getDay() + 7) % 7;
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diff);
  return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, "0")}-${String(target.getDate()).padStart(2, "0")}`;
}

function isoDateToUnixNoon(iso: string, tzOffsetMin: number): number {
  const parts = iso.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return Math.floor(Date.now() / 1000);
  }
  const utcMs = Date.UTC(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
  return Math.floor(utcMs / 1000) - tzOffsetMin * 60;
}

function isValidSlot(x: unknown): x is TimetableSlot {
  if (!x || typeof x !== "object") return false;
  const rec = x as Record<string, unknown>;
  if (typeof rec.label !== "string" || !Array.isArray(rec.days) || rec.days.length !== 7) return false;
  return rec.days.every(
    (c) => c && typeof c === "object" && typeof (c as Record<string, unknown>).title === "string",
  );
}

function loadSavedSlots(): EditableSlotRow[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed) && parsed.length > 0 && parsed.every(isValidSlot)) {
        return cloneToEditableRows(parsed.slice(0, TIMETABLE_MAX_ROWS));
      }
    }
  } catch (err) {
    console.warn("Failed to load saved timetable grid:", err);
  }
  return cloneToEditableRows(DEFAULT_TIMETABLE_SLOTS);
}

function loadSavedList(): SavedTimetable[] {
  try {
    const raw = localStorage.getItem(SAVED_LIST_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedTimetable =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as Record<string, unknown>).id === "string" &&
        typeof (item as Record<string, unknown>).name === "string" &&
        Array.isArray((item as Record<string, unknown>).slots) &&
        ((item as Record<string, unknown>).slots as unknown[]).every(isValidSlot),
    );
  } catch (err) {
    console.warn("Failed to load saved timetable list:", err);
    return [];
  }
}

export function TimetableAppPage() {
  const { state, ble, bleConnected, isVirtualDevice, screenProfile, uploading } = useApp();
  const canSendBle = bleConnected && !isVirtualDevice;

  const [theme, setTheme] = useState<"red" | "black">("red");
  const [rows, setRows] = useState<EditableSlotRow[]>(() => loadSavedSlots());
  const [savedList, setSavedList] = useState<SavedTimetable[]>(() => loadSavedList());
  const [activeSavedId, setActiveSavedId] = useState<string | null>(null);
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [saveNameDraft, setSaveNameDraft] = useState("");
  const [previewDate, setPreviewDate] = useState(() => todayIsoStr());
  const [tzOffsetMin] = useState(() => -new Date().getTimezoneOffset());
  const [manualScreenId, setManualScreenId] = useState<ScreenProfileId>(screenProfile.id);
  const [fontsReady, setFontsReady] = useState(() => areBitmapFontsReady());

  const [busyText, setBusyText] = useState("");
  const [deployPct, setDeployPct] = useState(0);
  const [deploying, setDeploying] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const slots = useMemo<TimetableSlot[]>(
    () => rows.map(({ label, days }) => ({ label, days })),
    [rows],
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(slots));
    } catch (err) {
      console.warn("Failed to save timetable grid:", err);
    }
  }, [slots]);

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_LIST_KEY, JSON.stringify(savedList));
    } catch (err) {
      console.warn("Failed to persist saved timetable list:", err);
    }
  }, [savedList]);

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
      buildTimetableApp({
        theme,
        slots,
        screen: activeScreen,
        bitmapFontsReady: fontsReady,
      }),
    [theme, slots, activeScreen, fontsReady],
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

  useEffect(() => {
    if (canvasRef.current && simResult.err === 0) {
      renderSimFbToCanvas(simResult.fb, canvasRef.current);
    }
  }, [simResult]);

  const nextWakeLabel = useMemo(() => {
    if (!simResult.wakeUpdated || simResult.nextWakeTs === 0) return "未预约";
    const d = simUnixToDate(simResult.nextWakeTs, tzOffsetMin);
    return `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")} ${String(d.hour).padStart(2, "0")}:${String(d.minute).padStart(2, "0")}:${String(d.second).padStart(2, "0")}`;
  }, [simResult.wakeUpdated, simResult.nextWakeTs, tzOffsetMin]);

  const previewWday = isoDateWeekday(previewDate);
  const tomorrowWday = (previewWday + 1) % 7;

  function updateSlotLabel(rowId: number, label: string) {
    setRows((prev) => prev.map((r) => (r.id === rowId ? { ...r, label } : r)));
  }

  function updateCell(rowId: number, dayIdx: number, patch: Partial<TimetableCell>) {
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== rowId) return r;
        const nextDays = r.days.map((c, idx) => (idx === dayIdx ? { ...c, ...patch } : c)) as WeekCells;
        return { ...r, days: nextDays };
      }),
    );
  }

  function addSlotRow() {
    if (rows.length >= TIMETABLE_MAX_ROWS) return;
    setRows((prev) => [...prev, createEmptyRow(`第${prev.length + 1}节`)]);
  }

  function removeSlotRow(rowId: number) {
    setRows((prev) => (prev.length <= 1 ? prev : prev.filter((r) => r.id !== rowId)));
  }

  function moveSlotRow(index: number, delta: -1 | 1) {
    setRows((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const tmp = next[index];
      next[index] = next[target];
      next[target] = tmp;
      return next;
    });
  }

  function clearAllCells() {
    setRows((prev) =>
      prev.map((r) => ({
        ...r,
        days: r.days.map(() => ({ title: "", highlight: false })) as WeekCells,
      })),
    );
    toaster.create({ title: "已清空全部课程内容", type: "info", duration: 2000 });
  }

  function applyPreset(preset: TimetableSlot[], name: string) {
    setRows(cloneToEditableRows(preset));
    setActiveSavedId(null);
    toaster.create({ title: `已载入「${name}」`, type: "info", duration: 2000 });
  }

  function openSaveDialog() {
    const active = savedList.find((item) => item.id === activeSavedId);
    setSaveNameDraft(active ? active.name : `我的课表 ${savedList.length + 1}`);
    setSaveDialogOpen(true);
  }

  function handleConfirmSave() {
    const name = saveNameDraft.trim();
    if (!name) return;
    const clonedSlots: TimetableSlot[] = slots.map((s) => ({
      label: s.label,
      days: s.days.map((c) => ({ title: c.title, highlight: Boolean(c.highlight) })) as WeekCells,
    }));
    const existing = savedList.find((item) => item.name === name);
    const id = existing ? existing.id : `tt_${Date.now()}`;
    const entry: SavedTimetable = { id, name, updatedAt: Date.now(), slots: clonedSlots };
    setSavedList((prev) => [entry, ...prev.filter((item) => item.id !== id)]);
    setActiveSavedId(id);
    setSaveDialogOpen(false);
    toaster.create({
      title: existing ? `已更新课表存档「${name}」` : `已保存课表存档「${name}」`,
      type: "success",
      duration: 2400,
    });
  }

  function handleLoadSaved(item: SavedTimetable) {
    setRows(cloneToEditableRows(item.slots));
    setActiveSavedId(item.id);
    toaster.create({ title: `已加载存档「${item.name}」`, type: "info", duration: 2000 });
  }

  function handleDeleteSaved(id: string, name: string) {
    setSavedList((prev) => prev.filter((item) => item.id !== id));
    if (activeSavedId === id) setActiveSavedId(null);
    toaster.create({ title: `已删除存档「${name}」`, type: "info", duration: 2000 });
  }

  function handleExportJson() {
    const payload = JSON.stringify({ version: 1, slots }, null, 2);
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "inkcard-timetable.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleImportJsonFile(file: File | null) {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const list =
        Array.isArray(parsed)
          ? parsed
          : parsed && typeof parsed === "object" && Array.isArray((parsed as Record<string, unknown>).slots)
            ? ((parsed as Record<string, unknown>).slots as unknown[])
            : null;
      if (!list || list.length === 0 || !list.every(isValidSlot)) {
        throw new Error("课表 JSON 格式无效");
      }
      setRows(cloneToEditableRows(list.slice(0, TIMETABLE_MAX_ROWS)));
      setActiveSavedId(null);
      toaster.create({ title: `已导入课表文件「${file.name}」`, type: "success", duration: 2400 });
    } catch (err) {
      toaster.create({
        title: err instanceof Error ? err.message : "导入失败，请检查 JSON 文件",
        type: "error",
        duration: 3500,
      });
    }
  }

  async function handleDeploy() {
    if (!canSendBle || deploying || uploading) return;
    setDeploying(true);
    setDeployPct(2);
    setBusyText("同步当前时间与时区...");
    try {
      await ble.syncTime();
      await ble.uploadAppBundle(packed.bundle, (pct, text) => {
        setDeployPct(pct);
        setBusyText(text);
      });
      setBusyText("触发 VM 首次运行并刷新屏幕...");
      const runRes = await ble.runInstalledApp();
      toaster.create({
        title: runRes.refreshRequested
          ? "每日课程表已部署并开始刷屏（约 15 秒），次日 00:00 自动切换"
          : "每日课程表已部署到卡片应用槽",
        type: "success",
        duration: 4000,
        closable: true,
      });
    } catch (err) {
      toaster.create({
        title: err instanceof Error ? err.message : String(err),
        type: "error",
        duration: 4500,
        closable: true,
      });
    } finally {
      setDeploying(false);
      setBusyText("");
      setDeployPct(0);
    }
  }

  function handleDownloadBundle() {
    const blob = new Blob([packed.bundle.slice()], { type: "application/octet-stream" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `inkapp-timetable-${activeScreen.id}.inkapp`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Stack as="main" gap={{ base: "4", lg: "5" }}>
      {/* Top Card: Live 2-Day E-Paper Table Preview & Deploy */}
      <Card.Root bg="bg.surface" borderColor="border.card" rounded="lg">
        <Card.Body p="4">
          <SimpleGrid columns={{ base: 1, lg: 2 }} gap={{ base: "4", lg: "5" }} alignItems="center">
            {/* Left: E-Paper Preview */}
            <Stack gap="3">
              <HStack justify="space-between" gap="2" flexWrap="wrap">
                <HStack gap="2">
                  <Icon boxSize="15px" color="brand.solid">
                    <LuBookOpen />
                  </Icon>
                  <Heading as="h2" fontFamily="serif" size="sm" fontWeight="semibold">
                    墨水屏预览（今明两天表格）
                  </Heading>
                </HStack>
                <HStack gap="1.5">
                  {canSendBle && state.flip180 && (
                    <Badge size="xs" variant="subtle" colorPalette="orange" fontFamily="mono" rounded="sm">
                      设备 180° 翻转
                    </Badge>
                  )}
                  <Badge size="xs" variant="subtle" colorPalette="green" fontFamily="mono" rounded="sm">
                    横屏 · {activeScreen.shortLabel}
                  </Badge>
                </HStack>
              </HStack>

              <Flex
                justify="center"
                align="center"
                py="5"
                px="3"
                rounded="md"
                borderWidth="1px"
                borderColor="border.card"
                bg="bg.inset"
                {...DOT_GRID_STYLES}
              >
                <Box
                  p="2"
                  rounded="md"
                  bg="bg.surface"
                  borderWidth="1px"
                  borderColor="border.emphasized"
                  shadow="sm"
                  maxW="full"
                >
                  <canvas
                    ref={canvasRef}
                    className="epd-canvas"
                    style={{
                      width: `min(100%, ${Math.round(activeScreen.height * 1.55)}px)`,
                      aspectRatio: `${activeScreen.height} / ${activeScreen.visibleW}`,
                      display: "block",
                      borderRadius: "2px",
                    }}
                  />
                </Box>
              </Flex>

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
            </Stack>

            {/* Right: Display Settings & Deploy */}
            <Stack gap="3.5">
              <SimpleGrid columns={!bleConnected ? { base: 1, sm: 2 } : 1} gap="2.5">
                <Stack gap="1">
                  <Text fontSize="xs" color="fg.muted">
                    主题配色
                  </Text>
                  <HStack gap="1.5">
                    <Button
                      flex="1"
                      size="xs"
                      h="8"
                      rounded="md"
                      fontFamily="mono"
                      variant={theme === "red" ? "solid" : "outline"}
                      colorPalette={theme === "red" ? "red" : "gray"}
                      onClick={() => setTheme("red")}
                    >
                      经典朱红
                    </Button>
                    <Button
                      flex="1"
                      size="xs"
                      h="8"
                      rounded="md"
                      fontFamily="mono"
                      variant={theme === "black" ? "solid" : "outline"}
                      colorPalette={theme === "black" ? "red" : "gray"}
                      onClick={() => setTheme("black")}
                    >
                      极简纯黑
                    </Button>
                  </HStack>
                </Stack>

                {!bleConnected && (
                  <Stack gap="1">
                    <Text fontSize="xs" color="fg.muted">
                      预览屏幕规格
                    </Text>
                    <HStack gap="1.5">
                      {(["213", "290"] as const).map((id) => (
                        <Button
                          key={id}
                          flex="1"
                          size="xs"
                          h="8"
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

              <SimpleGrid columns={3} gap="2" rounded="md" borderWidth="1px" borderColor="border.card" bg="bg.inset" p="2.5">
                <Stack gap="0.5">
                  <Text fontSize="10px" color="fg.subtle">
                    包体大小
                  </Text>
                  <Text fontFamily="mono" fontSize="xs" fontWeight="semibold">
                    {(packed.bundle.length / 1024).toFixed(2)} KB
                  </Text>
                </Stack>
                <Stack gap="0.5">
                  <Text fontSize="10px" color="fg.subtle">
                    字节码 / 素材
                  </Text>
                  <Text fontFamily="mono" fontSize="xs" fontWeight="semibold">
                    {packed.codeLen}B / {packed.assetCount}天
                  </Text>
                </Stack>
                <Stack gap="0.5">
                  <Text fontSize="10px" color="fg.subtle">
                    VM 执行步数
                  </Text>
                  <Text fontFamily="mono" fontSize="xs" fontWeight="semibold">
                    {simResult.stepsExecuted} 步
                  </Text>
                </Stack>
              </SimpleGrid>

              <Text fontFamily="mono" fontSize="11px" color="fg.subtle">
                预约下次自动翻页：{nextWakeLabel} · 占应用槽{" "}
                {((packed.bundle.length / INKAPP_SLOT_MAX_BYTES) * 100).toFixed(1)}%
              </Text>

              {deploying && (
                <Stack gap="1.5">
                  <HStack justify="space-between" fontSize="xs" fontFamily="mono">
                    <Text color="fg.muted">{busyText || "部署中..."}</Text>
                    <Text fontWeight="bold">{deployPct}%</Text>
                  </HStack>
                  <Progress.Root value={deployPct} size="sm" colorPalette="red">
                    <Progress.Track rounded="full">
                      <Progress.Range />
                    </Progress.Track>
                  </Progress.Root>
                </Stack>
              )}

              <HStack gap="2">
                <Button
                  flex="1"
                  size="sm"
                  rounded="md"
                  fontFamily="mono"
                  colorPalette="red"
                  loading={deploying}
                  loadingText="部署中"
                  disabled={!canSendBle || deploying || uploading}
                  onClick={() => void handleDeploy()}
                >
                  <Icon boxSize="14px">
                    <LuUpload />
                  </Icon>
                  一键部署并运行
                </Button>
                <Button
                  size="sm"
                  rounded="md"
                  fontFamily="mono"
                  variant="outline"
                  onClick={handleDownloadBundle}
                  title="导出 .inkapp 二进制文件"
                >
                  <Icon boxSize="14px">
                    <LuDownload />
                  </Icon>
                  导出
                </Button>
              </HStack>

              {!canSendBle && (
                <Alert.Root status="info" size="sm" rounded="md">
                  <Alert.Indicator />
                  <Alert.Title fontSize="xs">
                    {isVirtualDevice
                      ? "虚拟测试设备不支持写入真实 Flash，请连接真实 InkCard 设备后部署。"
                      : "请先在顶部连接蓝牙设备，即可一键同步时钟并部署每日课程表。"}
                  </Alert.Title>
                </Alert.Root>
              )}
            </Stack>
          </SimpleGrid>
        </Card.Body>
      </Card.Root>

      {/* Bottom Full-Width Card: Full-Week 7-Day Table Editor */}
      <Card.Root bg="bg.surface" borderColor="border.card" rounded="lg">
        <Card.Body p="4" gap="3">
          <input
            ref={importInputRef}
            type="file"
            accept=".json,application/json"
            style={{ display: "none" }}
            onChange={(e) => {
              const file = e.target.files?.[0] ?? null;
              e.target.value = "";
              void handleImportJsonFile(file);
            }}
          />

          <HStack justify="space-between" gap="2" flexWrap="wrap">
            <HStack gap="2" flexWrap="wrap">
              <Heading as="h2" fontFamily="serif" size="sm" fontWeight="semibold">
                一周完整课表
              </Heading>
              <Badge size="xs" variant="subtle" colorPalette="gray" fontFamily="mono">
                {rows.length}/{TIMETABLE_MAX_ROWS} 时段
              </Badge>
              <Badge size="xs" variant="subtle" colorPalette="green" fontFamily="mono">
                已自动保存
              </Badge>
            </HStack>

            <HStack gap="1.5" flexWrap="wrap">
              <Button
                size="2xs"
                h="7"
                variant="outline"
                colorPalette="red"
                fontFamily="mono"
                onClick={openSaveDialog}
              >
                <Icon boxSize="12px">
                  <LuSave />
                </Icon>
                保存课表
              </Button>

              <Menu.Root>
                <Menu.Trigger asChild>
                  <Button size="2xs" h="7" variant="outline" fontFamily="mono">
                    <Icon boxSize="12px">
                      <LuFolderOpen />
                    </Icon>
                    模板 / 备份
                  </Button>
                </Menu.Trigger>
                <Portal>
                  <Menu.Positioner>
                    <Menu.Content minW="160px">
                      <Menu.Item
                        value="preset-uni"
                        fontSize="xs"
                        onClick={() => applyPreset(DEFAULT_TIMETABLE_SLOTS, "大学示例")}
                      >
                        载入：大学示例
                      </Menu.Item>
                      <Menu.Item
                        value="preset-school"
                        fontSize="xs"
                        onClick={() => applyPreset(SCHOOL_TIMETABLE_SLOTS, "中小学示例")}
                      >
                        载入：中小学示例
                      </Menu.Item>
                      <Menu.Separator />
                      <Menu.Item value="export-json" fontSize="xs" onClick={handleExportJson}>
                        导出课表 JSON 备份
                      </Menu.Item>
                      <Menu.Item
                        value="import-json"
                        fontSize="xs"
                        onClick={() => importInputRef.current?.click()}
                      >
                        从 JSON 文件导入
                      </Menu.Item>
                    </Menu.Content>
                  </Menu.Positioner>
                </Portal>
              </Menu.Root>

              <Button
                size="2xs"
                h="7"
                variant="ghost"
                fontFamily="mono"
                onClick={clearAllCells}
              >
                清空内容
              </Button>

              <Button
                size="2xs"
                h="7"
                variant="solid"
                colorPalette="red"
                fontFamily="mono"
                disabled={rows.length >= TIMETABLE_MAX_ROWS}
                onClick={addSlotRow}
              >
                <Icon boxSize="12px">
                  <LuPlus />
                </Icon>
                添加时段
              </Button>
            </HStack>
          </HStack>

          {savedList.length > 0 && (
            <HStack gap="1.5" flexWrap="wrap" align="center">
              <Text fontSize="11px" color="fg.subtle" fontFamily="mono">
                我的存档：
              </Text>
              {savedList.map((item) => {
                const isActive = item.id === activeSavedId;
                return (
                  <HStack
                    key={item.id}
                    gap="0.5"
                    pl="2"
                    pr="1"
                    py="0.5"
                    rounded="md"
                    borderWidth="1px"
                    borderColor={isActive ? "red.emphasized" : "border.card"}
                    bg={isActive ? "red.subtle" : "bg.inset"}
                  >
                    <Button
                      size="2xs"
                      h="5"
                      px="0"
                      variant="plain"
                      fontFamily="mono"
                      fontSize="11px"
                      fontWeight={isActive ? "semibold" : "normal"}
                      onClick={() => handleLoadSaved(item)}
                    >
                      {item.name}
                    </Button>
                    <IconButton
                      aria-label={`删除存档 ${item.name}`}
                      size="2xs"
                      minW="4"
                      h="4"
                      variant="ghost"
                      colorPalette="gray"
                      onClick={() => handleDeleteSaved(item.id, item.name)}
                    >
                      <LuX />
                    </IconButton>
                  </HStack>
                );
              })}
            </HStack>
          )}

          <Table.ScrollArea borderWidth="1px" borderColor="border.card" rounded="md">
            <Table.Root size="sm" variant="outline" showColumnBorder minW="860px">
              <Table.Header>
                <Table.Row bg="bg.inset">
                  <Table.ColumnHeader w="92px" textAlign="left" px="2.5" fontFamily="mono" fontSize="xs" py="2">
                    时段 / 时间
                  </Table.ColumnHeader>
                  {DISPLAY_DAYS.map((d) => {
                    const isPreviewToday = d === previewWday;
                    const isPreviewTomorrow = d === tomorrowWday;
                    return (
                      <Table.ColumnHeader
                        key={d}
                        p="1"
                        textAlign="left"
                        bg={isPreviewToday ? "red.subtle" : isPreviewTomorrow ? "bg.muted" : undefined}
                      >
                        <Button
                          size="xs"
                          w="full"
                          h="7"
                          px="2"
                          justifyContent="flex-start"
                          variant="ghost"
                          fontFamily="mono"
                          colorPalette={isPreviewToday ? "red" : "gray"}
                          onClick={() => setPreviewDate(isoDateForWeekday(d))}
                          title={`点击预览「${WEEKDAY_SHORT[d]} + ${WEEKDAY_SHORT[(d + 1) % 7]}」墨水屏效果`}
                        >
                          <HStack gap="1.5">
                            <Text fontWeight={isPreviewToday ? "bold" : "semibold"}>{WEEKDAY_SHORT[d]}</Text>
                            {isPreviewToday && (
                              <Badge size="xs" variant="solid" colorPalette="red" fontSize="9px" px="1">
                                今
                              </Badge>
                            )}
                            {isPreviewTomorrow && (
                              <Badge size="xs" variant="subtle" colorPalette="gray" fontSize="9px" px="1">
                                明
                              </Badge>
                            )}
                          </HStack>
                        </Button>
                      </Table.ColumnHeader>
                    );
                  })}
                  <Table.ColumnHeader w="74px" textAlign="left" px="2" fontFamily="mono" fontSize="xs" py="2">
                    操作
                  </Table.ColumnHeader>
                </Table.Row>
              </Table.Header>

              <Table.Body>
                {rows.map((row, rowIdx) => (
                  <Table.Row key={row.id}>
                    <Table.Cell p="1.5" bg="bg.inset">
                      <Input
                        size="xs"
                        px="2"
                        fontFamily="mono"
                        fontWeight="medium"
                        bg="bg.surface"
                        rounded="sm"
                        placeholder="08:00"
                        value={row.label}
                        onChange={(e) => updateSlotLabel(row.id, e.target.value)}
                      />
                    </Table.Cell>

                    {DISPLAY_DAYS.map((d) => {
                      const cell = row.days[d];
                      const isPreviewToday = d === previewWday;
                      const isPreviewTomorrow = d === tomorrowWday;
                      return (
                        <Table.Cell
                          key={d}
                          p="1"
                          bg={isPreviewToday ? "red.subtle/30" : isPreviewTomorrow ? "bg.inset/60" : undefined}
                        >
                          <HStack gap="0.5">
                            <Input
                              size="xs"
                              px="1.5"
                              rounded="sm"
                              borderColor={cell.highlight ? "red.emphasized" : "transparent"}
                              bg={cell.title ? "bg.surface" : "transparent"}
                              _hover={{ borderColor: "border.emphasized", bg: "bg.surface" }}
                              _focus={{ borderColor: "border.emphasized", bg: "bg.surface" }}
                              color={cell.highlight && theme === "red" ? "red.fg" : undefined}
                              fontWeight={cell.highlight ? "semibold" : undefined}
                              placeholder="—"
                              value={cell.title}
                              onChange={(e) => updateCell(row.id, d, { title: e.target.value })}
                            />
                            {cell.title.trim().length > 0 && (
                              <IconButton
                                aria-label="标红重点课程"
                                title={cell.highlight ? "取消标红" : "标红重点课程"}
                                size="2xs"
                                minW="5"
                                h="5"
                                variant={cell.highlight ? "solid" : "ghost"}
                                colorPalette={cell.highlight ? "red" : "gray"}
                                opacity={cell.highlight ? 1 : 0.45}
                                _hover={{ opacity: 1 }}
                                onClick={() => updateCell(row.id, d, { highlight: !cell.highlight })}
                              >
                                <LuStar />
                              </IconButton>
                            )}
                          </HStack>
                        </Table.Cell>
                      );
                    })}

                    <Table.Cell p="1" textAlign="center">
                      <HStack gap="0.5" justify="center">
                        <IconButton
                          aria-label="上移时段"
                          size="2xs"
                          variant="ghost"
                          disabled={rowIdx === 0}
                          onClick={() => moveSlotRow(rowIdx, -1)}
                        >
                          <LuArrowUp />
                        </IconButton>
                        <IconButton
                          aria-label="下移时段"
                          size="2xs"
                          variant="ghost"
                          disabled={rowIdx === rows.length - 1}
                          onClick={() => moveSlotRow(rowIdx, 1)}
                        >
                          <LuArrowDown />
                        </IconButton>
                        <IconButton
                          aria-label="删除时段"
                          size="2xs"
                          variant="ghost"
                          colorPalette="red"
                          disabled={rows.length <= 1}
                          onClick={() => removeSlotRow(row.id)}
                        >
                          <LuTrash2 />
                        </IconButton>
                      </HStack>
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table.Root>
          </Table.ScrollArea>

          <Text fontSize="11px" color="fg.subtle">
            点击表头星期（周一~周日）即可即时切换上方墨水屏预览的「今明两天」；在有课单元格内点亮星标可在朱红主题下标红重点课程；支持多份命名存档与 JSON 备份。
          </Text>
        </Card.Body>
      </Card.Root>

      {/* Save Named Timetable Dialog */}
      <Dialog.Root
        open={saveDialogOpen}
        onOpenChange={(e) => {
          if (!e.open) setSaveDialogOpen(false);
        }}
        placement="center"
        size="sm"
      >
        <Portal>
          <Dialog.Backdrop />
          <Dialog.Positioner>
            <Dialog.Content bg="bg.surface" borderColor="border.card" rounded="lg">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleConfirmSave();
                }}
              >
                <Dialog.Header>
                  <Dialog.Title fontFamily="serif" fontSize="md">
                    保存课表存档
                  </Dialog.Title>
                  <Dialog.CloseTrigger asChild>
                    <CloseButton size="sm" />
                  </Dialog.CloseTrigger>
                </Dialog.Header>
                <Dialog.Body>
                  <Field.Root>
                    <Field.Label fontSize="xs" color="fg.muted">
                      存档名称（同名存档将覆盖更新）
                    </Field.Label>
                    <Input
                      size="sm"
                      rounded="md"
                      placeholder="例如：2026春季课表 / 小明课表"
                      value={saveNameDraft}
                      onChange={(e) => setSaveNameDraft(e.target.value)}
                      autoFocus
                    />
                  </Field.Root>
                </Dialog.Body>
                <Dialog.Footer>
                  <Button size="sm" variant="outline" onClick={() => setSaveDialogOpen(false)}>
                    取消
                  </Button>
                  <Button
                    size="sm"
                    colorPalette="red"
                    type="submit"
                    disabled={!saveNameDraft.trim()}
                  >
                    保存
                  </Button>
                </Dialog.Footer>
              </form>
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>
    </Stack>
  );
}
