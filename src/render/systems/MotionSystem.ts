import * as T from "three";
import type { RenderFrame } from "../engine/frame";
import { Resources } from "../engine/resources";
import { notationColor } from "../../core/badgeNotation";
import {
  badge,
  clamp,
  ease,
  type Frame,
  type MoveAccent,
} from "../../core/timeline";
import { xy } from "../../core/chess";
import { maxThreatTargets } from "../../core/threats";

const streaks = Array.from({ length: 12 }, (_, i) => {
  const angle = (i + 0.38) * (Math.PI / 6);
  return {
    x: Math.cos(angle),
    y: Math.sin(angle),
    gap: (i % 3) * 0.055,
    length: 0.18 + (i % 4) * 0.055,
  };
});

function stroke(
  a: T.BufferAttribute,
  vertex: number,
  x: number,
  y: number,
  dx: number,
  dy: number,
  length: number,
  halfWidth: number,
  tip = halfWidth,
) {
  const bx = x + dx * length,
    by = y + dy * length;
  a.setXYZ(vertex++, x - dy * halfWidth, y + dx * halfWidth, 0);
  a.setXYZ(vertex++, x + dy * halfWidth, y - dx * halfWidth, 0);
  a.setXYZ(vertex++, bx - dy * tip, by + dx * tip, 0);
  a.setXYZ(vertex++, bx - dy * tip, by + dx * tip, 0);
  a.setXYZ(vertex++, x + dy * halfWidth, y - dx * halfWidth, 0);
  a.setXYZ(vertex++, bx + dy * tip, by - dx * tip, 0);
  return vertex;
}

