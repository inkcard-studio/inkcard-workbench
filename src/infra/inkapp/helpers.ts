import {
  BytecodeBuilder,
  DATE_FIELD,
  INKAPP_ASSET_ENTRY_SIZE,
  INKAPP_FORMAT_VER,
  INKAPP_FORMAT_VER_MIN,
  INKAPP_HEADER_SIZE,
  INKAPP_MAGIC,
  INKAPP_SLOT_MAX_BYTES,
  OP,
  SYSCALL,
  calcCrc32,
} from "./isa";

/** Convert an HTMLCanvasElement (white/black/red pixels) into 1-bit BW + RED planes */
export function quantizeCanvasToBwr(
  canvas: HTMLCanvasElement,
  strideW: number,
  height: number,
): { bwPlane: Uint8Array; redPlane: Uint8Array } {
  const rowBytes = (strideW + 7) >> 3;
  const planeBytes = rowBytes * height;
  const bwPlane = new Uint8Array(planeBytes);
  const redPlane = new Uint8Array(planeBytes);
  const ctx = canvas.getContext("2d");
  if (!ctx) return { bwPlane, redPlane };
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const visW = Math.min(canvas.width, strideW);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < visW; x++) {
      const p = (y * canvas.width + x) * 4;
      const r = img[p];
      const g = img[p + 1];
      const b = img[p + 2];
      const idx = y * rowBytes + (x >> 3);
      const mask = 0x80 >> (x & 7);
      if (r > 140 && r - g > 55 && r - b > 55) {
        redPlane[idx] |= mask;
      } else if (0.299 * r + 0.587 * g + 0.114 * b < 150) {
        bwPlane[idx] |= mask;
      }
    }
  }
  return { bwPlane, redPlane };
}

/** Pixel-accurate text truncation using current canvas font */
export function truncateToWidth(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxW) {
    s = s.slice(0, -1);
  }
  return `${s}…`;
}

/**
 * Emit standard daily-refresh guard prologue:
 * - local[0] = year * 10000 + month * 100 + day
 * - if persist[0] == local[0] && local[0] != 0 -> jump to skipDrawPatch
 */
export function emitDailyGuardPrologue(b: BytecodeBuilder): number {
  b.i8(DATE_FIELD.YEAR).sys(SYSCALL.SYS_DATE_FIELD).i16(10000).op(OP.MUL);
  b.i8(DATE_FIELD.MONTH).sys(SYSCALL.SYS_DATE_FIELD).i8(100).op(OP.MUL).op(OP.ADD);
  b.i8(DATE_FIELD.DAY).sys(SYSCALL.SYS_DATE_FIELD).op(OP.ADD);
  b.store(0);

  b.i8(0).sys(SYSCALL.SYS_PERSIST_GET).load(0).op(OP.EQ);
  b.load(0).i8(0).op(OP.NE).op(OP.AND);
  return b.jmpPlaceholder(OP.JNZ);
}

/**
 * Emit standard daily-refresh epilogue:
 * - persist[0] = local[0]
 * - EPD_REFRESH
 * - [skipDrawPatch target]: SYS_WAKE_NEXT_MIDNIGHT -> POP -> HALT
 */
export function emitDailyGuardEpilogue(b: BytecodeBuilder, skipDrawPatch: number): void {
  b.i8(0).load(0).sys(SYSCALL.SYS_PERSIST_SET);
  b.sys(SYSCALL.EPD_REFRESH);

  b.patchTarget(skipDrawPatch);
  b.sys(SYSCALL.SYS_WAKE_NEXT_MIDNIGHT).op(OP.POP);
  b.op(OP.HALT);
}

export type InkAppValidationResult =
  | {
      ok: true;
      formatVer: number;
      appVer: number;
      totalLen: number;
      codeLen: number;
      assetCount: number;
      flags: number;
    }
  | { ok: false; error: string };

