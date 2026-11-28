/**
 * High-contrast Condensed Bold Display Digit Renderer powered by Barlow Condensed Bold (OFL).
 * Renders real DIN-style condensed bold numerals at arbitrary sizes, then lets finalizeBase()
 * threshold them to crisp 1-bit e-paper black/red pixels with true typographic curves.
 */

export interface CondensedDigitMetrics {
  fontSize: number;
  height: number;
  totalWidth: number;
}

const DISPLAY_FONT_STACK = '"ESLDisplay", "Barlow Condensed", "DIN Condensed", "Arial Narrow", sans-serif';

export function displayDigitFont(px: number): string {
  return `700 ${Math.round(px)}px ${DISPLAY_FONT_STACK}`;
}

export function isCondensedDigitText(text: string): boolean {
  return text.length > 0 && /^[0-9A-Z .:+¥%°-]+$/.test(text);
}

/**
 * Pure heuristic width estimator (used when no real Canvas measurement is available, e.g. unit tests).
 */
export function fitCondensedDigits(text: string, maxW: number, maxH: number, minH = 18): CondensedDigitMetrics {
  const hi = Math.max(minH, Math.floor(maxH / 0.72));
  for (let fontSize = hi; fontSize >= minH; fontSize--) {
    let estW = 0;
    for (const ch of text) {
      estW += ch === " " ? fontSize * 0.24 : fontSize * 0.44;
    }
    const capH = Math.round(fontSize * 0.72);
    if (estW <= maxW && capH <= maxH) {
      return { fontSize, height: capH, totalWidth: Math.round(estW) };
    }
  }
  return { fontSize: minH, height: Math.round(minH * 0.72), totalWidth: Math.round(text.length * minH * 0.44) };
}

/**
 * Measure and draw Barlow Condensed Bold numerals visually centered inside (cx, centerY)
 * fitting cleanly within (maxW x maxH).
 */
export function drawCondensedDigitsCentered(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  centerY: number,
  maxW: number,
  maxH: number,
  color = "#000000",
): CondensedDigitMetrics {
  const prevFont = ctx.font;
  const prevAlign = ctx.textAlign;
  const prevBaseline = ctx.textBaseline;

  const maxFontSize = Math.max(18, Math.floor(maxH / 0.72));
  let chosenSize = 18;
  let measuredW = 0;
  let ascent = 0;
  let descent = 0;

  for (let sz = maxFontSize; sz >= 16; sz -= 1) {
    ctx.font = displayDigitFont(sz);
    const tm = ctx.measureText(text);
    const w = tm.width;
    const asc = tm.actualBoundingBoxAscent || sz * 0.72;
    const desc = tm.actualBoundingBoxDescent || 0;
    const visualH = asc + desc;
    if (w <= maxW && visualH <= maxH) {
      chosenSize = sz;
      measuredW = w;
      ascent = asc;
      descent = desc;
      break;
    }
    if (sz === 16) {
      chosenSize = sz;
      measuredW = w;
      ascent = asc;
      descent = desc;
    }
  }

  // Render onto a transparent offscreen canvas so Chrome/Skia uses pure analytical grayscale alpha
  // (disabling RGB LCD subpixel fringing that causes 1px edge spikes after thresholding),
  // then threshold strictly on alpha >= 140 for smooth, symmetrical 1-bit e-paper curves.
  if (typeof document !== "undefined") {
    const pad = 4;
    const offW = Math.ceil(measuredW) + pad * 2;
    const offH = Math.ceil(ascent + descent) + pad * 2;
    if (offW > 0 && offH > 0) {
      const off = document.createElement("canvas");
      off.width = offW;
      off.height = offH;
      const octx = off.getContext("2d", { willReadFrequently: true });
      if (octx) {
        octx.font = displayDigitFont(chosenSize);
        octx.fillStyle = color;
        octx.textAlign = "center";
        octx.textBaseline = "alphabetic";
        octx.fillText(text, Math.round(offW / 2), Math.round(pad + ascent));

        const img = octx.getImageData(0, 0, offW, offH);
        const d = img.data;
        const isRed = color.toUpperCase() === "#FF0000";
        const isWhite = color.toUpperCase() === "#FFFFFF";
        const rVal = isRed || isWhite ? 255 : 0;
        const gVal = isWhite ? 255 : 0;
        const bVal = isWhite ? 255 : 0;

        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] >= 140) {
            d[i] = rVal;
            d[i + 1] = gVal;
            d[i + 2] = bVal;
            d[i + 3] = 255;
          } else {
            d[i + 3] = 0;
          }
        }
        octx.putImageData(img, 0, 0);

        const drawX = Math.round(cx - offW / 2);
        const drawY = Math.round(centerY - (ascent + descent) / 2 - pad);
        ctx.drawImage(off, drawX, drawY);

        ctx.font = prevFont;
        ctx.textAlign = prevAlign;
        ctx.textBaseline = prevBaseline;
        return {
          fontSize: chosenSize,
          height: Math.round(ascent + descent),
          totalWidth: Math.round(measuredW),
        };
      }
    }
  }

  ctx.font = displayDigitFont(chosenSize);
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  // Fallback path (e.g. Node/Vitest without DOM canvas)
  const baselineY = Math.round(centerY + (ascent - descent) / 2);
  ctx.fillText(text, Math.round(cx), baselineY);

  ctx.font = prevFont;
  ctx.textAlign = prevAlign;
  ctx.textBaseline = prevBaseline;

  return {
    fontSize: chosenSize,
    height: Math.round(ascent + descent),
    totalWidth: Math.round(measuredW),
  };
}
