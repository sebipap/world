import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

import {
  DEFAULT_HEIGHT,
  FLY_LOOK_SENSITIVITY,
  ORTHO_CAMERA_HEIGHT,
  PLACEMENT_CAMERA_HEIGHT,
  RAYCASTER_FAR,
} from "@/constants";
import type { SavedScene } from "@/types";

export type OrbitTool = "orbit" | "hand";

type FlyState = {
  yaw: number;
  pitch: number;
  keys: Set<string>;
  dragging: boolean;
  active: boolean;
};

type CameraTransition = {
  startTime: number;
  duration: number;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  startTarget: THREE.Vector3;
  endTarget: THREE.Vector3;
  startFov: number;
  endFov: number;
  scene: SavedScene;
  opts?: { skipOverlay?: boolean };
};

/**
 * Manages orthographic / perspective camera switching, fly-drone mode
 * (yaw + pitch, WASD), and camera-to-camera scene transitions.
 *
 * Call `tick(delta)` every animation frame.  Emits a `"transitionEnd"` event
 * when a scene transition completes, carrying the target `SavedScene`.
 */
export class CameraManager extends EventTarget {
  readonly perspCamera: THREE.PerspectiveCamera;
  readonly orthoCamera: THREE.OrthographicCamera;
  /** The camera that is currently being rendered / used for raycasting. */
  activeCamera: THREE.Camera;

  private controls: OrbitControls;
  private renderer: THREE.WebGLRenderer;
  private orbitTool: OrbitTool = "orbit";
  private orbitPanning = false;

  flyState: FlyState | null = null;
  private transition: CameraTransition | null = null;

  // Input state tracked for fly mode
  private _mouseHandlers: {
    down: (e: MouseEvent) => void;
    up: (e: MouseEvent) => void;
    move: (e: MouseEvent) => void;
    keydown: (e: KeyboardEvent) => void;
    keyup: (e: KeyboardEvent) => void;
  } | null = null;
  private _orbitControlHandlers: {
    start: () => void;
    end: () => void;
  } | null = null;

  constructor(
    perspCamera: THREE.PerspectiveCamera,
    orthoCamera: THREE.OrthographicCamera,
    controls: OrbitControls,
    renderer: THREE.WebGLRenderer,
  ) {
    super();
    this.perspCamera = perspCamera;
    this.orthoCamera = orthoCamera;
    this.controls = controls;
    this.renderer = renderer;
    this.activeCamera = perspCamera;

    this._applyPerspectiveControls();
    this._bindOrbitControlListeners();
    this._bindFlyInputListeners();
  }

  // ── Clip planes ───────────────────────────────────────────────────────────

  updatePerspClipPlanes(
    options?: { minNear?: number; target?: THREE.Vector3 },
  ) {
    const camera = this.perspCamera;
    const focusTarget = options?.target ?? this.controls.target;
    const focusDistance = Math.max(
      camera.position.distanceTo(focusTarget),
      DEFAULT_HEIGHT,
    );
    const nextNear = Math.max(
      options?.minNear ?? 0.5,
      Math.min(focusDistance / 2000, 250),
    );
    const nextFar = Math.max(RAYCASTER_FAR, focusDistance * 6);

    if (
      Math.abs(camera.near - nextNear) > 0.01 ||
      Math.abs(camera.far - nextFar) > 1
    ) {
      camera.near = nextNear;
      camera.far = nextFar;
      camera.updateProjectionMatrix();
    }
  }

  // ── Ortho / perspective switching ────────────────────────────────────────