/** Pre-flight integrity & bounds check for imported .inkapp files before BLE upload */
export function validateInkAppBundle(bundle: Uint8Array): InkAppValidationResult {
  if (bundle.length < INKAPP_HEADER_SIZE) {
    return { ok: false, error: `文件过小（不足 ${INKAPP_HEADER_SIZE} 字节包头）` };
  }
  if (bundle.length > INKAPP_SLOT_MAX_BYTES) {
    return { ok: false, error: `文件超过 128 KB 应用槽上限（${(bundle.length / 1024).toFixed(1)} KB）` };
  }
  const dv = new DataView(bundle.buffer, bundle.byteOffset, bundle.byteLength);
  const magic = dv.getUint32(0, true);
  if (magic !== INKAPP_MAGIC) {
    return { ok: false, error: "文件魔数无效（非 INKA 格式）" };
  }
  const formatVer = dv.getUint16(4, true);
  if (formatVer < INKAPP_FORMAT_VER_MIN || formatVer > INKAPP_FORMAT_VER) {
    return { ok: false, error: `不支持的 InkApp 格式版本 v${formatVer}` };
  }
  const appVer = dv.getUint16(6, true);
  const totalLen = dv.getUint32(8, true);
  if (totalLen !== bundle.length) {
    return { ok: false, error: `包头声明长度（${totalLen}B）与实际文件大小（${bundle.length}B）不符` };
  }
  const payloadCrc = dv.getUint32(12, true);
  const codeOffset = dv.getUint32(16, true);
  const codeLen = dv.getUint32(20, true);
  const assetOffset = dv.getUint32(24, true);
  const assetCount = dv.getUint16(28, true);
  const flags = dv.getUint16(30, true);

  if (codeOffset < INKAPP_HEADER_SIZE || codeOffset > totalLen || codeLen > totalLen - codeOffset) {
    return { ok: false, error: "字节码段偏移或长度越界" };
  }
  if (assetCount > 0) {
    const tableBytes = assetCount * INKAPP_ASSET_ENTRY_SIZE;
    if (assetOffset < INKAPP_HEADER_SIZE || assetOffset > totalLen || tableBytes > totalLen - assetOffset) {
      return { ok: false, error: "素材索引表偏移或数量越界" };
    }
  }
  const actualCrc = calcCrc32(bundle.subarray(INKAPP_HEADER_SIZE));
  if (actualCrc !== payloadCrc) {
    return { ok: false, error: "载荷 CRC32 校验失败，文件可能已损坏" };
  }
  return { ok: true, formatVer, appVer, totalLen, codeLen, assetCount, flags };
}

export const INKAPP_FORMAT_MIN_FW: Record<number, string> = {
  1: "2.0.0",
  2: "2.2.0",
};

export function parseFirmwareVersion(version: string | null | undefined): [number, number, number] | null {
  if (!version) return null;
  const m = version.trim().match(/^v?(\d+)\.(\d+)(?:\.(\d+))?/i);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), m[3] ? Number(m[3]) : 0];
}

export function compareFirmwareVersion(a: string, b: string): number {
  const pa = parseFirmwareVersion(a);
  const pb = parseFirmwareVersion(b);
  if (!pa || !pb) return 0;
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}

export interface FirmwareRange {
  min: string;
  max?: string;
}

export function isFirmwareInRange(deviceFw: string | null | undefined, range: FirmwareRange): boolean {
  const parsed = parseFirmwareVersion(deviceFw);
  const parsedMin = parseFirmwareVersion(range.min);
  if (!parsed || !parsedMin) return false;
  if (compareFirmwareVersion(deviceFw!, range.min) < 0) return false;
  if (range.max) {
    if (!parseFirmwareVersion(range.max)) return false;
    if (compareFirmwareVersion(deviceFw!, range.max) > 0) return false;
  }
  return true;
}

export function formatFirmwareRange(range: FirmwareRange): string {
  const minLabel = range.min.startsWith("v") ? range.min : `v${range.min}`;
  if (!range.max) return `${minLabel}+`;
  const maxLabel = range.max.startsWith("v") ? range.max : `v${range.max}`;
  return minLabel === maxLabel ? minLabel : `${minLabel} ~ ${maxLabel}`;
}

export function isFirmwareCompatible(deviceFw: string | null | undefined, minFw: string): boolean {
  return isFirmwareInRange(deviceFw, { min: minFw });
}

export function getMinFirmwareForFormat(formatVer: number): string {
  return INKAPP_FORMAT_MIN_FW[formatVer] ?? "2.2.0";
}

/* Shared ISO date helpers for InkApp preview pages */

export function todayIsoStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function addDaysIso(baseIso: string, deltaDays: number): string {
  const parts = baseIso.split("-").map(Number);
  const dt = new Date(parts[0] || 2026, (parts[1] || 1) - 1, (parts[2] || 1) + deltaDays);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

export function isoDateWeekday(iso: string): number {
  const parts = iso.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return new Date().getDay();
  }
  return new Date(parts[0], parts[1] - 1, parts[2]).getDay();
}

export function isoDateForWeekday(targetWday: number): string {
  const d = new Date();
  const diff = (targetWday - d.getDay() + 7) % 7;
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diff);
  return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, "0")}-${String(target.getDate()).padStart(2, "0")}`;
}

export function isoDateToUnixNoon(iso: string, tzOffsetMin: number): number {
  const parts = iso.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return Math.floor(Date.now() / 1000);
  }
  const utcMs = Date.UTC(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
  return Math.floor(utcMs / 1000) - tzOffsetMin * 60;
}
