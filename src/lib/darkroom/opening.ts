import { FAMILY_PLATE } from "@/data/plates";
import type { StockProfile } from "@/data/stocks";
import { sceneLogE } from "../film";
import { FrameLoop } from "../frames";
import { clamp01, smoothstep } from "../scroll";
import { Spring } from "../spring";
import { Darkroom, NEGATIVE, paneUnder, PRINT, TRAILING_FRAMES, type Develop, type Scene } from "./renderer";

/** Where the floating navigation ends, in pixels. */
const NAV_FOOT = 80;
const INTRO_SECONDS = 2.7;
const WAVE_SECONDS = 1.15;
/** How long the lens drifts after it was last moved before the canvas goes quiet. */
const DRIFT_SECONDS = 20;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const printOf = (stock: StockProfile): Develop => ({ photo: FAMILY_PLATE[stock.family].texture, stock, stage: PRINT });

/** Draws the headline's lines where the page set them, for the scene to carry. */
function drawInk(stage: HTMLElement, lines: HTMLElement[]): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const box = stage.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(box.width * dpr);
  canvas.height = Math.round(box.height * dpr);
  const context = canvas.getContext("2d");
  if (!context) return canvas;
  context.scale(dpr, dpr);
  context.fillStyle = "#fff";
  for (const line of lines) {
    const rect = line.getBoundingClientRect();
    const style = getComputedStyle(line);
    const text = line.textContent ?? "";
    context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    context.textBaseline = "alphabetic";
    const spacing = parseFloat(style.letterSpacing) || 0;
    const face = context.measureText(text);
    const ascent = face.fontBoundingBoxAscent;
    const baseline = rect.top - box.top + (rect.height - ascent - face.fontBoundingBoxDescent) / 2 + ascent;
    const left = rect.left - box.left;
    if ("letterSpacing" in context) {
      context.letterSpacing = `${spacing}px`;
      context.fillText(text, left, baseline);
    } else {
      // Letter by letter where a canvas cannot space them itself, each placed by the run before it.
      const pen = context as CanvasRenderingContext2D;
      Array.from(text).forEach((letter, i) => {
        pen.fillText(letter, left + pen.measureText(text.slice(0, i)).width + i * spacing, baseline);
      });
    }
  }
  return canvas;
}

/** Where the scroll has taken the opening, each 0 to 1. */
export interface Progress {
  /** How far the lens has opened. */
  open: number;
  /** How far the stocks and their controls have arrived. */
  desk: number;
}

interface OpeningParts {
  /** The window-sized part that stays put. */
  stage: HTMLElement;
  canvas: HTMLCanvasElement;
  loupe: HTMLElement;
  stock: StockProfile;
  progress: Progress;
  /** The first frame is on the canvas. */
  onShown: () => void;
  /** The canvas was taken away. */
  onLost: () => void;
  /** The light at the pointed part of the photograph, or null when nothing is pointed at. */
  onMeter: (logE: [number, number, number] | null) => void;
}

export type Opening = ReturnType<typeof run>;

/** Starts the opening scene, or answers null where there is no WebGL2 to run it. */
export async function startOpening(parts: OpeningParts): Promise<Opening | null> {
  const room = await Darkroom.create(parts.canvas);
  if (!room) return null;
  await Promise.all([room.load(printOf(parts.stock).photo), document.fonts.ready]);
  return run(room, parts);
}

