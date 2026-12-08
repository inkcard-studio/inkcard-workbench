import { encodeInkRle } from "~/infra/ble/ble";

/* Exact mirror of firmware/tlsr_b85m/src/vm/ink_vm.h & storage/app_slot.h */

export const INKAPP_MAGIC = 0x414b4e49; /* "INKA" LE */
export const INKAPP_FORMAT_VER_MIN = 1;
export const INKAPP_FORMAT_VER = 2;
export const INKAPP_FLAG_FLIP180 = 0x0001;
export const INKAPP_FLAG_LANDSCAPE = 0x0002;
export const INKAPP_HEADER_SIZE = 32;
export const INKAPP_ASSET_ENTRY_SIZE = 16;
export const INKAPP_SLOT_MAX_BYTES = 128 * 1024;

export const INK_COLOR = {
  WHITE: 0,
  BLACK: 1,
  RED: 2,
} as const;

export const OP = {
  HALT: 0x00,
  PUSH_I8: 0x01,
  PUSH_I16: 0x02,
  PUSH_I32: 0x03,
  DUP: 0x04,
  POP: 0x05,
  SWAP: 0x06,

  LOAD: 0x10,
  STORE: 0x11,

  ADD: 0x20,
  SUB: 0x21,
  MUL: 0x22,
  DIV: 0x23,
  MOD: 0x24,
  NEG: 0x25,
  AND: 0x26,
  OR: 0x27,
  XOR: 0x28,
  SHL: 0x29,
  SHR: 0x2a,

  EQ: 0x30,
  NE: 0x31,
  LT: 0x32,
  LE: 0x33,
  GT: 0x34,
  GE: 0x35,
  NOT: 0x36,

  JMP: 0x40,
  JZ: 0x41,
  JNZ: 0x42,
  CALL: 0x43,
  RET: 0x44,

  SYSCALL: 0x50,
} as const;

export const SYSCALL = {
  SYS_UNIX_TIME: 0x01,
  SYS_TZ_OFFSET: 0x02,
  SYS_DATE_FIELD: 0x03,
  SYS_VBAT_MV: 0x04,
  SYS_SCREEN_W: 0x05,
  SYS_SCREEN_H: 0x06,
  SYS_SCHEDULE_WAKE: 0x07,
  SYS_WAKE_NEXT_MIDNIGHT: 0x08,
  SYS_PERSIST_GET: 0x09,
  SYS_PERSIST_SET: 0x0a,
  SYS_ASSET_LEN: 0x0b,
  SYS_ASSET_READ: 0x0c,
  SYS_MEM_GET: 0x0d,
  SYS_MEM_SET: 0x0e,
  SYS_DAYS_FROM_DATE: 0x0f,

  GFX_CLEAR: 0x20,
  GFX_PIXEL: 0x21,
  GFX_HLINE: 0x22,
  GFX_VLINE: 0x23,
  GFX_RECT: 0x24,
  GFX_FILL_RECT: 0x25,
  GFX_BLIT_ASSET: 0x26,
  GFX_DRAW_NUM: 0x27,

  EPD_REFRESH: 0x40,
} as const;

export const DATE_FIELD = {
  YEAR: 0,
  MONTH: 1,
  DAY: 2,
  WEEKDAY: 3,
  HOUR: 4,
  MINUTE: 5,
  SECOND: 6,
  DAYS_IN_MONTH: 7,
  FIRST_WDAY: 8,
} as const;

export const ASSET_FORMAT = {
  RAW_1BPP: 0,
  RLE_1BPP: 1,
  RLE_BWR_2P: 2,
  RAW_DATA: 3,
} as const;

export interface InkAppAssetInput {
  width: number;
  height: number;
  format: number;
  data: Uint8Array;
}

export interface PackedInkApp {
  bundle: Uint8Array;
  totalCrc32: number;
  payloadCrc32: number;
  codeLen: number;
  assetCount: number;
  appVer: number;
  formatVer: number;
}

const crc32Table = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[i] = c >>> 0;
  }
  return t;
})();

export function calcCrc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = (c >>> 8) ^ crc32Table[(c ^ bytes[i]) & 0xff];
  }
  return (c ^ 0xffffffff) >>> 0;
}

export class BytecodeBuilder {
  private bytes: number[] = [];

  get length(): number {
    return this.bytes.length;
  }

  op(opcode: number): this {
    this.bytes.push(opcode & 0xff);
    return this;
  }

  u8(v: number): this {
    this.bytes.push(v & 0xff);
    return this;
  }

  u16(v: number): this {
    this.bytes.push(v & 0xff, (v >>> 8) & 0xff);
    return this;
  }

  i8(v: number): this {
    return this.op(OP.PUSH_I8).u8(v);
  }

  i16(v: number): this {
    return this.op(OP.PUSH_I16).u16(v);
  }

  i32(v: number): this {
    this.op(OP.PUSH_I32);
    this.bytes.push(v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff);
    return this;
  }

