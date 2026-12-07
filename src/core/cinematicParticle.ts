/** Analytic drag integral: repeatable at any seek position, with zero integration state. */
export function cinematicParticle(
  index: number,
  age: number,
  spread: number,
  kind: number,
) {
  const seed = (index + 1) * 12.9898 + kind * 78.233;
  const random = (n: number) => {
    const v = Math.sin(seed + n * 37.719) * 43758.5453;
    return v - Math.floor(v);
  };
  const angle = random(0) * Math.PI * 2,
    drag = kind === 2 ? 3 : kind === 1 ? 1.4 : 0.8;
  const travel =
    ((1 - Math.exp(-drag * age)) / drag) * spread * (0.7 + random(1) * 2);
  return {
    x: Math.cos(angle) * travel,
    y: Math.sin(angle) * travel,
    z: Math.max(
      0.025,
      (kind === 2 ? 0.15 : 0.4) * age +
        random(2) * age * 0.9 -
        (kind === 1 ? 0.7 : 0.12) * age * age,
    ),
    rotation: random(3) * Math.PI,
  };
}
