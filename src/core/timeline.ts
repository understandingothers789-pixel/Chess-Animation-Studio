import { boardPulseAt } from "./boardPulse";
import { reviewNotation } from "./badgeNotation";
import { firstMatchingIndex } from "./sorted";
import { beatInMusic } from "./beatMarkers";
import {
  camera,
  boardRippleDefaults,
  moveAccentDefaults,
  threatRevealColor,
  type Project,
  type Effect,
  type Format,
  type Key,
  type Channel,
} from "./project";
import { buildGame, xy, type Game, type Piece } from "./chess";
import { moveThreats, maxThreatTargets, type Threat } from "./threats";
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const stepFrame = (time: number, fps: number, direction: -1 | 1) =>
  (direction === 1
    ? Math.floor(time * fps + 1e-7) + 1
    : Math.ceil(time * fps - 1e-7) - 1) / fps;

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export function ease(t: number, kind = "smooth") {
  t = clamp(t);
  if (kind === "linear") return t;
  if (kind === "ease-out") return 1 - (1 - t) ** 1.5;
  if (kind === "soft") return 1 - (1 - t) ** 3;
  if (kind === "accelerate") return t ** 3;
  if (kind === "bounce")
    return t < 0.75
      ? (t / 0.75) ** 2
      : 1 + Math.sin((t - 0.75) * 4 * Math.PI) * 0.06;
  if (kind === "overshoot") {
    const c = 1.15;
    return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2;
  }
  return t * t * (3 - 2 * t);
}
export function curve(keys: Key[] | undefined, u: number, fallback: number) {
  if (!keys?.length) return fallback;
  const k = [...keys].sort((a, b) => a.at - b.at);
  if (u <= k[0].at) return k[0].value;
  for (let i = 1; i < k.length; i++)
    if (u <= k[i].at)
      return mix(
        k[i - 1].value,
        k[i].value,
        ease(
          (u - k[i - 1].at) / Math.max(0.0001, k[i].at - k[i - 1].at),
          k[i].ease,
        ),
      );
  return k.at(-1)!.value;
}
export function sway(u: number, cycles = 1) {
  if (u <= 0 || u >= 1) return 0;
  if (cycles === 0.5) return Math.sin(Math.PI * ease(u));
  const t = (u * cycles) % 1;
  if (t < 0.25) return ease(t * 4);
  if (t < 0.75) return mix(1, -1, ease((t - 0.25) * 2));
  return mix(-1, 0, ease((t - 0.75) * 4));
}
function rampStart(phase: number, ramp: number) {
  return phase < ramp ? (phase * phase) / (2 * ramp) : phase - ramp / 2;
}

// Short acceleration into an ease-out keeps the first frame continuous.
function easedTravel(e: Effect, phase: number) {
  if (
    e.motionStyle !== "polished" ||
    (e.easing !== "ease-out" && e.easing !== "soft")
  )
    return ease(phase, e.easing);
  const ramp = e.easing === "soft" ? 0.16 : 0.06;
  return ease(rampStart(phase, ramp) / (1 - ramp / 2), e.easing);
}

function easedTurn(phase: number) {
  const ramp = 0.08;
  const firstHalf = rampStart(Math.min(phase, 1 - phase), ramp) / (1 - ramp);
  return phase <= 0.5 ? firstHalf : 1 - firstHalf;
}

export const feintWindup = 0.3;
export const feintPeak = feintWindup * 0.46;

function travelPhase(e: Effect, phase: number) {
  return e.preset === "feint" && e.overshoot > 0
    ? clamp((phase - feintWindup) / (1 - feintWindup))
    : phase;
}

function movementTravel(e: Effect, phase: number, distance: number) {
  if (e.preset === "feint") {
    if (phase < feintWindup && e.overshoot > 0)
      return (
        Math.min(e.overshoot, 0.48 / distance) *
        motionArc(phase / feintWindup, feintPeak / feintWindup)
      );
    return easedTravel(e, travelPhase(e, phase));
  }
  if (e.overshoot === 0) return easedTravel(e, phase);
  return (
    easedTravel(e, phase) +
    e.overshoot * Math.sin(Math.PI * phase) * Math.sin(Math.PI * 2 * phase)
  );
}

function pathBend(e: Effect, progress: number) {
  if (e.path === 0) return 0;
  const t = clamp(progress);
  const arc = e.path * Math.sin(Math.PI * t);
  return e.preset === "sidewind" ? arc * Math.sin(2 * Math.PI * t) : arc;
}

function motionArc(phase: number, peak: number) {
  return phase < peak
    ? ease(phase / peak)
    : 1 - ease((phase - peak) / (1 - peak));
}

function movementSway(e: Effect, u: number, phase: number, travel: number) {
  if (e.sway === 0) return 0;
  if (e.motionStyle !== "polished") return e.sway * sway(u, e.cycles);
  if (e.preset === "feint" || e.preset === "sidewind") {
    if (e.preset === "feint" && e.overshoot > 0 && phase < feintWindup)
      return (
        -0.4 * e.sway * motionArc(phase / feintWindup, feintPeak / feintWindup)
      );
    const progress = e.preset === "feint" ? travelPhase(e, phase) : travel;
    const direction = e.preset === "sidewind" && e.path < 0 ? -1 : 1;
    return (
      direction *
      e.sway *
      sway(progress, e.cycles) *
      (1 - ease((progress - 0.85) / 0.15))
    );
  }
  return e.sway * sway(u, e.cycles) * (1 - ease((u - 0.86) / 0.14));
}

