import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";

import {
  PLACEMENT_CLIP_RADIUS,
  PLACEMENT_ORTHO_PADDING,
  RAYCASTER_FAR,
  VIEWPORT_GAP,
} from "@/constants";

// ── Types ──────────────────────────────────────────────────────────────────────

export type ViewportIndex = 0 | 1 | 2 | 3;

export type ViewportDef = {
  /** Label shown in the viewport corner */
  label: string;
  /** Axis letters shown in the corner (e.g. "XZ") */
  axes: string;
  camera: THREE.Camera;
  /** Pixel rect – updated on resize */
  rect: { x: number; y: number; w: number; h: number };
};

// ── Helpers ────────────────────────────────────────────────────────────────────

function makeOrtho(): THREE.OrthographicCamera {
  return new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, RAYCASTER_FAR);
}

// ── ViewportManager ────────────────────────────────────────────────────────────

/**
 * Manages the 4-viewport split used during model placement:
 *
 * | 0  Top (XZ)  | 1  Front (XY) |
 * | 2  Side (ZY) | 3  Perspective |
 *
 * The three ortho cameras are axis-aligned and centred on the model.
 * The perspective camera orbits freely.
 * Terrain is clipped to a PLACEMENT_CLIP_RADIUS box around the model.
 */
export class ViewportManager {
  active = false;

  // ── Cameras ────────────────────────────────────────────────────────────
  private topCam = makeOrtho();
  private frontCam = makeOrtho();
  private sideCam = makeOrtho();
  private perspCam: THREE.PerspectiveCamera;

  // ── Viewport definitions ───────────────────────────────────────────────
  viewports: ViewportDef[];

  // ── Clipping ───────────────────────────────────────────────────────────
  private clipPlanes: THREE.Plane[] = [];

  // ── Perspective orbit controls for viewport 3 ─────────────────────────
  perspOrbit: OrbitControls | null = null;

  // ── TransformControls ──────────────────────────────────────────────────
  transformControls: TransformControls | null = null;
  /** Fired when TransformControls moves the model */
  onTransformChange?: (position: THREE.Vector3) => void;

  // ── Internal ───────────────────────────────────────────────────────────
  private renderer: THREE.WebGLRenderer;
  private canvasW = 1;
  private canvasH = 1;
  /** Which viewport the pointer is currently over (or null) */
  private _hoveredViewport: ViewportIndex | null = null;
  /** Background colour used to draw viewport gaps */
  private gapColor = new THREE.Color("#1a1a1a");

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;

    // Perspective camera for viewport 3
    this.perspCam = new THREE.PerspectiveCamera(50, 1, 0.5, RAYCASTER_FAR);

    this.viewports = [
      {
        label: "Top",
        axes: "XZ",
        camera: this.topCam,
        rect: { x: 0, y: 0, w: 1, h: 1 },
      },
      {
        label: "Front",
        axes: "XY",
        camera: this.frontCam,
        rect: { x: 0, y: 0, w: 1, h: 1 },
      },
      {
        label: "Right",
        axes: "ZY",
        camera: this.sideCam,
        rect: { x: 0, y: 0, w: 1, h: 1 },
      },
      {
        label: "3D",
        axes: "XYZ",
        camera: this.perspCam,
        rect: { x: 0, y: 0, w: 1, h: 1 },
      },
    ];

