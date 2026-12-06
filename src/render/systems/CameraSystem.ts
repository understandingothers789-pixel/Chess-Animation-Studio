import * as T from "three";
import type { RenderFrame } from "../engine/frame";
import { xy } from "../../core/chess";
import { mix } from "../../core/timeline";
import { squareVideoFrame } from "../../core/introVideo";
import { Resources } from "../engine/resources";
export class CameraSystem {
  private resources = new Resources();
  readonly camera = new T.OrthographicCamera();
  constructor(
    private root: T.Group,
    private assets: ReadonlyMap<string, T.Texture>,
  ) {}
  update(c: RenderFrame) {
    const {
      p,
      e,
      time,
      viewW,
      format,
      short,
      square,
      viewH,
      sign,
      boardLevel,
    } = c;
    this.root.rotation.z = p.style.orientation === "white" ? 0 : Math.PI;
    const bg = p.layouts[format],
      crop = c.crop,
      gameFraming = c.gameFraming;
    const aspect = viewW / viewH,
      half =
        (format === "vertical" && !short ? 4.11 : 4.65) /
        Math.max(0.1, e.camera.zoom * bg.zoom);
    const gameHalfX =
      ((p.gameViewWidth / 2) * 1.45) / Math.max(0.1, e.camera.zoom);
    const gameHalfY = gameHalfX / aspect;
    this.camera.left = -(
      crop?.halfX ?? (gameFraming ? gameHalfX : half * Math.max(1, aspect))
    );
    this.camera.right =
      crop?.halfX ?? (gameFraming ? gameHalfX : half * Math.max(1, aspect));
    this.camera.top =
      crop?.halfY ?? (gameFraming ? gameHalfY : half * Math.max(1, 1 / aspect));
    this.camera.bottom = -(
      crop?.halfY ?? (gameFraming ? gameHalfY : half * Math.max(1, 1 / aspect))
    );
    this.camera.near = 0.1;
    this.camera.far = 100;
    const cameraSign = c.tip ? 1 : sign;
    let x = (crop ? crop.x : e.camera.x + bg.x) * cameraSign,
      y = (crop ? crop.y : e.camera.y + (square ? 0 : bg.y)) * cameraSign,
      tilt = (e.camera.tilt * Math.PI) / 180,
      rotation = e.camera.rotation;
    const clip =
      (c.mode === "source" || c.shot?.opening) && squareVideoFrame(p, time);
    if (clip && this.assets.has(clip.asset)) {
      const [sx, sy] = xy(clip.square);
      const { progress } = clip;
      x = mix(sx * sign, x, progress);
      y = mix(sy * sign, y, progress);
      const initialX = 0.49 * Math.min(1, aspect);
      const initialY = initialX / aspect;
      this.camera.right = initialX * (this.camera.right / initialX) ** progress;
      this.camera.left = -this.camera.right;
      this.camera.top = initialY * (this.camera.top / initialY) ** progress;
      this.camera.bottom = -this.camera.top;
      tilt *= progress;
      rotation *= progress;
    }
    this.camera.position.set(x, y + Math.sin(tilt) * 25, Math.cos(tilt) * 25);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(x, y, 0);
    this.camera.rotateZ((rotation * Math.PI) / 180);
    this.camera.updateProjectionMatrix();
    if (boardLevel > 0) {
      // Match the perspective projection to the orthographic camera at the board center.
      const near = this.camera.near,
        distance = 25;
      const perspective = new T.Matrix4()
        .makePerspective(
          (this.camera.left * near) / distance,
          (this.camera.right * near) / distance,
          (this.camera.top * near) / distance,
          (this.camera.bottom * near) / distance,
          near,
          this.camera.far,
        )
        .multiplyScalar(distance);
      const current = this.camera.projectionMatrix.elements,
        target = perspective.elements;
      for (let i = 0; i < 16; i++)
        current[i] += (target[i] - current[i]) * boardLevel;
      this.camera.projectionMatrixInverse
        .copy(this.camera.projectionMatrix)
        .invert();
    }
  }

  dispose() {
    this.resources.dispose();
  }
}