export function pieceSizeProfile(e: Effect) {
  if (e.sizeProfile !== "auto" && e.sizeProfile !== undefined)
    return e.sizeProfile;
  return e.rotation !== 0 && e.preset !== "capture" && e.preset !== "finale"
    ? "smooth"
    : "original";
}

function pieceSize(e: Effect, u: number, originalGrowth: number) {
  const profile = pieceSizeProfile(e);
  if (profile === "constant") return 1;
  const maximum =
    e.preset === "capture" || e.preset === "finale" ? e.capture.grow : e.scale;
  if (profile === "original")
    return 1 + Math.max(0, originalGrowth) * (maximum - 1) * e.intensity;

  const travel = clamp(u / e.landing);
  const returnStart = 1 - (e.sizeReturn ?? 0.5);
  const peak = Math.min(e.peak, returnStart);
  const growth =
    travel <= peak
      ? ease(travel / peak)
      : 1 - ease((travel - returnStart) / (1 - returnStart));
  return 1 + growth * (maximum - 1) * e.intensity;
}

export function moveLead(e: Effect) {
  return Math.max(e.delay, e.preMoveMeme?.duration ?? 0);
}

export function memeWindow(
  e: Effect,
  segment: { start: number; depart: number },
) {
  if (!e.preMoveMeme) return null;
  return {
    start: Math.max(segment.start, segment.depart - e.preMoveMeme.duration),
    end: segment.depart,
    asset: e.preMoveMeme.asset,
  };
}

export function segments(p: Project) {
  let at = p.lead;
  return p.moves.map((m, i) => {
    const start = at,
      depart = start + moveLead(m.effect),
      land = depart + m.effect.duration * m.effect.landing,
      finish = depart + m.effect.duration;
    at = finish + moveHold(m.effect);
    return { i, start, depart, land, finish, end: at };
  });
}
export interface CompiledTimeline {
  readonly segments: readonly Readonly<ReturnType<typeof segments>[number]>[];
  readonly duration: number;
}
const timelineCache = new WeakMap<Project, CompiledTimeline>();
/** Rendering projects are immutable. Mutable authoring tools may use segments(). */
export function compileTimeline(p: Project): CompiledTimeline {
  let result = timelineCache.get(p);
  if (!result) {
    const sequence = segments(p);
    result = Object.freeze({
      segments: Object.freeze(sequence.map((s) => Object.freeze(s))),
      duration: (sequence.at(-1)?.end ?? p.lead) + p.tail,
    });
    timelineCache.set(p, result);
  }
  return result;
}
function segmentIndex(sequence: CompiledTimeline["segments"], time: number) {
  return Math.min(
    firstMatchingIndex(sequence, (s) => time < s.end),
    sequence.length - 1,
  );
}

const beatIndex = new WeakMap<Project, Project["beats"]>();
function indexedBeats(p: Project) {
  let beats = beatIndex.get(p);
  if (!beats) {
    beats = p.beats
      .filter((beat) => beat.enabled && beatInMusic(p, beat))
      .sort((a, b) => a.time - b.time);
    beatIndex.set(p, beats);
  }
  return beats;
}

export function duration(p: Project) {
  return (segments(p).at(-1)?.end ?? p.lead) + p.tail;
}
export function route(from: string, to: string, type: string) {
  if (type === "n") return [from, to];
  const dx = to.charCodeAt(0) - from.charCodeAt(0),
    dy = Number(to[1]) - Number(from[1]);
  if (dx && dy && Math.abs(dx) !== Math.abs(dy)) return [from, to];
  const count = Math.max(Math.abs(dx), Math.abs(dy));
  return Array.from(
    { length: count + 1 },
    (_, i) =>
      String.fromCharCode(from.charCodeAt(0) + Math.sign(dx) * i) +
      (Number(from[1]) + Math.sign(dy) * i),
  );
}
export function badge(m: Project["moves"][number]) {
  const b = m.effect.badge.manual;
  if (b === "none") return null;
  if (b) return b;
  const review = m.analysis.engine;
  const rating = review?.state === "done" ? reviewNotation(review) : null;
  if (rating === "mistake" || rating === "brilliant") return rating;
  if (m.analysis.book?.state === "found") return "book";
  return rating;
}
export interface Visual extends Piece {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  scale: number;
  opacity: number;
  moving: boolean;
  crumble?: number;
}
export interface CaptureDust {
  id: string;
  color: string;
  type: string;
  x: number;
  y: number;
  elapsed: number;
  duration: number;
  crumbleDuration: number;
  amount: number;
  spread: number;
  size: number;
  seed: number;
}
export interface BeatSpotlight {
  x: number;
  y: number;
  envelope: number;
  pulse: number;
  zoomLevel: number;
  phase: number;
  since: number;
  interval: number;
  beat: number;
  color: string;
  clock: "markers" | "bpm";
  settings: Effect["jam"];
}
export type MoveAccent = {
  kind: keyof typeof moveAccentDefaults;
  x: number;
  y: number;
  phase: number;
  opacity: number;
  color: string;
  spread: number;
};

