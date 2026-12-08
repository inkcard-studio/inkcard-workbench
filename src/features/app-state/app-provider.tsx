import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { toaster } from "~/components/ui/toaster";
import { createBleController } from "~/infra/ble/ble";
import type { BatteryInfo } from "~/infra/ble/ble";
import { preloadBitmapFonts } from "~/infra/canvas/bitmap-font";
import { SCREEN_PROFILES } from "~/types";
import type {
  CardPlugin,
  Orientation,
  PersistedState,
  SavedScheme,
  ScreenProfileId,
  TemplateValues,
  ToastKind,
} from "~/types";
import { AppContext } from "~/features/app-state/use-app";
import type { AppContextValue, ValuesPatch } from "~/features/app-state/use-app";
import {
  formatDeviceLabel,
  getDeviceAlias as lookupDeviceAlias,
  normalizeDeviceAlias,
  sanitizeDeviceAliases,
  updateDeviceAliases,
} from "~/features/app-state/device-aliases";

const STORAGE_KEY = "inkcard_state_v1";

function cloneJson<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

function loadState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      const screenSize: ScreenProfileId = parsed.screenSize === "290" ? "290" : "213";
      return {
        values: parsed.values ?? {},
        orientations: parsed.orientations ?? {},
        inverts: parsed.inverts ?? {},
        layouts: parsed.layouts ?? {},
        savedSchemes: parsed.savedSchemes ?? {},
        deviceAliases: sanitizeDeviceAliases(parsed.deviceAliases),
        flip180: Boolean(parsed.flip180),
        autoSyncTime: Boolean(parsed.autoSyncTime),
        screenSize,
      };
    }
  } catch (err) {
    console.warn("Failed to load persisted InkCard state:", err);
  }
  return {
    values: {},
    orientations: {},
    inverts: {},
    layouts: {},
    savedSchemes: {},
    deviceAliases: {},
    flip180: false,
    autoSyncTime: false,
    screenSize: "213",
  };
}

interface AppProviderProps {
  children: ReactNode;
}

