/*
 * Pre-baked 1-bit rounded bold display digits (0..9) rasterized offline from
 * M PLUS Rounded 1c ExtraBold (SIL OFL 1.1) with despeckling for crisp e-paper output.
 * Zero runtime font loading, zero browser rendering variance, zero 1px artifacts.
 */

function decodeBase64(b64: string): Uint8Array {
  if (typeof atob === "function") {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(b64, "base64"));
}

interface BakedDigitSheet {
  w: number;
  h: number;
  rowBytes: number;
  bytesPerGlyph: number;
  data: Uint8Array;
}
const SHEET_S40: BakedDigitSheet = {
  w: 26,
  h: 40,
  rowBytes: 4,
  bytesPerGlyph: 160,
  data: decodeBase64(
  "AAAAAAAAAAAAAAAAAH4AAAP/4AAP//gAH//8AD///gB///4Af+f/AP+B/wD/AP+A/wB/gP8Af4D+AH+A/gB/wP4AP8D+AD/A/gA/" +
  "wP4AP8D+AD/A/gA/wP4AP8D+AD/A/gA/wP4AP8D+AH+A/gB/gP8Af4D/AH+A/4D/gP/B/wB///8Af//+AD///AAf//gAB//wAAH/" +
  "wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/AAAD/4AAB/+AAB//gAA//4AAf/+AAP//gAD//4AA//+AAP5/gAD8f4AA8H+AAO" +
  "B/gADAf4AAAH+AAAB/gAAAf4AAAH+AAAB/gAAAf4AAAH+AAAB/gAAAf4AAAH+AAAB/gAAAf4AAAH+AAAB/gAAAf4AAAH+AAAB/gA" +
  "AAf4AAAH8AAAA+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AAAD//AAD//8AA///gAf//8AH///gB///4APgP+AAAB/wAAAP8AAAD/" +
  "AAAA/wAAAP8AAAH/AAAB/gAAA/4AAAP8AAAH/AAAD/gAAB/wAAA/8AAAf+AAAP/AAAH/gAAD/wAAB/4AAB/4AAA/8AAAf/AAAH//" +
  "/gB///8Af///AH///wB///8AP//+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD///AB///4Af//+AH///gB///4AP//+AAAH/AAA" +
  "D/wAAB/4AAA/4AAAf8AAAP+AAAH/AAAD/gAAA//gAAf/8AAH//gAA//8AAP//gAAD/4AAAH+AAAA/wAAAP8AAAD/AAAA/wAAAP8A" +
  "AAH+AHwH/gB///4Af//8AH///AB///gAP//gAB//gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AAAAf4AAAP+AAAH/gAAD/4" +
  "AAA/+AAAf/gAAP/4AAD/+AAB//gAA/v4AAfz+AAH8/gAD+P4AB/D+AAfg/gAP4P4AH8D+AD+A/gA/gP4APwD+AD///+A////wP//" +
  "/8D////A////wP///8AAB/wAAAP4AAAD+AAAA/gAAAP4AAAD+AAAAfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAH//8AD///gA/" +
  "//4AP//+AD///AA///wAP4AAAD+AAAA/gAAAP4AAAH+AAAB/gAAAf//gAH//8AB///wAf//8AH///gB///8AP4H/AAAA/wAAAP8A" +
  "AAB/AAAAfwAAAP8AAAD/AAAA/wAAAf8AOAf/AH///gB///4Af//8AH//+AA//+AAH/+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB/A" +
  "AAD/+AAD//gAB//8AA///AAf//gAP/AAAD/AAAB/gAAAfwAAAP8AAAD/AAAA/j/AAP7/8AD///wA///+AP///wD/5/8A/4D/gP8A" +
  "f4D+AH+A/gA/gP4AP4D+AD/A/gA/gP4AP4D+AH+A/wB/gH+A/4B/5/8AP///AB///gAP//wAB//wAAH/wAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAB///4Af///AP///wD///8Af///AD///wAAAH8AAAD+AAAA/gAAAf4AAAP8AAAD+AAAB/gAAAfwAAAP8AAAD+AA" +
  "AB/gAAAfwAAAP8AAAD+AAAB/gAAAf4AAAP8AAAD/AAAB/gAAAf4AAAP+AAAD/AAAA/wAAAf8AAAH+AAAD/gAAA/wAAAH4AAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAPgAAA//gAB//+AA///wAf//+AH///wD/gf8A/wD/gP8Af4D+AH+A/gB/gP8AfwD/gP8Af8H+AD//" +
  "/AAf//gAD//gAAf/+AAf//wAP//+AH/H/wD/AP+A/gB/gP4AP8D+AD/A/AA/wP4AP8D+AH/A/wD/gP/B/4D///8Af///AD///gAP" +
  "//gAA//gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4AAAP/wAAP//AAP//4AD///AB///4A/8P/AP8A/wD/AH8A/gB/gP4AP4D+AD+A" +
  "/gA/gP4AP4D+AH+A/gB/gP8A/4D/gf+Af///gH///4A///+AH///gAf/f4AAcH+AAAB/AAAAfwAAAP8AAAH+AAAD/gAfH/wAP//4" +
  "AD//+AA///AAH//AAA//AAAAAAAAAAAAAA==",
  ),
};
const SHEET_S44: BakedDigitSheet = {
  w: 30,
  h: 44,
  rowBytes: 4,
  bytesPerGlyph: 176,
  data: decodeBase64(
  "AAAAAAAAAAAAAAAAAH/4AAH//gAH//+AD///wB///+Af///gP/z/8D/wP/B/4B/wf8AP+H/AD/h/gA/4/4AH+P+AB/z/gAf8/4AH" +
  "/P+AB/z/gAf8/4AH/P+AB/z/gAf8/4AH/P+AB/z/gAf8/4AH/P+AB/h/gA/4f8AP+H/AD/h/4B/wP/A/8D/8//Af///gH///4A//" +
  "/8AH//+AAf/+AAB/+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAf4AAAf/AAAP/wAAP/8AAH//AAD//wAB//8AA///AAf//wAH" +
  "//8AB/3/AAf5/wAH4f8AB8H/AAcB/wAAAf8AAAH/AAAB/wAAAf8AAAH/AAAB/wAAAf8AAAH/AAAB/wAAAf8AAAH/AAAB/wAAAf8A" +
  "AAH/AAAB/wAAAf8AAAH/AAAB/wAAAf8AAAH/AAAB/wAAAP8AAAB+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/8AAP//wAH//+" +
  "AD///wA///+AP///wD///8A/Af/AGAB/4AAAf+AAAD/gAAA/4AAAP+AAAH/AAAB/wAAAf8AAAP/AAAD/gAAB/4AAA/8AAAf+AAAP" +
  "/AAAH/wAAD/4AAB/8AAA/+AAAf/AAAf/AAAP/gAAH/wAAD/4AAA////Af///4H///+B////gf///4D///+Af///AAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAH///wD///+A////gP///4D///+A////gH///4AAA/8AAAf+AAAP/AAAH/gAAD/wAAB/4AAB/8AAAf8AA" +
  "AP/AAAH//AAB//8AAf//gAH//8AA///AAD//4AAAf+AAAD/gAAAf4AAAH/AAAB/wAAAf8AAAH/AAAD/gHgB/4D///+A////AP///" +
  "wD///4Af//8AH//8AAf/8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwAAAH+AAAD/wAAB/8AAA//AAAP/wAAH/8AAD//AAA/" +
  "/wAAf/8AAP//AAH//wAB/P8AA/j/AAf4/wAH8P8AD+D/AB/g/wA/wP8AP4D/AH+A/wD/AP8A/gD/AP4B/wD////w////+P////j/" +
  "///4////+P////h////gAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP4AAAB+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA///wAf//+A" +
  "H///wD///8A////AP///gD///wA/4AAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/x4AAP//4AD///gA///8AP///gD///8A////AP+D/" +
  "4B8AP+AAAD/gAAAf4AAAH+AAAB/gAAA/4AAAP+AAAD/gAAB/4BgA/+A////AP///wD///4A///8AP//+AB//+AAP/+AAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAB//AAB//4AB//+AA///gAf//4AP//+AD/wDAB/4AAAf8AAAP+AAAD/AAAA/wAAAf8AAAH+P/gB/" +
  "//+Af///wH///+B////w////8P/wP/j/wA/4/8AP+P+AB/j/gAf8f4AH/H+AB/x/gAf4f4AH+H/AB/g/wA/4P+Af+D/wP/Af///w" +
  "D///4A///8AD//+AAf//AAB/+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAf///gP///8D////A////wP///8D////Af///wAAAP" +
  "8AAAH+AAAB/gAAA/wAAAP8AAAH+AAAD/gAAA/wAAAf8AAAH+AAAD/gAAA/wAAAf8AAAH+AAAD/gAAA/wAAAf8AAAH/AAAD/gAAA/" +
  "4AAAf8AAAH/AAAB/wAAA/4AAAP+AAAH/AAAB/wAAA/8AAAP+AAAD/AAAAfgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/+AAD" +
  "//8AD///gB///+A////gP///8H/wP/B/wB/4f8AP+H/AD/h/gA/4f8AP8D/AD/A/8B/gH/h/wB///4AP//8AA//+AAH//wAH///A" +
  "D///4B/5//A/4H/4f8Af+H+AD/j/gAf8/4AH/P8AB/z/gAf8/4AH/P/AD/x/4D/4f///+D////Af///gD///wAP//wAA//wAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAH/4AAP//gAH//8AD///gB///8A////gP/B/4H/gH/B/wA/w/4AP+P+AB/j/gAf4/4AH+P+A" +
  "B/j/gAf4/4AP+H/AD/h/wB/4f+A/+D/9//g////4H///+A////gH///4Af/H+AAAD/AAAA/wAAAP8AAAH/AAAB/gAAB/4AYA/8AP" +
  "//+AD///gA///wAP//4AD//4AAf/4AAAAAAAAAAAAAAAAAA=",
  ),
};
const SHEET_S48: BakedDigitSheet = {
  w: 32,
  h: 48,
  rowBytes: 4,
  bytesPerGlyph: 192,
  data: decodeBase64(
  "AAAAAAAAAAAAAAAAAD/4AAH//wAD//+AD///4B////Af///wP///+H/8f/x/8B/8f+AP/P/AB/7/wAf+/8AH/v+AA/7/gAP//4AD" +
  "//+AA///gAP//4AD//+AA///gAP//4AD//+AA///gAP//4AD//+AA///gAP//4AD//+AA/7/wAf+/8AH/v/AB/5/4A/8f/Af/H/4" +
  "P/w////4P///+B////AP///gB///wAH//wAAf/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+AAAD/4AAB/+AAB//wAA//8AA" +
  "f//AAf//wAP//8AH///AB///wAf//8AH///AB/j/wAfw/8AH4P/AB4D/wAcA/8AAAP/AAAD/wAAA/8AAAP/AAAD/wAAA/8AAAP/A" +
  "AAD/wAAA/8AAAP/AAAD/wAAA/8AAAP/AAAD/wAAA/8AAAP/AAAD/wAAA/8AAAP/AAAD/wAAA/8AAAP/AAAD/gAAA/4AAAH8AAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAH/4AAf//wAP//+AH///wD///+A////wP///+D////g/wH/4HAAf/AAAH/wAAA/8AAAP/AAA" +
  "D/wAAA/4AAAf+AAAH/gAAB/4AAA/8AAAf/AAAH/gAAD/4AAB/8AAA/+AAAf/AAAP/gAAH/wAAD/4AAB/8AAB/+AAA//AAAf/gAAP" +
  "/wAAH/4AAD////A////4P////H////x////8P////D////gf///wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD///wD////A////4" +
  "f///+H////h////4P///+B////AAAH/wAAD/4AAB/8AAA/+AAAf/AAAf/gAAP/gAAH/wAAD/4AAA/+AAAf/+AAH//4AB///AAf//" +
  "4AH///AAf//wAAD/+AAAP/gAAB/4AAAP+AAAD/wAAA/8AAAP+AAAD/gAAB/4GAA/+D+A//g////wP///8D///+A////AP///gB//" +
  "/gAH//gAAAYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPAAAAf8AAAP/AAAH/wAAD/8AAA//AAAf/wAAP/8AAH//AAB//wAA//8AA" +
  "f//AAH//wAD/f8AB/n/AA/5/wAP8f8AH+H/AD/h/wA/wf8Af4H/AP+B/wH/Af8B/gH/A/4B/wP8Af8D////8////////////////" +
  "/////////////////////gAAf+AAAH/AAAB/wAAAf8AAAH/AAAB/wAAAP8AAAB+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB///" +
  "gB///8A////gP///4D///+A////gP///4D///8A/4AAAP+AAAD/gAAA/4AAAf+AAAH/gAAB/wAAAf8/4AH///gB///+Af///wH//" +
  "/+B////wf///8H/w//A/gD/4AAAf+AAAH/gAAA/4AAAP+AAAD/gAAA/4AAAf+AAAH/gAAD/4AAB/8D8B//B////wf///4H///8B/" +
  "//+Af///AD///AAf//AAABgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAf/gAA//8AA///gAf//4AP//+AH///gD///4B/+AAAf+AAA" +
  "P/AAAD/gAAB/4AAAf8AAAH/AAAB/w/wA/5//gP///+D////w////+P////z////8//Af/v/gD/7/wAf+/8AD/v+AA/7/gAP//4AD" +
  "//+AA///gAP//4AD/n/AA/5/wAf+f+AH/j/wH/w//v/8H///+A////AP///gA///wAH//4AAf/wAAAGAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAD///8D////h////8f////H////x////8f////D////wAAAf8AAAP+AAAD/gAAB/wAAAf8AAAP+AAAD/gAAB/wAAA/8AA" +
  "AP+AAAH/gAAB/wAAA/8AAAP+AAAH/gAAB/wAAA/8AAAP+AAAH/gAAB/4AAA/8AAAP/AAAD/gAAB/4AAAf+AAAP/AAAD/wAAB/4AA" +
  "Af+AAAP/gAAD/wAAA/8AAAP+AAAB/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/4AAH//wAH///AD///8D////g////4f///" +
  "/H/wH/z/4A/+/8AH/v/AB/7/wAP+f8AH/H/AB/x/4A/8P/Af+D/+f/Af///gD///gAf//wAB//+AA///4A////Af///4P/h//H/g" +
  "H/7/wAf+/4AD//+AA///gAP//wAB//+AA///gAP//8AH///gD/7/+D/+f////H////w////4D///4Af//8AA//4AAAOAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAD/wAAH//gAH//+AD///wB///+A////wf///+H/wP/j/4A/8/8AH/P+AB/7/gAP+/4AD/v+AA/7/gAP+" +
  "/4AD/v+AA/7/gAP+/8AH/v/AD/7/4B/+f/x//n////4////+H////g////4D//v+AP/j/gAAA/wAAAf8AAAH/AAAD/gAAA/4AAAf" +
  "+AAAf/AP9//gH///4B///8Af//+AD///AA///AAH/+AAAAwAAAAAAAAAAAAA",
  ),
};
function pickSheet(width: number, height: number): BakedDigitSheet {
  if (height >= 49 && width >= 32) return SHEET_S48;
  if (height >= 45 && width >= 30) return SHEET_S44;
  return SHEET_S40;
}