export class MotionSystem {
  private resources = new Resources();
  private paths: T.Mesh[] = [];
  private trail: T.Mesh;
  private accent: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>;
  private accentShape?: MoveAccent["kind"];
  private accentPositions = new T.BufferAttribute(
    new Float32Array(Math.max(12, maxThreatTargets * 5) * 6 * 3),
    3,
  ).setUsage(T.DynamicDrawUsage);
  constructor(private root: T.Group) {
    for (let i = 0; i < 64; i++) {
      const m = new T.Mesh(
        new T.PlaneGeometry(0.99, 0.99),
        new T.MeshBasicMaterial({ transparent: true, depthWrite: false }),
      );
      m.position.z = 0.012;
      m.visible = false;
      m.userData.bloom = "highlights";
      this.paths.push(m);
      this.root.add(m);
    }
    this.trail = new T.Mesh(
      new T.BufferGeometry(),
      new T.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
      }),
    );
    this.trail.userData.bloom = "highlights";
    this.trail.frustumCulled = false;
    this.root.add(this.trail);
    this.accent = new T.Mesh(
      new T.BufferGeometry().setAttribute("position", this.accentPositions),
      new T.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        stencilWrite: true,
        stencilRef: 1,
        stencilFunc: T.EqualStencilFunc,
      }),
    );
    this.accent.frustumCulled = false;
    this.accent.visible = false;
    this.root.add(this.accent);
    for (const m of [...this.paths, this.trail, this.accent]) {
      this.resources.own(m.geometry);
      this.resources.own(m.material as T.Material);
    }
  }
  update(c: RenderFrame) {
    const { p, e, time, game } = c;
    if (e.threatReveal) this.updateThreat(e.threatReveal);
    else this.updateAccent(e.moveAccent);
    for (const m of this.paths) m.visible = false;
    if (e.effect) {
      const hl = e.effect.highlight;
      const step = game?.steps[e.index];
      const mover = step?.before.find((v) => v.id === step.pieceId);
      const rating = step ? badge(step.move) : null;
      const ratingColor =
        p.reviewColors.enabled && hl.byNotation
          ? notationColor(p.reviewColors, rating)
          : undefined;
      const sideColor = hl.byMover
        ? mover?.color === "w"
          ? hl.whiteColor
          : hl.blackColor
        : null;
      const fade = hl.persist
        ? 1
        : clamp(1 - (time - c.timeline.segments[e.index].finish) / hl.fade);
      const reveal = clamp((e.u - hl.reveal) / 0.12);
      const effectColor =
        e.jam && e.jam.envelope > 0.001
          ? e.jam.color
          : e.effect.light.enabled &&
              e.effect.light.highlights &&
              e.light.strength > 0
            ? e.effect.light.color
            : undefined;
      for (const s of e.path) {
        const isFrom = s === e.source,
          isTo = s === e.destination;
        if (
          !(
            (isFrom && hl.showSource) ||
            (isTo && hl.showDestination) ||
            (!isFrom && !isTo && hl.showPath)
          )
        )
          continue;
        const i = (Number(s[1]) - 1) * 8 + s.charCodeAt(0) - 97,
          m = this.paths[i];
        m.visible = true;
        m.scale.set(1, 1, 1);
        m.position.x = s.charCodeAt(0) - 97 - 3.5;
        m.position.y = Number(s[1]) - 1 - 3.5;
        const mat = m.material as T.MeshBasicMaterial;
        const fallback =
          sideColor ?? (isFrom ? hl.source : isTo ? hl.destination : hl.path);
        mat.color.set(
          isFrom || isTo
            ? hl.byNotation
              ? (ratingColor ?? effectColor ?? fallback)
              : fallback
            : (effectColor ?? ratingColor ?? fallback),
        );
        mat.opacity = hl.opacity * fade * reveal;
        mat.color.multiplyScalar(1 + hl.glow * 0.3);
      }
      // Knights jump rather than pass through squares. Show two soft, inset
      // accents along the long side of the L without implying captures there.
      if (hl.showPath && mover?.type === "n" && e.source && e.destination) {
        const fx = e.source.charCodeAt(0) - 97,
          fy = Number(e.source[1]) - 1;
        const tx = e.destination.charCodeAt(0) - 97,
          ty = Number(e.destination[1]) - 1;
        const dx = tx - fx,
          dy = ty - fy;
        const accents =
          Math.abs(dx) === 2
            ? [
                [fx + Math.sign(dx), fy],
                [fx + Math.sign(dx), ty],
              ]
            : [
                [fx, fy + Math.sign(dy)],
                [tx, fy + Math.sign(dy)],
              ];
        for (const [x, y] of accents) {
          const m = this.paths[y * 8 + x];
          m.visible = true;
          m.position.set(x - 3.5, y - 3.5, m.position.z);
          m.scale.set(0.58, 0.58, 1);
          const mat = m.material as T.MeshBasicMaterial;
          mat.color
            .set(ratingColor ?? sideColor ?? hl.path)
            .multiplyScalar(1 + hl.glow * 0.3);
          mat.opacity = hl.opacity * fade * reveal * 0.35;
        }
      }
    }
    const count = e.trail.length;
    let trailOpacity = e.effect?.highlight.opacity ?? 0;
    if (e.effect?.motionStyle === "polished") {
      const landing = e.effect.landing;
      const start = Math.min(0.07, landing * 0.15);
      trailOpacity *=
        ease(e.u / start) * (1 - ease((e.u - landing) / (1 - landing)));
    }
    this.trail.visible = count > 1 && trailOpacity > 0;
    if (!this.trail.visible) return;
    // Timeline trails currently have 22 samples. Grow only when an extension needs more.
    let positions = this.trail.geometry.getAttribute("position") as
      | T.BufferAttribute
      | undefined;
    if (!positions || positions.count < count * 2) {
      const capacity = Math.max(
        32,
        2 ** Math.ceil(Math.log2(Math.max(1, count))),
      );
      if (positions) this.trail.geometry.dispose();
      positions = new T.BufferAttribute(new Float32Array(capacity * 6), 3);
      positions.setUsage(T.DynamicDrawUsage);
      this.trail.geometry.setAttribute("position", positions);
      const indices: number[] = [];
      for (let i = 1; i < capacity; i++) {
        const j = i * 2;
        indices.push(j - 2, j - 1, j, j - 1, j + 1, j);
      }
      this.trail.geometry.setIndex(indices);
    }
    e.trail.forEach(([x, y], i) => {
      const prev = e.trail[Math.max(0, i - 1)],
        next = e.trail[Math.min(e.trail.length - 1, i + 1)],
        dx = next[0] - prev[0],
        dy = next[1] - prev[1],
        len = Math.hypot(dx, dy) || 1,
        width =
          (e.effect?.highlight.width ?? 0.13) *
          (0.2 + (0.8 * i) / Math.max(1, e.trail.length - 1));
      positions.setXYZ(
        i * 2,
        x - (dy / len) * width,
        y + (dx / len) * width,
        0.025,
      );
      positions.setXYZ(
        i * 2 + 1,
        x + (dy / len) * width,
        y - (dx / len) * width,
        0.025,
      );
    });
    positions.needsUpdate = true;
    this.trail.geometry.setDrawRange(0, Math.max(0, count - 1) * 6);
    const tm = this.trail.material as T.MeshBasicMaterial;
    tm.color.set(e.effect?.highlight.path ?? "#b1a6ef");
    tm.opacity = trailOpacity;
  }

  private updateThreat({
    threats,
    phase,
    opacity,
    color,
  }: NonNullable<Frame["threatReveal"]>) {
    this.accent.visible = opacity > 0.001;
    if (!this.accent.visible) return;
    this.accentShape = undefined;
    this.accent.position.set(0, 0, 0.041);
    this.accent.scale.set(1, 1, 1);
    this.accent.material.color.set(color);
    this.accent.material.opacity = opacity;
    const vertices = this.accentPositions;
    let vertex = 0;
    threats.forEach((threat, index) => {
      const progress = ease((phase - index * 0.085) / 0.28);
      if (progress <= 0) return;
      const [x, y] = xy(threat.to);
      if (threat.kind === "discovered") {
        const [fromX, fromY] = xy(threat.from);
        const distance = Math.hypot(x - fromX, y - fromY);
        const dx = (x - fromX) / distance,
          dy = (y - fromY) / distance;
        vertex = stroke(
          vertices,
          vertex,
          fromX + dx * 0.28,
          fromY + dy * 0.28,
          dx,
          dy,
          (distance - 0.65) * progress,
          0.05,
          0.02,
        );
      }
      const arrival =
        threat.kind === "discovered"
          ? ease((progress - 0.65) / 0.35)
          : progress;
      if (arrival <= 0) return;
      const half = 0.43;
      const span = 2 * half * arrival;
      vertex = stroke(vertices, vertex, x - half, y - half, 1, 0, span, 0.033);
      vertex = stroke(vertices, vertex, x + half, y - half, 0, 1, span, 0.033);
      vertex = stroke(vertices, vertex, x + half, y + half, -1, 0, span, 0.033);
      vertex = stroke(vertices, vertex, x - half, y + half, 0, -1, span, 0.033);
    });
    vertices.needsUpdate = true;
    this.accent.geometry.setDrawRange(0, vertex);
  }

  private updateAccent(accent: MoveAccent | null) {
    this.accent.visible = !!accent && accent.opacity > 0.001;
    if (!accent || !this.accent.visible) return;
    const { x, y, phase, spread, opacity, color } = accent;
    this.accent.material.color.set(color);
    this.accent.material.opacity = opacity;
    const vertices = this.accentPositions;
    let vertex = 0;
    if (accent.kind === "target-lock") {
      // Clamp the outer brackets to the board even on a corner square.
      const half = 0.49 * spread * (1 + 0.12 * (1 - ease(phase / 0.25)));
      const left = Math.max(-3.92, x - half),
        right = Math.min(3.92, x + half);
      const bottom = Math.max(-3.92, y - half),
        top = Math.min(3.92, y + half);
      this.accent.position.set((left + right) / 2, (bottom + top) / 2, 0.036);
      this.accent.scale.set(right - left, top - bottom, 1);
      if (this.accentShape === accent.kind) return;
      for (const sx of [-1, 1])
        for (const sy of [-1, 1]) {
          const cx = sx * 0.5,
            cy = sy * 0.5;
          vertex = stroke(vertices, vertex, cx, cy, -sx, 0, 0.24, 0.034);
          vertex = stroke(vertices, vertex, cx, cy, 0, -sy, 0.24, 0.034);
        }
    } else {
      this.accent.position.set(x, y, 0.036);
      this.accent.scale.set(1, 1, 1);
      const travel = ease(phase, "ease-out");
      const halfWidth = 0.038 - 0.021 * travel;
      for (const ray of streaks) {
        const start = spread * (0.44 + 0.54 * travel + ray.gap);
        vertex = stroke(
          vertices,
          vertex,
          ray.x * start,
          ray.y * start,
          ray.x,
          ray.y,
          spread * ray.length * (1 - 0.3 * travel),
          halfWidth,
          halfWidth * 0.24,
        );
      }
    }
    this.accentShape = accent.kind;
    vertices.needsUpdate = true;
    this.accent.geometry.setDrawRange(0, vertex);
  }

  dispose() {
    this.resources.dispose();
  }
}
