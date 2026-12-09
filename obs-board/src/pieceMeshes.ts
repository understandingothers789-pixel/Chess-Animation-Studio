import { BoxGeometry } from "three/src/geometries/BoxGeometry.js";
import { ExtrudeGeometry } from "three/src/geometries/ExtrudeGeometry.js";
import { LatheGeometry } from "three/src/geometries/LatheGeometry.js";
import { SphereGeometry } from "three/src/geometries/SphereGeometry.js";
import { Shape } from "three/src/extras/core/Shape.js";
import { Vector2 } from "three/src/math/Vector2.js";
import type { BufferGeometry } from "three/src/core/BufferGeometry.js";

export type PieceType = "p" | "n" | "b" | "r" | "q" | "k";
export type Surface = {
  positions: Float32Array;
  normals: Float32Array;
  indices: ArrayLike<number> | null;
  bands?: Uint8Array;
};

// Front silhouettes for the illustrated sets. Coordinates share the same base and camera.
const silhouettes: Record<PieceType, Array<[number, number]>> = {
  p: [
    [-0.65, 0.09],
    [-0.62, 0.26],
    [-0.43, 0.38],
    [-0.32, 0.53],
    [-0.22, 0.97],
    [-0.34, 1.01],
    [-0.36, 1.11],
    [-0.22, 1.17],
    [-0.31, 1.31],
    [-0.28, 1.49],
    [-0.16, 1.62],
    [0, 1.66],
    [0.16, 1.62],
    [0.28, 1.49],
    [0.31, 1.31],
    [0.22, 1.17],
    [0.36, 1.11],
    [0.34, 1.01],
    [0.22, 0.97],
    [0.32, 0.53],
    [0.43, 0.38],
    [0.62, 0.26],
    [0.65, 0.09],
  ],
  n: [
    [-0.66, 0.09],
    [-0.62, 0.29],
    [-0.4, 0.39],
    [-0.35, 0.68],
    [-0.13, 0.93],
    [-0.19, 1.04],
    [-0.47, 0.92],
    [-0.73, 1.04],
    [-0.69, 1.23],
    [-0.47, 1.48],
    [-0.22, 1.63],
    [-0.16, 1.97],
    [0.04, 1.84],
    [0.3, 1.81],
    [0.53, 1.66],
    [0.68, 1.4],
    [0.72, 1.06],
    [0.65, 0.74],
    [0.46, 0.37],
    [0.63, 0.3],
    [0.67, 0.09],
  ],
  b: [
    [-0.65, 0.09],
    [-0.61, 0.27],
    [-0.37, 0.43],
    [-0.27, 0.73],
    [-0.45, 0.82],
    [-0.48, 1.05],
    [-0.39, 1.28],
    [-0.19, 1.56],
    [-0.13, 1.74],
    [-0.16, 1.85],
    [-0.06, 1.97],
    [0.06, 1.97],
    [0.16, 1.85],
    [0.13, 1.74],
    [0.27, 1.56],
    [0.03, 1.24],
    [0.12, 1.18],
    [0.38, 1.43],
    [0.48, 1.04],
    [0.44, 0.83],
    [0.27, 0.73],
    [0.37, 0.43],
    [0.61, 0.27],
    [0.65, 0.09],
  ],
  r: [
    [-0.67, 0.09],
    [-0.64, 0.29],
    [-0.46, 0.42],
    [-0.37, 1.22],
    [-0.58, 1.39],
    [-0.58, 1.86],
    [-0.36, 1.86],
    [-0.36, 1.64],
    [-0.12, 1.64],
    [-0.12, 1.86],
    [0.12, 1.86],
    [0.12, 1.64],
    [0.36, 1.64],
    [0.36, 1.86],
    [0.58, 1.86],
    [0.58, 1.39],
    [0.37, 1.22],
    [0.46, 0.42],
    [0.64, 0.29],
    [0.67, 0.09],
  ],
  q: [
    [-0.68, 0.09],
    [-0.64, 0.29],
    [-0.42, 0.44],
    [-0.3, 0.8],
    [-0.46, 1.06],
    [-0.65, 1.81],
    [-0.56, 1.95],
    [-0.43, 1.9],
    [-0.25, 1.51],
    [-0.14, 2.03],
    [0, 2.11],
    [0.14, 2.03],
    [0.25, 1.51],
    [0.43, 1.9],
    [0.56, 1.95],
    [0.65, 1.81],
    [0.46, 1.06],
    [0.3, 0.8],
    [0.42, 0.44],
    [0.64, 0.29],
    [0.68, 0.09],
  ],
  k: [
    [-0.68, 0.09],
    [-0.64, 0.28],
    [-0.42, 0.44],
    [-0.28, 0.79],
    [-0.46, 1.03],
    [-0.54, 1.34],
    [-0.43, 1.55],
    [-0.24, 1.62],
    [-0.11, 1.57],
    [-0.11, 1.78],
    [-0.34, 1.78],
    [-0.34, 1.95],
    [-0.11, 1.95],
    [-0.11, 2.18],
    [0.11, 2.18],
    [0.11, 1.95],
    [0.34, 1.95],
    [0.34, 1.78],
    [0.11, 1.78],
    [0.11, 1.57],
    [0.24, 1.62],
    [0.43, 1.55],
    [0.54, 1.34],
    [0.46, 1.03],
    [0.28, 0.79],
    [0.42, 0.44],
    [0.64, 0.28],
    [0.68, 0.09],
  ],
};