export function targetShade(accent: MoveAccent | null, x: number, y: number) {
  if (accent?.kind !== "target-lock") return 1;
  const distance = Math.max(Math.abs(x - accent.x), Math.abs(y - accent.y));
  return (
    1 - 0.7 * accent.opacity * ease((distance - accent.spread * 0.44) / 0.8)
  );
}

export interface Frame {
  time: number;
  dust: CaptureDust[];
  light: { color: string; strength: number };
  jam: BeatSpotlight | null;
  index: number;
  u: number;
  pieces: Visual[];
  preMoveMeme: { square: string; pieceId: string; asset: string } | null;
  camera: {
    x: number;
    y: number;
    zoom: number;
    tilt: number;
    rotation: number;
  };
  effect: Effect | null;
  source: string | null;
  destination: string | null;
  path: string[];
  trail: [number, number][];
  glow: number;
  impact: number;
  badge: string | null;
  badgePosition: [number, number] | null;
  pulse: number;
  moveAccent: MoveAccent | null;
  threatReveal: {
    threats: Threat[];
    phase: number;
    opacity: number;
    color: string;
  } | null;
  afterimages: Visual[];
  boardRipple: {
    x: number;
    y: number;
    phase: number;
    radius: number;
    color: string;
    strength: number;
  } | null;
}
function cameraTarget(p: Project, g: Game, i: number, f: Format, end = false) {
  const s = g.steps[i],
    c = s?.move.effect.cameras[f] ?? camera();
  if (
    !s ||
    c.mode === "full" ||
    (f === "vertical" && !p.shorts.enabled && !s.move.effect.cameras[f])
  )
    return { x: 0, y: 0, zoom: 1, tilt: c.tilt, rotation: c.rotation };
  const a = xy(s.from),
    b = xy(s.to),
    d = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (c.mode === "game")
    return {
      x: b[0] * 0.65 + c.x,
      y: b[1] * 0.65 + c.y,
      zoom: 1.45,
      tilt: c.tilt,
      rotation: c.rotation,
    };
  return {
    x:
      c.mode === "manual"
        ? c.x
        : (c.mode === "follow" && end ? b[0] : ((a[0] + b[0]) / 2) * 0.55) +
          c.x,
    y:
      c.mode === "manual"
        ? c.y
        : (c.mode === "follow" && end ? b[1] : ((a[1] + b[1]) / 2) * 0.55) +
          c.y,
    zoom:
      c.mode === "manual"
        ? c.zoom
        : clamp(
            c.zoom +
              (c.mode === "follow" ? 0.25 : 0) -
              Math.max(0, d - 3) * 0.08 -
              c.padding * 0.07,
            0.75,
            2.5,
          ),
    tilt: c.tilt,
    rotation: c.rotation,
  };
}
function sampleMover(
  v: Visual,
  e: Effect,
  u: number,
  a: number[],
  b: number[],
  captured: boolean,
) {
  let glow = 0,
    impact = 0;
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    len = Math.hypot(dx, dy) || 1;
  const polished = e.motionStyle === "polished";
  const phase = clamp(u / e.landing),
    liftPhase = travelPhase(e, phase),
    travel = easedTravel(e, liftPhase),
    t = curve(e.keys.travel, u, movementTravel(e, phase, len));
  const bend = pathBend(e, t);
  v.x = curve(e.keys.x, u, mix(a[0], b[0], t) - (dy / len) * bend);
  v.y = curve(e.keys.y, u, mix(a[1], b[1], t) + (dx / len) * bend);
  v.z = curve(
    e.keys.z,
    u,
    e.hop *
      (polished
        ? motionArc(liftPhase, e.preset === "hop" ? 0.43 : 0.5)
        : Math.sin(Math.PI * clamp(travel))) *
      e.intensity,
  );
  const spinTime = phase;
  const turn = polished ? easedTurn(spinTime) : spinTime;
  const spinEase =
    e.preset === "flip"
      ? turn +
        ((polished ? 0.48 : 0.72) * Math.sin(2 * Math.PI * turn)) /
          (2 * Math.PI)
      : e.preset === "somersault"
        ? ease((spinTime - (1 - e.turnSpan) / 2) / e.turnSpan)
        : ease(spinTime);
  const settle = polished ? Math.min(e.settle, 1 - e.landing) : e.settle;
  const degrees = mix(
    e.rotation * spinEase,
    Math.round(e.rotation / 360) * 360,
    ease((u - e.landing) / settle),
  );
  const lean = movementSway(e, u, phase, t);
  for (const axis of ["x", "y", "z"] as const) {
    const ch = ("r" + axis) as "rx" | "ry" | "rz";
    v[ch] =
      (curve(
        e.keys[ch],
        u,
        (e.axis === axis ? degrees : 0) + (axis === "z" ? lean : 0),
      ) *
        Math.PI) /
      180;
  }
  let growth = polished
    ? motionArc(phase, e.peak)
    : Math.sin(Math.PI * clamp(u / (e.peak * 2)));
  if (
    e.preset === "capture" ||
    e.preset === "finale" ||
    (polished && captured && e.preset === "flip")
  ) {
    const age = u - e.capture.impact;
    const attack = clamp((age + e.capture.expansion) / e.capture.expansion);
    const release = polished
      ? Math.min(e.capture.returnTime, 1 - e.capture.impact)
      : e.capture.returnTime;
    growth =
      age < 0 ? (polished ? ease(attack) : attack) : 1 - ease(age / release);
    glow = Math.max(0, growth) * e.capture.glow * e.intensity;
    const burst = 1 - Math.abs(age) / 0.13;
    impact = polished
      ? ease(burst) * (1 - ease((u - 0.96) / 0.04))
      : Math.max(0, burst);
  }
  const baseSize = e.keys.scale?.length ? 1 : pieceSize(e, u, growth);
  v.scale = clamp(curve(e.keys.scale, u, baseSize), 0.05, 4);
  v.opacity = clamp(curve(e.keys.opacity, u, 1));

  return { dx, dy, len, t, travel, glow, impact };
}