/**
 * Rasterize a single digit (0..9) into a centered 1bpp MSB-first bitmap of `width x height`.
 */
export function rasterizeGeometricDigit1bpp(digit: string, width: number, height: number): Uint8Array {
  const rowBytes = (width + 7) >> 3;
  const out = new Uint8Array(rowBytes * height);
  const code = digit.charCodeAt(0) - 48;
  if (code < 0 || code > 9) return out;

  const sheet = pickSheet(width, height);
  const srcBase = code * sheet.bytesPerGlyph;
  const ox = Math.floor((width - sheet.w) / 2);
  const oy = Math.floor((height - sheet.h) / 2);

  for (let y = 0; y < sheet.h; y++) {
    const py = oy + y;
    if (py < 0 || py >= height) continue;
    const srcRow = srcBase + y * sheet.rowBytes;
    const dstRow = py * rowBytes;
    for (let x = 0; x < sheet.w; x++) {
      if (!(sheet.data[srcRow + (x >> 3)] & (0x80 >> (x & 7)))) continue;
      const px = ox + x;
      if (px >= 0 && px < width) {
        out[dstRow + (px >> 3)] |= 0x80 >> (px & 7);
      }
    }
  }
  return out;
}

/**
 * Draw 1 or more pre-baked rounded digits ('0'..'9') centered at (cx, centerY) onto a 2D canvas
 * using exact integer fillRect calls (zero browser font dependency, 100% crisp 1-bit edges).
 */