function surface(geometry: BufferGeometry, accent = false): Surface {
  const positions = geometry.getAttribute("position").array as Float32Array;
  const indices = geometry.index?.array ?? null;
  const bands = new Uint8Array((indices?.length ?? positions.length / 3) / 3);
  if (accent) bands.fill(1);
  for (const { start, count, materialIndex } of geometry.groups) {
    if (materialIndex === 1) bands.fill(1, start / 3, (start + count) / 3);
  }
  return {
    positions,
    normals: geometry.getAttribute("normal").array as Float32Array,
    indices,
    bands,
  };
}

function extrusion(
  profile: Array<[number, number]>,
  depth: number,
  bevel: number,
) {
  const shape = new Shape(profile.map(([x, y]) => new Vector2(x, y)));
  return new ExtrudeGeometry(shape, {
    depth,
    steps: 1,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  }).translate(0, 0, -depth / 2);
}

export function illustratedMesh(piece: PieceType, bold: boolean): Surface[] {
  const profile = silhouettes[piece];
  const body = extrusion(profile, 1, bold ? 0.04 : 0.025);
  // The rasterizer scales only the depth of these meshes for the edge control.
  const ornament = (x: number, y: number, width: number, height: number) =>
    surface(new BoxGeometry(width, height, 0.025).translate(x, y, 0.509), true);
  return [
    surface(body),
    ornament(0, 0.28, piece === "n" ? 0.86 : 0.94, 0.045),
    ...(piece === "n" ? [ornament(-0.24, 1.49, 0.12, 0.09)] : []),
  ];
}

const plinth: Array<[number, number]> = [
  [0, 0.06],
  [0.52, 0.06],
  [0.61, 0.085],
  [0.67, 0.15],
  [0.66, 0.23],
  [0.59, 0.29],
  [0.61, 0.34],
  [0.55, 0.41],
  [0.45, 0.45],
];
const stem: Array<[number, number]> = [
  [0.42, 0.49],
  [0.33, 0.57],
  [0.25, 0.69],
  [0.22, 0.87],
  [0.23, 1.01],
  [0.29, 1.1],
  [0.39, 1.15],
  [0.39, 1.21],
  [0.29, 1.26],
];

function lathe(profile: Array<[number, number]>, y = 0, z = 0) {
  return new LatheGeometry(
    profile.map(([radius, height]) => new Vector2(radius, height)),
    24,
  ).translate(0, y, z);
}
function ball(radius: number, x: number, y: number, z: number, height = 1) {
  return new SphereGeometry(radius, 16, 9)
    .scale(1, height, 1)
    .translate(x, y, z);
}