function run(room: Darkroom, parts: OpeningParts) {
  const { stage, canvas, loupe } = parts;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const words = stage.querySelector<HTMLElement>("[data-words]");
  const lines = Array.from(stage.querySelectorAll<HTMLElement>("[data-ink]"));
  const x = new Spring(0, 7.5, 0.82);
  const y = new Spring(0, 7.5, 0.82);
  const grip = new Spring(1, 14, 0.6);
  const lightX = new Spring(-0.55, 5);
  const pointer = { x: 0, y: 0, inside: false, held: false };

  let size = { width: 1, height: 1 };
  let wordsTop = 0;
  let { open, desk } = parts.progress;
  let shown = false;
  let visible = true;
  let print = printOf(parts.stock);
  let wantedStock = parts.stock;
  let before = print;
  let waveStart = -1;
  let introStart = -1;
  let lastTouch = 0;
  let slowFrames = 0;
  let disposed = false;
  let reading: { photo: string; data: ImageData } | null = null;

  /** Where the lens waits: over the peaks, in whatever room the navigation and the words leave. */
  const rest = () => {
    const { width, height } = size;
    const room = Math.max(height * 0.3, wordsTop - NAV_FOOT - 18);
    return {
      x: width * (width > height ? 0.52 : 0.5),
      y: NAV_FOOT + room / 2,
      radius: Math.min(room / 2, height * 0.29, width * 0.39),
    };
  };

  const compose = (now: number): Scene => {
    const { width, height } = size;
    const home = rest();
    const intro = still ? INTRO_SECONDS : (now - introStart) / 1000;
    const corner = Math.hypot(width, height) / 2;
    const panes = desk > 0.01 ? [paneUnder(loupe, stage, desk)] : [];
    const lightY = -Math.sqrt(Math.max(0.05, 1 - lightX.value * lightX.value));

    const scene: Scene = {
      a: { ...print, stage: NEGATIVE },
      b: print,
      mix: 0,
      lens: { x: x.value, y: y.value, radius: home.radius, strength: 1, bevel: 0 },
      flex: { x: 1, y: 0, stretch: 1 },
      camera: { x: 0.5, y: 0.42, zoom: 1.045 + 0.05 * open, blur: 0 },
      exposure: 0,
      lamp: 0.62,
      light: { x: lightX.value, y: lightY },
      ink: { outside: 1, inside: 1 - smoothstep(0.03, 0.26, open) },
      scrim: { top: 0.34, foot: 0.9 * desk, words: 1 },
      panes,
    };

    if (still) {
      scene.lens.bevel = home.radius * 0.42;
      scene.mix = smoothstep(0.3, 0.75, open);
      scene.ink.outside = 1 - scene.mix;
      scene.lens.strength = 1 - scene.mix;
      if (scene.mix >= 1) scene.lens.radius = 0;
    } else if (open >= 1) {
      scene.mix = 1;
      scene.lens.radius = 0;
      scene.lens.strength = 0;
      scene.ink = { outside: 0, inside: 0 };
    } else {
      // The lamp comes up, the enlarger finds focus, and the glass thickens as it crosses the words.
      const travel = easeInOut(clamp01((intro - 0.25) / 2.1));
      const arrive = smoothstep(0.2, 1.3, intro);
      scene.lamp = 0.62 * smoothstep(0, 1.1, intro);
      scene.camera.blur = 5.5 * (1 - easeOut(clamp01((intro - 0.1) / 1.25)));
      scene.camera.zoom += 0.09 * (1 - easeOut(clamp01(intro / INTRO_SECONDS)));

      const swing = Math.sin(travel * Math.PI) * height * 0.05;
      const drift = clamp01((intro - INTRO_SECONDS) / 2) * (pointer.inside ? 0 : 1);
      const float = Math.sin(intro * 0.7) * height * 0.008 * drift;
      const fromX = width > height ? width * 0.1 : width * 0.05;
      const lensX = mix(fromX, x.value, travel) + swing;
      const lensY = mix(height * 0.82, y.value, travel) + float;

      // Opening multiplies rather than adds, so the rim crosses the window at an even pace.
      const grow = open * open * (3 - 2 * open);
      const radius = home.radius * mix(0.5, 1, easeOut(clamp01((intro - 0.2) / 1.7))) * grip.value;
      const full = corner * 1.32;
      scene.lens.radius = radius * Math.pow(full / home.radius, grow);
      scene.lens.x = mix(lensX, width / 2, grow);
      scene.lens.y = mix(lensY, height / 2, grow);
      scene.lens.strength = arrive * (1 - smoothstep(0.88, 1, open));

      const speedX = x.velocity;
      const speedY = y.velocity;
      const speed = Math.hypot(speedX, speedY);
      if (speed > 1) {
        scene.flex = { x: speedX / speed, y: speedY / speed, stretch: 1 + Math.min(0.14, speed / 9000) };
      }
    }
    scene.lens.bevel = Math.min(scene.lens.radius * 0.44, Math.max(150, height * 0.26));

    if (waveStart >= 0 && open >= 1) {
      const t = clamp01((now - waveStart) / 1000 / WAVE_SECONDS);
      scene.a = before;
      if (still) {
        scene.mix = clamp01(t * 4);
      } else if (panes[0]) {
        const from = panes[0];
        const reach = Math.hypot(Math.max(from.x, width - from.x), Math.max(from.y, height - from.y)) * 1.12;
        scene.mix = 0;
        scene.lens = {
          x: from.x,
          y: from.y,
          radius: mix(from.halfHeight, reach, easeInOut(t)),
          strength: 1 - smoothstep(0.8, 1, t),
          bevel: mix(20, height * 0.26, easeOut(t)),
        };
      }
    }
    return scene;
  };

  const loop = new FrameLoop((now, seconds, gap) => {
    // A machine that cannot keep up gets fewer pixels, not fewer frames.
    if (gap > 30 && gap < 400) slowFrames++;
    else slowFrames = Math.max(0, slowFrames - 0.25);
    if (slowFrames > 14 && room.quality > 0.5) {
      room.quality = Math.max(0.5, room.quality * 0.8);
      room.resize(size.width, size.height);
      slowFrames = 0;
    }

    const home = rest();
    const follow = pointer.inside && open < 0.4;
    x.target = follow ? pointer.x : home.x;
    y.target = follow ? pointer.y : home.y;
    grip.target = pointer.held ? 1.12 : 1;
    lightX.target = pointer.inside ? -0.85 + 0.75 * (pointer.x / size.width) : -0.55;
    if (still) [x, y, grip, lightX].forEach((spring) => spring.jump(spring.target));
    else [x, y, grip, lightX].forEach((spring) => spring.step(seconds));

    const drawn = room.draw(compose(now));
    if (drawn && !shown) {
      shown = true;
      parts.onShown();
    }
    const waving = waveStart >= 0;
    if (waving && (now - waveStart) / 1000 > WAVE_SECONDS) waveStart = -1;

    const moving = ![x, y].every((spring) => spring.settled(0.2)) || !grip.settled(0.001) || !lightX.settled(0.002);
    const arriving = !still && introStart >= 0 && (now - introStart) / 1000 < INTRO_SECONDS + 0.1;
    const drifting = !still && open < 1 && (now - lastTouch) / 1000 < DRIFT_SECONDS;
    return visible && drawn && (waving || (open < 1 && (moving || arriving || drifting)));
  }, TRAILING_FRAMES);

  const measure = () => {
    size = { width: stage.clientWidth, height: stage.clientHeight };
    room.resize(size.width, size.height);
    room.setInk(drawInk(stage, lines));
    wordsTop = words ? words.getBoundingClientRect().top - stage.getBoundingClientRect().top : size.height;
    const home = rest();
    if (!pointer.inside) {
      x.jump(home.x);
      y.jump(home.y);
    }
    loop.ask();
  };

  /** The photograph's light under a point of the stage, for the densitometer. */
  const meter = (px: number, py: number) => {
    if (reading?.photo !== print.photo) return;
    const { data } = reading;
    const scale = Math.max(size.width / data.width, size.height / data.height) * 1.095;
    const u = Math.floor((data.width - size.width / scale) * 0.5 + px / scale);
    const v = Math.floor((data.height - size.height / scale) * 0.42 + py / scale);
    const at = (Math.min(data.height - 1, Math.max(0, v)) * data.width + Math.min(data.width - 1, Math.max(0, u))) * 4;
    parts.onMeter(sceneLogE([data.data[at], data.data[at + 1], data.data[at + 2]]));
  };
  const loadReading = async (photo: string) => {
    const image = new window.Image();
    image.src = photo;
    await image.decode();
    const small = document.createElement("canvas");
    small.width = 480;
    small.height = Math.round((480 * image.naturalHeight) / image.naturalWidth);
    const context = small.getContext("2d", { willReadFrequently: true });
    if (!context || disposed || photo !== print.photo) return;
    context.drawImage(image, 0, 0, small.width, small.height);
    reading = { photo, data: context.getImageData(0, 0, small.width, small.height) };
  };

  const show = async (stock: StockProfile) => {
    wantedStock = stock;
    const next = printOf(stock);
    await room.load(next.photo);
    if (disposed || wantedStock !== stock || print.stock === stock) return;
    before = print;
    print = next;
    waveStart = open >= 1 ? performance.now() : -1;
    if (reading?.photo !== print.photo) loadReading(print.photo).catch(() => {});
    loop.ask();
  };

  const onMove = (event: PointerEvent) => {
    const box = stage.getBoundingClientRect();
    pointer.x = event.clientX - box.left;
    pointer.y = event.clientY - box.top;
    const over = event.target as Element;
    if (desk > 0.5 && !over.closest("[data-keep-clear]")) meter(pointer.x, pointer.y);
    // Glass stays out from under other controls, and a finger has to take hold of it.
    const free = pointer.y > 72 && !over.closest("[data-keep-clear]");
    pointer.inside = free && (event.pointerType === "mouse" || pointer.held);
    lastTouch = performance.now();
    if (open < 1) loop.ask();
  };
  const onDown = (event: PointerEvent) => {
    if ((event.target as Element).closest("[data-keep-clear]")) return;
    pointer.held = true;
    onMove(event);
  };
  const onRelease = (event: PointerEvent) => {
    pointer.held = false;
    if (event.pointerType !== "mouse") pointer.inside = false;
    lastTouch = performance.now();
    loop.ask();
  };
  const onLeave = () => {
    pointer.inside = false;
    pointer.held = false;
    parts.onMeter(null);
    loop.ask();
  };

  const watcher = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) loop.ask();
  });
  const observer = new ResizeObserver(measure);
  const onVisibility = () => {
    if (!document.hidden) loop.ask();
  };
  const onLost = (event: Event) => {
    event.preventDefault();
    parts.onLost();
  };

  measure();
  introStart = performance.now();
  lastTouch = introStart;
  watcher.observe(stage);
  observer.observe(stage);
  loadReading(print.photo).catch(() => {});
  // The other photographs wait until the first is up.
  const later = window.setTimeout(() => {
    Object.values(FAMILY_PLATE).forEach(({ texture }) => room.load(texture).catch(() => {}));
  }, 3500);

  stage.addEventListener("pointermove", onMove);
  stage.addEventListener("pointerdown", onDown);
  window.addEventListener("pointerup", onRelease);
  window.addEventListener("pointercancel", onRelease);
  stage.addEventListener("pointerleave", onLeave);
  document.addEventListener("visibilitychange", onVisibility);
  canvas.addEventListener("webglcontextlost", onLost);

  const dispose = () => {
    disposed = true;
    window.clearTimeout(later);
    loop.stop();
    watcher.disconnect();
    observer.disconnect();
    stage.removeEventListener("pointermove", onMove);
    stage.removeEventListener("pointerdown", onDown);
    window.removeEventListener("pointerup", onRelease);
    window.removeEventListener("pointercancel", onRelease);
    stage.removeEventListener("pointerleave", onLeave);
    document.removeEventListener("visibilitychange", onVisibility);
    canvas.removeEventListener("webglcontextlost", onLost);
    room.dispose();
  };

  return {
    /** Prints the frame on another stock, spreading it out from the loupe. Keeps the last if its photograph fails. */
    print: (stock: StockProfile) => void show(stock).catch(() => {}),
    scrolled(progress: Progress) {
      ({ open, desk } = progress);
      loop.ask();
    },
    dispose,
  };
}