export function AppProvider(props: AppProviderProps) {
  const { children } = props;
  const [state, setState] = useState<PersistedState>(() => loadState());
  const [bleConnected, setBleConnected] = useState(false);
  const [bleConnecting, setBleConnecting] = useState(false);
  const [isVirtualDevice, setIsVirtualDevice] = useState(false);
  const [bleName, setBleName] = useState("");
  const [battery, setBattery] = useState<BatteryInfo | null>(null);
  const [firmwareVersion, setFirmwareVersion] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [savingFlip180, setSavingFlip180] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [progressText, setProgressText] = useState("推送到墨水屏");
  const [toastMsg, setToastMsg] = useState("所见即所得 · 三色屏刷新约 15 秒");
  const [toastKind, setToastKind] = useState<ToastKind>("");
  const [bleLog, setBleLog] = useState("");
  const [infoReadySeq, setInfoReadySeq] = useState(0);
  const handledInfoSeqRef = useRef(0);

  useEffect(() => {
    void preloadBitmapFonts();
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch (err) {
        console.warn("Failed to persist InkCard state:", err);
      }
    }, 180);
    return () => window.clearTimeout(timer);
  }, [state]);

  const [ble] = useState(() =>
    createBleController({
      onLog(msg) {
        const ts = new Date().toTimeString().slice(0, 8);
        setBleLog((prev) => `[${ts}] ${msg}\n${prev.slice(0, 4000)}`);
      },
      onToast(msg, cls = "") {
        setToastMsg(msg);
        setToastKind(cls);
        // Avoid duplicating toast when the active page already displays inline status/error
        const hashOrPath = typeof window !== "undefined" ? `${window.location.pathname}${window.location.hash}` : "";
        const hasInlineError = cls === "err" && (hashOrPath === "/" || hashOrPath.endsWith("#/"));
        const isEditorRoute = hashOrPath.includes("/cards/");
        if ((cls === "ok" || cls === "err") && !hasInlineError && !isEditorRoute) {
          toaster.create({
            title: msg,
            type: cls === "ok" ? "success" : "error",
            duration: cls === "err" ? 4500 : 2800,
            closable: true,
          });
        }
      },
      onProgress(pct, text) {
        setProgressPct(pct);
        setProgressText(text);
      },
      onConnChange(connected, name) {
        setBleConnected(connected);
        setBleName(name);
        if (!connected) {
          setInfoReadySeq(0);
        }
      },
      onConnectingChange(busy) {
        setBleConnecting(busy);
      },
      onUploadingChange(busy) {
        setUploading(busy);
      },
      onBatteryChange(info) {
        setBattery(info);
      },
      onFirmwareVersionChange(ver) {
        setFirmwareVersion(ver);
      },
      onScreenSizeChange(w, h) {
        const next: ScreenProfileId | null = w === 128 && h === 296 ? "290" : w === 122 && h === 250 ? "213" : null;
        if (!next) return;
        setState((prev) => (prev.screenSize === next ? prev : { ...prev, screenSize: next }));
      },
      onDeviceConfigChange(cfg) {
        setState((prev) => (prev.flip180 === cfg.flip180 ? prev : { ...prev, flip180: cfg.flip180 }));
      },
      onDeviceInfoReady() {
        setInfoReadySeq((n) => n + 1);
      },
    }),
  );

  useEffect(() => {
    if (infoReadySeq === 0) {
      handledInfoSeqRef.current = 0;
      return;
    }
    if (infoReadySeq === handledInfoSeqRef.current) return;
    handledInfoSeqRef.current = infoReadySeq;
    if (!state.autoSyncTime || !bleConnected || isVirtualDevice || uploading) return;
    const timer = window.setTimeout(() => {
      if (!ble.isConnected()) return;
      void ble
        .syncTime()
        .then(() => {
          const ts = new Date().toTimeString().slice(0, 8);
          setBleLog((prev) => `[${ts}] Auto-synced device time on connect\n${prev.slice(0, 4000)}`);
        })
        .catch((err) => {
          console.warn("Auto-sync device time failed:", err);
        });
    }, 260);
    return () => window.clearTimeout(timer);
  }, [infoReadySeq, state.autoSyncTime, bleConnected, isVirtualDevice, uploading, ble]);

  const value = useMemo<AppContextValue>(() => {
    const showToast = (msg: string, kind: ToastKind = "") => {
      setToastMsg(msg);
      setToastKind(kind);
      const hashOrPath = typeof window !== "undefined" ? `${window.location.pathname}${window.location.hash}` : "";
      const isEditorRoute = hashOrPath.includes("/cards/");
      if ((kind === "ok" || kind === "err") && !isEditorRoute) {
        toaster.create({
          title: msg,
          type: kind === "ok" ? "success" : "error",
          duration: kind === "err" ? 4500 : 2800,
          closable: true,
        });
      }
    };

    const getValues = (card: CardPlugin): TemplateValues => {
      const saved = state.values[card.id];
      if (!saved) return cloneJson(card.defaults);
      return { ...cloneJson(card.defaults), ...saved };
    };

    const patchValues = (card: CardPlugin, patchOrFn: ValuesPatch) => {
      setState((prev) => {
        const cur = { ...cloneJson(card.defaults), ...prev.values[card.id] };
        const patch = typeof patchOrFn === "function" ? patchOrFn(cur) : patchOrFn;
        const next: TemplateValues = { ...cur };
        for (const [k, v] of Object.entries(patch)) {
          if (v !== undefined) next[k] = v;
        }
        return { ...prev, values: { ...prev.values, [card.id]: next } };
      });
    };

    const resetValues = (card: CardPlugin) => {
      setState((prev) => {
        if (card.capabilities?.photo) {
          const cur = { ...cloneJson(card.defaults), ...prev.values[card.id] };
          return {
            ...prev,
            values: { ...prev.values, [card.id]: { ...cur, zoom: "1.0", posX: "0", posY: "0" } },
          };
        }
        if (card.capabilities?.draw) {
          const cur = { ...cloneJson(card.defaults), ...prev.values[card.id] };
          return {
            ...prev,
            values: { ...prev.values, [card.id]: { ...cur, strokes: [] } },
          };
        }
        return {
          ...prev,
          values: { ...prev.values, [card.id]: cloneJson(card.defaults) },
        };
      });
    };

    const getOrientation = (card: CardPlugin): Orientation => state.orientations[card.id] ?? card.defaultOrientation;

    const setOrientation = (cardId: string, ori: Orientation) => {
      setState((prev) => ({
        ...prev,
        orientations: { ...prev.orientations, [cardId]: ori },
      }));
    };

    const getLayoutId = (cardId: string): string | undefined => state.layouts[cardId];

    const setLayoutId = (cardId: string, layoutId: string) => {
      setState((prev) => ({
        ...prev,
        layouts: { ...prev.layouts, [cardId]: layoutId },
      }));
    };

    const getInvert = (cardId: string): boolean => Boolean(state.inverts[cardId]);

    const toggleInvert = (cardId: string) => {
      setState((prev) => ({
        ...prev,
        inverts: { ...prev.inverts, [cardId]: !prev.inverts[cardId] },
      }));
    };

    const getSchemes = (cardId: string): SavedScheme[] => state.savedSchemes[cardId] ?? [];

    const saveScheme = (card: CardPlugin, name: string) => {
      const vals = getValues(card);
      const scheme: SavedScheme = {
        id: String(Date.now()),
        name,
        values: cloneJson(vals),
        orientation: getOrientation(card),
        invert: getInvert(card.id),
        layoutId: getLayoutId(card.id),
      };
      setState((prev) => {
        const list = [scheme, ...(prev.savedSchemes[card.id] ?? [])].slice(0, 12);
        return {
          ...prev,
          savedSchemes: { ...prev.savedSchemes, [card.id]: list },
        };
      });
      showToast(`已保存方案「${name}」`, "ok");
    };

    const applyScheme = (card: CardPlugin, scheme: SavedScheme) => {
      setState((prev) => ({
        ...prev,
        values: { ...prev.values, [card.id]: cloneJson(scheme.values) },
        orientations: { ...prev.orientations, [card.id]: scheme.orientation },
        inverts: { ...prev.inverts, [card.id]: Boolean(scheme.invert) },
        layouts: scheme.layoutId ? { ...prev.layouts, [card.id]: scheme.layoutId } : prev.layouts,
      }));
      showToast(`已切换到方案「${scheme.name}」`, "ok");
    };

    const deleteScheme = (cardId: string, schemeId: string) => {
      setState((prev) => ({
        ...prev,
        savedSchemes: {
          ...prev.savedSchemes,
          [cardId]: (prev.savedSchemes[cardId] ?? []).filter((s) => s.id !== schemeId),
        },
      }));
    };

    const setFlip180 = (val: boolean) => {
      if (!ble.isConnected() || isVirtualDevice || savingFlip180 || uploading) return;
      setSavingFlip180(true);
      void ble
        .saveDeviceConfig(val)
        .then(() => {
          setState((prev) => ({ ...prev, flip180: val }));
          showToast(val ? "已保存 180° 翻转到设备，离线应用将按新方向刷新" : "已保存正向显示到设备", "ok");
        })
        .catch((err: unknown) => {
          const msg = err instanceof Error ? err.message : "保存翻转设置失败，请稍后重试";
          showToast(msg, "err");
        })
        .finally(() => {
          setSavingFlip180(false);
        });
    };

    const getDeviceAlias = (rawName: string): string => lookupDeviceAlias(state.deviceAliases, rawName);

    const setDeviceAlias = (rawName: string, alias: string) => {
      const key = rawName.trim();
      if (!key) return;
      const cleanAlias = normalizeDeviceAlias(alias);
      setState((prev) => {
        const nextAliases = updateDeviceAliases(prev.deviceAliases, key, cleanAlias);
        if (nextAliases === prev.deviceAliases) return prev;
        return { ...prev, deviceAliases: nextAliases };
      });
      if (cleanAlias) {
        showToast(`已设置设备备注「${cleanAlias}」`, "ok");
      } else {
        showToast("已清除设备备注", "ok");
      }
    };

    const removeDeviceAlias = (rawName: string) => {
      const key = rawName.trim();
      if (!key) return;
      setState((prev) => {
        const nextAliases = updateDeviceAliases(prev.deviceAliases, key, "");
        if (nextAliases === prev.deviceAliases) return prev;
        return { ...prev, deviceAliases: nextAliases };
      });
      showToast("已删除设备备注", "ok");
    };

    const deviceAlias = bleConnected && !isVirtualDevice && bleName ? getDeviceAlias(bleName) : "";
    const deviceDisplayName = bleConnected ? formatDeviceLabel(bleName, deviceAlias, "已连接") : "";

    const connectVirtualDevice = (screenSize: ScreenProfileId, fwVersion = "v2.2.0") => {
      const profile = SCREEN_PROFILES[screenSize];
      setState((prev) => (prev.screenSize === screenSize ? prev : { ...prev, screenSize }));
      setIsVirtualDevice(true);
      setBleConnected(true);
      setBleConnecting(false);
      setBleName(`虚拟价签 ${profile.shortLabel}`);
      setBattery({ mv: 3020, pct: 95, low: false });
      setFirmwareVersion(fwVersion);
      const ts = new Date().toTimeString().slice(0, 8);
      setBleLog(
        (prev) =>
          `[${ts}] [虚拟设备] 已连接 ${profile.label} (${fwVersion}，仅本地预览，不支持真实发送)\n${prev.slice(0, 4000)}`,
      );
      setToastMsg("虚拟设备已就绪 · 仅支持本地预览，不支持真实发送");
      setToastKind("");
    };

    const setVirtualScreenSize = (screenSize: ScreenProfileId) => {
      if (!isVirtualDevice) return;
      const profile = SCREEN_PROFILES[screenSize];
      setState((prev) => (prev.screenSize === screenSize ? prev : { ...prev, screenSize }));
      setBleName(`虚拟价签 ${profile.shortLabel}`);
    };

    const setVirtualFirmwareVersion = (fwVersion: string) => {
      if (!isVirtualDevice) return;
      setFirmwareVersion(fwVersion);
    };

    const disconnectDevice = async () => {
      if (isVirtualDevice) {
        setIsVirtualDevice(false);
        setBleConnected(false);
        setBleName("");
        setBattery(null);
        setFirmwareVersion(null);
        setToastMsg("所见即所得 · 三色屏刷新约 15 秒");
        setToastKind("");
        return;
      }
      await ble.toggleConnect();
    };

    const setAutoSyncTime = (val: boolean) => {
      setState((prev) => (prev.autoSyncTime === val ? prev : { ...prev, autoSyncTime: val }));
    };

    const screenProfile = SCREEN_PROFILES[state.screenSize] ?? SCREEN_PROFILES["213"];

    return {
      state,
      getValues,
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
      setFlip180,
      savingFlip180,
      setAutoSyncTime,
      screenProfile,
      ble,
      bleConnected,
      bleConnecting,
      isVirtualDevice,
      connectVirtualDevice,
      setVirtualScreenSize,
      setVirtualFirmwareVersion,
      disconnectDevice,
      bleName,
      deviceAlias,
      deviceDisplayName,
      getDeviceAlias,
      setDeviceAlias,
      removeDeviceAlias,
      battery,
      firmwareVersion,
      uploading,
      progressPct,
      progressText,
      toastMsg,
      toastKind,
      showToast,
      bleLog,
    };
  }, [
    state,
    ble,
    bleConnected,
    bleConnecting,
    isVirtualDevice,
    bleName,
    battery,
    firmwareVersion,
    uploading,
    savingFlip180,
    progressPct,
    progressText,
    toastMsg,
    toastKind,
    bleLog,
  ]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
