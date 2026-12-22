"use client";

import React, { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState } from "react";
import { FrameLoop } from "@/lib/frames";
import { bendsMovingContent, glassMap, type GlassMap } from "@/lib/glass";
import { Spring } from "@/lib/spring";

const MAGNIFY = 1.16;
/** How far ahead of the pointer a flick is carried, in seconds of its speed. */
const COAST = 0.16;
const TAP_SLOP = 5;

export interface WheelItem {
  key: string;
  face: React.ReactNode;
  /** What the item is called, where its face is not words. */
  name: string;
}

interface LoupeWheelProps {
  items: WheelItem[];
  index: number;
  onChange: (index: number) => void;
  /** The position under the loupe as it moves, in items, fractional between two. */
  onSlide?: (position: number) => void;
  label: string;
  /** `choice` picks one named thing, `scale` a value along a measure. */
  kind: "choice" | "scale";
  loupe: { width: number; height: number };
  loupeRef?: React.Ref<HTMLDivElement>;
  className?: string;
}

/**
 * A strip that slides beneath one fixed piece of glass. Whatever rests under the glass is chosen.
 * The glass magnifies the strip and bends it at the rim. Drag it, flick it, press an item, or use
 * the arrow keys.
 */
export function LoupeWheel({
  items,
  index,
  onChange,
  onSlide,
  label,
  kind,
  loupe,
  loupeRef,
  className = "",
}: LoupeWheelProps) {
  const id = useId();
  const filterId = `loupe${id.replace(/[^a-zA-Z0-9]/g, "")}`;
  const hostRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const glassTrackRef = useRef<HTMLDivElement | null>(null);
  const engine = useRef<{ goTo: (index: number) => void; place: () => void } | null>(null);
  const [map, setMap] = useState<GlassMap | null>(null);

  const settle = useEffectEvent((next: number) => {
    if (next !== index) onChange(next);
  });
  const slide = useEffectEvent((position: number) => onSlide?.(position));
  const current = useEffectEvent(() => index);

  useEffect(() => {
    if (bendsMovingContent()) setMap(glassMap(loupe.width, loupe.height, loupe.height / 2, loupe.height * 0.42));
  }, [loupe.width, loupe.height]);

  useLayoutEffect(() => {
    const host = hostRef.current;
    const track = trackRef.current;
    const glassTrack = glassTrackRef.current;
    if (!host || !track || !glassTrack) return;

    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const spring = new Spring(0, 15, 0.86);
    let centres: number[] = [];
    let width = 0;
    let press: { x: number; from: number; moved: boolean } | null = null;
    let samples: { x: number; at: number }[] = [];

    /** The spring's position as an item number, fractional between two centres. */
    const position = (at: number) => {
      const next = centres.findIndex((centre) => centre >= at);
      if (next <= 0) return next === 0 ? 0 : centres.length - 1;
      return next - 1 + (at - centres[next - 1]) / (centres[next] - centres[next - 1]);
    };
    const nearest = (at: number) => Math.round(position(at));

    const paint = () => {
      const at = spring.value;
      track.style.transform = `translate3d(${(width / 2 - at).toFixed(2)}px,0,0)`;
      glassTrack.style.transform = `translate(${(loupe.width / 2 - at * MAGNIFY).toFixed(2)}px, 0) scale(${MAGNIFY})`;
      slide(position(Math.min(centres[centres.length - 1], Math.max(centres[0], at))));
    };
    const loop = new FrameLoop((_now, seconds) => {
      if (!press) {
        spring.step(seconds);
        if (spring.settled()) spring.jump(spring.target);
      }
      paint();
      return press !== null || !spring.settled(0.001);
    });

    const goTo = (next: number) => {
      const target = centres[Math.min(centres.length - 1, Math.max(0, next))];
      if (still.matches) spring.jump(target);
      else spring.target = target;
      loop.ask();
    };
    const place = () => {
      width = host.clientWidth;
      centres = Array.from(track.children, (child) => {
        const item = child as HTMLElement;
        return item.offsetLeft + item.offsetWidth / 2;
      });
      spring.jump(centres[current()]);
      paint();
    };
    engine.current = { goTo, place };

    const onDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      host.setPointerCapture(event.pointerId);
      press = { x: event.clientX, from: spring.value, moved: false };
      samples = [{ x: event.clientX, at: event.timeStamp }];
      host.dataset.held = "true";
      loop.ask();
    };
    const onMove = (event: PointerEvent) => {
      if (!press) return;
      const travel = press.x - event.clientX;
      if (Math.abs(travel) > TAP_SLOP) press.moved = true;
      if (!press.moved) return;
      samples = [...samples.filter(({ at }) => event.timeStamp - at < 90), { x: event.clientX, at: event.timeStamp }];
      const first = centres[0];
      const last = centres[centres.length - 1];
      const wanted = press.from + travel;
      // Past either end the strip gives a little, then less.
      const over = wanted < first ? wanted - first : wanted > last ? wanted - last : 0;
      spring.jump(wanted - over + (over * 60) / (60 + Math.abs(over)));
    };
    const onUp = (event: PointerEvent) => {
      if (!press) return;
      const { moved } = press;
      press = null;
      delete host.dataset.held;
      let next: number;
      if (event.type === "pointercancel") next = nearest(spring.value);
      else if (moved) {
        const oldest = samples[0];
        const seconds = Math.max(0.016, (event.timeStamp - oldest.at) / 1000);
        const speed = (oldest.x - event.clientX) / seconds;
        next = nearest(spring.value + speed * COAST);
      } else {
        next = nearest(spring.value + event.clientX - host.getBoundingClientRect().left - width / 2);
      }
      goTo(next);
      settle(next);
    };

    let wheelTimer = 0;
    const onWheel = (event: WheelEvent) => {
      // Only a sideways swipe is the strip's. Everything else is the page's scroll.
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      event.preventDefault();
      event.stopPropagation();
      const first = centres[0];
      const last = centres[centres.length - 1];
      spring.jump(Math.min(last, Math.max(first, spring.value + event.deltaX)));
      loop.ask();
      window.clearTimeout(wheelTimer);
      wheelTimer = window.setTimeout(() => {
        const next = nearest(spring.value);
        goTo(next);
        settle(next);
      }, 110);
    };

    place();
    const observer = new ResizeObserver(place);
    observer.observe(host);
    observer.observe(track);
    host.addEventListener("pointerdown", onDown);
    host.addEventListener("pointermove", onMove);
    host.addEventListener("pointerup", onUp);
    host.addEventListener("pointercancel", onUp);
    host.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      engine.current = null;
      loop.stop();
      window.clearTimeout(wheelTimer);
      observer.disconnect();
      host.removeEventListener("pointerdown", onDown);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerup", onUp);
      host.removeEventListener("pointercancel", onUp);
      host.removeEventListener("wheel", onWheel);
    };
  }, [loupe.width, items.length]);

  // Follows a choice made elsewhere, such as a reset.
  useEffect(() => {
    engine.current?.goTo(index);
  }, [index]);

  const onKeyDown = (event: React.KeyboardEvent) => {
    const last = items.length - 1;
    const steps: Record<string, number> = {
      ArrowLeft: index - 1,
      ArrowDown: index - 1,
      ArrowRight: index + 1,
      ArrowUp: index + 1,
      Home: 0,
      End: last,
    };
    if (!(event.key in steps)) return;
    event.preventDefault();
    const next = Math.min(last, Math.max(0, steps[event.key]));
    if (next !== index) onChange(next);
  };

  const semantics: React.HTMLAttributes<HTMLDivElement> =
    kind === "choice"
      ? { role: "listbox", "aria-orientation": "horizontal", "aria-activedescendant": `${id}-${index}` }
      : {
          role: "slider",
          "aria-valuemin": 0,
          "aria-valuemax": items.length - 1,
          "aria-valuenow": index,
          "aria-valuetext": items[index].name,
        };

  const half = `${loupe.width / 2}px`;
  return (
    <div
      ref={hostRef}
      tabIndex={0}
      aria-label={label}
      {...semantics}
      onKeyDown={onKeyDown}
      className={`group/wheel relative cursor-grab touch-pan-y select-none overflow-hidden rounded-full outline-none data-[held]:cursor-grabbing ${className}`}
      style={{ height: loupe.height + 24 }}
    >
      <svg aria-hidden="true" width="0" height="0" className="absolute">
        <filter
          id={filterId}
          x="0"
          y="0"
          width={loupe.width}
          height={loupe.height}
          filterUnits="userSpaceOnUse"
          colorInterpolationFilters="sRGB"
        >
          {map && (
            <>
              <feImage href={map.url} width={loupe.width} height={loupe.height} preserveAspectRatio="none" result="map" />
              <feDisplacementMap
                in="SourceGraphic"
                in2="map"
                scale={map.scale}
                xChannelSelector="R"
                yChannelSelector="G"
              />
            </>
          )}
        </filter>
      </svg>

      <div
        className="absolute inset-0"
        style={{
          maskImage: `linear-gradient(to right, transparent, #000 16%, #000 calc(50% - ${half} - 34px), transparent calc(50% - ${half} - 4px), transparent calc(50% + ${half} + 4px), #000 calc(50% + ${half} + 34px), #000 84%, transparent)`,
        }}
      >
        <div ref={trackRef} className="absolute inset-y-0 left-0 flex w-max items-center will-change-transform">
          {items.map((item, i) => (
            <div
              key={item.key}
              id={`${id}-${i}`}
              {...(kind === "choice" ? { role: "option", "aria-selected": i === index } : { "aria-hidden": true })}
              className="flex-none"
            >
              {item.face}
            </div>
          ))}
        </div>
      </div>

      <div
        ref={loupeRef}
        aria-hidden="true"
        className="glass-loupe absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-full"
        style={{ width: loupe.width, height: loupe.height }}
      >
        <div className="absolute inset-0" style={{ filter: map ? `url(#${filterId})` : undefined }}>
          <div
            ref={glassTrackRef}
            className="absolute inset-y-0 left-0 flex w-max origin-left items-center text-white"
          >
            {items.map((item) => (
              <div key={item.key} className="flex-none">
                {item.face}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
