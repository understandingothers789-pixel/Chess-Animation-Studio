import { depthSets, fullDepthSets } from "./model";
import {
  illustratedMesh,
  stauntonMesh,
  type PieceType,
  type Surface,
} from "./pieceMeshes";

export type DepthSet = (typeof depthSets)[number];
export const spriteSize = 128;
const frameLimit = 144;
const geometry = new Map<string, Surface[]>();
const frames = new Map<string, ImageData>();
let depthBuffer: Float32Array | undefined;
let projected = new Float32Array(0);
let light = new Float32Array(0);

export function isDepthSet(set: string): set is DepthSet {
  return depthSets.some((depth) => depth === set);
}

export function isFullDepthSet(set: string) {
  return fullDepthSets.some((depth) => depth === set);
}

export function depthPose(rotation: number, progress: number, sway = 0) {
  // Finish at the neutral pose even when the user dials in a partial turn.
  const settle = Math.max(0, (progress - 0.76) / 0.24);
  const residual = rotation - 360 * Math.round(rotation / 360);
  return (
    rotation * progress - residual * settle * settle * (3 - 2 * settle) + sway
  );
}

export function depthFrame(
  set: DepthSet,
  key: string,
  degrees: number,
  edge: number,
) {
  const pose = (((Math.round(degrees / 3) * 3) % 360) + 360) % 360;
  const full = isFullDepthSet(set);
  const frameKey = [set, key, pose, full ? 0 : edge].join("/");
  const cached = frames.get(frameKey);
  if (cached) {
    frames.delete(frameKey);
    frames.set(frameKey, cached);
    return cached;
  }
  const type = key[1].toLowerCase() as PieceType;
  const geometryKey = (full ? "staunton" : set) + type;
  let model = geometry.get(geometryKey);
  if (!model) {
    model = full
      ? stauntonMesh(type)
      : illustratedMesh(type, set === "Tactics Rim");
    geometry.set(geometryKey, model);
  }
  const yaw = ((pose + (full ? (type === "n" ? -24 : 16) : 0)) * Math.PI) / 180;
  const tilt = full ? 0.3 : 0.13;
  const pixels = new ImageData(spriteSize, spriteSize);
  // Rasterization is synchronous. Only the finished pixels enter the frame cache.
  const depth = (depthBuffer ??= new Float32Array(
    spriteSize * spriteSize,
  )).fill(-Infinity);
  const bold = set === "Tactics Rim";
  const glazed = set === "Ice & Ember";
  const color = glazed
    ? key[0] === "w"
      ? [155, 223, 252]
      : [132, 57, 37]
    : key[0] === "w"
      ? bold
        ? [248, 226, 180]
        : [245, 243, 232]
      : bold
        ? [46, 74, 100]
        : [55, 67, 85];
  for (const mesh of model)
    rasterize(
      mesh,
      pixels.data,
      depth,
      yaw,
      tilt,
      full ? 1 : edge / 75,
      color,
      bold,
      glazed,
    );
  if (bold || glazed) {
    // A one-pixel keyline keeps the rim legible on both board colors.
    const rgba = pixels.data;
    for (let i = spriteSize + 1; i < depth.length - spriteSize - 1; i++) {
      if (
        depth[i] === -Infinity ||
        (depth[i - 1] !== -Infinity &&
          depth[i + 1] !== -Infinity &&
          depth[i - spriteSize] !== -Infinity &&
          depth[i + spriteSize] !== -Infinity)
      )
        continue;
      rgba[i * 4] *= 0.55;
      rgba[i * 4 + 1] *= 0.62;
      rgba[i * 4 + 2] *= 0.7;
    }
  }
  frames.set(frameKey, pixels);
  if (frames.size > frameLimit) frames.delete(frames.keys().next().value!);
  return pixels;
}