  switchToOrthoTopDown(target?: THREE.Vector3) {
    const perspCamera = this.perspCamera;
    const orthoCamera = this.orthoCamera;
    const controls = this.controls;
    const renderer = this.renderer;

    const lookTarget = target || controls.target.clone();

    const dist = perspCamera.position.distanceTo(lookTarget);
    const fovRad = (perspCamera.fov * Math.PI) / 180;
    const halfHeight = Math.tan(fovRad / 2) * dist;
    const aspect =
      renderer.domElement.clientWidth / renderer.domElement.clientHeight;
    const halfWidth = halfHeight * aspect;

    orthoCamera.left = -halfWidth;
    orthoCamera.right = halfWidth;
    orthoCamera.top = halfHeight;
    orthoCamera.bottom = -halfHeight;
    orthoCamera.near = 0.5;
    orthoCamera.far = RAYCASTER_FAR;
    orthoCamera.position.set(lookTarget.x, ORTHO_CAMERA_HEIGHT, lookTarget.z);
    orthoCamera.up.set(0, 0, -1);
    orthoCamera.lookAt(lookTarget.x, 0, lookTarget.z);
    orthoCamera.updateProjectionMatrix();

    controls.object = orthoCamera;
    controls.target.set(lookTarget.x, 0, lookTarget.z);
    controls.enableRotate = false;
    controls.screenSpacePanning = true;
    controls.zoomToCursor = true;
    controls.mouseButtons = {
      LEFT: THREE.MOUSE.PAN,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.PAN,
    };
    controls.touches = {
      ONE: THREE.TOUCH.PAN,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    controls.update();

    this.activeCamera = orthoCamera;
    this._setOrbitPanning(false);
  }

  switchToPerspective(target?: THREE.Vector3) {
    const perspCamera = this.perspCamera;
    const controls = this.controls;

    const lookTarget = target || controls.target.clone();
    const height = PLACEMENT_CAMERA_HEIGHT;
    perspCamera.position.set(
      lookTarget.x + height * 0.4,
      height,
      lookTarget.z + height * 0.4,
    );
    this.updatePerspClipPlanes({ target: lookTarget });

    controls.object = perspCamera;
    controls.target.copy(lookTarget);
    this._applyPerspectiveControls();
    controls.update();

    this.activeCamera = perspCamera;
    this._setOrbitPanning(false);
  }

  // ── Fly mode ──────────────────────────────────────────────────────────────

  activateFlyMode(fov: number) {
    const camera = this.perspCamera;
    const controls = this.controls;

    const euler = new THREE.Euler().setFromQuaternion(camera.quaternion, "YXZ");
    this.flyState = {
      yaw: euler.y,
      pitch: euler.x,
      keys: new Set<string>(),
      dragging: false,
      active: true,
    };

    camera.fov = fov;
    camera.updateProjectionMatrix();
    this.updatePerspClipPlanes({ minNear: 0.1 });
    this.activeCamera = camera;
    controls.enabled = false;
    this._setOrbitPanning(false);

    this._emitNavigationStateChanged();
    this.dispatchEvent(new Event("flyModeChanged"));
  }

  exitFlyMode() {
    const flyState = this.flyState;
    if (flyState) {
      flyState.active = false;
      flyState.keys.clear();
      this.flyState = null;
    }

    const camera = this.perspCamera;
    camera.fov = 45;
    this.updatePerspClipPlanes();

    this.controls.enabled = true;
    this._emitNavigationStateChanged();
    this.dispatchEvent(new Event("flyModeChanged"));
  }

  setFlyFov(fov: number) {
    if (!this.flyState?.active) return;
    this.perspCamera.fov = fov;
    this.perspCamera.updateProjectionMatrix();
    this.updatePerspClipPlanes({ minNear: 0.1 });
  }

  get isFlyActive() {
    return this.flyState !== null && this.flyState.active;
  }

  get activeOrbitTool() {
    return this.orbitTool;
  }

  get isOrbitPanning() {
    return this.orbitPanning;
  }

  setOrbitTool(tool: OrbitTool) {
    if (this.orbitTool === tool) return;

    this.orbitTool = tool;
    if (this.controls.object === this.perspCamera) {
      this._applyPerspectiveControls();
      this.controls.update();
    }
    this._emitNavigationStateChanged();
  }

  // ── Scene transitions ─────────────────────────────────────────────────────

  startTransition(
    scene: SavedScene,
    opts?: { skipOverlay?: boolean },
  ): boolean {
    const perspCamera = this.perspCamera;
    const controls = this.controls;

    const activeCamera = this.activeCamera ?? perspCamera;
    const startPos = activeCamera.position.clone();
    const startTarget = controls.target.clone();
    const startFov =
      activeCamera instanceof THREE.PerspectiveCamera ? activeCamera.fov : 45;
    const endFov = scene.fov ?? 45;

    const endPos = new THREE.Vector3(
      scene.position.x,
      scene.position.y,
      scene.position.z,
    );
    const endTarget = new THREE.Vector3(
      scene.target.x,
      scene.target.y,
      scene.target.z,
    );

    if (startPos.distanceTo(endPos) < 0.1) {
      return false; // Too close — caller should call applySceneImmediate
    }

    // Neutralise fly mode
    if (this.flyState) {
      this.flyState.active = false;
      this.flyState = null;
      this._emitNavigationStateChanged();
      this.dispatchEvent(new Event("flyModeChanged"));
    }
    controls.enabled = false;
    this._setOrbitPanning(false);

    this.activeCamera = perspCamera;
    controls.object = perspCamera;

    this.transition = {
      startTime: performance.now(),
      duration: 1000,
      startPos,
      endPos,
      startTarget,
      endTarget,
      startFov,
      endFov,
      scene,
      opts,
    };

    return true;
  }

  cancelTransition() {
    this.transition = null;
  }

  get isTransitioning() {
    return this.transition !== null;
  }

  // ── Resize ────────────────────────────────────────────────────────────────

  handleResize(width: number, height: number) {
    const camera = this.perspCamera;
    camera.aspect = width / height;
    this.updatePerspClipPlanes();

    const oc = this.orthoCamera;
    if (this.activeCamera === oc) {
      const aspect = width / height;
      const halfHeight = (oc.top - oc.bottom) / 2;
      oc.left = -halfHeight * aspect;
      oc.right = halfHeight * aspect;
      oc.updateProjectionMatrix();
    }
  }

  // ── Tick ──────────────────────────────────────────────────────────────────

  /**
   * Called every animation frame.
   * Returns the current `CameraTransition` so callers can check `rawT >= 1`.
   */
  tick(delta: number, showOverlay: boolean): CameraTransition | null {
    const camera = this.perspCamera;
    const controls = this.controls;

    // ── Camera transition ───────────────────────────────────────────────────
    const transition = this.transition;
    if (transition) {
      const elapsed = performance.now() - transition.startTime;
      const rawT = Math.min(elapsed / transition.duration, 1);
      const t = rawT * rawT * (3 - 2 * rawT); // smooth-step

      camera.position.lerpVectors(transition.startPos, transition.endPos, t);
      controls.target.lerpVectors(
        transition.startTarget,
        transition.endTarget,
        t,
      );
      camera.fov =
        transition.startFov + (transition.endFov - transition.startFov) * t;
      camera.updateProjectionMatrix();
      camera.lookAt(controls.target);
      this.updatePerspClipPlanes({ target: controls.target });

      if (rawT >= 1) {
        const finished = transition;
        this.transition = null;
        this.dispatchEvent(
          Object.assign(new Event("transitionEnd"), { scene: finished.scene, opts: finished.opts }),
        );
      }

      return transition;
    }

    // ── Fly mode or orbit ───────────────────────────────────────────────────
    if (!showOverlay) {
      const flyState = this.flyState;
      if (flyState && flyState.active) {
        const qYaw = new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(0, 1, 0),
          flyState.yaw,
        );
        const qPitch = new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(1, 0, 0),
          flyState.pitch,
        );
        camera.quaternion.multiplyQuaternions(qYaw, qPitch);

        const k = flyState.keys;
        const sprint = k.has("shift");
        const SPEED = sprint ? 120 : 30;
        const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(
          camera.quaternion,
        );
        const right = new THREE.Vector3(1, 0, 0).applyQuaternion(
          camera.quaternion,
        );
        const up = new THREE.Vector3(0, 1, 0);
        const move = new THREE.Vector3();
        if (k.has("w") || k.has("arrowup")) move.addScaledVector(forward, 1);
        if (k.has("s") || k.has("arrowdown"))
          move.addScaledVector(forward, -1);
        if (k.has("a") || k.has("arrowleft")) move.addScaledVector(right, -1);
        if (k.has("d") || k.has("arrowright"))
          move.addScaledVector(right, 1);
        if (k.has("q") || k.has(" ")) move.addScaledVector(up, 1);
        if (k.has("e")) move.addScaledVector(up, -1);
        if (move.lengthSq() > 0) {
          move.normalize().multiplyScalar(SPEED * delta);
          camera.position.add(move);
        }
        this.updatePerspClipPlanes({ minNear: 0.1 });
      } else {
        controls.update();
        this.updatePerspClipPlanes({ target: controls.target });
      }
    }

