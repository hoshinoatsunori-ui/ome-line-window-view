/**
 * Dragging with a mouse or a finger, and pinching with two. The way moved is worked out here: what `movementX` holds
 * for a finger differs between browsers.
 */
export interface Gestures {
  drag(dx: number, dy: number): void;
  /** Closer by `factor` about a point of the canvas. */
  pinch?(factor: number, x: number, y: number): void;
  /** Pressed and let go in the same place. */
  tap?(x: number, y: number): void;
}

export function gestures(canvas: HTMLCanvasElement, on: Gestures) {
  const down = new Map<number, { x: number; y: number }>();
  let moved = 0, several = false;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if (!down.size) (moved = 0), (several = false);
    down.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
    if (down.size > 1) several = true;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // already let go
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    const from = down.get(e.pointerId);
    if (!from) return;
    const dx = e.offsetX - from.x, dy = e.offsetY - from.y;
    const other = [...down].find(([id]) => id !== e.pointerId)?.[1];
    if (other) {
      const before = Math.hypot(from.x - other.x, from.y - other.y), after = Math.hypot(e.offsetX - other.x, e.offsetY - other.y);
      if (before > 10 && after > 10) on.pinch?.(after / before, (e.offsetX + other.x) / 2, (e.offsetY + other.y) / 2);
    }
    moved += Math.abs(dx) + Math.abs(dy);
    // two fingers move it by half of what each of them does
    on.drag(dx / down.size, dy / down.size);
    (from.x = e.offsetX), (from.y = e.offsetY);
  });
  const up = (e: PointerEvent) => {
    if (!down.delete(e.pointerId) || down.size || e.type !== 'pointerup') return;
    if (!several && moved < (e.pointerType === 'mouse' ? 5 : 12)) on.tap?.(e.offsetX, e.offsetY);
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
}
