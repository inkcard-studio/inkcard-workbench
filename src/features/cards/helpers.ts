/**
 * Shared 1-bit e-paper layout & alignment helpers used across all card plugins.
 */

/**
 * Compute visual baseline Y so a bitmap font of size `fontPx` is optically centered
 * between `topY` and `bottomY` (cap height is ~0.72 * fontPx above baseline).
 */
export function centeredBaselineY(topY: number, bottomY: number, fontPx: number): number {
  const capH = Math.round(fontPx * 0.72);
  return Math.round((topY + bottomY) / 2 + capH / 2);
}

/**
 * Draw a crisp 1-bit double-line frame (outer bold accent, inner 1px black).
 */
export function drawDoubleFrame(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  outerColor: string,
  innerColor = "#000000",
): void {
  ctx.strokeStyle = outerColor;
  ctx.lineWidth = 3;
  ctx.strokeRect(3, 3, W - 6, H - 6);
  ctx.strokeStyle = innerColor;
  ctx.lineWidth = 1;
  ctx.strokeRect(7, 7, W - 14, H - 14);
}

/**
 * Crisp 9x7 1-bit pixel checkmark (2px thick stroke) centered at (cx, cy).
 */
export function drawPixelCheck(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  const ox = Math.round(cx - 4);
  const oy = Math.round(cy - 3);
  const pts: readonly [number, number][] = [
    [0, 3],
    [0, 4],
    [1, 4],
    [1, 5],
    [2, 5],
    [2, 6],
    [3, 4],
    [3, 5],
    [4, 3],
    [4, 4],
    [5, 2],
    [5, 3],
    [6, 1],
    [6, 2],
    [7, 0],
    [7, 1],
    [8, 0],
  ];
  for (const [dx, dy] of pts) {
    ctx.fillRect(ox + dx, oy + dy, 1, 1);
  }
}