    // Build 6 clipping planes (box)
    // +X, -X, +Y, -Y, +Z, -Z  (normals point inward)
    this.clipPlanes = [
      new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0),
      new THREE.Plane(new THREE.Vector3(1, 0, 0), 0),
      new THREE.Plane(new THREE.Vector3(0, -1, 0), 0),
      new THREE.Plane(new THREE.Vector3(0, 1, 0), 0),
      new THREE.Plane(new THREE.Vector3(0, 0, -1), 0),
      new THREE.Plane(new THREE.Vector3(0, 0, 1), 0),
    ];
  }

  // ── Activate / deactivate ──────────────────────────────────────────────

  activate(
    modelPos: THREE.Vector3,
    scene: THREE.Scene,
    domElement: HTMLCanvasElement,
  ) {
    this.active = true;

    // Position cameras around model
    this._positionCameras(modelPos);

    // Set up clipping
    this._updateClipPlanes(modelPos);
    this.renderer.clippingPlanes = this.clipPlanes;
    this.renderer.localClippingEnabled = true;

    // Create perspective orbit controls for viewport 3
    if (!this.perspOrbit) {
      this.perspOrbit = new OrbitControls(this.perspCam, domElement);
      this.perspOrbit.enableDamping = false;
      this.perspOrbit.rotateSpeed = 0.5;
      this.perspOrbit.screenSpacePanning = true;
      this.perspOrbit.maxPolarAngle = Math.PI / 2;
      this.perspOrbit.minDistance = 1;
      this.perspOrbit.maxDistance = 500;
    }
    this.perspOrbit.target.copy(modelPos);
    this.perspOrbit.enabled = true;
    this.perspOrbit.update();

    // Create TransformControls (translate mode)
    if (!this.transformControls) {
      const tc = new TransformControls(this.perspCam, domElement);
      tc.setMode("translate");
      tc.setSize(0.8);
      tc.addEventListener("dragging-changed", (event: any) => {
        if (this.perspOrbit) this.perspOrbit.enabled = !event.value;
      });
      tc.addEventListener("change", () => {
        // Sync wrapper position back
        if (this.transformControls?.object) {
          this.onTransformChange?.(this.transformControls.object.position.clone());
        }
      });
      scene.add(tc.getHelper());
      // Prevent clipping planes from hiding the gizmo arrows
      tc.getHelper().traverse((child: THREE.Object3D) => {
        const mesh = child as THREE.Mesh;
        if (mesh.isMesh || (mesh as any).isLine || (mesh as any).isLine2) {
          const mat = mesh.material;
          if (mat) {
            const mats = Array.isArray(mat) ? mat : [mat];
            for (const m of mats) {
              (m as THREE.Material).clippingPlanes = [];
            }
          }
        }
      });

      // Monkey-patch _getPointer so TransformControls calculates NDC
      // relative to the active viewport rect, not the full canvas.
      // Also switch the TC camera to the viewport's camera on every pointer event.
      const self = this;
      (tc as any)._getPointer = function (event: PointerEvent) {
        const vpHit = self.getViewportAtPoint(event.clientX, event.clientY);
        if (vpHit) {
          // Switch camera to the viewport the pointer is in
          tc.camera = vpHit.camera;
          self._hoveredViewport = vpHit.index;
          return { x: vpHit.ndc.x, y: vpHit.ndc.y, button: event.button };
        }
        // Fallback: full-canvas NDC
        const canvasRect = domElement.getBoundingClientRect();
        return {
          x: ((event.clientX - canvasRect.left) / canvasRect.width) * 2 - 1,
          y: -((event.clientY - canvasRect.top) / canvasRect.height) * 2 + 1,
          button: event.button,
        };
      };

      this.transformControls = tc;
    }

    // Resize to compute viewport rects
    this.resize(this.canvasW, this.canvasH);
  }

  deactivate(scene: THREE.Scene) {
    this.active = false;

    // Remove clipping
    this.renderer.clippingPlanes = [];

    // Reset renderer viewport/scissor to full canvas
    this.renderer.setViewport(0, 0, this.canvasW, this.canvasH);
    this.renderer.setScissor(0, 0, this.canvasW, this.canvasH);
    this.renderer.setScissorTest(false);

    // Disable perspective orbit
    if (this.perspOrbit) {
      this.perspOrbit.enabled = false;
    }

    // Detach and remove TransformControls
    if (this.transformControls) {
      this.transformControls.detach();
      const helper = this.transformControls.getHelper();
      if (helper.parent) scene.remove(helper);
      this.transformControls.dispose();
      this.transformControls = null;
    }

    this._hoveredViewport = null;
  }

  /** Exempt all materials in an object tree from global clipping planes. */
  exemptFromClipping(object: THREE.Object3D) {
    object.traverse((child: THREE.Object3D) => {
      const mesh = child as THREE.Mesh;
      if ((mesh.isMesh || (mesh as any).isLine) && mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) (m as THREE.Material).clippingPlanes = [];
      }
    });
  }

  // ── Attach / detach model wrapper to TransformControls ─────────────────

  attachModel(wrapper: THREE.Group) {
    if (this.transformControls) {
      this.transformControls.attach(wrapper);
    }
    // Exempt model materials from global clipping planes
    wrapper.traverse((child: THREE.Object3D) => {
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh && mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          (m as THREE.Material).clippingPlanes = [];
        }
      }
    });
  }

  detachModel() {
    if (this.transformControls) {
      this.transformControls.detach();
    }
  }

  // ── Resize ─────────────────────────────────────────────────────────────

  resize(canvasW: number, canvasH: number, leftOffset = 0) {
    this.canvasW = canvasW;
    this.canvasH = canvasH;
    if (!this.active) return;

    // Usable width excludes the sidebar on the left
    const usableW = canvasW - leftOffset;
    const gap = VIEWPORT_GAP;
    const halfW = Math.floor((usableW - gap) / 2);
    const halfH = Math.floor((canvasH - gap) / 2);

    // Layout (GL coords — origin bottom-left of canvas):
    //  top-left=0  top-right=1
    //  bot-left=2  bot-right=3
    // All rects are offset by leftOffset so they start past the sidebar.
    this.viewports[0].rect = { x: leftOffset,              y: halfH + gap, w: halfW, h: canvasH - halfH - gap };
    this.viewports[1].rect = { x: leftOffset + halfW + gap, y: halfH + gap, w: usableW - halfW - gap, h: canvasH - halfH - gap };
    this.viewports[2].rect = { x: leftOffset,              y: 0,           w: halfW, h: halfH };
    this.viewports[3].rect = { x: leftOffset + halfW + gap, y: 0,           w: usableW - halfW - gap, h: halfH };

    // Update perspective camera aspect
    const r3 = this.viewports[3].rect;
    this.perspCam.aspect = r3.w / Math.max(r3.h, 1);
    this.perspCam.updateProjectionMatrix();
  }

  /**
   * Traverse entire scene and set clippingPlanes = [] on every material
   * that is NOT part of the tile tree. This must be called whenever new
   * materials are created (e.g. polygon rebuild, gizmo rebuild).
   */
  exemptNonTilesFromClipping(scene: THREE.Scene, tileRoot: THREE.Object3D | null) {
    const tileSet = new Set<THREE.Object3D>();
    if (tileRoot) {
      tileRoot.traverse((c) => tileSet.add(c));
    }

    scene.traverse((child) => {
      if (tileSet.has(child)) return;
      const mesh = child as THREE.Mesh;
      if (mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if ((m as THREE.Material).clippingPlanes !== this._emptyClipArray) {
            (m as THREE.Material).clippingPlanes = this._emptyClipArray;
          }
        }
      }
    });
  }

  private _emptyClipArray: THREE.Plane[] = [];

  // ── Render all 4 viewports ─────────────────────────────────────────────

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
    if (!this.active) return;

    const autoClear = renderer.autoClear;
    renderer.autoClear = false;

    // Clear entire canvas with gap colour
    renderer.setViewport(0, 0, this.canvasW, this.canvasH);
    renderer.setScissor(0, 0, this.canvasW, this.canvasH);
    renderer.setScissorTest(true);
    renderer.setClearColor(this.gapColor, 1);
    renderer.clear(true, true, true);

    for (let i = 0; i < 4; i++) {
      const vp = this.viewports[i];
      const { x, y, w, h } = vp.rect;

      // Update TransformControls camera to match the hovered viewport
      // (so the gizmo renders correctly in each view)
      renderer.setViewport(x, y, w, h);
      renderer.setScissor(x, y, w, h);
      renderer.setScissorTest(true);

      // Set a slightly different BG for the viewports to distinguish from gap
      renderer.setClearColor(0x222222, 1);
      renderer.clear(true, true, true);

      renderer.render(scene, vp.camera);
    }

    renderer.setScissorTest(false);
    renderer.autoClear = autoClear;
  }

  // ── Update cameras to track model ──────────────────────────────────────

  /**
   * Called every frame (or on model move).
   * Ortho cameras are FIXED — they do not follow the model.
   * Only clipping planes and perspOrbit target are updated.
   */
  updateCameras(modelPos: THREE.Vector3, _modelBbox?: THREE.Box3) {
    if (!this.active) return;

    // Only update clipping planes to keep terrain cropped around the model
    this._updateClipPlanes(modelPos);

    // Perspective orbit target follows model so the user can orbit around it
    if (this.perspOrbit) {
      this.perspOrbit.target.copy(modelPos);
      // Don't call update() here — it's called in the render loop
    }
  }

  // ── Hit-testing: which viewport is the pointer in? ─────────────────────

  /**
   * Given a pointer event (clientX/clientY), returns the viewport index
   * and the camera for that viewport, or null if outside all viewports.
   */
  getViewportAtPoint(
    clientX: number,
    clientY: number,
  ): { index: ViewportIndex; camera: THREE.Camera; ndc: THREE.Vector2 } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const px = clientX - rect.left;
    // Convert from CSS top-down to GL bottom-up
    const py = rect.height - (clientY - rect.top);

    for (let i = 0; i < 4; i++) {
      const vp = this.viewports[i];
      const { x, y, w, h } = vp.rect;
      if (px >= x && px < x + w && py >= y && py < y + h) {
        // NDC relative to this viewport
        const ndcX = ((px - x) / w) * 2 - 1;
        const ndcY = ((py - y) / h) * 2 - 1;
        return {
          index: i as ViewportIndex,
          camera: vp.camera,
          ndc: new THREE.Vector2(ndcX, ndcY),
        };
      }
    }
    return null;
  }

  /** Track which viewport pointer is hovering for TransformControls camera switching */
  updateHoveredViewport(clientX: number, clientY: number) {
    const hit = this.getViewportAtPoint(clientX, clientY);
    const idx = hit?.index ?? null;
    if (idx !== this._hoveredViewport && this.transformControls && hit) {
      this._hoveredViewport = idx;
      this.transformControls.camera = hit.camera;
    }
  }

  get hoveredViewportIndex(): ViewportIndex | null {
    return this._hoveredViewport;
  }

  // ── Cleanup ────────────────────────────────────────────────────────────

  dispose(scene: THREE.Scene) {
    if (this.transformControls) {
      this.transformControls.detach();
      const helper = this.transformControls.getHelper();
      if (helper.parent) scene.remove(helper);
      this.transformControls.dispose();
      this.transformControls = null;
    }
    if (this.perspOrbit) {
      this.perspOrbit.dispose();
      this.perspOrbit = null;
    }
    this.renderer.clippingPlanes = [];
    this.active = false;
  }

  // ── Private ────────────────────────────────────────────────────────────

  /**
   * Called once on activate. Sets ortho cameras at a fixed position centred
   * on the initial model position. They never move after this — the model
   * moves through the view.
   */
  private _positionCameras(modelPos: THREE.Vector3, modelBbox?: THREE.Box3) {
    const R = PLACEMENT_CLIP_RADIUS; // 50 m — half the visible region

    // Compute a tight frustum half-size: show R metres either side of the model.
    // Use the model bounding box height for the vertical (Y) cameras.
    let halfXZ = R;
    let halfY  = R;
    if (modelBbox && !modelBbox.isEmpty()) {
      const size = modelBbox.getSize(new THREE.Vector3());
      // Give 20 % headroom around the model, but never smaller than R
      halfXZ = Math.max(Math.max(size.x, size.z) * 0.7 + 5, R);
      halfY  = Math.max(size.y * 0.7 + 5, 20);
    }

    // ── Viewport 0: Top-down — looking -Y (XZ plane) ──────────────────────
    const top = this.topCam;
    const topAspect = this.viewports[0].rect.w / Math.max(this.viewports[0].rect.h, 1);
    top.left   = -halfXZ * topAspect;
    top.right  =  halfXZ * topAspect;
    top.top    =  halfXZ;
    top.bottom = -halfXZ;
    top.near   = 1;
    top.far    = RAYCASTER_FAR;
    top.position.set(modelPos.x, modelPos.y + R * 4, modelPos.z);
    top.up.set(0, 0, -1);
    top.lookAt(modelPos.x, modelPos.y, modelPos.z);
    top.updateProjectionMatrix();

    // ── Viewport 1: Front — looking -Z (XY plane) ─────────────────────────
    const front = this.frontCam;
    const frontAspect = this.viewports[1].rect.w / Math.max(this.viewports[1].rect.h, 1);
    const frontHalfH  = halfY;
    const frontHalfW  = Math.max(halfXZ, frontHalfH * frontAspect);
    front.left   = -frontHalfW;
    front.right  =  frontHalfW;
    front.top    =  frontHalfH;
    front.bottom = -frontHalfH;
    front.near   = 1;
    front.far    = RAYCASTER_FAR;
    front.position.set(modelPos.x, modelPos.y, modelPos.z + R * 4);
    front.up.set(0, 1, 0);
    front.lookAt(modelPos.x, modelPos.y, modelPos.z);
    front.updateProjectionMatrix();

    // ── Viewport 2: Right side — looking +X (ZY plane) ───────────────────
    const side = this.sideCam;
    const sideAspect = this.viewports[2].rect.w / Math.max(this.viewports[2].rect.h, 1);
    const sideHalfH  = halfY;
    const sideHalfW  = Math.max(halfXZ, sideHalfH * sideAspect);
    side.left   = -sideHalfW;
    side.right  =  sideHalfW;
    side.top    =  sideHalfH;
    side.bottom = -sideHalfH;
    side.near   = 1;
    side.far    = RAYCASTER_FAR;
    side.position.set(modelPos.x + R * 4, modelPos.y, modelPos.z);
    side.up.set(0, 1, 0);
    side.lookAt(modelPos.x, modelPos.y, modelPos.z);
    side.updateProjectionMatrix();

    // ── Viewport 3: Perspective — initial position only ───────────────────
    this.perspCam.position.set(
      modelPos.x + R * 0.8,
      modelPos.y + R * 0.6,
      modelPos.z + R * 0.8,
    );
    this.perspCam.lookAt(modelPos);
    this.perspCam.updateProjectionMatrix();
  }

  private _updateClipPlanes(center: THREE.Vector3) {
    const R = PLACEMENT_CLIP_RADIUS;
    // +X face: normal (-1,0,0), constant = center.x + R
    this.clipPlanes[0].set(new THREE.Vector3(-1, 0, 0), center.x + R);
    // -X face: normal (1,0,0), constant = -center.x + R
    this.clipPlanes[1].set(new THREE.Vector3(1, 0, 0), -center.x + R);
    // +Y face: normal (0,-1,0), constant = center.y + R * 2 (generous vertical)
    this.clipPlanes[2].set(new THREE.Vector3(0, -1, 0), center.y + R * 2);
    // -Y face: normal (0,1,0), constant = -center.y + R
    this.clipPlanes[3].set(new THREE.Vector3(0, 1, 0), -(center.y - R));
    // +Z face: normal (0,0,-1), constant = center.z + R
    this.clipPlanes[4].set(new THREE.Vector3(0, 0, -1), center.z + R);
    // -Z face: normal (0,0,1), constant = -center.z + R
    this.clipPlanes[5].set(new THREE.Vector3(0, 0, 1), -center.z + R);
  }
}