export function evaluate(
  p: Project,
  time: number,
  g = buildGame(p),
  format = p.format,
  compiled?: CompiledTimeline,
  initialCamera?: Frame["camera"],
): Frame {
  const seq = compiled?.segments ?? segments(p);
  time = clamp(
    time,
    0,
    compiled?.duration ?? (seq.at(-1)?.end ?? p.lead) + p.tail,
  );
  const index = segmentIndex(seq, time);
  const seg = seq[index],
    step = g.steps[index],
    initial = !step || time < p.lead,
    e = initial ? null : step.move.effect,
    u = e
      ? time >= seg.finish
        ? 1
        : clamp((time - seg.depart) / e.duration)
      : 0;
  const resting = u >= 1;
  const pieces: Visual[] = (
    initial ? g.initial : resting ? step.after : step.before
  ).map((v) => {
    const [x, y] = xy(v.square);
    return {
      ...v,
      x,
      y,
      z: 0,
      rx: 0,
      ry: 0,
      rz: 0,
      scale: 1,
      opacity: 1,
      moving: false,
    };
  });
  let trail: [number, number][] = [],
    glow = 0,
    impact = 0,
    shown: string | null = null,
    anchor: [number, number] | null = null;
  let afterPulse = 0;
  let boardRipple: Frame["boardRipple"] = null;
  let moveAccent: MoveAccent | null = null;
  let threatReveal: Frame["threatReveal"] = null;
  const afterimages: Visual[] = [];
  if (e && step) {
    const followup = e.after.strength > 0 ? afterEffectWindow(e, seg) : null;
    // Shot trims and beat pins can put a playhead within rounding error of a cue.
    if (followup && time >= followup.start - 1e-8 && time < followup.end) {
      const phase = clamp((time - followup.start) / e.after.duration);
      if (followup.kind === "board-ripple" && phase > 0) {
        const [x, y] = xy(step.to);
        boardRipple = {
          x,
          y,
          phase,
          radius: e.after.rippleRadius ?? boardRippleDefaults.radius,
          color: e.after.rippleColor ?? boardRippleDefaults.color,
          strength: e.after.strength,
        };
      }
      if (
        followup.kind === "impact-streaks" ||
        followup.kind === "target-lock"
      ) {
        const kind = followup.kind;
        const [x, y] = xy(step.to);
        const { color, spread } = moveAccentDefaults[kind];
        moveAccent = {
          kind,
          x,
          y,
          phase,
          opacity:
            e.after.strength *
            (kind === "impact-streaks"
              ? (1 - phase) ** 2
              : ease(phase / 0.15) * (1 - ease((phase - 0.65) / 0.35))),
          color: e.after.accentColor ?? color,
          spread: e.after.accentSpread ?? spread,
        };
      } else if (followup.kind === "threat-reveal") {
        const targets = e.after.threatTargets;
        const threats = moveThreats(step)
          .filter((threat) => !targets || targets.includes(threat.to))
          .slice(0, maxThreatTargets);
        if (threats.length)
          threatReveal = {
            threats,
            phase,
            color: e.after.accentColor ?? threatRevealColor,
            opacity:
              e.after.strength *
              ease(phase / 0.12) *
              (1 - ease((phase - 0.72) / 0.28)),
          };
      } else if (followup.kind !== "board-ripple")
        afterPulse =
          (e.motionStyle === "polished"
            ? motionArc(phase, 0.5)
            : Math.sin(Math.PI * phase) ** 2) * e.after.strength;
    }
    const v = pieces.find((x) => x.id === step.pieceId)!;
    const b = xy(step.to);
    if (!resting) {
      const a = xy(step.from);
      const pose = sampleMover(v, e, u, a, b, !!step.capturedId);
      const { dx, dy, len, t, travel } = pose;
      glow = pose.glow;
      impact = pose.impact;
      const polished = e.motionStyle === "polished";
      v.moving = u > 0;
      const echoes = e.afterimages;
      if (echoes && u > 0 && u < e.landing) {
        const elapsed = Math.max(0, time - seg.depart);
        const envelope = ease((seg.land - time) / echoes.fade);
        for (let i = echoes.count; i > 0; i--) {
          const age = i * echoes.spacing;
          if (elapsed <= age) continue;
          const ghost: Visual = { ...v };
          sampleMover(
            ghost,
            e,
            (elapsed - age) / e.duration,
            a,
            b,
            !!step.capturedId,
          );
          if (
            Math.abs(ghost.x - v.x) + Math.abs(ghost.y - v.y) < 0.025 &&
            Math.abs(ghost.rx - v.rx) +
              Math.abs(ghost.ry - v.ry) +
              Math.abs(ghost.rz - v.rz) <
              0.08
          )
            continue;
          ghost.opacity *=
            echoes.opacity *
            envelope *
            ease((elapsed - age) / Math.min(0.08, echoes.spacing)) *
            (1 - (i - 1) / (echoes.count + 0.5));
          if (ghost.opacity > 0.001) afterimages.push(ghost);
        }
      }
      if (step.promotion && u >= e.landing) v.type = step.promotion;
      if (step.capturedId) {
        const c = pieces.find((x) => x.id === step.capturedId)!;
        const exitPhase =
          (u - e.capture.exitAt) /
          (polished
            ? Math.max(0.001, Math.min(0.12, 1 - e.capture.exitAt))
            : 0.12);
        const exit = polished ? ease(exitPhase) : clamp(exitPhase);
        if (e.capture.exit === "dust") {
          c.crumble = clamp(
            (time - seg.depart - e.duration * e.capture.exitAt) /
              Math.max(
                0.001,
                Math.min(
                  e.capture.dustDuration * 0.6,
                  e.duration * (1 - e.capture.exitAt),
                ),
              ),
          );
          c.opacity = polished
            ? (1 - exit) * (1 - c.crumble * 0.25)
            : 1 - c.crumble * 0.25;
          c.scale = 1 - c.crumble * 0.12;
          c.rz = -c.crumble * 0.18;
          c.z = -0.012;
        } else c.opacity = 1 - exit;
        if (e.capture.exit === "shrink") c.scale = 1 - exit;
        if (e.capture.exit === "drop") c.z = -exit * 2;
      }
      if (step.rook) {
        const r = pieces.find((x) => x.id === step.rook!.id)!,
          a = xy(step.rook.from),
          b = xy(step.rook.to);
        r.x = mix(a[0], b[0], travel);
        r.y = mix(a[1], b[1], travel);
      }
      if (e.highlight.trail && e.highlight.opacity > 0 && u > 0) {
        const keyedPath =
          e.keys.travel?.length || e.keys.x?.length || e.keys.y?.length;
        const useHistory =
          e.preset === "feint" || (e.preset === "sidewind" && keyedPath);
        trail = Array.from({ length: 22 }, (_, i) => {
          if (i === 21) return [v.x, v.y];
          const age = (21 - i) * 0.014;
          const at = Math.max(0, u - age * e.landing);
          const q = useHistory
            ? curve(
                e.keys.travel,
                at,
                movementTravel(e, clamp(at / e.landing), len),
              )
            : clamp(t - age);
          const bend = pathBend(e, q);
          const x = mix(a[0], b[0], q) - (dy / len) * bend;
          const y = mix(a[1], b[1], q) + (dx / len) * bend;
          return useHistory
            ? [curve(e.keys.x, at, x), curve(e.keys.y, at, y)]
            : [x, y];
        });
      }
    } else if (afterPulse > 0) {
      if (e.after.kind === "rebound") v.z = afterPulse * 0.7;
      if (e.after.kind === "size-pulse") v.scale = 1 + afterPulse;
    }
    if (u >= e.badge.start && time <= seg.finish + e.badge.end) {
      shown = badge(step.move);
      if (shown === "custom") {
        anchor = [v.x + e.badge.offsetX, v.y + e.badge.offsetY];
      } else if (shown) {
        const sign = p.style.orientation === "white" ? 1 : -1;
        anchor = [b[0] + sign * e.badge.offsetX, b[1] + sign * e.badge.offsetY];
      }
    }
  }
  const previous =
      index === 0 && initialCamera
        ? initialCamera
        : cameraTarget(p, g, index - 1, format, true),
    target = cameraTarget(p, g, index, format, u >= 1);
  if (e && e.cameras[format]?.mode === "follow") {
    const subject = pieces.find((v) => v.id === step.pieceId);
    if (subject) {
      target.x = subject.x + (e.cameras[format]?.x ?? 0);
      target.y = subject.y + (e.cameras[format]?.y ?? 0);
    }
  }
  const blend = initial
    ? 0
    : ease(
        (time - seg.start) /
          (e?.cameras[format]?.transition ?? camera().transition),
      );
  const cameraBlend =
    e?.cameras[format]?.mode === "game"
      ? 1 -
        Math.pow(
          1 -
            clamp(
              (time - seg.start) /
                (e.cameras[format]?.transition ?? camera().transition),
              0,
              1,
            ),
          3,
        )
      : blend;
  const cam = {
    x: mix(previous.x, target.x, cameraBlend),
    y: mix(previous.y, target.y, cameraBlend),
    zoom: mix(previous.zoom, target.zoom, cameraBlend),
    tilt: mix(previous.tilt, target.tilt, blend),
    rotation: mix(previous.rotation, target.rotation, blend),
  };
  if (e) {
    for (const ch of [
      "cameraX",
      "cameraY",
      "cameraZoom",
      "cameraRotation",
      "cameraTilt",
    ] as const) {
      const k =
        ch === "cameraX"
          ? "x"
          : ch === "cameraY"
            ? "y"
            : ch === "cameraRotation"
              ? "rotation"
              : ch === "cameraTilt"
                ? "tilt"
                : "zoom";
      cam[k] = curve(e.keys[ch], u, cam[k]);
    }
  }
  const jam =
    e?.jam.enabled && step
      ? evaluateBeatSpotlight(
          p,
          step.move.effect,
          time,
          spotlightStart(e, seg),
          xy(step.to),
          compiled ? indexedBeats(p) : undefined,
        )
      : null;
  if (jam) {
    const j = jam.settings,
      env = jam.envelope;
    cam.x =
      mix(cam.x, jam.x, env * j.focus) +
      Math.sin(time * 91.7) * j.shake * jam.pulse * env;
    cam.y =
      mix(cam.y, jam.y, env * j.focus) +
      Math.cos(time * 71.3) * j.shake * jam.pulse * env;
    cam.zoom *= 1 + j.zoom * env * jam.zoomLevel;
    cam.rotation +=
      Math.cos(jam.phase * Math.PI) * j.roll * env * (0.35 + 0.65 * jam.pulse);
  }
  if (afterPulse > 0 && e?.after.kind === "camera-pulse" && step) {
    const [x, y] = xy(step.to);
    cam.x = mix(cam.x, x, afterPulse);
    cam.y = mix(cam.y, y, afterPulse);
    cam.zoom *= 1 + afterPulse * 0.55;
  }
  const dust: CaptureDust[] = [];
  // Reconstruct recent captures from time, including dust that outlives a move.
  for (let j = index; j >= 0; j--) {
    const s = seq[j],
      step = g.steps[j],
      cap = p.moves[j].effect.capture;
    if (time - s.finish > 1.5) break;
    if (!step.capturedId || cap.exit !== "dust") continue;
    const elapsed = time - s.depart - p.moves[j].effect.duration * cap.exitAt;
    if (elapsed <= 0 || elapsed >= cap.dustDuration) continue;
    const victim = step.before.find((v) => v.id === step.capturedId)!;
    dust.push({
      id: victim.id,
      color: victim.color,
      type: victim.type,
      x: xy(victim.square)[0],
      y: xy(victim.square)[1],
      elapsed,
      duration: cap.dustDuration,
      crumbleDuration: Math.max(
        0.001,
        Math.min(
          cap.dustDuration * 0.6,
          p.moves[j].effect.duration * (1 - cap.exitAt),
        ),
      ),
      amount: cap.dustAmount,
      spread: cap.dustSpread,
      size: cap.dustSize,
      seed: [...victim.id].reduce(
        (a, c) => (a * 31 + c.charCodeAt(0)) % 100003,
        j + 1,
      ),
    });
  }
  const meme = e ? memeWindow(e, seg) : null;
  const light = evaluateMoveLight(p, time, index, seq);
  if (jam) {
    const strength =
      jam.envelope * jam.settings.colorStrength * (0.15 + 0.5 * jam.pulse);
    if (strength > light.strength) {
      light.color = jam.color;
      light.strength = strength;
    }
  }
  return {
    time,
    dust,
    jam,
    light,
    index,
    u,
    pieces,
    preMoveMeme:
      meme && time >= meme.start && time < meme.end
        ? { square: step.from, pieceId: step.pieceId, asset: meme.asset }
        : null,
    camera: cam,
    effect: e,
    source: step?.from ?? null,
    destination: step?.to ?? null,
    path: step
      ? route(
          step.from,
          step.to,
          step.before.find((v) => v.id === step.pieceId)!.type,
        )
      : [],
    trail,
    glow,
    impact,
    badge: shown,
    badgePosition: anchor,
    pulse: boardPulseAt(p, time, "source", !!compiled),
    boardRipple,
    moveAccent,
    threatReveal,
    afterimages,
  };
}
const random = (v: number) => {
  const n = Math.sin(v * 127.1 + 311.7) * 43758.5453;
  return n - Math.floor(n);
};
export function particle(i: number, time: number, a: Project["ambient"]) {
  const seed = i + a.seed;
  return {
    x:
      ((random(seed) * 12 +
        Math.sin(time * 0.4 + seed) * a.drift +
        a.direction * time * 0.1 +
        12) %
        12) -
      6,
    y:
      ((random(seed + 41) * 12 - time * a.speed * random(seed + 12) + 1200) %
        12) -
      6,
    z: random(seed + 82) * a.depth,
    size: a.size * (0.6 + random(seed + 3)),
    alpha: a.opacity * (0.3 + 0.7 * random(seed + 5)),
  };
}

