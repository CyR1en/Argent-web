import { STOCKS, type StockProfile } from "@/data/stocks";
import { CURVE_SAMPLES, curveTable, lookOf } from "../film";
import { FRAGMENT, MAX_PANES, VERTEX } from "./shader";

/** How far a frame has been taken. The shader's own numbers. */
export const RAW = 0;
export const NEGATIVE = 1;
export const PRINT = 2;

export interface Develop {
  photo: string;
  stock: StockProfile;
  stage: typeof RAW | typeof NEGATIVE | typeof PRINT;
}

export interface Pane {
  x: number;
  y: number;
  halfWidth: number;
  halfHeight: number;
  radius: number;
  bevel: number;
  depth: number;
  /** 0 to 1: glass arrives by bending light more, never by fading. */
  strength: number;
}

/** Everything one draw needs. Lengths are CSS pixels from the canvas's top left. */
export interface Scene {
  /** Outside the lens. */
  a: Develop;
  /** Inside it. */
  b: Develop;
  /** Crossfades the outside from `a` to `b`, for reduced motion and for a lens past every corner. */
  mix: number;
  lens: { x: number; y: number; radius: number; strength: number; bevel: number };
  /** The lens stretched along the way it is moving. */
  flex: { x: number; y: number; stretch: number };
  /** Focal point (0 to 1 on each axis), zoom past a cover fit, and defocus as a mip level. */
  camera: { x: number; y: number; zoom: number; blur: number };
  /** Exposure in stops. */
  exposure: number;
  /** The light table under a negative. */
  lamp: number;
  /** The way towards the key light, a unit vector. */
  light: { x: number; y: number };
  /** The drawn words' strength outside and inside the lens. */
  ink: { outside: number; inside: number };
  /** Shade along the top, along the foot, and under the opening's words. */
  scrim: { top: number; foot: number; words: number };
  panes: Pane[];
}

const MAX_PIXELS = 3_200_000;
/** How many times a canvas repeats its last frame once nothing moves. See FrameLoop. */
export const TRAILING_FRAMES = 2;
const GRAIN_SIZE = 256;

const UNIFORMS = [
  "u_size", "u_dpr", "u_photoA", "u_photoB", "u_curves", "u_grain", "u_ink", "u_stateA", "u_stateB", "u_lookA",
  "u_lookB", "u_filmA", "u_filmB", "u_photoSize", "u_camera", "u_ev", "u_lamp", "u_mix", "u_lens", "u_flex",
  "u_light", "u_inkAlpha", "u_scrim", "u_paneCount", "u_pane", "u_paneShape",
] as const;

