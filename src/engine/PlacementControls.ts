import * as THREE from "three";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

/**
 * Owns the TransformControls (translate arrows) used during model placement.
 * Attaches to the main perspective camera / canvas.
 * Disables the orbit controls while the user is dragging an arrow.
 */
export class PlacementControls {
  private tc: TransformControls | null = null;
  private scene: THREE.Scene | null = null;

  /** Fired whenever TransformControls moves the attached object. */
  onTransformChange?: (position: THREE.Vector3) => void;

  // ── Lifecycle ─────────────────────────────────────────────────────────────

  activate(
    camera: THREE.PerspectiveCamera,
    domElement: HTMLCanvasElement,
    orbitControls: OrbitControls,
    scene: THREE.Scene,
  ) {
    this.scene = scene;

    if (this.tc) this._destroyTC(scene);

    const tc = new TransformControls(camera, domElement);
    tc.setMode("translate");
    tc.setSize(1.2);
    // Show all 3 axes (world space)
    tc.space = "world";

    tc.addEventListener("dragging-changed", (event: any) => {
      orbitControls.enabled = !event.value;
    });

    tc.addEventListener("change", () => {
      if (tc.object) {
        this.onTransformChange?.(tc.object.position.clone());
      }
    });

    scene.add(tc.getHelper());
    this.tc = tc;
  }

  deactivate() {
    if (this.tc && this.scene) {
      this._destroyTC(this.scene);
    }
    this.scene = null;
  }

  attachModel(wrapper: THREE.Group) {
    this.tc?.attach(wrapper);
  }

  detachModel() {
    this.tc?.detach();
  }

  get isDragging(): boolean {
    return this.tc?.dragging ?? false;
  }

  // ── Private ───────────────────────────────────────────────────────────────

  private _destroyTC(scene: THREE.Scene) {
    if (!this.tc) return;
    this.tc.detach();
    const helper = this.tc.getHelper();
    if (helper.parent) scene.remove(helper);
    this.tc.dispose();
    this.tc = null;
  }
}
