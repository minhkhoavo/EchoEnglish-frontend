import { useCallback, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';

interface Options {
  enabled: boolean;
  /** Horizontal distance (px) that commits a swipe. */
  threshold?: number;
  onCommit: (direction: 'left' | 'right') => void;
}

/**
 * Horizontal swipe for a card using pointer events (mouse, touch and pen).
 * Vertical movement is left to the browser so the page can still scroll
 * (pair with `touch-action: pan-y` on the element).
 */
export function useSwipe({ enabled, threshold = 90, onCommit }: Options) {
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const dragged = useRef(false);

  const reset = useCallback(() => {
    origin.current = null;
    setDragging(false);
    setDx(0);
  }, []);

  const onPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (!enabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    origin.current = { x: e.clientX, y: e.clientY };
    dragged.current = false;
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const start = origin.current;
    if (!start || !enabled) return;
    const moveX = e.clientX - start.x;
    const moveY = e.clientY - start.y;
    if (!dragging) {
      if (Math.abs(moveY) > 12 && Math.abs(moveY) > Math.abs(moveX)) {
        origin.current = null; // vertical scroll, not ours
        return;
      }
      if (Math.abs(moveX) < 8) return;
      setDragging(true);
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }
    dragged.current = true;
    setDx(moveX);
  };

  const finish = (e: ReactPointerEvent<HTMLElement>, cancelled: boolean) => {
    if (!origin.current) return;
    const distance = dx;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    reset();
    if (!cancelled && Math.abs(distance) >= threshold) {
      onCommit(distance > 0 ? 'right' : 'left');
    }
  };

  return {
    dx,
    dragging,
    /** True once if the last gesture was a drag, so the click can be ignored. */
    consumeDrag: () => {
      const was = dragged.current;
      dragged.current = false;
      return was;
    },
    bind: {
      onPointerDown,
      onPointerMove,
      onPointerUp: (e: ReactPointerEvent<HTMLElement>) => finish(e, false),
      onPointerCancel: (e: ReactPointerEvent<HTMLElement>) => finish(e, true),
    },
  };
}