    return null;
  }

  // ── Cleanup ───────────────────────────────────────────────────────────────

  dispose() {
    this._unbindOrbitControlListeners();
    this._unbindFlyInputListeners();
  }

  // ── Private ───────────────────────────────────────────────────────────────

  private _bindFlyInputListeners() {
    const onMouseDown = (e: MouseEvent) => {
      if (!this.flyState?.active || e.button !== 0) return;
      this.flyState.dragging = true;
    };
    const onMouseUp = (e: MouseEvent) => {
      if (e.button !== 0) return;
      if (this.flyState) this.flyState.dragging = false;
    };
    const onMouseMove = (e: MouseEvent) => {
      const fs = this.flyState;
      if (!fs?.active || !fs.dragging) return;
      fs.yaw -= e.movementX * FLY_LOOK_SENSITIVITY;
      fs.pitch -= e.movementY * FLY_LOOK_SENSITIVITY;
      fs.pitch = Math.max(-Math.PI / 2 + 0.01, Math.min(Math.PI / 2 - 0.01, fs.pitch));
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (!this.flyState?.active) return;
      this.flyState.keys.add(e.key.toLowerCase());
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (!this.flyState) return;
      this.flyState.keys.delete(e.key.toLowerCase());
    };

    this._mouseHandlers = { down: onMouseDown, up: onMouseUp, move: onMouseMove, keydown: onKeyDown, keyup: onKeyUp };

    window.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mouseup", onMouseUp);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
  }

  private _bindOrbitControlListeners() {
    const onStart = () => {
      const state = (this.controls as OrbitControls & { state: number }).state;
      const nextPanning = state === 2 || state === 4 || state === 5;
      this._setOrbitPanning(nextPanning);
    };
    const onEnd = () => {
      this._setOrbitPanning(false);
    };

    this._orbitControlHandlers = { start: onStart, end: onEnd };
    this.controls.addEventListener("start", onStart);
    this.controls.addEventListener("end", onEnd);
  }

  private _unbindOrbitControlListeners() {
    if (!this._orbitControlHandlers) return;
    const handlers = this._orbitControlHandlers;
    this.controls.removeEventListener("start", handlers.start);
    this.controls.removeEventListener("end", handlers.end);
    this._orbitControlHandlers = null;
  }

  private _unbindFlyInputListeners() {
    if (!this._mouseHandlers) return;
    const h = this._mouseHandlers;
    window.removeEventListener("mousedown", h.down);
    window.removeEventListener("mouseup", h.up);
    window.removeEventListener("mousemove", h.move);
    window.removeEventListener("keydown", h.keydown);
    window.removeEventListener("keyup", h.keyup);
    this._mouseHandlers = null;
  }

  private _applyPerspectiveControls() {
    const controls = this.controls;

    controls.enableRotate = true;
    controls.zoomToCursor = false;
    controls.minPolarAngle = 0;
    controls.maxPolarAngle = Math.PI / 2;
    controls.mouseButtons =
      this.orbitTool === "hand"
        ? {
            LEFT: THREE.MOUSE.PAN,
            MIDDLE: THREE.MOUSE.DOLLY,
            RIGHT: THREE.MOUSE.ROTATE,
          }
        : {
            LEFT: THREE.MOUSE.ROTATE,
            MIDDLE: THREE.MOUSE.DOLLY,
            RIGHT: THREE.MOUSE.PAN,
          };
    controls.touches =
      this.orbitTool === "hand"
        ? {
            ONE: THREE.TOUCH.PAN,
            TWO: THREE.TOUCH.DOLLY_PAN,
          }
        : {
            ONE: THREE.TOUCH.ROTATE,
            TWO: THREE.TOUCH.DOLLY_PAN,
          };
  }

  private _setOrbitPanning(next: boolean) {
    if (this.orbitPanning === next) return;
    this.orbitPanning = next;
    this._emitNavigationStateChanged();
  }

  private _emitNavigationStateChanged() {
    this.dispatchEvent(new Event("navigationStateChanged"));
  }
}
