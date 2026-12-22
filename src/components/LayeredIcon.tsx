"use client";

import React, { useEffect, useRef } from "react";
import { FrameLoop } from "@/lib/frames";
import { Spring } from "@/lib/spring";

const SHEET = "absolute inset-0 h-full w-full";
const VIEW = "64 64 896 896";

/**
 * Argent's icon in its real layers: a dark tile, the negative and the print standing over it, and
 * the disc where one becomes the other. It leans towards the pointer.
 */
export function LayeredIcon({ size }: { size: number }) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const icon = ref.current;
    if (!icon || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;

    const lean = { x: new Spring(0, 7, 0.75), y: new Spring(0, 7, 0.75) };
    let visible = false;

    const loop = new FrameLoop((_now, seconds) => {
      lean.x.step(seconds);
      lean.y.step(seconds);
      icon.style.setProperty("--lean-x", lean.x.value.toFixed(4));
      icon.style.setProperty("--lean-y", lean.y.value.toFixed(4));
      return visible && !(lean.x.settled(0.001) && lean.y.settled(0.001));
    });
    const onMove = (event: PointerEvent) => {
      if (!visible) return;
      const box = icon.getBoundingClientRect();
      const reach = window.innerWidth / 2;
      lean.x.target = Math.max(-1, Math.min(1, (event.clientX - box.left - box.width / 2) / reach));
      lean.y.target = Math.max(-1, Math.min(1, (event.clientY - box.top - box.height / 2) / reach));
      loop.ask();
    };
    const watcher = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    watcher.observe(icon);
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      loop.stop();
      watcher.disconnect();
      window.removeEventListener("pointermove", onMove);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      ref={ref}
      className="relative [--pose:perspective(640px)_rotateY(calc(var(--lean-x,0)*26deg))_rotateX(calc(var(--lean-y,0)*-26deg))]"
      style={{ width: size, height: size }}
    >
      <div className="absolute inset-0 rounded-[24.5%] [transform:var(--pose)] bg-[linear-gradient(#3b3c42,#17181b)] shadow-[inset_0_1px_0_rgb(255_255_255/0.4),inset_0_0_0_1px_rgb(255_255_255/0.09),0_30px_60px_rgb(0_0_0/0.6),0_4px_10px_rgb(0_0_0/0.4)]" />
      <svg viewBox={VIEW} className={`${SHEET} drop-shadow-[0_6px_9px_rgb(0_0_0/0.45)] [transform:var(--pose)_translateZ(16px)]`}>
        <g transform="translate(100 100) scale(0.804688)">
          <path fill="#B45A26" d="M505 212H324A112 112 0 0 0 212 324V700A112 112 0 0 0 324 812H505Z" />
        </g>
      </svg>
      <svg viewBox={VIEW} className={`${SHEET} drop-shadow-[0_6px_9px_rgb(0_0_0/0.45)] [transform:var(--pose)_translateZ(22px)]`}>
        <g transform="translate(100 100) scale(0.804688)">
          <path
            fill="#E4E5E7"
            d="M519 212H700A112 112 0 0 1 812 324V700A112 112 0 0 1 700 812H519V684A172 172 0 0 0 519 340Z"
          />
        </g>
      </svg>
      <svg viewBox={VIEW} className={`${SHEET} drop-shadow-[0_5px_7px_rgb(0_0_0/0.35)] [transform:var(--pose)_translateZ(32px)]`}>
        <g transform="translate(100 100) scale(0.804688)">
          <path fill="#F2B27A" d="M505 340A172 172 0 0 0 505 684Z" />
        </g>
      </svg>
    </div>
  );
}