/** Portrait crop in board-square units, shared by rendering and framing checks. */
export function shortsFraming(
  p: Project,
  camera: Frame["camera"],
  width: number,
  height: number,
  focusAmount = 0,
) {
  const layout = p.layouts.vertical;
  const viewH = Math.round(height * p.shorts.height);
  const viewY = Math.round((height - viewH) * (1 - p.shorts.position));
  const halfX = p.shorts.width / (2 * Math.max(0.1, camera.zoom * layout.zoom));
  const halfY = (halfX * viewH) / width;
  const limitX = Math.max(0, 4 - halfX),
    limitY = Math.max(0, 4 - halfY);
  return {
    viewH,
    viewY,
    halfX,
    halfY,
    x: clamp(
      camera.x * mix(p.shorts.follow ? p.shorts.tracking : 0, 1, focusAmount) +
        layout.x,
      -limitX,
      limitX,
    ),
    y: clamp(
      camera.y * mix(p.shorts.follow ? p.shorts.tracking : 0, 1, focusAmount) +
        layout.y,
      -limitY,
      limitY,
    ),
  };
}

export function captureDustParticle(
  i: number,
  event: CaptureDust,
  sample: { x: number; y: number },
) {
  const seed = event.seed + i * 17;
  const released = random(seed + 2) * event.crumbleDuration;
  const age = Math.max(0, event.elapsed - released);
  const t = age / Math.max(0.001, event.duration - released);
  const angle = random(seed + 3) * Math.PI * 2;
  const speed = (0.3 + random(seed + 4)) * event.spread;
  return {
    x: event.x + sample.x + Math.cos(angle) * speed * t,
    y:
      event.y +
      sample.y +
      Math.sin(angle) * speed * t -
      t * t * event.spread * 0.45,
    z: 0.04 + Math.sin(t * Math.PI) * 0.01,
    alpha:
      event.elapsed > released ? Math.pow(Math.max(0, 1 - t), 1.6) * 0.9 : 0,
    size: event.size * (0.55 + random(seed + 5)) * (1 - t * 0.55),
  };
}

