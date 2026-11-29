import type { Project } from "../../core/project";
import type { Game } from "../../core/chess";
import { firstMatchingIndex } from "../../core/sorted";
import { ease, segments, type CompiledTimeline } from "../../core/timeline";
/** Capture contact drives every accent from one absolute-time event. */
export function captureImpact(
  p: Project,
  game: Game,
  time: number,
  sequence: CompiledTimeline["segments"] = segments(p),
) {
  let x = 0,
    y = 0,
    light = 0,
    color = "#ffffff";
  const window = 0.35;
  const first = firstMatchingIndex(sequence, (s) => time - s.finish <= window);
  const end = firstMatchingIndex(sequence, (s) => s.depart > time);
  for (let i = first; i < end; i++) {
    if (!game.steps[i].capturedId) continue;
    const effect = p.moves[i].effect,
      settings = effect.capture;
    if (!settings.cameraShake && !settings.impactLight) continue;
    const age = time - sequence[i].depart - effect.duration * settings.impact;
    if (age < 0 || age >= window) continue;
    const envelope = Math.exp(-age * 14) * (1 - age / window);
    const seed = i * 2.399963;
    const shake =
      effect.motionStyle === "polished"
        ? ease(age / 0.025) * envelope
        : envelope;
    x += Math.sin(age * 105 + seed) * shake * settings.cameraShake * 0.1;
    y += Math.sin(age * 133 + seed) * shake * settings.cameraShake * 0.075;
    const strength = envelope * settings.impactLight * 0.3;
    if (strength > light) {
      light = strength;
      color = settings.color;
    }
  }
  return { x, y, light, color };
}
