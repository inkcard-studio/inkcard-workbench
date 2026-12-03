import {
  Badge,
  Box,
  Button,
  Card,
  CloseButton,
  Dialog,
  Field,
  HStack,
  Heading,
  Icon,
  IconButton,
  Input,
  Menu,
  Portal,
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
  LuFolderOpen,
  LuPlus,
  LuSave,
  LuStar,
  LuTrash2,
  LuX,
} from "react-icons/lu";
import { openConfirmDialog } from "~/components/ui/confirm-dialog";
import { DateField } from "~/components/ui/date-field";
import { toaster } from "~/components/ui/toaster";
import { useApp } from "~/features/app-state/use-app";
import { InkAppDeployActions } from "~/features/inkapps/inkapp-deploy-actions";
import { InkAppPreviewCanvas } from "~/features/inkapps/inkapp-preview-canvas";
import { InkAppStatsCard } from "~/features/inkapps/inkapp-stats";
import {
  DEFAULT_TIMETABLE_SLOTS,
  SCHOOL_TIMETABLE_SLOTS,
  TIMETABLE_MAX_ROWS,
  WEEKDAY_SHORT,
  buildTimetableApp,
} from "~/features/inkapps/timetable-app";
import type {
  TimetableCell,
  TimetableLayoutMode,
  TimetableSlot,
  WeekCells,
  WeekendBehavior,
} from "~/features/inkapps/timetable-app";
import { useInkAppDeploy } from "~/features/inkapps/use-inkapp-deploy";
import { areBitmapFontsReady, preloadBitmapFonts } from "~/infra/canvas/bitmap-font";
import {
  addDaysIso,
  isoDateForWeekday,
  isoDateToUnixNoon,
  isoDateWeekday,
  todayIsoStr,
} from "~/infra/inkapp/helpers";
import { runInkVmSimulator } from "~/infra/inkapp/simulator";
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
  const { state, bleConnected, screenProfile } = useApp();
  const deploy = useInkAppDeploy();

  const [rows, setRows] = useState<EditableSlotRow[]>(() => loadSavedSlots());
  const [layoutMode, setLayoutMode] = useState<TimetableLayoutMode>("two_day");
  const [weekendBehavior, setWeekendBehavior] = useState<WeekendBehavior>("next_week");
  const [savedList, setSavedList] = useState<SavedTimetable[]>(() => loadSavedList());
  const [activeSavedId, setActiveSavedId] = useState<string | null>(null);
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [saveNameDraft, setSaveNameDraft] = useState("");
  const [previewDate, setPreviewDate] = useState(() => todayIsoStr());
  const [tzOffsetMin] = useState(() => -new Date().getTimezoneOffset());
  const [manualScreenId, setManualScreenId] = useState<ScreenProfileId>(screenProfile.id);
  const [fontsReady, setFontsReady] = useState(() => areBitmapFontsReady());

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
        theme: "red",
        slots,
        layoutMode,
        weekendBehavior,
        screen: activeScreen,
        bitmapFontsReady: fontsReady,
      }),
    [slots, layoutMode, weekendBehavior, activeScreen, fontsReady],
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

  function handleClearAllCells() {
    void openConfirmDialog({
      title: "确认清空课表内容？",
      description: "将清空当前编辑区全部节次的课程名称（已保存的课表存档不受影响）。",
      confirmLabel: "确认清空",
      confirmColorPalette: "red",
      onConfirm: () => {
        setRows((prev) =>
          prev.map((r) => ({
            ...r,
            days: r.days.map(() => ({ title: "", highlight: false })) as WeekCells,
          })),
        );
        toaster.create({ title: "已清空全部课程内容", type: "info", duration: 2000 });
      },
    });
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
    void openConfirmDialog({
      title: `确认删除存档「${name}」？`,
      description: "删除后该课表存档将从本机浏览器永久移除，无法恢复。",
      confirmLabel: "确认删除",
      confirmColorPalette: "red",
      onConfirm: () => {
        setSavedList((prev) => prev.filter((item) => item.id !== id));
        if (activeSavedId === id) setActiveSavedId(null);
        toaster.create({ title: `已删除存档「${name}」`, type: "info", duration: 2000 });
      },
    });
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
                    {layoutMode === "two_day" ? "墨水屏预览（今明两天横排）" : "墨水屏预览（整周竖排课表）"}
                  </Heading>
                </HStack>
                <HStack gap="1.5">
                  {deploy.canSendBle && state.flip180 && (
                    <Badge size="xs" variant="subtle" colorPalette="orange" fontFamily="mono" rounded="sm">
                      设备 180° 翻转
                    </Badge>
                  )}
                  <Badge size="xs" variant="subtle" colorPalette="green" fontFamily="mono" rounded="sm">
                    横屏 · {activeScreen.shortLabel}
                  </Badge>
                </HStack>
              </HStack>

              <InkAppPreviewCanvas simResult={simResult} screen={activeScreen} landscape />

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
                    墨水屏显示模式
                  </Text>
                  <HStack gap="1.5">
                    <Button
                      flex="1"
                      size="xs"
                      h="8"
                      rounded="md"
                      fontFamily="mono"
                      variant={layoutMode === "two_day" ? "solid" : "outline"}
                      colorPalette={layoutMode === "two_day" ? "red" : "gray"}
                      onClick={() => setLayoutMode("two_day")}
                    >
                      今明两天（横排）
                    </Button>
                    <Button
                      flex="1"
                      size="xs"
                      h="8"
                      rounded="md"
                      fontFamily="mono"
                      variant={layoutMode === "week" ? "solid" : "outline"}
                      colorPalette={layoutMode === "week" ? "red" : "gray"}
                      onClick={() => setLayoutMode("week")}
                    >
                      整周课表（竖排）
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

              {layoutMode === "two_day" && (
                <Stack gap="1">
                  <Text fontSize="xs" color="fg.muted">
                    周六 / 周日无课时
                  </Text>
                  <SimpleGrid columns={3} gap="1.5">
                    <Button
                      size="xs"
                      h="7"
                      rounded="md"
                      fontFamily="mono"
                      variant={weekendBehavior === "next_week" ? "solid" : "outline"}
                      colorPalette={weekendBehavior === "next_week" ? "red" : "gray"}
                      onClick={() => setWeekendBehavior("next_week")}
                    >
                      预告下周
                    </Button>
                    <Button
                      size="xs"
                      h="7"
                      rounded="md"
                      fontFamily="mono"
                      variant={weekendBehavior === "week_overview" ? "solid" : "outline"}
                      colorPalette={weekendBehavior === "week_overview" ? "red" : "gray"}
                      onClick={() => setWeekendBehavior("week_overview")}
                    >
                      整周全览
                    </Button>
                    <Button
                      size="xs"
                      h="7"
                      rounded="md"
                      fontFamily="mono"
                      variant={weekendBehavior === "normal" ? "solid" : "outline"}
                      colorPalette={weekendBehavior === "normal" ? "red" : "gray"}
                      onClick={() => setWeekendBehavior("normal")}
                    >
                      显示无课
                    </Button>
                  </SimpleGrid>
                </Stack>
              )}

              <InkAppStatsCard
                packed={packed}
                simResult={simResult}
                tzOffsetMin={tzOffsetMin}
                assetUnit="天"
              />

              <InkAppDeployActions
                canSendBle={deploy.canSendBle}
                isVirtualDevice={deploy.isVirtualDevice}
                uploading={deploy.uploading}
                deploying={deploy.deploying}
                deployPct={deploy.deployPct}
                busyText={deploy.busyText}
                appLabel="每日课程表"
                onDeploy={() => void deploy.deployBundle(packed.bundle, "每日课程表")}
                onDownload={() => deploy.downloadBundle(packed.bundle, `inkapp-timetable-${activeScreen.id}.inkapp`)}
              />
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
                onClick={handleClearAllCells}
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
                  <Table.ColumnHeader
                    w="92px"
                    textAlign="left"
                    px="2.5"
                    fontFamily="mono"
                    fontSize="xs"
                    py="2"
                    position="sticky"
                    left="0"
                    zIndex="2"
                    bg="bg.inset"
                  >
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
                    <Table.Cell p="1.5" bg="bg.inset" position="sticky" left="0" zIndex="1">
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
                              color={cell.highlight ? "red.fg" : undefined}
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