/** Optional move accents, evaluated from absolute time so seeking/export agree. */
export function evaluateMoveLight(
  p: Project,
  time: number,
  index?: number,
  seq: CompiledTimeline["segments"] = segments(p),
) {
  let chosen = { color: "#ff3030", strength: 0 };
  if (!seq.length) return chosen;
  for (let j = index ?? segmentIndex(seq, time); j >= 0; j--) {
    const s = seq[j],
      l = p.moves[j].effect.light;
    if (time - s.finish > 4) break;
    if (!l.enabled || time < s.depart || time > s.finish + l.hold + l.fadeOut)
      continue;
    const age = time - s.depart;
    const fadeIn = l.fadeIn > 0 ? ease(age / l.fadeIn) : 1;
    const fadeOut =
      l.fadeOut > 0
        ? 1 - ease((time - s.finish - l.hold) / l.fadeOut)
        : time <= s.finish + l.hold
          ? 1
          : 0;
    const variation =
      0.5 +
      0.3 * Math.sin(age * l.speed * Math.PI * 2) +
      0.2 * Math.sin(age * l.speed * Math.PI * 3.46 + 0.8);
    const strength =
      l.strength * fadeIn * fadeOut * (1 - l.flicker * variation);
    if (strength > chosen.strength) chosen = { color: l.color, strength };
  }
  return chosen;
}

