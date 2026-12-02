export type Orientation = "portrait" | "landscape";

export type ScreenProfileId = "213" | "290";

export type ScreenColorMode = "bw" | "bwr" | "bwry";

export type ScreenFormFactor = "strip" | "square" | "panel";

export interface ScreenProfile {
  id: ScreenProfileId;
  shortLabel: string;
  label: string;
  visibleW: number;
  hwW: number;
  height: number;
  colorMode: ScreenColorMode;
  formFactor: ScreenFormFactor;
}

export const SCREEN_PROFILES: Record<ScreenProfileId, ScreenProfile> = {
  "213": {
    id: "213",
    shortLabel: '2.13"',
    label: '2.13" (122×250)',
    visibleW: 122,
    hwW: 128,
    height: 250,
    colorMode: "bwr",
    formFactor: "strip",
  },
  "290": {
    id: "290",
    shortLabel: '2.9"',
    label: '2.9" (128×296)',
    visibleW: 128,
    hwW: 128,
    height: 296,
    colorMode: "bwr",
    formFactor: "strip",
  },
};

export type CategoryId = "life" | "desk" | "create";

export type IconName =
  | "car"
  | "wifi"
  | "door"
  | "box"
  | "idCard"
  | "tag"
  | "calendar"
  | "hourglass"
  | "clipboard"
  | "checkSquare"
  | "feather"
  | "qrCode"
  | "image"
  | "sparkles"
  | "penTool"
  | "sliders"
  | "radio"
  | "zap"
  | "cpu";

export interface DrawStroke {
  color: string;
  size: number;
  pts: [number, number][];
}

export type FieldValue = string | boolean | DrawStroke[];

export type TemplateValues = Record<string, FieldValue>;

export interface FieldOption {
  value: string;
  label: string;
}

export interface TemplateField {
  key: string;
  label: string;
  type: "text" | "textarea" | "date" | "select" | "checkbox" | "range" | "weekdays";
  placeholder?: string;
  options?: FieldOption[];
  min?: number;
  max?: number;
  step?: number;
  fmt?: (val: FieldValue) => string;
}

export interface TemplatePreset {
  label: string;
  values?: Partial<TemplateValues>;
  dynamic?: () => Partial<TemplateValues>;
}

export interface RenderExtras {
  photo?: HTMLImageElement | null;
  invert?: boolean;
}

export type ScreenMatcher = ScreenProfileId[] | ((screen: ScreenProfile) => boolean);

export interface CardRenderContext {
  ctx: CanvasRenderingContext2D;
  screen: ScreenProfile;
  width: number;
  height: number;
  orientation: Orientation;
  values: TemplateValues;
  extras?: RenderExtras;
}

export interface CardLayout {
  id: string;
  label: string;
  desc?: string;
  match: ScreenMatcher;
  orientations?: Orientation[];
  defaultOrientation?: Orientation;
  extraFields?: TemplateField[];
  render: (rc: CardRenderContext) => void;
}

export interface CardCapabilities {
  photo?: boolean;
  draw?: boolean;
  qrDecodeField?: string;
}

export interface CardPlugin {
  id: string;
  category: CategoryId;
  icon: IconName;
  title: string;
  desc: string;
  badge?: string;
  defaultOrientation: Orientation;
  capabilities?: CardCapabilities;
  defaults: TemplateValues;
  presets?: TemplatePreset[];
  fields: TemplateField[];
  layouts: CardLayout[];
}

export interface TemplateDef {
  id: string;
  category: CategoryId;
  icon: IconName;
  title: string;
  desc: string;
  badge?: string;
  supportedScreens?: ScreenProfileId[];
  defaultOrientation: Orientation;
  isPhoto?: boolean;
  isDraw?: boolean;
  qrDecodeField?: string;
  defaults: TemplateValues;
  presets?: TemplatePreset[];
  fields: TemplateField[];
  render: (ctx: CanvasRenderingContext2D, W: number, H: number, v: TemplateValues, extras?: RenderExtras) => void;
}

export interface CategoryDef {
  id: CategoryId;
  title: string;
  desc: string;
}

export interface ToolLinkDef {
  to: string;
  icon: IconName;
  title: string;
  desc: string;
  tag: string;
}

export interface SavedScheme {
  id: string;
  name: string;
  values: TemplateValues;
  orientation: Orientation;
  invert: boolean;
  layoutId?: string;
}

export interface PersistedState {
  values: Record<string, TemplateValues>;
  orientations: Record<string, Orientation>;
  inverts: Record<string, boolean>;
  layouts: Record<string, string>;
  savedSchemes: Record<string, SavedScheme[]>;
  deviceAliases: Record<string, string>;
  flip180: boolean;
  autoSyncTime: boolean;
  screenSize: ScreenProfileId;
}

export type ToastKind = "" | "ok" | "err";
