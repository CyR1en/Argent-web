"use client";

import Image from "next/image";
import React, { useEffect, useRef, useState } from "react";
import { PLATES } from "@/data/plates";
import { STOCKS } from "@/data/stocks";
import { Darkroom, paneUnder, plainScene, PRINT, RAW, TRAILING_FRAMES } from "@/lib/darkroom/renderer";
import { FrameLoop } from "@/lib/frames";
import { Spring } from "@/lib/spring";
import { LoupeWheel, type WheelItem } from "./LoupeWheel";

const STOCK = STOCKS.find((stock) => stock.id === "kodak-gold-200") ?? STOCKS[0];
const PLATE = PLATES.ridge;
const THIRDS = 9;
const LOUPE = { width: 92, height: 52 };

const stops = (index: number) => (index - THIRDS) / 3;

/** An exposure as a camera prints it: whole stops and thirds. */
function face(index: number): string {
  const third = index - THIRDS;
  const whole = Math.floor(Math.abs(third) / 3);
  const part = ["", "⅓", "⅔"][Math.abs(third) % 3];
  const sign = third === 0 ? "" : third > 0 ? "+" : "−";
  return `${sign}${whole || !part ? whole : ""}${part}`;
}

const ITEMS: WheelItem[] = Array.from({ length: THIRDS * 2 + 1 }, (_, index) => ({
  key: String(index),
  name: `${stops(index).toFixed(1)} stops`,
  face: (
    <span
      className={`block w-[62px] text-center text-[17px] tabular-nums tracking-[-0.01em] ${
        index % 3 === 0 ? "font-semibold" : "font-medium opacity-80"
      }`}
    >
      {face(index)}
    </span>
  ),
}));

/**
 * One frame to work on, with two of the app's own controls: the exposure ruler, and the hold that
 * shows the neutral RAW. The hold opens as glass from the key and closes when it is let go.
 */
export function ExposureBench() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const loupeRef = useRef<HTMLDivElement | null>(null);
  const keyRef = useRef<HTMLButtonElement | null>(null);
  const controls = useRef<{ expose: (stops: number) => void; hold: (on: boolean) => void } | null>(null);
  const [index, setIndex] = useState(THIRDS);
  const [held, setHeld] = useState(false);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    const loupe = loupeRef.current;
    const key = keyRef.current;
    if (!stage || !canvas || !loupe || !key) return;

    let room: Darkroom | null = null;
    let visible = false;
    let started = false;
    let disposed = false;
    let exposure = 0;
    const reveal = new Spring(0, 6.5);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const print = { photo: PLATE.texture, stock: STOCK, stage: PRINT } as const;
    const raw = { ...print, stage: RAW } as const;

    const loop = new FrameLoop((_now, seconds) => {
      if (!room || !visible) return false;
      reveal.step(seconds);
      if (still || reveal.settled(0.001)) reveal.jump(reveal.target);
      const amount = Math.min(1, Math.max(0, reveal.value));

      const { width, height } = room;
      const panes = [paneUnder(loupe, stage, 1), paneUnder(key, stage, 1)];
      const from = panes[1];
      const reach = Math.hypot(Math.max(from.x, width - from.x), Math.max(from.y, height - from.y)) * 1.15;
      const scene = {
        ...plainScene(print),
        b: raw,
        mix: still ? amount : 0,
        exposure,
        scrim: { top: 0, foot: 0.86, words: 0 },
        panes,
      };
      if (!still && amount > 0.001) {
        scene.lens = {
          x: from.x,
          y: from.y,
          radius: from.halfHeight * 0.6 + reach * amount,
          strength: 1 - Math.max(0, (amount - 0.85) / 0.15),
          bevel: 24 + height * 0.2 * amount,
        };
      }
      const drawn = room.draw(scene);
      if (drawn) stage.dataset.gl = "on";
      return drawn && !reveal.settled(0.001);
    }, TRAILING_FRAMES);

    controls.current = {
      expose(next) {
        exposure = next;
        stage.style.setProperty("--exposure", Math.pow(2, next * 0.5).toFixed(3));
        loop.ask();
      },
      hold(on) {
        reveal.target = on ? 1 : 0;
        loop.ask();
      },
    };

    const start = async () => {
      const made = await Darkroom.create(canvas);
      if (!made) throw new Error("WebGL2 is unavailable");
      if (disposed) return made.dispose();
      await made.load(PLATE.texture);
      room = made;
      observer.observe(stage);
      loop.ask();
    };
    const observer = new ResizeObserver(() => {
      room?.resize(stage.clientWidth, stage.clientHeight);
      loop.ask();
    });
    // The canvas is made only once the frame is near, and rests whenever it is not in view.
    const watcher = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (!visible) return;
        if (!started) {
          started = true;
          start().catch(() => {
            stage.dataset.gl = "off";
          });
        }
        loop.ask();
      },
      { rootMargin: "30% 0px" }
    );
    watcher.observe(stage);
    return () => {
      disposed = true;
      controls.current = null;
      loop.stop();
      watcher.disconnect();
      observer.disconnect();
      room?.dispose();
    };
  }, []);

  const hold = (on: boolean) => {
    setHeld(on);
    controls.current?.hold(on);
  };

  return (
    <div
      ref={stageRef}
      className="group/room relative h-[min(82svh,46rem)] overflow-hidden rounded-[36px] bg-well shadow-[0_40px_120px_rgb(0_0_0/0.5)]"
    >
      <Image
        src={PLATE.src}
        alt={`${PLATE.subject}, printed on ${STOCK.displayName}`}
        fill
        sizes="(min-width: 1500px) 1400px, 100vw"
        draggable={false}
        className="object-cover"
        style={{ filter: `${held ? "contrast(0.88) saturate(0.8)" : STOCK.grade.filter} brightness(var(--exposure, 1))` }}
      />
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="absolute inset-0 h-full w-full opacity-0 transition-opacity duration-300 group-data-[gl=on]/room:opacity-100"
      />

      <div className="absolute inset-x-3 bottom-4 flex flex-col items-center gap-2 sm:inset-x-7 sm:bottom-6 sm:block">
        <LoupeWheel
          items={ITEMS}
          index={index}
          onChange={setIndex}
          onSlide={(position) => controls.current?.expose(stops(position))}
          label="Exposure"
          kind="scale"
          loupe={LOUPE}
          loupeRef={loupeRef}
          className="mx-auto w-full max-w-[34rem]"
        />
        <button
          ref={keyRef}
          type="button"
          aria-pressed={held}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            hold(true);
          }}
          onPointerUp={() => hold(false)}
          onPointerCancel={() => hold(false)}
          onKeyDown={(event) => {
            if (event.key !== " " && event.key !== "Enter") return;
            event.preventDefault();
            if (!event.repeat) hold(true);
          }}
          onKeyUp={() => hold(false)}
          onBlur={() => hold(false)}
          onContextMenu={(event) => event.preventDefault()}
          className="glass-loupe glass-key relative h-[52px] touch-none select-none rounded-full px-6 text-[15px] font-semibold tracking-[-0.01em] text-white sm:absolute sm:bottom-3 sm:right-0"
        >
          Hold for neutral RAW
        </button>
      </div>
    </div>
  );
}
