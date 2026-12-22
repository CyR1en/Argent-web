import type { StockFamily } from "./stocks";

export interface SpecimenPlate {
  id: string;
  /** The photograph as shot: for ordinary image elements, sized by the image optimizer. */
  src: string;
  /** The same frame resampled for the darkroom's textures (scripts/build-plates.mjs). */
  texture: string;
  /** What the photograph shows, for its alternative text. */
  subject: string;
}

const plate = (id: string, subject: string): SpecimenPlate => ({
  id,
  src: `/images/specimen-${id}.jpg`,
  texture: `/images/plate-${id}.webp`,
  subject,
});

export const PLATES = {
  ridge: plate("ridge", "Sandstone foothills above a pine forest and a dry meadow in afternoon sun"),
  alpine: plate("alpine", "Snow-dusted granite ridge above a forested valley in late sun"),
  night: plate("night", "Rain-wet street corner at night with a neon diner sign and lit windows"),
  interior: plate("interior", "Stoneware jug on a wooden table in window light against a plaster wall"),
} as const;

/** The frame each family is shown on: the light it was made for. */
export const FAMILY_PLATE: Record<StockFamily, SpecimenPlate> = {
  Portra: PLATES.alpine,
  "Kodak Daylight": PLATES.ridge,
  Fujifilm: PLATES.interior,
  "Tungsten & Cinema": PLATES.night,
};
