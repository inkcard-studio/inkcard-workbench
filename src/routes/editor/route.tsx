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
  Input,
  SimpleGrid,
  Slider,
  Spinner,
  Stack,
  Switch,
  Tag,
  Text,
  Textarea,
} from "@chakra-ui/react";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, PointerEvent as ReactPointerEvent } from "react";
import {
  LuContrast,
  LuDownload,
  LuLayoutTemplate,
  LuRefreshCw,
  LuScanLine,
  LuStar,
  LuUndo2,
  LuUpload,
} from "react-icons/lu";
import { Navigate, useParams } from "react-router";
import { AppIcon } from "~/components/icon";
import { openConfirmDialog } from "~/components/ui/confirm-dialog";
import { DateField } from "~/components/ui/date-field";
import { SelectField } from "~/components/ui/select-field";
import { Tooltip } from "~/components/ui/tooltip";
import { useApp } from "~/features/app-state/use-app";
import {
  getCardById,
  getCardFields,
  getMatchingLayouts,
  resolveCardLayout,
  resolveCardOrientation,
} from "~/features/cards";
import {
  PIXEL_ARTWORKS,
  PIXEL_ART_CATEGORIES,
  subscribePixelArtLoad,
} from "~/features/cards/plugins/pixel-art";
import type { PixelArtCategory } from "~/features/cards/plugins/pixel-art";
import { areBitmapFontsReady, preloadBitmapFonts } from "~/infra/canvas/bitmap-font";
import {
  buildHardwareBitplanesHex,
  decodeQrFromImage,
  exportCrispPng,
  renderWithBitmapFont,
} from "~/infra/canvas/canvas";
import { DOT_GRID_STYLES } from "~/theme";
import type { DrawStroke } from "~/types";

const WEEKDAY_NAMES = ["一", "二", "三", "四", "五", "六", "日"];
const BRUSH_COLORS = [
  { hex: "#000000", label: "黑笔" },
  { hex: "#FF0000", label: "红笔" },
  { hex: "#FFFFFF", label: "橡皮" },
];

function canvasNormPt(e: ReactPointerEvent<HTMLCanvasElement>): [number, number] {
  const rect = e.currentTarget.getBoundingClientRect();
  const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
  return [Number(x.toFixed(4)), Number(y.toFixed(4))];
}