export function spotlightStart(
  e: Effect,
  segment: { land: number; finish: number },
) {
  const lead = Math.min(0.12, e.duration * e.landing);
  return e.jam.start === "landing" ? segment.land - lead : segment.finish;
}

/** Read the preset channel before keys, or the authored channel at the playhead. */
export function moveChannelSampler(
  p: Project,
  index: number,
  channel: Channel,
  base: boolean,
) {
  const move = p.moves[index];
  const keys = { ...move.effect.keys };
  if (base) delete keys[channel];
  const effect = {
    ...move.effect,
    keys,
    jam: { ...move.effect.jam, enabled: false },
  };
  const project = {
    ...p,
    moves: p.moves.map((m, i) => (i === index ? { ...m, effect } : m)),
  };
  const game = buildGame(project),
    timing = compileTimeline(project),
    segment = timing.segments[index];
  const step = game.steps[index];
  const [fromX, fromY] = xy(step.from);
  const [toX, toY] = xy(step.to);
  const distance = Math.hypot(toX - fromX, toY - fromY) || 1;
  return (at: number) => {
    const u = Math.min(clamp(at), 1 - 1e-7);
    if (channel === "travel")
      return curve(
        keys.travel,
        u,
        movementTravel(effect, clamp(u / effect.landing), distance),
      );
    const frame = evaluate(
      project,
      segment.depart + effect.duration * u,
      game,
      p.format,
      timing,
    );
    switch (channel) {
      case "cameraX":
        return frame.camera.x;
      case "cameraY":
        return frame.camera.y;
      case "cameraZoom":
        return frame.camera.zoom;
      case "cameraRotation":
        return frame.camera.rotation;
      case "cameraTilt":
        return frame.camera.tilt;
      default: {
        const piece = frame.pieces.find(
          (v) => v.id === game.steps[index].pieceId,
        )!;
        const value = piece[channel];
        return channel === "rx" || channel === "ry" || channel === "rz"
          ? (value * 180) / Math.PI
          : value;
      }
    }
  };
}

export function afterEffectOrigin(
  e: Effect,
  segment: { land: number; finish: number },
) {
  return e.after.kind === "impact-streaks" || e.after.kind === "threat-reveal"
    ? segment.land
    : segment.finish;
}

export function afterEffectWindow(
  e: Effect,
  segment: { land: number; finish: number },
) {
  if (!e.after || e.after.kind === "none") return null;
  const start = afterEffectOrigin(e, segment) + e.after.delay;
  return { start, end: start + e.after.duration, kind: e.after.kind };
}

