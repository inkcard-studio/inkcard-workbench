import {
  ASSET_FORMAT,
  INKAPP_ASSET_ENTRY_SIZE,
  INKAPP_FLAG_FLIP180,
  INKAPP_FLAG_LANDSCAPE,
  INKAPP_FORMAT_VER,
  INKAPP_FORMAT_VER_MIN,
  INKAPP_HEADER_SIZE,
  INKAPP_MAGIC,
  INK_COLOR,
  OP,
  SYSCALL,
  calcCrc32,
} from "./isa";

/*
 * Bit-exact TypeScript simulator of firmware/tlsr_b85m/src/vm/{ink_gfx.c,ink_vm.c}
 * Runs compiled .inkapp bundles directly in the browser for WYSIWYG date/state preview.
 */

const INKVM_STACK_SIZE = 64;
const INKVM_LOCALS_COUNT = 32;
const INKVM_MEM_SLOTS = 64;
const INKVM_CALL_DEPTH = 8;
const INKVM_PERSIST_SLOTS = 8;
const INKVM_MAX_STEPS = 50000;

const DIGIT_5X7: readonly (readonly number[])[] = [
  [0x0e, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0e],
  [0x04, 0x0c, 0x04, 0x04, 0x04, 0x04, 0x0e],
  [0x0e, 0x11, 0x01, 0x02, 0x04, 0x08, 0x1f],
  [0x1f, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0e],
  [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02],
  [0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e],
  [0x06, 0x08, 0x10, 0x1e, 0x11, 0x11, 0x0e],
  [0x1f, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
  [0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e],
  [0x0e, 0x11, 0x11, 0x0f, 0x01, 0x02, 0x0c],
  [0x00, 0x00, 0x00, 0x1f, 0x00, 0x00, 0x00],
];

export interface SimFramebuffer {
  bwPlane: Uint8Array;
  redPlane: Uint8Array;
  visibleW: number;
  hwW: number;
  height: number;
  landscape: boolean;
}

export interface SimDate {
  year: number;
  month: number;
  day: number;
  weekday: number;
  hour: number;
  minute: number;
  second: number;
  daysInMonth: number;
  firstWday: number;
}

export interface SimRunOptions {
  bundle: Uint8Array;
  visibleW: number;
  hwW: number;
  height: number;
  unixTs: number;
  tzOffsetMin: number;
  timeValid?: boolean;
  vbatMv?: number;
  persist?: Int32Array;
}

export interface SimRunResult {
  err: number;
  fb: SimFramebuffer;
  refreshRequested: boolean;
  wakeUpdated: boolean;
  nextWakeTs: number;
  stepsExecuted: number;
  persist: Int32Array;
}

function daysInMonth(y: number, m: number): number {
  const kDays = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (m < 1 || m > 12) return 30;
  if (m === 2) {
    const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    return leap ? 29 : 28;
  }
  return kDays[m - 1];
}

export function simUnixToDate(unixTs: number, tzOffsetMin: number): SimDate {
  const tzSec = tzOffsetMin * 60;
  const shifted = (unixTs + 86400 + tzSec) >>> 0;
  const days = Math.floor(shifted / 86400) - 1;
  const rem = shifted % 86400;

  let wday = (days + 4) % 7;
  if (wday < 0) wday += 7;

  const z = days + 719468;
  const era = Math.trunc((z >= 0 ? z : z - 146096) / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  let y = yoe + era * 400;
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp + (mp < 10 ? 3 : -9);
  if (m <= 2) y += 1;

  let firstWday = (wday - (d - 1)) % 7;
  if (firstWday < 0) firstWday += 7;

  return {
    year: y,
    month: m,
    day: d,
    weekday: wday,
    hour: Math.floor(rem / 3600),
    minute: Math.floor((rem % 3600) / 60),
    second: rem % 60,
    daysInMonth: daysInMonth(y, m),
    firstWday,
  };
}

export function simDaysFromDate(year: number, month: number, day: number): number {
  const yr = year - (month <= 2 ? 1 : 0);
  const era = Math.trunc((yr >= 0 ? yr : yr - 399) / 400);
  const yoe = yr - era * 400;
  const mp = month + (month > 2 ? -3 : 9);
  const doy = Math.floor((153 * mp + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

export function simNextMidnightUtc(unixTs: number, tzOffsetMin: number): number {
  const tzSec = tzOffsetMin * 60;
  const shifted = (unixTs + 86400 + tzSec) >>> 0;
  const rem = shifted % 86400;
  return (unixTs + (86400 - rem) + 5) >>> 0;
}

function gfxClear(fb: SimFramebuffer, color: number): void {
  if (color === INK_COLOR.BLACK) {
    fb.bwPlane.fill(0xff);
    fb.redPlane.fill(0x00);
  } else if (color === INK_COLOR.RED) {
    fb.bwPlane.fill(0x00);
    fb.redPlane.fill(0xff);
  } else {
    fb.bwPlane.fill(0x00);
    fb.redPlane.fill(0x00);
  }
}

function gfxPixel(fb: SimFramebuffer, x: number, y: number, color: number): void {
  let px: number;
  let py: number;
  if (fb.landscape) {
    if (x < 0 || y < 0 || x >= fb.height || y >= fb.visibleW) return;
    px = y;
    py = fb.height - 1 - x;
  } else {
    if (x < 0 || y < 0 || x >= fb.visibleW || y >= fb.height) return;
    px = x;
    py = y;
  }
  const rowBytes = fb.hwW >> 3;
  const idx = py * rowBytes + (px >> 3);
  const mask = 0x80 >> (px & 7);
  if (color === INK_COLOR.BLACK) {
    fb.bwPlane[idx] |= mask;
    fb.redPlane[idx] &= ~mask;
  } else if (color === INK_COLOR.RED) {
    fb.bwPlane[idx] &= ~mask;
    fb.redPlane[idx] |= mask;
  } else {
    fb.bwPlane[idx] &= ~mask;
    fb.redPlane[idx] &= ~mask;
  }
}

function gfxHLine(fb: SimFramebuffer, x: number, y: number, len: number, color: number): void {
  for (let i = 0; i < len; i++) gfxPixel(fb, x + i, y, color);
}

function gfxVLine(fb: SimFramebuffer, x: number, y: number, len: number, color: number): void {
  for (let i = 0; i < len; i++) gfxPixel(fb, x, y + i, color);
}

function gfxRect(fb: SimFramebuffer, x: number, y: number, w: number, h: number, color: number): void {
  if (w <= 0 || h <= 0) return;
  gfxHLine(fb, x, y, w, color);
  if (h > 1) gfxHLine(fb, x, y + h - 1, w, color);
  if (h > 2) {
    gfxVLine(fb, x, y + 1, h - 2, color);
    if (w > 1) gfxVLine(fb, x + w - 1, y + 1, h - 2, color);
  }
}

function gfxFillRect(fb: SimFramebuffer, x: number, y: number, w: number, h: number, color: number): void {
  if (w <= 0 || h <= 0) return;
  const lw = fb.landscape ? fb.height : fb.visibleW;
  const lh = fb.landscape ? fb.visibleW : fb.height;
  const x0 = Math.max(0, x);
  const y0 = Math.max(0, y);
  const x1 = Math.min(lw, x + w);
  const y1 = Math.min(lh, y + h);
  for (let py = y0; py < y1; py++) {
    for (let px = x0; px < x1; px++) {
      gfxPixel(fb, px, py, color);
    }
  }
}

function gfxDrawNum(
  fb: SimFramebuffer,
  x: number,
  y: number,
  value: number,
  minDigits: number,
  scale: number,
  color: number,
): void {
  const sc = Math.max(1, Math.min(8, scale));
  const md = Math.max(1, Math.min(10, minDigits));
  const glyphs: number[] = [];
  const neg = value < 0;
  let mag = neg ? Math.abs(value) >>> 0 : value >>> 0;
  do {
    glyphs.push(mag % 10);
    mag = Math.floor(mag / 10);
  } while (mag > 0 && glyphs.length < 10);
  while (glyphs.length < md && glyphs.length < 10) glyphs.push(0);
  if (neg) glyphs.push(10);

  const adv = 6 * sc;
  let cx = x;
  for (let i = glyphs.length - 1; i >= 0; i--) {
    const g = DIGIT_5X7[glyphs[i]];
    for (let r = 0; r < 7; r++) {
      const bits = g[r];
      for (let c = 0; c < 5; c++) {
        if (bits & (0x10 >> c)) {
          if (sc === 1) gfxPixel(fb, cx + c, y + r, color);
          else gfxFillRect(fb, cx + c * sc, y + r * sc, sc, sc, color);
        }
      }
    }
    cx += adv;
  }
}

function decodeRle(src: Uint8Array, expectedLen: number): Uint8Array | null {
  const dst = new Uint8Array(expectedLen);
  let si = 0;
  let di = 0;
  while (di < expectedLen) {
    if (si >= src.length) return null;
    const h = src[si++];
    if (h < 0x80) {
      const count = h + 1;
      if (si + count > src.length || di + count > expectedLen) return null;
      dst.set(src.subarray(si, si + count), di);
      si += count;
      di += count;
    } else {
      const count = h - 0x80 + 2;
      if (si >= src.length || di + count > expectedLen) return null;
      const val = src[si++];
      dst.fill(val, di, di + count);
      di += count;
    }
  }
  return dst;
}

function blitAsset(
  bundle: Uint8Array,
  dv: DataView,
  assetOffset: number,
  assetCount: number,
  fb: SimFramebuffer,
  assetId: number,
  x: number,
  y: number,
  fgColor: number,
): number {
  if (assetId < 0 || assetId >= assetCount) return 11;
  const entryOff = assetOffset + assetId * INKAPP_ASSET_ENTRY_SIZE;
  if (entryOff + INKAPP_ASSET_ENTRY_SIZE > bundle.length) return 11;

  const dataOffset = dv.getUint32(entryOff + 0, true);
  const dataLen = dv.getUint32(entryOff + 4, true);
  const width = dv.getUint16(entryOff + 8, true);
  const height = dv.getUint16(entryOff + 10, true);
  const format = dv.getUint8(entryOff + 12);
  if (width === 0 || height === 0 || dataOffset + dataLen > bundle.length) return 11;

  const rowBytes = (width + 7) >> 3;
  const planeBytes = rowBytes * height;
  const rawSlice = bundle.subarray(dataOffset, dataOffset + dataLen);

  if (format === ASSET_FORMAT.RAW_1BPP || format === ASSET_FORMAT.RLE_1BPP) {
    const bits = format === ASSET_FORMAT.RLE_1BPP ? decodeRle(rawSlice, planeBytes) : rawSlice;
    if (!bits || bits.length < planeBytes) return 11;
    for (let r = 0; r < height; r++) {
      for (let cb = 0; cb < rowBytes; cb++) {
        const b = bits[r * rowBytes + cb];
        if (b === 0) continue;
        for (let bit = 0; bit < 8; bit++) {
          const col = cb * 8 + bit;
          if (col >= width) break;
          if (b & (0x80 >> bit)) gfxPixel(fb, x + col, y + r, fgColor);
        }
      }
    }
    return 0;
  }

  if (format === ASSET_FORMAT.RLE_BWR_2P) {
    const decoded = decodeRle(rawSlice, planeBytes * 2);
    if (!decoded) return 11;
    if (!fb.landscape && x === 0 && y === 0 && width === fb.hwW && height === fb.height) {
      fb.bwPlane.set(decoded.subarray(0, planeBytes));
      fb.redPlane.set(decoded.subarray(planeBytes, planeBytes * 2));
      return 0;
    }
    for (let r = 0; r < height; r++) {
      for (let cb = 0; cb < rowBytes; cb++) {
        const b = decoded[r * rowBytes + cb];
        for (let bit = 0; bit < 8; bit++) {
          const col = cb * 8 + bit;
          if (col >= width) break;
          gfxPixel(fb, x + col, y + r, b & (0x80 >> bit) ? INK_COLOR.BLACK : INK_COLOR.WHITE);
        }
      }
    }
    for (let r = 0; r < height; r++) {
      for (let cb = 0; cb < rowBytes; cb++) {
        const b = decoded[planeBytes + r * rowBytes + cb];
        if (b === 0) continue;
        for (let bit = 0; bit < 8; bit++) {
          const col = cb * 8 + bit;
          if (col >= width) break;
          if (b & (0x80 >> bit)) gfxPixel(fb, x + col, y + r, INK_COLOR.RED);
        }
      }
    }
    return 0;
  }

  return 11;
}

function gfxFlip180(fb: SimFramebuffer): void {
  const rowBytes = fb.hwW >> 3;
  const w = fb.visibleW;
  const h = fb.height;
  const total = w * h;
  const half = Math.floor(total / 2);

  const getBit = (plane: Uint8Array, x: number, y: number): number =>
    plane[y * rowBytes + (x >> 3)] & (0x80 >> (x & 7)) ? 1 : 0;
  const setBit = (plane: Uint8Array, x: number, y: number, v: number): void => {
    const idx = y * rowBytes + (x >> 3);
    const mask = 0x80 >> (x & 7);
    if (v) plane[idx] |= mask;
    else plane[idx] &= ~mask;
  };

  for (let i = 0; i < half; i++) {
    const y0 = Math.floor(i / w);
    const x0 = i % w;
    const y1 = h - 1 - y0;
    const x1 = w - 1 - x0;

    const bw0 = getBit(fb.bwPlane, x0, y0);
    const bw1 = getBit(fb.bwPlane, x1, y1);
    setBit(fb.bwPlane, x0, y0, bw1);
    setBit(fb.bwPlane, x1, y1, bw0);

    const r0 = getBit(fb.redPlane, x0, y0);
    const r1 = getBit(fb.redPlane, x1, y1);
    setBit(fb.redPlane, x0, y0, r1);
    setBit(fb.redPlane, x1, y1, r0);
  }
}

export function runInkVmSimulator(opts: SimRunOptions): SimRunResult {
  const { bundle, visibleW, hwW, height, unixTs, tzOffsetMin, timeValid = true, vbatMv = 3020 } = opts;
  const planeBytes = (hwW >> 3) * height;
  const fb: SimFramebuffer = {
    bwPlane: new Uint8Array(planeBytes),
    redPlane: new Uint8Array(planeBytes),
    visibleW,
    hwW,
    height,
    landscape: false,
  };
  const persist = opts.persist ? new Int32Array(opts.persist) : new Int32Array(INKVM_PERSIST_SLOTS);

  if (bundle.length < INKAPP_HEADER_SIZE) {
    return { err: 10, fb, refreshRequested: false, wakeUpdated: false, nextWakeTs: 0, stepsExecuted: 0, persist };
  }
  const dv = new DataView(bundle.buffer, bundle.byteOffset, bundle.byteLength);
  const magic = dv.getUint32(0, true);
  const fmtVer = dv.getUint16(4, true);
  const totalLen = dv.getUint32(8, true);
  const payloadCrc = dv.getUint32(12, true);
  const codeOffset = dv.getUint32(16, true);
  const codeLen = dv.getUint32(20, true);
  const assetOffset = dv.getUint32(24, true);
  const assetCount = dv.getUint16(28, true);
  const flags = dv.getUint16(30, true);
  fb.landscape = (flags & INKAPP_FLAG_LANDSCAPE) !== 0;

  if (
    magic !== INKAPP_MAGIC ||
    fmtVer < INKAPP_FORMAT_VER_MIN ||
    fmtVer > INKAPP_FORMAT_VER ||
    totalLen !== bundle.length ||
    codeOffset < INKAPP_HEADER_SIZE ||
    codeOffset > totalLen ||
    codeLen > totalLen - codeOffset ||
    (assetCount > 0 &&
      (assetOffset < INKAPP_HEADER_SIZE ||
        assetOffset > totalLen ||
        assetCount * INKAPP_ASSET_ENTRY_SIZE > totalLen - assetOffset)) ||
    calcCrc32(bundle.subarray(INKAPP_HEADER_SIZE)) !== payloadCrc
  ) {
    return { err: 10, fb, refreshRequested: false, wakeUpdated: false, nextWakeTs: 0, stepsExecuted: 0, persist };
  }

  const flip180 = (flags & INKAPP_FLAG_FLIP180) !== 0;

  const code = bundle.subarray(codeOffset, codeOffset + codeLen);
  const stack = new Int32Array(INKVM_STACK_SIZE);
  const locals = new Int32Array(INKVM_LOCALS_COUNT);
  const mem = new Int32Array(INKVM_MEM_SLOTS);
  const callStack = new Uint32Array(INKVM_CALL_DEPTH);
  let sp = 0;
  let csp = 0;
  let pc = 0;
  let steps = 0;
  let refreshRequested = false;
  let wakeUpdated = false;
  let nextWakeTs = 0;
  let cachedDate: SimDate | null = null;

  const push = (v: number): boolean => {
    if (sp >= INKVM_STACK_SIZE) return false;
    stack[sp++] = v | 0;
    return true;
  };
  const pop = (): number | null => {
    if (sp === 0) return null;
    return stack[--sp];
  };

  const finishOk = (): SimRunResult => {
    if (refreshRequested && flip180) {
      gfxFlip180(fb);
    }
    return { err: 0, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
  };

  while (pc < codeLen) {
    if (steps >= INKVM_MAX_STEPS) {
      return { err: 1, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
    }
    steps++;
    const op = code[pc++];

    switch (op) {
      case OP.HALT:
        return finishOk();
      case OP.PUSH_I8: {
        if (pc >= codeLen) return { err: 5, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
        const v = (code[pc++] << 24) >> 24;
        if (!push(v)) return { err: 2, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
        break;
      }
      case OP.PUSH_I16: {
        if (pc + 2 > codeLen) return { err: 5, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
        const raw = code[pc] | (code[pc + 1] << 8);
        pc += 2;
        if (!push((raw << 16) >> 16))
          return { err: 2, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
        break;
      }
      case OP.PUSH_I32: {
        if (pc + 4 > codeLen) return { err: 5, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
        const raw = code[pc] | (code[pc + 1] << 8) | (code[pc + 2] << 16) | (code[pc + 3] << 24);
        pc += 4;
        if (!push(raw)) return { err: 2, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
        break;
      }
      case OP.DUP: {
        if (sp === 0) return { err: 3, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
        if (!push(stack[sp - 1]))
          return { err: 2, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
        break;
      }
      case OP.POP: {
        if (pop() === null)
          return { err: 3, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
        break;
      }
      case OP.SWAP: {
        if (sp < 2) return { err: 3, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
        const t = stack[sp - 1];
        stack[sp - 1] = stack[sp - 2];
        stack[sp - 2] = t;
        break;
      }
      case OP.LOAD: {
        if (pc >= codeLen) return { err: 5, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
        const idx = code[pc++];
        if (idx >= INKVM_LOCALS_COUNT)
          return { err: 6, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
        if (!push(locals[idx]))
          return { err: 2, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
        break;
      }
      case OP.STORE: {
        if (pc >= codeLen) return { err: 5, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
        const idx = code[pc++];
        if (idx >= INKVM_LOCALS_COUNT)
          return { err: 6, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
        const v = pop();
        if (v === null) return { err: 3, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
        locals[idx] = v;
        break;
      }
      case OP.ADD:
      case OP.SUB:
      case OP.MUL:
      case OP.DIV:
      case OP.MOD:
      case OP.AND:
      case OP.OR:
      case OP.XOR:
      case OP.SHL:
      case OP.SHR:
      case OP.EQ:
      case OP.NE:
      case OP.LT:
      case OP.LE:
      case OP.GT:
      case OP.GE: {
        const b = pop();
        const a = pop();
        if (a === null || b === null)
          return { err: 3, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
        let r = 0;
        if (op === OP.ADD) r = (a + b) | 0;
        else if (op === OP.SUB) r = (a - b) | 0;
        else if (op === OP.MUL) r = Math.imul(a, b);
        else if (op === OP.DIV) {
          if (b === 0) return { err: 8, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
          r = Math.trunc(a / b) | 0;
        } else if (op === OP.MOD) {
          if (b === 0) return { err: 8, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
          r = (a % b) | 0;
        } else if (op === OP.AND) r = a & b;
        else if (op === OP.OR) r = a | b;
        else if (op === OP.XOR) r = a ^ b;
        else if (op === OP.SHL) r = a << (b & 31);
        else if (op === OP.SHR) r = a >> (b & 31);
        else if (op === OP.EQ) r = a === b ? 1 : 0;
        else if (op === OP.NE) r = a !== b ? 1 : 0;
        else if (op === OP.LT) r = a < b ? 1 : 0;
        else if (op === OP.LE) r = a <= b ? 1 : 0;
        else if (op === OP.GT) r = a > b ? 1 : 0;
        else if (op === OP.GE) r = a >= b ? 1 : 0;
        push(r);
        break;
      }
      case OP.NEG: {
        const a = pop();
        if (a === null) return { err: 3, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
        push(-a);
        break;
      }
      case OP.NOT: {
        const a = pop();
        if (a === null) return { err: 3, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
        push(a === 0 ? 1 : 0);
        break;
      }
      case OP.JMP: {
        if (pc + 2 > codeLen) return { err: 5, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
        const target = code[pc] | (code[pc + 1] << 8);
        if (target >= codeLen)
          return { err: 5, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
        pc = target;
        break;
      }
      case OP.JZ:
      case OP.JNZ: {
        if (pc + 2 > codeLen) return { err: 5, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
        const target = code[pc] | (code[pc + 1] << 8);
        pc += 2;
        const cond = pop();
        if (cond === null)
          return { err: 3, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
        if ((op === OP.JZ && cond === 0) || (op === OP.JNZ && cond !== 0)) {
          if (target >= codeLen)
            return { err: 5, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
          pc = target;
        }
        break;
      }
      case OP.CALL: {
        if (pc + 2 > codeLen) return { err: 5, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
        const target = code[pc] | (code[pc + 1] << 8);
        pc += 2;
        if (target >= codeLen)
          return { err: 5, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
        if (csp >= INKVM_CALL_DEPTH)
          return { err: 7, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
        callStack[csp++] = pc;
        pc = target;
        break;
      }
      case OP.RET:
        if (csp === 0) return finishOk();
        pc = callStack[--csp];
        break;
      case OP.SYSCALL: {
        if (pc >= codeLen) return { err: 5, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
        const id = code[pc++];
        switch (id) {
          case SYSCALL.SYS_UNIX_TIME:
            if (!push(timeValid ? unixTs | 0 : 0))
              return { err: 2, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
            break;
          case SYSCALL.SYS_TZ_OFFSET:
            if (!push(tzOffsetMin))
              return { err: 2, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
            break;
          case SYSCALL.SYS_DATE_FIELD: {
            const field = pop();
            if (field === null)
              return { err: 3, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
            if (!timeValid) {
              if (!push(0))
                return { err: 2, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
              break;
            }
            if (!cachedDate) cachedDate = simUnixToDate(unixTs, tzOffsetMin);
            const map = [
              cachedDate.year,
              cachedDate.month,
              cachedDate.day,
              cachedDate.weekday,
              cachedDate.hour,
              cachedDate.minute,
              cachedDate.second,
              cachedDate.daysInMonth,
              cachedDate.firstWday,
            ];
            if (!push(map[field] ?? 0))
              return { err: 2, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
            break;
          }
          case SYSCALL.SYS_VBAT_MV:
            if (!push(vbatMv))
              return { err: 2, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
            break;
          case SYSCALL.SYS_SCREEN_W:
            if (!push(fb.landscape ? fb.height : fb.visibleW))
              return { err: 2, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
            break;
          case SYSCALL.SYS_SCREEN_H:
            if (!push(fb.landscape ? fb.visibleW : fb.height))
              return { err: 2, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
            break;
          case SYSCALL.SYS_SCHEDULE_WAKE: {
            const ts = pop();
            if (ts === null)
              return { err: 3, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
            wakeUpdated = true;
            nextWakeTs = ts > 0 ? ts >>> 0 : 0;
            break;
          }
          case SYSCALL.SYS_WAKE_NEXT_MIDNIGHT: {
            wakeUpdated = true;
            nextWakeTs = timeValid ? simNextMidnightUtc(unixTs, tzOffsetMin) : 0;
            if (!push(nextWakeTs | 0))
              return { err: 2, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
            break;
          }
          case SYSCALL.SYS_PERSIST_GET: {
            const idx = pop();
            if (idx === null)
              return { err: 3, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
            if (!push(idx >= 0 && idx < INKVM_PERSIST_SLOTS ? persist[idx] : 0))
              return { err: 2, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
            break;
          }
          case SYSCALL.SYS_PERSIST_SET: {
            const val = pop();
            const idx = pop();
            if (val === null || idx === null)
              return { err: 3, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
            if (idx >= 0 && idx < INKVM_PERSIST_SLOTS) persist[idx] = val;
            break;
          }
          case SYSCALL.SYS_ASSET_LEN: {
            const aid = pop();
            if (aid === null)
              return { err: 3, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
            let len = -1;
            if (aid >= 0 && aid < assetCount) {
              const entryOff = assetOffset + aid * INKAPP_ASSET_ENTRY_SIZE;
              if (entryOff + INKAPP_ASSET_ENTRY_SIZE <= bundle.length) {
                const dataOff = dv.getUint32(entryOff, true);
                const dataLen = dv.getUint32(entryOff + 4, true);
                if (dataOff <= bundle.length && dataLen <= bundle.length - dataOff) {
                  len = dataLen | 0;
                }
              }
            }
            if (!push(len))
              return { err: 2, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
            break;
          }
          case SYSCALL.SYS_ASSET_READ: {
            const size = pop();
            const offset = pop();
            const aid = pop();
            if (size === null || offset === null || aid === null)
              return { err: 3, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
            let val = -1;
            if (size >= 1 && size <= 4 && offset >= 0 && aid >= 0 && aid < assetCount) {
              const entryOff = assetOffset + aid * INKAPP_ASSET_ENTRY_SIZE;
              if (entryOff + INKAPP_ASSET_ENTRY_SIZE <= bundle.length) {
                const dataOff = dv.getUint32(entryOff, true);
                const dataLen = dv.getUint32(entryOff + 4, true);
                if (
                  dataOff <= bundle.length &&
                  dataLen <= bundle.length - dataOff &&
                  offset <= dataLen &&
                  size <= dataLen - offset
                ) {
                  let acc = 0;
                  for (let i = 0; i < size; i++) {
                    acc |= bundle[dataOff + offset + i] << (i * 8);
                  }
                  val = acc | 0;
                }
              }
            }
            if (!push(val))
              return { err: 2, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
            break;
          }
          case SYSCALL.SYS_MEM_GET: {
            const idx = pop();
            if (idx === null)
              return { err: 3, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
            if (!push(idx >= 0 && idx < INKVM_MEM_SLOTS ? mem[idx] : 0))
              return { err: 2, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
            break;
          }
          case SYSCALL.SYS_MEM_SET: {
            const val = pop();
            const idx = pop();
            if (val === null || idx === null)
              return { err: 3, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
            if (idx >= 0 && idx < INKVM_MEM_SLOTS) mem[idx] = val;
            break;
          }
          case SYSCALL.SYS_DAYS_FROM_DATE: {
            const day = pop();
            const month = pop();
            const year = pop();
            if (day === null || month === null || year === null)
              return { err: 3, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
            if (!push(simDaysFromDate(year, month, day)))
              return { err: 2, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
            break;
          }
          case SYSCALL.GFX_CLEAR: {
            const c = pop();
            if (c === null)
              return { err: 3, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
            gfxClear(fb, c);
            break;
          }
          case SYSCALL.GFX_PIXEL: {
            const c = pop();
            const y = pop();
            const x = pop();
            if (c === null || y === null || x === null)
              return { err: 3, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
            gfxPixel(fb, x, y, c);
            break;
          }
          case SYSCALL.GFX_HLINE: {
            const c = pop();
            const l = pop();
            const y = pop();
            const x = pop();
            if (c === null || l === null || y === null || x === null)
              return { err: 3, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
            gfxHLine(fb, x, y, l, c);
            break;
          }
          case SYSCALL.GFX_VLINE: {
            const c = pop();
            const l = pop();
            const y = pop();
            const x = pop();
            if (c === null || l === null || y === null || x === null)
              return { err: 3, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
            gfxVLine(fb, x, y, l, c);
            break;
          }
          case SYSCALL.GFX_RECT: {
            const c = pop();
            const h = pop();
            const w = pop();
            const y = pop();
            const x = pop();
            if (c === null || h === null || w === null || y === null || x === null)
              return { err: 3, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
            gfxRect(fb, x, y, w, h, c);
            break;
          }
          case SYSCALL.GFX_FILL_RECT: {
            const c = pop();
            const h = pop();
            const w = pop();
            const y = pop();
            const x = pop();
            if (c === null || h === null || w === null || y === null || x === null)
              return { err: 3, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
            gfxFillRect(fb, x, y, w, h, c);
            break;
          }
          case SYSCALL.GFX_BLIT_ASSET: {
            const fg = pop();
            const y = pop();
            const x = pop();
            const aid = pop();
            if (fg === null || y === null || x === null || aid === null)
              return { err: 3, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
            const rc = blitAsset(bundle, dv, assetOffset, assetCount, fb, aid, x, y, fg);
            if (rc !== 0)
              return { err: rc, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
            break;
          }
          case SYSCALL.GFX_DRAW_NUM: {
            const c = pop();
            const sc = pop();
            const md = pop();
            const val = pop();
            const y = pop();
            const x = pop();
            if (c === null || sc === null || md === null || val === null || y === null || x === null)
              return { err: 3, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
            gfxDrawNum(fb, x, y, val, md, sc, c);
            break;
          }
          case SYSCALL.EPD_REFRESH:
            refreshRequested = true;
            break;
          default:
            return { err: 9, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
        }
        break;
      }
      default:
        return { err: 4, fb, refreshRequested, wakeUpdated, nextWakeTs, stepsExecuted: steps, persist };
    }
  }

  return finishOk();
}

export function renderSimFbToCanvas(fb: SimFramebuffer, canvas: HTMLCanvasElement): void {
  const outW = fb.landscape ? fb.height : fb.visibleW;
  const outH = fb.landscape ? fb.visibleW : fb.height;
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const img = ctx.createImageData(outW, outH);
  const d = img.data;
  const rowBytes = fb.hwW >> 3;
  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      const px = fb.landscape ? y : x;
      const py = fb.landscape ? fb.height - 1 - x : y;
      const idx = py * rowBytes + (px >> 3);
      const mask = 0x80 >> (px & 7);
      const isRed = (fb.redPlane[idx] & mask) !== 0;
      const isBlk = (fb.bwPlane[idx] & mask) !== 0;
      const p = (y * outW + x) * 4;
      if (isRed) {
        d[p] = 0xc8;
        d[p + 1] = 0x23;
        d[p + 2] = 0x2c;
      } else if (isBlk) {
        d[p] = 0x16;
        d[p + 1] = 0x16;
        d[p + 2] = 0x18;
      } else {
        d[p] = 0xf7;
        d[p + 1] = 0xf5;
        d[p + 2] = 0xef;
      }
      d[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}
