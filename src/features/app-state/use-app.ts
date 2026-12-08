import { createContext, useContext } from "react";
import type { BatteryInfo, BleController } from "~/infra/ble/ble";
import type {
  CardPlugin,
  Orientation,
  PersistedState,
  SavedScheme,
  ScreenProfile,
  TemplateValues,
  ToastKind,
} from "~/types";

export type ValuesPatch = Partial<TemplateValues> | ((current: TemplateValues) => Partial<TemplateValues>);

export interface AppContextValue {
  state: PersistedState;
  getValues: (card: CardPlugin) => TemplateValues;
  patchValues: (card: CardPlugin, patch: ValuesPatch) => void;
  resetValues: (card: CardPlugin) => void;
  getOrientation: (card: CardPlugin) => Orientation;
  setOrientation: (cardId: string, ori: Orientation) => void;
  getLayoutId: (cardId: string) => string | undefined;
  setLayoutId: (cardId: string, layoutId: string) => void;
  getInvert: (cardId: string) => boolean;
  toggleInvert: (cardId: string) => void;
  getSchemes: (cardId: string) => SavedScheme[];
  saveScheme: (card: CardPlugin, name: string) => void;
  applyScheme: (card: CardPlugin, scheme: SavedScheme) => void;
  deleteScheme: (cardId: string, schemeId: string) => void;
  setFlip180: (val: boolean) => void;
  savingFlip180: boolean;
  setAutoSyncTime: (val: boolean) => void;
  screenProfile: ScreenProfile;
  ble: BleController;
  bleConnected: boolean;
  bleConnecting: boolean;
  isVirtualDevice: boolean;
  connectVirtualDevice: (screenSize: "213" | "290", fwVersion?: string) => void;
  setVirtualScreenSize: (screenSize: "213" | "290") => void;
  setVirtualFirmwareVersion: (fwVersion: string) => void;
  disconnectDevice: () => Promise<void>;
  bleName: string;
  deviceAlias: string;
  deviceDisplayName: string;
  getDeviceAlias: (rawName: string) => string;
  setDeviceAlias: (rawName: string, alias: string) => void;
  removeDeviceAlias: (rawName: string) => void;
  battery: BatteryInfo | null;
  firmwareVersion: string | null;
  uploading: boolean;
  progressPct: number;
  progressText: string;
  toastMsg: string;
  toastKind: ToastKind;
  showToast: (msg: string, kind?: ToastKind) => void;
  bleLog: string;
}

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