export function drawBakedDigitsCentered(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  centerY: number,
  maxW: number,
  maxH: number,
  color = "#000000",
): void {
  const digits = [...text].filter((ch) => ch >= "0" && ch <= "9");
  if (digits.length === 0) return;

  const gap = 3;
  const perW = Math.floor((maxW - gap * (digits.length - 1)) / digits.length);
  const sheet = pickSheet(perW, maxH);
  const totalW = digits.length * sheet.w + gap * (digits.length - 1);
  const startX = Math.round(cx - totalW / 2);
  const startY = Math.round(centerY - sheet.h / 2);

  const prevFill = ctx.fillStyle;
  ctx.fillStyle = color;
  for (let i = 0; i < digits.length; i++) {
    const code = digits[i].charCodeAt(0) - 48;
    const srcBase = code * sheet.bytesPerGlyph;
    const ox = startX + i * (sheet.w + gap);
    for (let y = 0; y < sheet.h; y++) {
      const srcRow = srcBase + y * sheet.rowBytes;
      let runStart = -1;
      for (let x = 0; x <= sheet.w; x++) {
        const on = x < sheet.w && (sheet.data[srcRow + (x >> 3)] & (0x80 >> (x & 7))) !== 0;
        if (on && runStart < 0) {
          runStart = x;
        } else if (!on && runStart >= 0) {
          ctx.fillRect(ox + runStart, startY + y, x - runStart, 1);
          runStart = -1;
        }
      }
    }
  }
  ctx.fillStyle = prevFill;
}