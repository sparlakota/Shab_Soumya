"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

/** Lets a fixed-position box be dragged around the screen. `style` is empty
 * until it has been moved, so CSS decides where it starts. */
export function useDraggable<T extends HTMLElement>(enabled = true) {
  const ref = useRef<T>(null);
  const grab = useRef<{ dx: number; dy: number } | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);

  const clamp = (x: number, y: number) => {
    const box = ref.current?.getBoundingClientRect();
    return {
      x: Math.min(Math.max(8, x), Math.max(8, window.innerWidth - (box?.width ?? 0) - 8)),
      y: Math.min(Math.max(8, y), Math.max(8, window.innerHeight - (box?.height ?? 0) - 8)),
    };
  };

  // Stay on screen when the window is resized or the phone is rotated.
  useEffect(() => {
    const keep = () => setPos((p) => p && clamp(p.x, p.y));
    window.addEventListener("resize", keep);
    return () => window.removeEventListener("resize", keep);
  }, []);

  return {
    ref,
    style: enabled && pos ? { left: pos.x, top: pos.y, right: "auto", bottom: "auto" } : undefined,
    handle: {
      onPointerDown(e: ReactPointerEvent<HTMLElement>) {
        if (!enabled || !ref.current || (e.target as HTMLElement).closest("button, a, input")) return;
        const box = ref.current.getBoundingClientRect();
        grab.current = { dx: e.clientX - box.left, dy: e.clientY - box.top };
        e.currentTarget.setPointerCapture(e.pointerId);
      },
      onPointerMove(e: ReactPointerEvent<HTMLElement>) {
        if (grab.current) setPos(clamp(e.clientX - grab.current.dx, e.clientY - grab.current.dy));
      },
      onPointerUp: () => void (grab.current = null),
      onPointerCancel: () => void (grab.current = null),
    },
  };
}