export function afterEffectPreviewTime({
  start,
  end,
  kind,
}: NonNullable<ReturnType<typeof afterEffectWindow>>) {
  return kind === "impact-streaks"
    ? start + Math.min(0.035, (end - start) * 0.08)
    : (start + end) / 2;
}

export function moveHold(e: Effect) {
  const overlap =
    e.jam.start === "landing"
      ? e.duration * (1 - e.landing) + Math.min(0.12, e.duration * e.landing)
      : 0;
  return Math.max(
    e.hold,
    e.jam.enabled ? e.jam.duration - overlap : 0,
    afterEffectWindow(e, { land: e.duration * (e.landing - 1), finish: 0 })
      ?.end ?? 0,
  );
}
export function spotlightPeaks(p: Project, e: Effect, start: number) {
  const j = e.jam;
  if (!j.enabled) return [];
  const markers = spotlightMarkerTimes(p, e, start);
  if (markers.length >= (j.beat || j.rhythm === "swell" ? 1 : 2))
    return markers.map((time) => ({ time, clock: "Music marker" }));
  const interval = 60 / j.bpm;
  const first =
    j.offset + Math.max(0, Math.ceil(-j.offset / interval)) * interval;
  return Array.from(
    { length: Math.max(0, Math.ceil((j.duration - first) / interval)) },
    (_, i) => ({ time: start + first + interval * i, clock: "BPM grid" }),
  );
}

function spotlightMarkerTimes(
  p: Project,
  effect: Effect,
  start: number,
  indexed?: readonly Project["beats"][number][],
) {
  if (effect.jam.clock !== "auto") return [];
  const end = start + effect.jam.duration;
  const markers = indexed
    ? indexed.slice(
        firstMatchingIndex(indexed, (beat) => beat.time >= start),
        firstMatchingIndex(indexed, (beat) => beat.time >= end),
      )
    : p.beats
        .filter(
          (beat) =>
            beat.enabled &&
            beatInMusic(p, beat) &&
            beat.time >= start &&
            beat.time < end,
        )
        .sort((a, b) => a.time - b.time);
  const anchor = markers.find((b) => b.id === effect.jam.beat);
  return markers
    .filter((b) => !anchor || b.time >= anchor.time)
    .map((b) => b.time)
    .filter((t, i, a) => !i || t - a[i - 1] > 0.001);
}

/** Reconstruct the hold-based spotlight directly from corrected marker times or a tempo grid. */
export function evaluateBeatSpotlight(
  p: Project,
  effect: Effect,
  time: number,
  start: number,
  anchor: [number, number],
  indexed?: readonly Project["beats"][number][],
): BeatSpotlight | null {
  const j = effect.jam,
    age = time - start;
  if (!j.enabled || time < start || time >= start + j.duration) return null;
  const envelope =
    ease(
      age /
        (j.start === "landing"
          ? Math.min(0.12, effect.duration * effect.landing)
          : 0.12),
    ) *
    (1 - ease((age - j.duration + 0.2) / 0.2));
  const times = spotlightMarkerTimes(p, effect, start, indexed);
  let beat = 0,
    phase = 0,
    since = Infinity,
    until = Infinity,
    interval = 60 / j.bpm;
  const clock =
    times.length >= (j.beat || j.rhythm === "swell" ? 1 : 2)
      ? "markers"
      : "bpm";
  if (clock === "markers") {
    let last = -1;
    for (let i = 0; i < times.length && times[i] <= time + 1e-9; i++) last = i;
    until = (times[last + 1] ?? Infinity) - time;
    if (last >= 0) {
      beat = last;
      since = Math.max(0, time - times[last]);
      interval =
        last + 1 < times.length
          ? times[last + 1] - times[last]
          : times[last] - times[Math.max(0, last - 1)] || interval;
      phase = last + clamp(since / interval);
    }
  } else if (age >= j.offset) {
    phase = (age - j.offset) / interval;
    beat = Math.floor(phase + 1e-9);
    since = Math.max(0, (phase - beat) * interval);
    until = interval - since;
  } else {
    until = j.offset - age;
  }
  const pulse = Math.exp((-since / Math.min(0.18, interval * 0.65)) * 3);
  let zoomLevel = 0.1;
  if (j.rhythm === "swell") {
    const approach = ease(1 - until / Math.min(j.attack, interval * 0.28));
    const release = ease(1 - since / Math.min(j.release, interval * 0.58));
    zoomLevel = 0.15 + 0.85 * Math.max(approach, release);
  } else if (j.rhythm === "punch") {
    const cameraPulse =
      effect.motionStyle === "polished"
        ? Math.max(
            ease(1 - until / Math.min(0.045, interval * 0.2)),
            ease(1 - since / Math.min(j.release, interval * 0.58)),
          )
        : pulse;
    zoomLevel = 0.15 + 0.85 * cameraPulse;
  } else if (Number.isFinite(since)) {
    zoomLevel = mix(
      beat % 2 ? 1 : 0.1,
      beat % 2 ? 0.1 : 1,
      ease(since / Math.min(0.08, interval * 0.3)),
    );
  }
  return {
    x: anchor[0],
    y: anchor[1],
    envelope,
    pulse,
    zoomLevel,
    phase,
    since,
    interval,
    beat,
    color: Math.floor(beat / j.colorEvery) % 2 ? j.secondary : j.primary,
    clock,
    settings: j,
  };
}