/** Compiles off the main thread where the browser can, looking in once a frame. */
async function build(gl: WebGL2RenderingContext): Promise<WebGLProgram | null> {
  const program = gl.createProgram();
  if (!program) return null;
  const shaders = ([[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const).map(([type, source]) => {
    const shader = gl.createShader(type);
    if (shader) {
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    return shader;
  });
  gl.linkProgram(program);

  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  while (parallel && !gl.isContextLost() && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) {
    await new Promise((resolve) => window.setTimeout(resolve, 16));
  }
  const linked = gl.getProgramParameter(program, gl.LINK_STATUS);
  if (!linked && !gl.isContextLost()) {
    console.error("Argent darkroom:", shaders.map((shader) => shader && gl.getShaderInfoLog(shader)).join("\n"));
  }
  shaders.forEach((shader) => gl.deleteShader(shader));
  return linked ? program : null;
}

/** Clumped, roughly normal noise on three channels: one tile of emulsion. */
function grainTile(): Uint8Array {
  const n = GRAIN_SIZE;
  const raw = Float32Array.from({ length: n * n * 3 }, () => Math.random() + Math.random() + Math.random() - 1.5);
  const tile = new Uint8Array(n * n * 4).fill(255);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      for (let c = 0; c < 3; c++) {
        const at = (dx: number, dy: number) => raw[(((y + dy + n) % n) * n + ((x + dx + n) % n)) * 3 + c];
        const clump = at(0, 0) + 0.55 * (at(1, 0) + at(-1, 0) + at(0, 1) + at(0, -1)) + 0.25 * (at(1, 1) + at(-1, -1));
        tile[(y * n + x) * 4 + c] = Math.max(0, Math.min(255, 127.5 + clump * 74));
      }
    }
  }
  return tile;
}

/**
 * One canvas that develops photographs. It draws only when asked and keeps no clock: whoever owns
 * it decides when a frame is worth drawing. `create` answers null where WebGL2 is missing.
 */
export class Darkroom {
  /** Drawing scale chosen for this canvas, on top of the pixel budget. Lowered when frames run late. */
  quality = 1;
  width = 1;
  height = 1;

  private photos = new Map<string, { texture: WebGLTexture; width: number; height: number }>();
  private loading = new Map<string, Promise<void>>();
  private grain: WebGLTexture | null;
  private curves: WebGLTexture | null;
  private ink: WebGLTexture | null;
  private vao: WebGLVertexArrayObject | null;
  private at: Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;

  static async create(canvas: HTMLCanvasElement): Promise<Darkroom | null> {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance" });
    const program = gl && (await build(gl));
    return gl && program ? new Darkroom(canvas, gl, program) : null;
  }

  private constructor(
    private canvas: HTMLCanvasElement,
    private gl: WebGL2RenderingContext,
    private program: WebGLProgram
  ) {
    this.at = Object.fromEntries(UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)])) as typeof this.at;
    this.vao = gl.createVertexArray();
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);

    this.curves = this.texture(gl.NEAREST, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, CURVE_SAMPLES, STOCKS.length, 0, gl.RGBA, gl.FLOAT, curveTable());
    this.grain = this.texture(gl.LINEAR, gl.REPEAT);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, GRAIN_SIZE, GRAIN_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, grainTile());
    this.ink = this.texture(gl.LINEAR, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  }

  private texture(filter: number, wrap: number): WebGLTexture | null {
    const { gl } = this;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    return texture;
  }

  has(photo: string): boolean {
    return this.photos.has(photo);
  }

  /** Fetches and uploads a photograph once, however often it is asked for. */
  load(photo: string): Promise<void> {
    const pending = this.loading.get(photo);
    if (pending) return pending;
    const image = new Image();
    image.decoding = "async";
    image.src = photo;
    const loaded = image
      .decode()
      .then(() => {
        const { gl } = this;
        const texture = this.texture(gl.LINEAR, gl.CLAMP_TO_EDGE);
        if (!texture) return;
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        this.photos.set(photo, { texture, width: image.naturalWidth, height: image.naturalHeight });
      })
      .catch((error: unknown) => {
        this.loading.delete(photo);
        throw error;
      });
    this.loading.set(photo, loaded);
    return loaded;
  }

  /** The words the scene carries, as a canvas the size of this one. */
  setInk(source: HTMLCanvasElement) {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D, this.ink);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  }

  resize(width: number, height: number, density = window.devicePixelRatio || 1) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    const budget = Math.sqrt(MAX_PIXELS / (this.width * this.height));
    const scale = Math.min(density, 2, budget) * this.quality;
    const pixelWidth = Math.round(this.width * scale);
    const pixelHeight = Math.round(this.height * scale);
    if (this.canvas.width !== pixelWidth || this.canvas.height !== pixelHeight) {
      this.canvas.width = pixelWidth;
      this.canvas.height = pixelHeight;
    }
  }

  /** Draws the scene, or nothing until both of its photographs have arrived. */
  draw(scene: Scene): boolean {
    const { gl, at } = this;
    const a = this.photos.get(scene.a.photo);
    const b = this.photos.get(scene.b.photo);
    if (!a || !b || gl.isContextLost()) return false;

    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);
    [a.texture, b.texture, this.curves, this.grain, this.ink].forEach((texture, unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
    });
    gl.uniform1i(at.u_photoA, 0);
    gl.uniform1i(at.u_photoB, 1);
    gl.uniform1i(at.u_curves, 2);
    gl.uniform1i(at.u_grain, 3);
    gl.uniform1i(at.u_ink, 4);

    gl.uniform2f(at.u_size, this.width, this.height);
    gl.uniform1f(at.u_dpr, this.canvas.height / this.height);
    gl.uniform2f(at.u_photoSize, a.width, a.height);
    for (const [develop, state, look, film] of [
      [scene.a, at.u_stateA, at.u_lookA, at.u_filmA],
      [scene.b, at.u_stateB, at.u_lookB, at.u_filmB],
    ] as const) {
      const values = lookOf(develop.stock);
      gl.uniform2i(state, STOCKS.findIndex(({ id }) => id === develop.stock.id), develop.stage);
      gl.uniform4f(look, values.contrast, values.saturation, values.warmth, values.brightness);
      gl.uniform3f(film, values.halation, values.halationGreen, values.grain);
    }

    const { lens, flex, camera, light, ink, scrim, panes } = scene;
    gl.uniform4f(at.u_camera, camera.x, camera.y, camera.zoom, camera.blur);
    gl.uniform1f(at.u_ev, scene.exposure);
    gl.uniform1f(at.u_lamp, scene.lamp);
    gl.uniform1f(at.u_mix, scene.mix);
    gl.uniform4f(at.u_lens, lens.x, lens.y, lens.radius, lens.strength);
    gl.uniform4f(at.u_flex, flex.x, flex.y, flex.stretch, Math.max(1, lens.bevel));
    gl.uniform2f(at.u_light, light.x, light.y);
    gl.uniform2f(at.u_inkAlpha, ink.outside, ink.inside);
    gl.uniform3f(at.u_scrim, scrim.top, scrim.foot, scrim.words);

    const shown = panes.slice(0, MAX_PANES);
    gl.uniform1i(at.u_paneCount, shown.length);
    if (shown.length > 0) {
      gl.uniform4fv(at.u_pane, shown.flatMap((p) => [p.x, p.y, p.halfWidth, p.halfHeight]));
      gl.uniform4fv(at.u_paneShape, shown.flatMap((p) => [p.radius, p.bevel, p.depth, p.strength]));
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  }

  dispose() {
    const { gl } = this;
    this.photos.forEach(({ texture }) => gl.deleteTexture(texture));
    this.photos.clear();
    [this.curves, this.grain, this.ink].forEach((texture) => gl.deleteTexture(texture));
    gl.deleteVertexArray(this.vao);
    gl.deleteProgram(this.program);
  }
}

/** The pane of glass to draw under a control: its box within the stage, as a capsule. */
export function paneUnder(control: HTMLElement, stage: HTMLElement, strength: number): Pane {
  const box = control.getBoundingClientRect();
  const origin = stage.getBoundingClientRect();
  return {
    x: box.left - origin.left + box.width / 2,
    y: box.top - origin.top + box.height / 2,
    halfWidth: box.width / 2,
    halfHeight: box.height / 2,
    radius: box.height / 2,
    bevel: box.height * 0.42,
    depth: box.height * 0.5,
    strength,
  };
}

/** A scene with nothing over it: one photograph, developed to one stage, filling the canvas. */
export function plainScene(develop: Develop): Scene {
  return {
    a: develop,
    b: develop,
    mix: 1,
    lens: { x: -9999, y: -9999, radius: 0, strength: 0, bevel: 1 },
    flex: { x: 1, y: 0, stretch: 1 },
    camera: { x: 0.5, y: 0.5, zoom: 1, blur: 0 },
    exposure: 0,
    lamp: 1,
    light: { x: -0.55, y: -0.835 },
    ink: { outside: 0, inside: 0 },
    scrim: { top: 0, foot: 0, words: 0 },
    panes: [],
  };
}