export function stauntonMesh(piece: PieceType): Surface[] {
  const turned = (upper: Array<[number, number]>) =>
    surface(lathe([...plinth, ...stem, ...upper]));
  switch (piece) {
    case "p":
      return [
        surface(
          lathe([
            ...plinth,
            [0.36, 0.52],
            [0.26, 0.63],
            [0.18, 0.84],
            [0.25, 0.93],
            [0.31, 0.98],
            [0.3, 1.05],
            [0.17, 1.08],
            [0, 1.08],
          ]),
        ),
        surface(ball(0.31, 0, 1.33, 0)),
      ];
    case "n": {
      const profile: Array<[number, number]> = [
        [-0.48, 0.4],
        [-0.43, 0.58],
        [-0.25, 0.77],
        [-0.03, 0.97],
        [-0.15, 1.03],
        [-0.43, 0.95],
        [-0.66, 1.1],
        [-0.59, 1.28],
        [-0.43, 1.48],
        [-0.24, 1.56],
        [-0.13, 1.94],
        [0.01, 1.8],
        [0.16, 1.79],
        [0.28, 1.94],
        [0.34, 1.72],
        [0.52, 1.56],
        [0.63, 1.27],
        [0.62, 0.97],
        [0.46, 0.63],
        [0.39, 0.4],
      ];
      return [
        surface(lathe([...plinth, [0, 0.45]])),
        surface(extrusion(profile, 0.39, 0.085)),
        surface(ball(0.056, -0.225, 1.48, 0.255, 0.75), true),
        surface(ball(0.056, -0.225, 1.48, -0.255, 0.75), true),
      ];
    }
    case "b":
      return [
        turned([
          [0.23, 1.3],
          [0.35, 1.39],
          [0.4, 1.52],
          [0.37, 1.66],
          [0.26, 1.79],
          [0.1, 1.91],
          [0, 1.93],
        ]),
        surface(ball(0.103, 0, 1.96, 0)),
        surface(
          new BoxGeometry(0.047, 0.3, 0.04)
            .rotateZ(-0.53)
            .translate(0.12, 1.68, 0.32),
          true,
        ),
      ];
    case "r": {
      const tower = surface(
        lathe([
          ...plinth,
          [0.4, 0.52],
          [0.37, 1.28],
          [0.49, 1.36],
          [0.51, 1.45],
          [0.5, 1.58],
          [0.33, 1.58],
          [0.33, 1.42],
          [0, 1.42],
        ]),
      );
      const battlements = Array.from({ length: 6 }, (_, index) => {
        const angle = (index * Math.PI) / 3;
        return surface(
          new BoxGeometry(0.25, 0.23, 0.18)
            .translate(0, 1.67, 0.415)
            .rotateY(angle),
        );
      });
      return [tower, ...battlements];
    }
    case "q": {
      const crown = turned([
        [0.3, 1.34],
        [0.38, 1.47],
        [0.44, 1.53],
        [0.5, 1.79],
        [0.41, 1.8],
        [0.32, 1.62],
        [0, 1.55],
      ]);
      const points = Array.from({ length: 7 }, (_, index) => {
        const angle = (index * 2 * Math.PI) / 7;
        return surface(
          ball(
            0.094,
            0.46 * Math.cos(angle),
            1.86,
            0.46 * Math.sin(angle),
            1.5,
          ),
          true,
        );
      });
      return [crown, ...points, surface(ball(0.125, 0, 1.98, 0), true)];
    }
    case "k":
      return [
        turned([
          [0.25, 1.36],
          [0.43, 1.48],
          [0.48, 1.58],
          [0.46, 1.69],
          [0.3, 1.8],
          [0.18, 1.82],
          [0, 1.82],
        ]),
        surface(new BoxGeometry(0.17, 0.42, 0.16).translate(0, 1.97, 0)),
        surface(new BoxGeometry(0.49, 0.15, 0.16).translate(0, 1.98, 0)),
      ];
  }
}