  pushInt(v: number): this {
    if (v >= -128 && v <= 127) return this.i8(v);
    if (v >= -32768 && v <= 32767) return this.i16(v);
    return this.i32(v);
  }

  load(idx: number): this {
    return this.op(OP.LOAD).u8(idx);
  }

  store(idx: number): this {
    return this.op(OP.STORE).u8(idx);
  }

  sys(id: number): this {
    return this.op(OP.SYSCALL).u8(id);
  }

  jmp(target: number): this {
    return this.op(OP.JMP).u16(target);
  }

  jmpPlaceholder(opcode: typeof OP.JMP | typeof OP.JZ | typeof OP.JNZ | typeof OP.CALL): number {
    this.op(opcode);
    const patchPos = this.bytes.length;
    this.u16(0);
    return patchPos;
  }

  patchTarget(patchPos: number, target = this.bytes.length): this {
    this.bytes[patchPos] = target & 0xff;
    this.bytes[patchPos + 1] = (target >>> 8) & 0xff;
    return this;
  }

  build(): Uint8Array {
    return new Uint8Array(this.bytes);
  }
}

export function encode1bppRleAsset(width: number, height: number, raw1bpp: Uint8Array): InkAppAssetInput {
  const rle = encodeInkRle(raw1bpp);
  if (rle.length < raw1bpp.length) {
    return { width, height, format: ASSET_FORMAT.RLE_1BPP, data: rle };
  }
  return { width, height, format: ASSET_FORMAT.RAW_1BPP, data: raw1bpp };
}

export function encodeBwr2PlaneRleAsset(
  width: number,
  height: number,
  bwPlane: Uint8Array,
  redPlane: Uint8Array,
): InkAppAssetInput {
  const combined = new Uint8Array(bwPlane.length + redPlane.length);
  combined.set(bwPlane, 0);
  combined.set(redPlane, bwPlane.length);
  const rle = encodeInkRle(combined);
  return { width, height, format: ASSET_FORMAT.RLE_BWR_2P, data: rle };
}

export function encodeRawDataAsset(data: Uint8Array): InkAppAssetInput {
  return { width: 0, height: 0, format: ASSET_FORMAT.RAW_DATA, data };
}

export function packInkAppBundle(params: {
  appVer: number;
  bytecode: Uint8Array;
  assets: InkAppAssetInput[];
  flags?: number;
  formatVer?: number;
}): PackedInkApp {
  const { appVer, bytecode, assets, flags = 0, formatVer = INKAPP_FORMAT_VER_MIN } = params;
  const codeOffset = INKAPP_HEADER_SIZE;
  const codeLen = bytecode.length;
  const assetOffset = assets.length > 0 ? codeOffset + codeLen : 0;
  const assetTableBytes = assets.length * INKAPP_ASSET_ENTRY_SIZE;
  const dataStart = codeOffset + codeLen + assetTableBytes;

  let dataBytes = 0;
  for (const a of assets) dataBytes += a.data.length;

  const totalLen = dataStart + dataBytes;
  if (totalLen > INKAPP_SLOT_MAX_BYTES) {
    throw new Error(`InkApp bundle exceeds 128KB slot limit (${totalLen} bytes)`);
  }

  const bundle = new Uint8Array(totalLen);
  const dv = new DataView(bundle.buffer);

  // Copy bytecode
  bundle.set(bytecode, codeOffset);

  // Write asset table & asset blobs
  let curDataOff = dataStart;
  for (let i = 0; i < assets.length; i++) {
    const a = assets[i];
    const entryOff = assetOffset + i * INKAPP_ASSET_ENTRY_SIZE;
    dv.setUint32(entryOff + 0, curDataOff, true);
    dv.setUint32(entryOff + 4, a.data.length, true);
    dv.setUint16(entryOff + 8, a.width, true);
    dv.setUint16(entryOff + 10, a.height, true);
    dv.setUint8(entryOff + 12, a.format);
    dv.setUint8(entryOff + 13, 0);
    dv.setUint8(entryOff + 14, 0);
    dv.setUint8(entryOff + 15, 0);

    bundle.set(a.data, curDataOff);
    curDataOff += a.data.length;
  }

  const payloadCrc32 = calcCrc32(bundle.subarray(INKAPP_HEADER_SIZE));

  // Write 32B inkapp_header_t
  dv.setUint32(0, INKAPP_MAGIC, true);
  dv.setUint16(4, formatVer & 0xffff, true);
  dv.setUint16(6, appVer & 0xffff, true);
  dv.setUint32(8, totalLen, true);
  dv.setUint32(12, payloadCrc32, true);
  dv.setUint32(16, codeOffset, true);
  dv.setUint32(20, codeLen, true);
  dv.setUint32(24, assetOffset, true);
  dv.setUint16(28, assets.length, true);
  dv.setUint16(30, flags & 0xffff, true);

  const totalCrc32 = calcCrc32(bundle);

  return {
    bundle,
    totalCrc32,
    payloadCrc32,
    codeLen,
    assetCount: assets.length,
    appVer,
    formatVer,
  };
}