export function EditorPage() {
  const { templateId } = useParams();
  const tpl = getCardById(templateId);
  const {
    state,
    screenProfile,
    patchValues,
    resetValues,
    getOrientation,
    setOrientation,
    getLayoutId,
    setLayoutId,
    getInvert,
    toggleInvert,
    getSchemes,
    saveScheme,
    applyScheme,
    deleteScheme,
    ble,
    isVirtualDevice,
    uploading,
    progressPct,
    progressText,
    toastMsg,
    toastKind,
    showToast,
  } = useApp();

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const logicCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [loadedPhoto, setLoadedPhoto] = useState<HTMLImageElement | null>(null);
  const [artTick, setArtTick] = useState(0);
  const [pixelCat, setPixelCat] = useState<PixelArtCategory>("all");
  const [fontStatus, setFontStatus] = useState<"loading" | "ready" | "error">(() =>
    areBitmapFontsReady() ? "ready" : "loading",
  );

  const dragRef = useRef({ active: false, startX: 0, startY: 0, baseX: 0, baseY: 0 });
  const strokeRef = useRef<DrawStroke | null>(null);

  const savedTplValues = tpl ? state.values[tpl.id] : undefined;
  const vals = useMemo(() => (tpl ? { ...tpl.defaults, ...savedTplValues } : {}), [tpl, savedTplValues]);
  const matchingLayouts = useMemo(() => (tpl ? getMatchingLayouts(tpl, screenProfile) : []), [tpl, screenProfile]);
  const preferredLayoutId = tpl ? getLayoutId(tpl.id) : undefined;
  const activeLayout = useMemo(
    () => (tpl ? resolveCardLayout(tpl, screenProfile, preferredLayoutId) : undefined),
    [tpl, screenProfile, preferredLayoutId],
  );
  const activeFields = useMemo(() => (tpl ? getCardFields(tpl, activeLayout) : []), [tpl, activeLayout]);
  const ori = tpl ? resolveCardOrientation(tpl, activeLayout, getOrientation(tpl)) : "landscape";
  const allowedOrientations = activeLayout?.orientations;
  const inv = tpl ? getInvert(tpl.id) : false;
  const isPhoto = Boolean(tpl?.capabilities?.photo);
  const isDraw = Boolean(tpl?.capabilities?.draw);
  const isPixelArt = tpl?.id === "pixel-art";
  const filteredPixelArts = useMemo(
    () => (pixelCat === "all" ? PIXEL_ARTWORKS : PIXEL_ARTWORKS.filter((item) => item.category === pixelCat)),
    [pixelCat],
  );
  const qrDecodeField = tpl?.capabilities?.qrDecodeField;
  const W = ori === "portrait" ? screenProfile.visibleW : screenProfile.height;
  const H = ori === "portrait" ? screenProfile.height : screenProfile.visibleW;
  const PREVIEW_SCALE = 4;

  useEffect(() => {
    if (areBitmapFontsReady()) {
      return;
    }
    let active = true;
    void preloadBitmapFonts().then((ok) => {
      if (!active) return;
      setFontStatus(ok ? "ready" : "error");
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return subscribePixelArtLoad(() => {
      setArtTick((n) => n + 1);
    });
  }, []);

  useEffect(() => {
    void artTick;
    if (!tpl || !activeLayout || !previewCanvasRef.current || fontStatus !== "ready") return;
    if (!logicCanvasRef.current) {
      logicCanvasRef.current = document.createElement("canvas");
    }
    const logicCanvas = logicCanvasRef.current;
    if (logicCanvas.width !== W || logicCanvas.height !== H) {
      logicCanvas.width = W;
      logicCanvas.height = H;
    }
    const logicCtx = logicCanvas.getContext("2d", { willReadFrequently: true });
    if (!logicCtx) return;

    // 1. Render exact 1:1 logical pixels (W x H) for hardware push & export
    renderWithBitmapFont(logicCtx, (renderCtx) => {
      activeLayout.render({
        ctx: renderCtx,
        screen: screenProfile,
        width: W,
        height: H,
        orientation: ori,
        values: vals,
        extras: { photo: loadedPhoto, invert: inv },
      });
    });

    // 2. Blit each logical pixel as a crisp 4x4 block onto the preview canvas
    const previewCtx = previewCanvasRef.current.getContext("2d");
    if (!previewCtx) return;
    previewCtx.imageSmoothingEnabled = false;
    previewCtx.clearRect(0, 0, W * PREVIEW_SCALE, H * PREVIEW_SCALE);
    previewCtx.drawImage(logicCanvas, 0, 0, W * PREVIEW_SCALE, H * PREVIEW_SCALE);
  }, [tpl, activeLayout, screenProfile, W, H, ori, vals, loadedPhoto, inv, fontStatus, artTick]);

  if (!tpl || !activeLayout) {
    return <Navigate to="/" replace />;
  }

  const schemes = getSchemes(tpl.id);
  const toastColor = toastKind === "ok" ? "green.600" : toastKind === "err" ? "red.500" : "fg.muted";

  function handleCanvasPointerDown(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (!tpl) return;
    if (isDraw) {
      const newStroke: DrawStroke = {
        color: typeof vals.brushColor === "string" ? vals.brushColor : "#000000",
        size: Number(vals.brushSize) || 3,
        pts: [canvasNormPt(e)],
      };
      strokeRef.current = newStroke;
      e.currentTarget.setPointerCapture(e.pointerId);
      patchValues(tpl, (cur) => {
        const curStrokes = Array.isArray(cur.strokes) ? (cur.strokes as DrawStroke[]) : [];
        return { strokes: [...curStrokes, newStroke] };
      });
      return;
    }
    if (isPhoto && loadedPhoto) {
      dragRef.current = {
        active: true,
        startX: e.clientX,
        startY: e.clientY,
        baseX: parseFloat(String(vals.posX ?? "0")) || 0,
        baseY: parseFloat(String(vals.posY ?? "0")) || 0,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  }

  function handleCanvasPointerMove(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (!tpl) return;
    if (strokeRef.current && isDraw) {
      const pt = canvasNormPt(e);
      const pts = strokeRef.current.pts;
      const prev = pts[pts.length - 1];
      if (Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) >= 0.006) {
        const updatedStroke: DrawStroke = { ...strokeRef.current, pts: [...pts, pt] };
        strokeRef.current = updatedStroke;
        patchValues(tpl, (cur) => {
          const curStrokes = Array.isArray(cur.strokes) ? (cur.strokes as DrawStroke[]) : [];
          return { strokes: curStrokes.length ? [...curStrokes.slice(0, -1), updatedStroke] : [updatedStroke] };
        });
      }
      return;
    }
    if (dragRef.current.active && isPhoto) {
      const rect = e.currentTarget.getBoundingClientRect();
      const nx = Math.max(
        -100,
        Math.min(100, Math.round(dragRef.current.baseX + ((e.clientX - dragRef.current.startX) / rect.width) * 200)),
      );
      const ny = Math.max(
        -100,
        Math.min(100, Math.round(dragRef.current.baseY + ((e.clientY - dragRef.current.startY) / rect.height) * 200)),
      );
      patchValues(tpl, { posX: String(nx), posY: String(ny) });
    }
  }

  function handleCanvasPointerUp() {
    strokeRef.current = null;
    dragRef.current.active = false;
  }

  function handlePhotoFile(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    const img = new Image();
    img.addEventListener(
      "load",
      () => {
        setLoadedPhoto(img);
        URL.revokeObjectURL(img.src);
      },
      { once: true },
    );
    img.src = URL.createObjectURL(f);
    e.target.value = "";
  }

  function handleQrDecodeFile(e: ChangeEvent<HTMLInputElement>) {
    if (!tpl || !qrDecodeField) return;
    const targetField = qrDecodeField;
    const f = e.target.files?.[0];
    if (!f) return;
    const img = new Image();
    img.addEventListener(
      "load",
      () => {
        const decoded = decodeQrFromImage(img);
        URL.revokeObjectURL(img.src);
        if (decoded) {
          patchValues(tpl, { [targetField]: decoded });
          showToast("已识别二维码并重新生成高清矢量码", "ok");
        } else {
          showToast("未识别到标准二维码（暂不支持小程序码等非标准码）", "err");
        }
      },
      { once: true },
    );
    img.addEventListener(
      "error",
      () => {
        showToast("图片读取失败，请重新选择", "err");
      },
      { once: true },
    );
    img.src = URL.createObjectURL(f);
    e.target.value = "";
  }

  function handleSaveScheme() {
    if (!tpl) return;
    const suggest =
      (typeof vals.title === "string" && vals.title) ||
      (typeof vals.ssid === "string" && vals.ssid) ||
      (typeof vals.phone === "string" && vals.phone) ||
      (typeof vals.name === "string" && vals.name) ||
      `${tpl.title} #${schemes.length + 1}`;
    const name = (window.prompt("给这套方案起个名字：", suggest.slice(0, 14)) || "").trim();
    if (!name) return;
    saveScheme(tpl, name);
  }

  function handleResetCard() {
    if (!tpl) return;
    if (isPhoto) {
      resetValues(tpl);
      return;
    }
    void openConfirmDialog({
      title: isDraw ? "确认清空画布？" : `确认将「${tpl.title}」恢复默认？`,
      description: isDraw
        ? "将清除当前画布上的所有涂鸦笔迹，无法撤销。"
        : "将重置当前卡片的所有输入内容为默认值（已保存的方案不受影响）。",
      confirmLabel: isDraw ? "确认清空" : "恢复默认",
      confirmColorPalette: "red",
      onConfirm: () => resetValues(tpl),
    });
  }

  function handleDeleteScheme(schemeId: string, schemeName: string) {
    if (!tpl) return;
    void openConfirmDialog({
      title: `确认删除方案「${schemeName}」？`,
      description: "删除后该卡片方案将从本机浏览器移除，无法恢复。",
      confirmLabel: "确认删除",
      confirmColorPalette: "red",
      onConfirm: () => deleteScheme(tpl.id, schemeId),
    });
  }

  function handlePush() {
    if (!logicCanvasRef.current || !tpl) return;
    const rawHex = buildHardwareBitplanesHex(logicCanvasRef.current, ori, state.flip180, screenProfile);
    void ble.pushBitplanesHex(rawHex);
  }

  function handleExportPng() {
    if (!logicCanvasRef.current || !tpl) return;
    exportCrispPng(logicCanvasRef.current, `inkcard-${tpl.id}.png`, 4);
    showToast("已导出 4× 高清 PNG 预览图", "ok");
  }

  return (
    <Box
      as="main"
      display="grid"
      gridTemplateColumns={{ base: "1fr", lg: "460px minmax(0, 1fr)" }}
      alignItems="start"
      gap={{ base: "4", lg: "6" }}
    >
      <Card.Root
        bg="bg.surface"
        borderColor="border.card"
        rounded="lg"
        overflow="hidden"
        position={{ lg: "sticky" }}
        top={{ lg: "76px" }}
      >
        <Card.Body p="4" gap="3.5" alignItems="center" {...DOT_GRID_STYLES}>
          <Flex w="full" wrap="wrap" align="center" justify="space-between" gap="2">
            <Badge
              size="xs"
              variant="outline"
              fontFamily="mono"
              rounded="sm"
              h="7"
              display="inline-flex"
              alignItems="center"
            >
              {screenProfile.shortLabel} · {W}×{H}
            </Badge>
            {/* Unified height toolbar: every button is strictly size="xs" h="7" (28px) */}
            <HStack gap="1.5" align="center">
              <Tooltip content="黑白反色（保留红色）">
                <Button
                  size="xs"
                  h="7"
                  rounded="md"
                  fontFamily="mono"
                  variant={inv ? "subtle" : "outline"}
                  colorPalette={inv ? "red" : "gray"}
                  bg={inv ? undefined : "bg.surface"}
                  onClick={() => toggleInvert(tpl.id)}
                >
                  <Icon boxSize="13px">
                    <LuContrast />
                  </Icon>
                  反色
                </Button>
              </Tooltip>
              <Tooltip content="导出 4× 高清 PNG">
                <Button
                  size="xs"
                  h="7"
                  rounded="md"
                  fontFamily="mono"
                  variant="outline"
                  bg="bg.surface"
                  onClick={handleExportPng}
                >
                  <Icon boxSize="13px">
                    <LuDownload />
                  </Icon>
                  存图
                </Button>
              </Tooltip>
              <HStack
                gap="0"
                h="7"
                rounded="md"
                borderWidth="1px"
                borderColor="border.card"
                bg="bg.surface"
                overflow="hidden"
              >
                <Button
                  size="xs"
                  h="full"
                  rounded="none"
                  fontFamily="mono"
                  variant={ori === "portrait" ? "solid" : "ghost"}
                  colorPalette={ori === "portrait" ? "red" : "gray"}
                  px="2.5"
                  disabled={Boolean(allowedOrientations && !allowedOrientations.includes("portrait"))}
                  onClick={() => setOrientation(tpl.id, "portrait")}
                >
                  竖屏
                </Button>
                <Box w="1px" h="full" bg="border.card" />
                <Button
                  size="xs"
                  h="full"
                  rounded="none"
                  fontFamily="mono"
                  variant={ori === "landscape" ? "solid" : "ghost"}
                  colorPalette={ori === "landscape" ? "red" : "gray"}
                  px="2.5"
                  disabled={Boolean(allowedOrientations && !allowedOrientations.includes("landscape"))}
                  onClick={() => setOrientation(tpl.id, "landscape")}
                >
                  横屏
                </Button>
              </HStack>
            </HStack>
          </Flex>

          <Flex w="full" justify="center">
            <Flex
              w="full"
              maxW={ori === "portrait" ? "240px" : "full"}
              position="relative"
              align="center"
              justify="center"
              rounded="lg"
              borderWidth="1px"
              borderColor="border.emphasized"
              bg="#ECECE6"
              p="2.5"
              shadow="sm"
            >
              <canvas
                ref={previewCanvasRef}
                width={W * PREVIEW_SCALE}
                height={H * PREVIEW_SCALE}
                style={{
                  display: "block",
                  width: "100%",
                  height: "auto",
                  aspectRatio: `${W} / ${H}`,
                  touchAction: "none",
                  borderRadius: "2px",
                  border: "1px solid #94a3b8",
                  background: "#ffffff",
                  visibility: fontStatus === "ready" ? "visible" : "hidden",
                }}
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={handleCanvasPointerUp}
                onPointerCancel={handleCanvasPointerUp}
              />
              {fontStatus !== "ready" && (
                <Flex
                  position="absolute"
                  inset="2.5"
                  direction="column"
                  align="center"
                  justify="center"
                  gap="2"
                  rounded="xs"
                  bg="white"
                  color="gray.700"
                >
                  {fontStatus === "loading" ? (
                    <Fragment>
                      <Spinner size="sm" color="brand.solid" />
                      <Text fontFamily="mono" fontSize="xs" fontWeight="medium">
                        正在加载像素点阵字体...
                      </Text>
                    </Fragment>
                  ) : (
                    <Fragment>
                      <Text fontSize="xs" color="red.600" fontWeight="medium">
                        点阵字体加载失败
                      </Text>
                      <Button
                        size="xs"
                        h="7"
                        rounded="md"
                        fontFamily="mono"
                        colorPalette="red"
                        variant="subtle"
                        onClick={() => {
                          setFontStatus("loading");
                          void preloadBitmapFonts().then((ok) => setFontStatus(ok ? "ready" : "error"));
                        }}
                      >
                        <Icon boxSize="12px">
                          <LuRefreshCw />
                        </Icon>
                        重新加载
                      </Button>
                    </Fragment>
                  )}
                </Flex>
              )}
            </Flex>
          </Flex>

          <Button
            w="full"
            size="md"
            rounded="md"
            fontFamily="mono"
            colorPalette="red"
            position="relative"
            overflow="hidden"
            disabled={uploading || fontStatus !== "ready" || isVirtualDevice}
            onClick={handlePush}
          >
            <Box
              position="absolute"
              insetY="0"
              left="0"
              bg="whiteAlpha.300"
              transition="width 150ms linear"
              style={{ width: `${progressPct}%` }}
            />
            <Icon boxSize="16px" position="relative" zIndex={1}>
              <LuUpload />
            </Icon>
            <Text position="relative" zIndex={1} fontWeight="bold">
              {isVirtualDevice ? "虚拟设备（不支持真实发送）" : progressText}
            </Text>
          </Button>

          <Text minH="18px" w="full" textAlign="center" fontFamily="mono" fontSize="xs" color={toastColor}>
            {toastMsg}
          </Text>
        </Card.Body>
      </Card.Root>

      <Card.Root bg="bg.surface" borderColor="border.card" rounded="lg">
        <Card.Body p="4" gap="3.5">
          <HStack justify="space-between" gap="2" borderBottomWidth="1px" borderColor="border.card" pb="2.5">
            <HStack gap="2">
              <AppIcon name={tpl.icon} size={16} />
              <Heading as="h2" fontFamily="serif" size="sm" fontWeight="semibold">
                {tpl.title}设置
              </Heading>
            </HStack>
            <Button size="xs" h="7" rounded="md" fontFamily="mono" variant="outline" onClick={handleResetCard}>
              {isPhoto ? "重置位置" : isDraw ? "清空画布" : "恢复默认"}
            </Button>
          </HStack>

          {matchingLayouts.length > 1 && (
            <Stack gap="2" rounded="md" borderWidth="1px" borderColor="border.card" bg="bg.inset" p="3">
              <HStack justify="space-between" gap="2">
                <HStack gap="1.5" fontFamily="mono" fontSize="xs" color="fg.muted">
                  <Icon boxSize="13px">
                    <LuLayoutTemplate />
                  </Icon>
                  <Text>布局样式（适配 {screenProfile.shortLabel}）</Text>
                </HStack>
                <Badge size="xs" variant="outline" fontFamily="mono" rounded="sm">
                  {matchingLayouts.length} 种预设
                </Badge>
              </HStack>
              <SimpleGrid columns={{ base: 1, sm: 2 }} gap="2">
                {matchingLayouts.map((layout) => {
                  const active = layout.id === activeLayout.id;
                  return (
                    <Button
                      key={layout.id}
                      h="auto"
                      py="2"
                      px="2.5"
                      rounded="md"
                      justifyContent="flex-start"
                      textAlign="left"
                      variant={active ? "subtle" : "outline"}
                      colorPalette={active ? "red" : "gray"}
                      bg={active ? undefined : "bg.surface"}
                      onClick={() => setLayoutId(tpl.id, layout.id)}
                    >
                      <Stack gap="0.5" minW="0">
                        <Text fontSize="xs" fontWeight="semibold" truncate>
                          {layout.label}
                        </Text>
                        {layout.desc && (
                          <Text fontSize="11px" color="fg.muted" fontWeight="normal" truncate>
                            {layout.desc}
                          </Text>
                        )}
                      </Stack>
                    </Button>
                  );
                })}
              </SimpleGrid>
            </Stack>
          )}

          {!isPhoto && (
            <Stack gap="2" rounded="md" borderWidth="1px" borderColor="border.card" bg="bg.inset" p="3">
              <HStack justify="space-between" gap="2">
                <HStack gap="1.5" fontFamily="mono" fontSize="xs" color="fg.muted">
                  <Icon boxSize="13px">
                    <LuStar />
                  </Icon>
                  <Text>我的方案（{schemes.length}）</Text>
                </HStack>
                <Button size="xs" h="7" rounded="md" fontFamily="mono" variant="outline" onClick={handleSaveScheme}>
                  + 保存方案
                </Button>
              </HStack>
              {schemes.length > 0 && (
                <Flex wrap="wrap" gap="1.5">
                  {schemes.map((sc) => (
                    <Tag.Root key={sc.id} size="md" variant="surface" rounded="md">
                      <Tag.Label cursor="pointer" onClick={() => applyScheme(tpl, sc)}>
                        {sc.name}
                      </Tag.Label>
                      <Tag.EndElement>
                        <Tag.CloseTrigger cursor="pointer" onClick={() => handleDeleteScheme(sc.id, sc.name)} />
                      </Tag.EndElement>
                    </Tag.Root>
                  ))}
                </Flex>
              )}
            </Stack>
          )}

          {isDraw ? (
            <Stack gap="3">
              <Flex wrap="wrap" align="center" justify="space-between" gap="2">
                <HStack gap="1.5">
                  {BRUSH_COLORS.map((c) => {
                    const active = vals.brushColor === c.hex;
                    return (
                      <Button
                        key={c.hex}
                        size="xs"
                        h="7"
                        rounded="md"
                        fontFamily="mono"
                        variant={active ? "subtle" : "outline"}
                        colorPalette={active ? "red" : "gray"}
                        onClick={() => patchValues(tpl, { brushColor: c.hex })}
                      >
                        <Box boxSize="3" rounded="full" borderWidth="1px" borderColor="border.emphasized" bg={c.hex} />
                        {c.label}
                      </Button>
                    );
                  })}
                </HStack>
                <Button
                  size="xs"
                  h="7"
                  rounded="md"
                  fontFamily="mono"
                  variant="outline"
                  onClick={() => {
                    const list = Array.isArray(vals.strokes) ? (vals.strokes as DrawStroke[]) : [];
                    if (list.length) patchValues(tpl, { strokes: list.slice(0, -1) });
                  }}
                >
                  <Icon boxSize="13px">
                    <LuUndo2 />
                  </Icon>
                  撤销
                </Button>
              </Flex>

              <Slider.Root
                w="full"
                size="sm"
                colorPalette="red"
                min={1}
                max={10}
                step={1}
                value={[Number(vals.brushSize) || 3]}
                onValueChange={(e) => patchValues(tpl, { brushSize: String(e.value[0]) })}
              >
                <HStack justify="space-between" mb="1.5">
                  <Slider.Label fontSize="xs" color="fg.muted">
                    画笔粗细
                  </Slider.Label>
                  <Text fontSize="xs" color="fg.muted" fontFamily="mono">
                    {String(vals.brushSize || 3)} px
                  </Text>
                </HStack>
                <Slider.Control>
                  <Slider.Track>
                    <Slider.Range />
                  </Slider.Track>
                  <Slider.Thumbs />
                </Slider.Control>
              </Slider.Root>

              <Text fontSize="xs" color="fg.muted">
                提示：直接在上方墨水屏预览框里用手指或鼠标涂鸦，支持黑/红/白三色与撤销。
              </Text>
            </Stack>
          ) : (
            <Fragment>
              {isPixelArt && (
                <Stack gap="2.5" rounded="md" borderWidth="1px" borderColor="border.card" bg="bg.inset" p="3">
                  <HStack justify="space-between" gap="2">
                    <Text fontFamily="mono" fontSize="xs" fontWeight="semibold" color="fg.muted">
                      像素画图库（{filteredPixelArts.length} / {PIXEL_ARTWORKS.length}）
                    </Text>
                    <Button
                      size="xs"
                      h="6"
                      rounded="md"
                      fontFamily="mono"
                      variant="outline"
                      onClick={() => {
                        const pool = filteredPixelArts.length > 1
                          ? filteredPixelArts.filter((a) => a.id !== vals.artwork)
                          : PIXEL_ARTWORKS;
                        const pick = pool[Math.floor(Math.random() * pool.length)];
                        if (pick) {
                          patchValues(tpl, { artwork: pick.id });
                          if (pick.orientation !== ori) {
                            setOrientation(tpl.id, pick.orientation);
                          }
                        }
                      }}
                    >
                      随机一张
                    </Button>
                  </HStack>

                  <Flex wrap="wrap" gap="1.5">
                    {PIXEL_ART_CATEGORIES.map((cat) => {
                      const active = pixelCat === cat.id;
                      return (
                        <Button
                          key={cat.id}
                          size="xs"
                          h="6"
                          px="2.5"
                          rounded="full"
                          fontFamily="mono"
                          variant={active ? "solid" : "outline"}
                          colorPalette={active ? "red" : "gray"}
                          bg={active ? undefined : "bg.surface"}
                          onClick={() => setPixelCat(cat.id)}
                        >
                          {cat.label}
                        </Button>
                      );
                    })}
                  </Flex>

                  <Box
                    maxH="360px"
                    overflowY="auto"
                    pr="1"
                    style={{ WebkitOverflowScrolling: "touch" }}
                  >
                    <SimpleGrid
                      columns={pixelCat === "wide" ? { base: 2, sm: 2 } : { base: 3, sm: 4 }}
                      gap="2"
                      alignItems="start"
                    >
                      {filteredPixelArts.map((item) => {
                        const active = (typeof vals.artwork === "string" ? vals.artwork : "cat") === item.id;
                        const isWideItem = item.orientation === "landscape";
                        return (
                          <Box
                            key={item.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => {
                              patchValues(tpl, { artwork: item.id });
                              if (item.orientation !== ori) {
                                setOrientation(tpl.id, item.orientation);
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                patchValues(tpl, { artwork: item.id });
                                if (item.orientation !== ori) {
                                  setOrientation(tpl.id, item.orientation);
                                }
                              }
                            }}
                            rounded="md"
                            overflow="hidden"
                            borderWidth="2px"
                            borderColor={active ? "brand.solid" : "border.card"}
                            bg="bg.surface"
                            textAlign="center"
                            cursor="pointer"
                            transition="border-color 120ms ease"
                            _hover={{ borderColor: active ? "brand.solid" : "border.emphasized" }}
                          >
                            <Box
                              position="relative"
                              w="full"
                              pb={isWideItem ? "56.25%" : "165%"}
                              bg={item.bg}
                              overflow="hidden"
                            >
                              <img
                                src={item.src}
                                alt={item.label}
                                loading="lazy"
                                style={{
                                  position: "absolute",
                                  inset: 0,
                                  width: "100%",
                                  height: "100%",
                                  objectFit: "cover",
                                  imageRendering: "pixelated",
                                  display: "block",
                                }}
                              />
                            </Box>
                            <Text
                              px="1"
                              py="1"
                              fontSize="11px"
                              fontWeight={active ? "bold" : "medium"}
                              color={active ? "brand.solid" : "fg"}
                              truncate
                            >
                              {item.label}
                            </Text>
                          </Box>
                        );
                      })}
                    </SimpleGrid>
                  </Box>
                </Stack>
              )}

              {isPhoto && (
                <Box
                  as="label"
                  display="block"
                  cursor="pointer"
                  rounded="md"
                  borderWidth="1px"
                  borderStyle="dashed"
                  borderColor="border.emphasized"
                  bg="bg.inset"
                  px="4"
                  py="3.5"
                  textAlign="center"
                  _hover={{ borderColor: "brand.solid" }}
                >
                  <Text fontFamily="mono" fontSize="xs" fontWeight="bold" color="brand.solid" mb="1">
                    点击选择手机相册 / 本地图片
                  </Text>
                  <Text fontSize="xs" color="fg.muted">
                    选图后可在上方预览框直接拖动位置，或用下方滑块微调
                  </Text>
                  <input type="file" accept="image/*" hidden onChange={handlePhotoFile} />
                </Box>
              )}

              {qrDecodeField && (
                <Box
                  as="label"
                  display="block"
                  cursor="pointer"
                  rounded="md"
                  borderWidth="1px"
                  borderStyle="dashed"
                  borderColor="border.emphasized"
                  bg="bg.inset"
                  px="4"
                  py="3.5"
                  textAlign="center"
                  _hover={{ borderColor: "brand.solid" }}
                >
                  <HStack justify="center" gap="1.5" mb="1" color="brand.solid">
                    <Icon boxSize="14px">
                      <LuScanLine />
                    </Icon>
                    <Text fontFamily="mono" fontSize="xs" fontWeight="bold">
                      从相册截图识别二维码（自动矢量重绘）
                    </Text>
                  </HStack>
                  <Text fontSize="xs" color="fg.muted">
                    支持微信/支付宝收款码、名片码等标准 QR 码（不支持小程序葵花码）
                  </Text>
                  <input type="file" accept="image/*" hidden onChange={handleQrDecodeFile} />
                </Box>
              )}

              {tpl.presets && tpl.presets.length > 0 && (
                <Flex wrap="wrap" gap="1.5">
                  {tpl.presets.map((p) => (
                    <Button
                      key={p.label}
                      size="xs"
                      h="7"
                      rounded="md"
                      fontFamily="mono"
                      variant="outline"
                      onClick={() => {
                        const patch = p.dynamic ? p.dynamic() : p.values;
                        if (patch) patchValues(tpl, patch);
                      }}
                    >
                      {p.label}
                    </Button>
                  ))}
                </Flex>
              )}

              {activeFields.map((f) => {
                if (f.type === "weekdays") {
                  const bits = String(vals[f.key] || "0000000")
                    .padEnd(7, "0")
                    .split("");
                  return (
                    <Field.Root key={f.key}>
                      <Field.Label fontSize="xs" color="fg.muted">
                        {f.label}
                      </Field.Label>
                      <SimpleGrid w="full" columns={7} gap="1.5">
                        {WEEKDAY_NAMES.map((nm, idx) => {
                          const on = bits[idx] === "1";
                          return (
                            <Button
                              key={nm}
                              size="xs"
                              h="8"
                              rounded="md"
                              fontFamily="mono"
                              variant={on ? "solid" : "outline"}
                              colorPalette={on ? "blue" : "gray"}
                              fontWeight="bold"
                              onClick={() => {
                                const next = [...bits];
                                next[idx] = on ? "0" : "1";
                                patchValues(tpl, { [f.key]: next.join("") });
                              }}
                            >
                              {nm}
                            </Button>
                          );
                        })}
                      </SimpleGrid>
                    </Field.Root>
                  );
                }

                if (f.type === "checkbox") {
                  return (
                    <HStack key={f.key} justify="space-between" py="1">
                      <Text fontSize="xs" fontWeight="medium">
                        {f.label}
                      </Text>
                      <Switch.Root
                        size="sm"
                        colorPalette="red"
                        checked={Boolean(vals[f.key])}
                        onCheckedChange={(e) => patchValues(tpl, { [f.key]: e.checked })}
                      >
                        <Switch.HiddenInput />
                        <Switch.Control>
                          <Switch.Thumb />
                        </Switch.Control>
                      </Switch.Root>
                    </HStack>
                  );
                }

                const str = typeof vals[f.key] === "string" ? (vals[f.key] as string) : "";

                if (f.type === "range") {
                  const numVal = Number(str);
                  const minVal = f.min ?? 0;
                  const maxVal = f.max ?? 100;
                  const stepVal = f.step ?? 1;
                  return (
                    <Slider.Root
                      key={f.key}
                      w="full"
                      size="sm"
                      colorPalette="red"
                      min={minVal}
                      max={maxVal}
                      step={stepVal}
                      value={[Number.isFinite(numVal) ? numVal : minVal]}
                      onValueChange={(e) => patchValues(tpl, { [f.key]: String(e.value[0]) })}
                    >
                      <HStack justify="space-between" mb="1.5">
                        <Slider.Label fontSize="xs" color="fg.muted">
                          {f.label}
                        </Slider.Label>
                        <Text fontSize="xs" color="fg.muted" fontFamily="mono">
                          {f.fmt ? f.fmt(str) : str}
                        </Text>
                      </HStack>
                      <Slider.Control>
                        <Slider.Track>
                          <Slider.Range />
                        </Slider.Track>
                        <Slider.Thumbs />
                      </Slider.Control>
                    </Slider.Root>
                  );
                }

                return (
                  <Field.Root key={f.key}>
                    <Field.Label fontSize="xs" color="fg.muted">
                      {f.label}
                    </Field.Label>

                    {f.type === "select" ? (
                      <SelectField
                        size="sm"
                        options={f.options ?? []}
                        value={str}
                        onChange={(v) => patchValues(tpl, { [f.key]: v })}
                      />
                    ) : f.type === "date" ? (
                      <DateField
                        size="sm"
                        value={str}
                        placeholder={f.placeholder}
                        onChange={(v) => patchValues(tpl, { [f.key]: v })}
                      />
                    ) : f.type === "textarea" ? (
                      <Textarea
                        size="sm"
                        rounded="md"
                        bg="bg.inset"
                        minH="82px"
                        value={str}
                        placeholder={f.placeholder}
                        onChange={(e) => patchValues(tpl, { [f.key]: e.target.value })}
                      />
                    ) : (
                      <Input
                        size="sm"
                        rounded="md"
                        bg="bg.inset"
                        type={f.type}
                        value={str}
                        placeholder={f.placeholder}
                        onChange={(e) => patchValues(tpl, { [f.key]: e.target.value })}
                      />
                    )}
                  </Field.Root>
                );
              })}
            </Fragment>
          )}
        </Card.Body>
      </Card.Root>
    </Box>
  );
}