function rasterize(
  mesh: Surface,
  rgba: Uint8ClampedArray,
  depth: Float32Array,
  yaw: number,
  tilt: number,
  thickness: number,
  [red, green, blue]: number[],
  bold: boolean,
  glazed: boolean,
) {
  const { positions, normals, indices, bands } = mesh;
  const cy = Math.cos(yaw),
    sy = Math.sin(yaw);
  const ct = Math.cos(tilt),
    st = Math.sin(tilt);
  const half = spriteSize / 2;
  const scale = spriteSize * 0.385;
  if (projected.length < positions.length) {
    projected = new Float32Array(positions.length);
    light = new Float32Array(positions.length / 3);
  }
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i],
      y = positions[i + 1],
      z = positions[i + 2] * thickness;
    const worldZ = z * cy - x * sy;
    projected[i] = half + scale * (x * cy + z * sy);
    projected[i + 1] = half - scale * (y * ct - worldZ * st - 0.995);
    projected[i + 2] = y * st + worldZ * ct;
    const nx = normals[i],
      ny = normals[i + 1],
      nz = normals[i + 2] / thickness;
    const worldNX = nx * cy + nz * sy;
    const worldNZ = nz * cy - nx * sy;
    const invLength = 1 / (Math.hypot(nx, ny, nz) || 1);
    const lambert = Math.max(
      0,
      (-0.43 * worldNX + 0.69 * ny + 0.57 * worldNZ) * invLength,
    );
    const rim = Math.max(
      0,
      (0.77 * worldNX + 0.53 * ny - 0.15 * worldNZ) * invLength,
    );
    const gloss = glazed
      ? 0.35 *
        Math.pow(
          Math.max(
            0,
            (-0.27 * worldNX + 0.38 * ny + 0.88 * worldNZ) * invLength,
          ),
          10,
        )
      : 0;
    light[i / 3] = 0.47 + 0.59 * lambert + (bold ? 0.22 : 0.12) * rim + gloss;
  }
  const vertices = indices?.length ?? positions.length / 3;
  for (let face = 0; face < vertices; face += 3) {
    const a = indices?.[face] ?? face,
      b = indices?.[face + 1] ?? face + 1,
      c = indices?.[face + 2] ?? face + 2;
    const ax = projected[a * 3],
      ay = projected[a * 3 + 1];
    const bx = projected[b * 3],
      by = projected[b * 3 + 1];
    const cx = projected[c * 3],
      cy = projected[c * 3 + 1];
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    // Screen Y points down. Back-facing triangles have positive area.
    if (area >= -0.001) continue;
    const left = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
    const top = Math.max(0, Math.floor(Math.min(ay, by, cy)));
    const right = Math.min(spriteSize - 1, Math.ceil(Math.max(ax, bx, cx)));
    const bottom = Math.min(spriteSize - 1, Math.ceil(Math.max(ay, by, cy)));
    const az = projected[a * 3 + 2],
      bz = projected[b * 3 + 2],
      cz = projected[c * 3 + 2];
    const tone = bands?.[face / 3] ? (bold ? 0.79 : 0.84) : 1;
    const stepU = (cy - ay) / area;
    const stepV = (by - ay) / area;
    for (let y = top; y <= bottom; y++) {
      const py = y + 0.5 - ay;
      let u = ((left + 0.5 - ax) * (cy - ay) - py * (cx - ax)) / area;
      let v = ((bx - ax) * py - (by - ay) * (left + 0.5 - ax)) / area;
      for (
        let x = left, i = y * spriteSize + left;
        x <= right;
        x++, i++, u += stepU, v -= stepV
      ) {
        const w = 1 - u - v;
        if (u < -0.0001 || v < -0.0001 || w < -0.0001) continue;
        const z = w * az + u * bz + v * cz;
        if (z <= depth[i]) continue;
        depth[i] = z;
        const shade = (w * light[a] + u * light[b] + v * light[c]) * tone;
        const bounce = 8 + 13 * shade;
        rgba[i * 4] = red * shade + bounce;
        rgba[i * 4 + 1] = green * shade + bounce;
        rgba[i * 4 + 2] = blue * shade + bounce;
        rgba[i * 4 + 3] = 255;
      }
    }
  }
}
