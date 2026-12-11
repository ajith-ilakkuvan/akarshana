export type Box = { id: string; width: number; height: number };
export type Row = { items: (Box & { w: number; h: number })[]; height: number };

/**
 * Justified layout: fill rows to the container width at roughly targetHeight,
 * scaling each row so its images exactly span the width. The last row keeps
 * the target height instead of being stretched.
 */
export function justify(boxes: Box[], containerWidth: number, targetHeight: number, gap: number): Row[] {
  const rows: Row[] = [];
  if (containerWidth <= 0) return rows;
  let current: Box[] = [];
  let aspectSum = 0;

  const flush = (last: boolean) => {
    if (!current.length) return;
    const available = containerWidth - gap * (current.length - 1);
    let h = available / aspectSum;
    if (last && h > targetHeight * 1.15) h = targetHeight;
    rows.push({
      height: h,
      items: current.map((b) => ({ ...b, h, w: (b.width / b.height) * h })),
    });
    current = [];
    aspectSum = 0;
  };

  for (const b of boxes) {
    const aspect = b.width / Math.max(1, b.height);
    current.push(b);
    aspectSum += aspect;
    const rowWidth = aspectSum * targetHeight + gap * (current.length - 1);
    if (rowWidth >= containerWidth) flush(false);
  }
  flush(true);
  return rows;
}
