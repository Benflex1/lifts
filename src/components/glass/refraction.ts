/**
 * Rim refraction for glass drawn over a live backdrop (web, Chromium).
 *
 * The centre of a glass body shows what lies behind it unchanged; within the
 * bezel each point reads the backdrop from further inside, along the inward
 * normal, by `bend × (1 − √((2 − x)·x))`, where x is how far into the bezel the
 * point lies (0 at the edge, 1 at its inner end). This is the bezel profile the
 * reference kit documents (bilalgursen/liquid-glass, after Glisse; both MIT).
 *
 * The field is encoded for SVG `feDisplacementMap`: red carries the x pull and
 * green the y pull around 128, and `scale` converts back to pixels.
 */

export interface DisplacementField {
  width: number;
  height: number;
  /** RGBA bytes, row-major. */
  data: Uint8ClampedArray;
  /** `feDisplacementMap` scale that turns the encoded channels into pixels. */
  scale: number;
}

/** Signed distance to a rounded rectangle centred on the origin, and its outward normal. */
function roundedRect(px: number, py: number, hx: number, hy: number, r: number) {
  const qx = Math.abs(px) - (hx - r);
  const qy = Math.abs(py) - (hy - r);
  const sx = px < 0 ? -1 : 1;
  const sy = py < 0 ? -1 : 1;
  if (qx > 0 && qy > 0) {
    const length = Math.hypot(qx, qy);
    return { distance: length - r, nx: (qx / length) * sx, ny: (qy / length) * sy };
  }
  const distance = Math.max(qx, qy) - r;
  return qx > qy ? { distance, nx: sx, ny: 0 } : { distance, nx: 0, ny: sy };
}

export function buildDisplacementField(
  width: number,
  height: number,
  radius: number,
  bezel: number,
  bend: number,
): DisplacementField {
  const w = Math.max(0, Math.floor(width));
  const h = Math.max(0, Math.floor(height));
  const pull = Math.max(0, bend);
  const scale = (2 * Math.max(pull, 1e-3) * 255) / 254;
  const data = new Uint8ClampedArray(w * h * 4);
  if (w === 0 || h === 0) return { width: w, height: h, data, scale };

  const hx = w / 2;
  const hy = h / 2;
  const r = Math.min(Math.max(0, radius), hx, hy);
  // The bezel can be no deeper than the glass is half wide, or the middle would bend too.
  const band = Math.max(1e-3, Math.min(bezel, hx, hy));

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const { distance, nx, ny } = roundedRect(x + 0.5 - hx, y + 0.5 - hy, hx, hy, r);
      let dx = 0;
      let dy = 0;
      if (distance <= 0 && pull > 0) {
        const into = Math.min(1, -distance / band);
        const amount = pull * (1 - Math.sqrt((2 - into) * into));
        // Inward is against the outward normal.
        dx = -nx * amount;
        dy = -ny * amount;
      }
      const index = (y * w + x) * 4;
      data[index] = 128 + Math.round((127 * dx) / Math.max(pull, 1e-3));
      data[index + 1] = 128 + Math.round((127 * dy) / Math.max(pull, 1e-3));
      data[index + 2] = 128;
      data[index + 3] = 255;
    }
  }
  return { width: w, height: h, data, scale };
}
