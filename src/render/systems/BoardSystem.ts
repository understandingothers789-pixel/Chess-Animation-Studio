import * as T from "three";
import type { RenderFrame } from "../engine/frame";
import { Resources } from "../engine/resources";
import type { Project } from "../../core/project";
import { ease, targetShade } from "../../core/timeline";
import { cycleColor } from "../engine/colors";
export class BoardSystem {
  private resources = new Resources();
  private coordinates: boolean | undefined;
  readonly squares: T.Mesh[] = [];
  private labels: T.Sprite[] = [];
  private rim: T.Mesh;
  private lightSquare = new T.Color();
  private darkSquare = new T.Color();
  private rippleColor = new T.Color();
  private jamColor = new T.Color();
  private lightingColor = new T.Color();
  private sweepColor = new T.Color();
  private beatColor = new T.Color();
  constructor(private root: T.Group) {
    this.rim = new T.Mesh(
      new T.BoxGeometry(8.22, 8.22, 0.11),
      new T.MeshStandardMaterial({ color: "#414b44", roughness: 0.75 }),
    );
    this.rim.position.z = -0.08;
    this.root.add(this.rim);
    for (let rank = 0; rank < 8; rank++)
      for (let file = 0; file < 8; file++) {
        const square = new T.Mesh(
          new T.PlaneGeometry(1, 1),
          new T.MeshBasicMaterial({
            stencilWrite: true,
            stencilRef: 1,
            stencilFunc: T.AlwaysStencilFunc,
            stencilZPass: T.ReplaceStencilOp,
          }),
        );
        square.position.set(file - 3.5, rank - 3.5, 0);
        square.userData.dark = (file + rank) % 2 === 0;
        this.root.add(square);
        this.squares.push(square);
      }
    this.resources.own(this.rim.geometry);
    this.resources.own(this.rim.material as T.Material);
    for (const m of this.squares) {
      this.resources.own(m.geometry);
      this.resources.own(m.material as T.Material);
    }
  }
  update(c: RenderFrame) {
    const { p, e, shimmer } = c;
    const time = c.mode === "storyboard" ? c.outputTime : c.time;
    if (this.coordinates !== p.style.coordinates) {
      this.rebuildCoordinates(p);
      this.coordinates = p.style.coordinates;
    }
    const fx = p.boardFX;
    this.lightSquare.set(p.style.light).multiplyScalar(shimmer);
    this.darkSquare.set(p.style.dark).multiplyScalar(shimmer);
    (this.rim.material as T.MeshStandardMaterial).color.set(p.style.rim);
    (this.rim.material as T.MeshStandardMaterial).emissive
      .set(fx.rimColor ?? p.style.accent)
      .multiplyScalar(
        fx.enabled
          ? fx.rim * (0.5 + 0.5 * Math.sin(time * fx.rimSpeed * 6.283))
          : 0,
      );
    const ripple = e.boardRipple;
    const front = ripple ? ripple.phase * (ripple.radius + 0.65) : 0;
    const amplitude = ripple
      ? ripple.strength *
        ease(ripple.phase / 0.08) *
        (1 - ease((ripple.phase - 0.75) / 0.25))
      : 0;
    if (ripple) this.rippleColor.set(ripple.color);
    const jam = e.jam
      ? e.jam.settings.colorStrength *
        e.jam.envelope *
        (0.2 + 0.8 * e.jam.pulse)
      : 0;
    if (jam && e.jam) this.jamColor.set(e.jam.color);
    const lighting = fx.enabled ? fx.shimmer * 0.12 : 0;
    if (lighting) this.lightingColor.set(fx.lightingColor ?? "#ffffff");
    const sweep = fx.enabled ? fx.sweep : 0;
    const sweepOrigin = ((time * fx.sweepSpeed * 12) % 20) - 10;
    if (sweep) this.sweepColor.set(fx.sweepColor ?? "#ffffff");
    const beat = fx.enabled && fx.beatClock ? ((time * fx.bpm) / 60) % 1 : 0;
    const beatAmount =
      fx.enabled && fx.beatClock
        ? Math.exp(((-beat * (60 / fx.bpm)) / fx.beatDecay) * 4) *
          fx.beatStrength
        : 0;
    if (beatAmount) this.beatColor.set(fx.beatColor);
    const pulseColor = e.pulse
      ? cycleColor(p.pulse.color, p.pulse.rainbow, time)
      : null;
    const target = e.moveAccent?.kind === "target-lock" ? e.moveAccent : null;
    for (const s of this.squares) {
      const m = s.material as T.MeshBasicMaterial;
      const dark: boolean = s.userData.dark;
      const { x, y } = s.position;
      m.color.copy(dark ? this.darkSquare : this.lightSquare);
      if (dark && jam) m.color.lerp(this.jamColor, jam);
      if (lighting) m.color.lerp(this.lightingColor, lighting);
      if (sweep) {
        const offset = (x + y * 0.4 - sweepOrigin) / 1.8;
        m.color.lerp(this.sweepColor, Math.exp(-offset * offset) * sweep);
      }
      if (dark && beatAmount) m.color.lerp(this.beatColor, beatAmount);
      if (dark && pulseColor) m.color.lerp(pulseColor, e.pulse);
      if (ripple && amplitude > 0) {
        const dx = x - ripple.x,
          dy = y - ripple.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        const offset = distance - front;
        const wave = 1 - ease(offset < 0 ? -offset / 0.96 : offset / 0.72);
        if (wave > 0) {
          const edge = 1 - ease((distance - ripple.radius + 0.45) / 0.45);
          m.color.lerp(this.rippleColor, wave * edge * amplitude);
        }
      }
      if (target) m.color.multiplyScalar(targetShade(target, x, y));
    }
  }
  private rebuildCoordinates(p: Project) {
    for (const s of this.labels) {
      this.root.remove(s);
      (s.material as T.SpriteMaterial).map?.dispose();
      s.material.dispose();
    }
    this.labels = [];
    if (!p.style.coordinates) return;
    for (let i = 0; i < 8; i++)
      for (const file of [true, false]) {
        const c = document.createElement("canvas");
        c.width = c.height = 64;
        const x = c.getContext("2d")!;
        x.font = "38px system-ui";
        x.fillStyle = "#d9dfd1";
        x.textAlign = "center";
        x.fillText(file ? String.fromCharCode(97 + i) : String(i + 1), 32, 45);
        const s = new T.Sprite(
          new T.SpriteMaterial({
            map: new T.CanvasTexture(c),
            depthTest: false,
          }),
        );
        s.scale.set(0.23, 0.23, 1);
        s.position.set(file ? i - 3.5 : -4.23, file ? -4.23 : i - 3.5, 0.15);
        this.labels.push(s);
        this.root.add(s);
      }
  }

  dispose() {
    for (const label of this.labels) {
      label.material.map?.dispose();
      label.material.dispose();
    }
    this.labels = [];
    this.resources.dispose();
  }
}
