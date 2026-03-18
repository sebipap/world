import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { EXRLoader } from "three/examples/jsm/loaders/EXRLoader.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { SSAOPass } from "three/examples/jsm/postprocessing/SSAOPass.js";

import {
  DEFAULT_HDRI_BLUR,
  DEFAULT_HDRI_INTENSITY,
  DEFAULT_HEIGHT,
  DEFAULT_TONE_MAPPING_EXPOSURE,
  MIN_CAMERA_ABOVE_TERRAIN,
  ORTHO_CAMERA_HEIGHT,
  RAYCASTER_FAR,
} from "@/constants";
import { disposeObjectContent } from "@/lib/scene";
import { getMaterialSlotIdFromIntersection } from "@/lib/materials";
import type { EditorPhase, GizmoAction, SavedScene } from "@/types";

import { createGrassTexture } from "@/lib/textures";

import { CameraManager } from "./CameraManager";
import { GizmoTool } from "./GizmoTool";
import { PolygonTool, type PolygonToolConfig } from "./PolygonTool";
import { TerrainMaskSystem } from "./TerrainMaskSystem";
import { TileManager, getTerrainHeightAt } from "./TileManager";
import { PlacementControls } from "./PlacementControls";

// ── Shared raycaster (module-level, never GC'd) ───────────────────────────
const _sharedRaycaster = new THREE.Raycaster();

type HdriSettings = {
  enabled: boolean;
  background: boolean;
  intensity: number;
  blur: number;
};

export type SceneEngineOptions = {
  mountNode: HTMLElement;
  googleApiKey: string;
  earthDetail: number;
  onEarthInfoChange: ConstructorParameters<typeof TileManager>[0]["onEarthInfoChange"];
  onLoadPhaseChange: ConstructorParameters<typeof TileManager>[0]["onLoadPhaseChange"];
  onLoadProgressChange: ConstructorParameters<typeof TileManager>[0]["onLoadProgressChange"];
  onFrozen: ConstructorParameters<typeof TileManager>[0]["onFrozen"];
  /** Called whenever editorPhase, gizmoHoverType, or other engine state changes that React cares about. */
  onStateChange: (state: SceneEngineState) => void;
  /** Called when a camera scene transition finishes. */
  onTransitionEnd: (scene: SavedScene, opts?: { skipOverlay?: boolean }) => void;
  /** Called when the engine has finished loading the HDRI / initial assets and is ready. */
  onEngineReady?: () => void;
  /** Called when the model position changes (e.g. from TransformControls drag). */
  onModelPositionChange?: (y: number) => void;
  /** Called when the user clicks a material-bearing surface on the model. */
  onModelSurfacePick?: (slotId: string | null) => void;
};

export type SceneEngineState = {
  editorPhase: EditorPhase;
  gizmoHoverType: GizmoAction;
  flyActive: boolean;
  polygonClosed: boolean;
  polygonVertexCount: number;
};

/**
 * Owns the entire Three.js scene lifecycle:
 *   - renderer, scene, cameras, controls, lights, post-processing
 *   - animation loop
 *   - all Three.js subsystems (tiles, polygon, gizmo, terrain mask)
 *
 * React interacts with it only through the stable public API; the engine
 * fires `onStateChange` whenever its state changes so React can re-render.
 */
export class SceneEngine {
  // ── Three.js core ──────────────────────────────────────────────────────
  readonly scene: THREE.Scene;
  readonly renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private renderPass: RenderPass;
  private ssaoPass: SSAOPass;
  private sunLight: THREE.DirectionalLight;
  private envTexture: THREE.Texture | null = null;
  private cleanupUrls: string[] = [];
  private frameId = 0;
  private lastFrameTime = performance.now();
  private earthInfoThrottle = 0;
  private hdriSettings: HdriSettings = {
    enabled: true,
    background: true,
    intensity: DEFAULT_HDRI_INTENSITY,
    blur: DEFAULT_HDRI_BLUR,
  };
  private shadowBounds = new THREE.Box3();
  private shadowCenter = new THREE.Vector3();
  private shadowSize = new THREE.Vector3();

  // ── Sub-systems ────────────────────────────────────────────────────────
  readonly cameraManager: CameraManager;
  readonly terrainMask: TerrainMaskSystem;
  readonly polygonTool: PolygonTool;
  readonly gizmoTool: GizmoTool;
  readonly tileManager: TileManager;
  readonly placementControls: PlacementControls;

  // ── Model ──────────────────────────────────────────────────────────────
  modelWrapper: THREE.Group | null = null;
  rawModel: THREE.Object3D | null = null;
  modelHeightOffset = 0;
  /** Terrain surface Y at the model's XZ position — used as reference for absolute height offset */
  private _terrainBaseY = 0;

  // ── Infinite grass plane (shown when no Google Earth geometry) ────────
  private _grassPlane: THREE.Mesh | null = null;
  private _grassTexture: THREE.CanvasTexture | null = null;

  // ── Editor state ───────────────────────────────────────────────────────
  private _editorPhase: EditorPhase = "idle";
  private _showRenderOverlay = false;
  private _tileCameraOverride: THREE.Camera | null = null;

  get editorPhase() { return this._editorPhase; }
  get showRenderOverlay() { return this._showRenderOverlay; }

  private opts: SceneEngineOptions;

  // ── Pointer event state (managed inside engine) ────────────────────────
  private pointerStart = { x: 0, y: 0 };
  private pointerIsDown = false;

  constructor(opts: SceneEngineOptions) {
    this.opts = opts;
    const { mountNode } = opts;

    // ── Scene ──────────────────────────────────────────────────────────
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#05070d");
    scene.fog = new THREE.Fog("#b0c4d8", 0.01, 10000);
    this.scene = scene;

    // ── Cameras ────────────────────────────────────────────────────────
    const camera = new THREE.PerspectiveCamera(
      45,
      mountNode.clientWidth / mountNode.clientHeight,
      0.5,
      RAYCASTER_FAR,
    );
    camera.position.set(0, DEFAULT_HEIGHT, DEFAULT_HEIGHT * 0.6);

    const orthoCamera = new THREE.OrthographicCamera(
      -1, 1, 1, -1, 0.5, RAYCASTER_FAR,
    );
    orthoCamera.position.set(0, ORTHO_CAMERA_HEIGHT, 0);
    orthoCamera.up.set(0, 0, -1);
    orthoCamera.lookAt(0, 0, 0);

    // ── Renderer ────────────────────────────────────────────────────────
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      logarithmicDepthBuffer: true,
      powerPreference: "high-performance",
      preserveDrawingBuffer: true,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = DEFAULT_TONE_MAPPING_EXPOSURE;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mountNode.appendChild(renderer.domElement);
    this.renderer = renderer;

    // ── Controls ────────────────────────────────────────────────────────
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.screenSpacePanning = true;
    controls.target.set(0, 0, 0);
    controls.minDistance = 5;
    controls.maxDistance = 500000;
    controls.maxPolarAngle = Math.PI / 2;
    controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.PAN,
    };

    // ── CameraManager ───────────────────────────────────────────────────
    this.cameraManager = new CameraManager(camera, orthoCamera, controls, renderer);
    this.cameraManager.updatePerspClipPlanes({ target: new THREE.Vector3(0, 0, 0) });

    this.cameraManager.addEventListener("transitionEnd", (e: Event) => {
      const { scene: targetScene, opts: targetOpts } = e as Event & { scene: SavedScene; opts?: { skipOverlay?: boolean } };
      opts.onTransitionEnd(targetScene, targetOpts);
    });

    // ── Lights ──────────────────────────────────────────────────────────
    const hemiLight = new THREE.HemisphereLight("#cfe3ff", "#3a3025", 0.55);
    const ambientLight = new THREE.AmbientLight("#fff8ef", 0.08);
    const sunLight = new THREE.DirectionalLight("#fff3de", 2.0);
    sunLight.position.set(50, 80, 30);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(4096, 4096);
    sunLight.shadow.camera.near = 0.5;
    sunLight.shadow.camera.far = 500;
    sunLight.shadow.camera.left = -60;
    sunLight.shadow.camera.right = 60;
    sunLight.shadow.camera.top = 60;
    sunLight.shadow.camera.bottom = -60;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.03;
    this.sunLight = sunLight;
    scene.add(hemiLight, ambientLight, sunLight, sunLight.target);

    // ── Infinite grass plane (visible before/without Google Earth tiles) ─
    this._showGrassPlane();

    // ── HDRI ────────────────────────────────────────────────────────────
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    new EXRLoader().load("/citrus_orchard_puresky_4k.exr", (texture) => {
      texture.mapping = THREE.EquirectangularReflectionMapping;
      const envMap = pmrem.fromEquirectangular(texture).texture;
      this.envTexture = envMap;
      this.applyHdriSettings(this.hdriSettings);
      texture.dispose();
      pmrem.dispose();
      opts.onEngineReady?.();
    });

    // ── Post-processing ─────────────────────────────────────────────────
    const composer = new EffectComposer(renderer);
    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);
    const ssaoPass = new SSAOPass(scene, camera, 1, 1);
    ssaoPass.kernelRadius = 8;
    ssaoPass.minDistance = 0.005;
    ssaoPass.maxDistance = 0.1;
    composer.addPass(ssaoPass);
    composer.addPass(new OutputPass());
    this.composer = composer;
    this.renderPass = renderPass;
    this.ssaoPass = ssaoPass;

    // ── Sub-systems ─────────────────────────────────────────────────────
    this.terrainMask = new TerrainMaskSystem();
    this.polygonTool = new PolygonTool(scene, _sharedRaycaster);
    this.gizmoTool = new GizmoTool(scene);
    this.placementControls = new PlacementControls();

    this.tileManager = new TileManager({
      apiKey: opts.googleApiKey,
      renderer,
      scene,
      earthDetail: opts.earthDetail,
      onMesh: (mesh) => this.terrainMask.register(mesh),
      onLoadPhaseChange: opts.onLoadPhaseChange,
      onLoadProgressChange: opts.onLoadProgressChange,
      onEarthInfoChange: opts.onEarthInfoChange,
      onFrozen: (terrainY, autoHeight) => {
        // Hide the infinite grass plane — real Google Earth geometry is now loaded
        this._hideGrassPlane();
        camera.position.set(0, autoHeight, autoHeight * 0.6);
        controls.target.set(0, terrainY, 0);
        controls.enabled = true;
        controls.maxDistance = 2000;
        opts.onFrozen(terrainY, autoHeight);
      },
    });
    this.tileManager.addEventListener("tilesCreated", (e: Event) => {
      const { tiles } = e as Event & { tiles: THREE.Object3D };
      this.terrainMask.register(tiles);
    });

    // ── Pointer events ───────────────────────────────────────────────────
    this._bindPointerEvents();

    // ── Resize observer ─────────────────────────────────────────────────
    const onResize = () => this._handleResize(mountNode);
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(mountNode);
    window.addEventListener("resize", onResize);
    this._handleResize(mountNode);
    (this as any)._onResize = onResize;

    // ── Animation loop ───────────────────────────────────────────────────
    this._animate();

    // Store for cleanup
    (this as any)._resizeObserver = resizeObserver;
    (this as any)._mountNode = mountNode;
  }

  // ── Public API ────────────────────────────────────────────────────────────

  setEditorPhase(phase: EditorPhase) {
    this._editorPhase = phase;
    this.polygonTool.setConfig({ editorPhase: phase });
    this._emitState();
  }

  setShowRenderOverlay(value: boolean) {
    this._showRenderOverlay = value;
  }

  setEarthDetail(multiplier: number) {
    this.tileManager.setGeometricErrorMultiplier(multiplier);
  }

  applyHdriSettings(opts: {
    enabled: boolean;
    background: boolean;
    intensity: number;
    blur: number;
  }) {
    this.hdriSettings = { ...opts };

    const scene = this.scene;
    const envMap = this.envTexture;

    if (opts.enabled && envMap) {
      scene.environment = envMap;
      scene.environmentIntensity = opts.intensity;
      scene.background = opts.background ? envMap : new THREE.Color("#05070d");
      scene.backgroundIntensity = opts.intensity;
      scene.backgroundBlurriness = opts.blur;
    } else {
      scene.environment = null;
      scene.background = new THREE.Color("#05070d");
      scene.backgroundIntensity = 1.0;
      scene.backgroundBlurriness = 0.0;
      scene.environmentIntensity = 0.0;
    }

    this.tileManager.refreshMaterialLighting();
  }

  setToneMappingExposure(value: number) {
    this.renderer.toneMappingExposure = value;
  }

  setPolygonConfig(cfg: Partial<PolygonToolConfig>) {
    this.polygonTool.setConfig(cfg);
  }

  refreshModelMaterials() {
    const model = this.rawModel;
    if (!model) return;

    this.terrainMask.register(model);
    model.traverse((child) => {
      const mesh = child as THREE.Mesh & {
        material?: THREE.Material | THREE.Material[];
      };
      if (!mesh.isMesh || !mesh.material) return;

      mesh.castShadow = true;
      mesh.receiveShadow = true;

      const materials = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material];
      materials.forEach((material) => {
        material.clippingPlanes = [];
        material.needsUpdate = true;
      });
    });

    if (this._editorPhase === "placing_building" && this.modelWrapper) {
      this.gizmoTool.rebuild(this.modelWrapper);
    }
  }

  updateTerrainMask() {
    const { polygonTool, terrainMask } = this;
    const enabled = polygonTool.closed && polygonTool.vertices.length >= 3;
    terrainMask.updateUniforms(polygonTool.vertices, enabled);
  }

  removeModel() {
    const scene = this.scene;
    const wrapper = this.modelWrapper;
    if (!scene || !wrapper) return;
    scene.remove(wrapper);
    disposeObjectContent(wrapper);
    this.modelWrapper = null;
    this.rawModel = null;
  }

  snapModelToTerrain() {
    const wrapper = this.modelWrapper;
    const tiles = this.tileManager.tiles;
    if (!wrapper || !tiles) return;

    const rc = _sharedRaycaster;
    const origin = new THREE.Vector3(
      wrapper.position.x,
      ORTHO_CAMERA_HEIGHT,
      wrapper.position.z,
    );
    rc.set(origin, new THREE.Vector3(0, -1, 0));
    rc.far = 20000;

    const hits = rc.intersectObject(tiles, true);
    if (hits.length > 0) {
      this._terrainBaseY = hits[0].point.y;
      wrapper.position.y = this._terrainBaseY + this.modelHeightOffset;
    } else {
      wrapper.position.y = this.modelHeightOffset;
    }
  }

  nudgeModel(delta: number) {
    const wrapper = this.modelWrapper;
    if (!wrapper) return;
    wrapper.position.y += delta;
    if (this._editorPhase === "placing_building") {
      this.gizmoTool.rebuild(wrapper);
    }
  }

  /** Set the absolute height offset from terrain and reposition the model. */
  setModelHeightOffset(offset: number) {
    this.modelHeightOffset = offset;
    const wrapper = this.modelWrapper;
    if (!wrapper) return;
    wrapper.position.y = this._terrainBaseY + offset;
    if (this._editorPhase === "placing_building") {
      this.gizmoTool.rebuild(wrapper);
    }
  }

  /** Returns the terrain base Y value for the model's current XZ position. */
  get terrainBaseY() { return this._terrainBaseY; }

  resetEarthCamera(height: number) {
    const cm = this.cameraManager;
    const camera = cm.perspCamera;
    const controls = (cm as any).controls as OrbitControls;
    camera.position.set(0, height, height * 0.6);
    controls.target.set(0, 0, 0);
    cm.updatePerspClipPlanes({ target: controls.target });
    controls.minDistance = 5;
    controls.maxDistance = 500000;
    controls.minPolarAngle = 0;
    controls.maxPolarAngle = Math.PI / 2;
    controls.update();
  }

  captureBlob(): Promise<Blob | null> {
    this.composer.render();
    return new Promise((resolve) => {
      this.renderer.domElement.toBlob((blob) => resolve(blob), "image/png");
    });
  }

  /** Apply a saved scene's camera state instantly. */
  applySceneImmediate(scene: SavedScene, opts?: { skipOverlay?: boolean }) {
    const cm = this.cameraManager;
    const perspCamera = cm.perspCamera;
    const orthoCamera = cm.orthoCamera;
    const controls = (cm as any).controls as OrbitControls;
    const renderer = this.renderer;

    if (scene.isOrtho && scene.orthoZoom !== undefined) {
      if (cm.flyState) {
        cm.exitFlyMode();
      }
      const aspect = renderer.domElement.clientWidth / renderer.domElement.clientHeight;
      const halfHeight = scene.orthoZoom;
      const halfWidth = halfHeight * aspect;
      orthoCamera.left = -halfWidth;
      orthoCamera.right = halfWidth;
      orthoCamera.top = halfHeight;
      orthoCamera.bottom = -halfHeight;
      orthoCamera.position.set(scene.position.x, scene.position.y, scene.position.z);
      orthoCamera.up.set(0, 0, -1);
      orthoCamera.lookAt(scene.target.x, scene.target.y, scene.target.z);
      orthoCamera.updateProjectionMatrix();
      controls.object = orthoCamera;
      controls.target.set(scene.target.x, scene.target.y, scene.target.z);
      controls.enabled = true;
      controls.enableRotate = false;
      controls.update();
      cm.activeCamera = orthoCamera;
    } else if (scene.isFlyMode && scene.yaw !== undefined && scene.pitch !== undefined) {
      if (cm.flyState) cm.exitFlyMode();
      perspCamera.position.set(scene.position.x, scene.position.y, scene.position.z);
      if (scene.fov !== undefined) perspCamera.fov = scene.fov;
      cm.updatePerspClipPlanes({ minNear: 0.1, target: new THREE.Vector3(scene.target.x, scene.target.y, scene.target.z) });
      cm.activeCamera = perspCamera;
      cm.flyState = {
        yaw: scene.yaw,
        pitch: scene.pitch,
        keys: new Set<string>(),
        dragging: false,
        active: true,
      };
      controls.object = perspCamera;
      controls.enabled = false;
      this._emitState();
    } else {
      if (cm.flyState) {
        cm.exitFlyMode();
        perspCamera.fov = 45;
        cm.updatePerspClipPlanes({ target: new THREE.Vector3(scene.target.x, scene.target.y, scene.target.z) });
      }
      perspCamera.position.set(scene.position.x, scene.position.y, scene.position.z);
      if (scene.fov !== undefined) perspCamera.fov = scene.fov;
      cm.updatePerspClipPlanes({ target: new THREE.Vector3(scene.target.x, scene.target.y, scene.target.z) });
      controls.object = perspCamera;
      controls.target.set(scene.target.x, scene.target.y, scene.target.z);
      controls.enabled = true;
      controls.enableRotate = true;
      controls.update();
      cm.activeCamera = perspCamera;
    }

    this._emitState();
  }

  saveCurrentScene(sceneCounter: { current: number }): SavedScene {
    const cm = this.cameraManager;
    const cam = cm.activeCamera;
    const controls = (cm as any).controls as OrbitControls;
    const isOrtho = cam === cm.orthoCamera;

    sceneCounter.current += 1;
    const id = `scene-${Date.now()}-${sceneCounter.current}`;
    const perspCamera = cm.perspCamera;
    const flyState = cm.flyState;
    const isFlyMode = !isOrtho && flyState !== null && flyState.active;

    return {
      id,
      name: `Scene ${sceneCounter.current}`,
      position: { x: cam.position.x, y: cam.position.y, z: cam.position.z },
      target: { x: controls.target.x, y: controls.target.y, z: controls.target.z },
      isOrtho,
      orthoZoom: isOrtho ? (cm.orthoCamera.top) : undefined,
      fov: !isOrtho ? perspCamera.fov : undefined,
      isFlyMode: isFlyMode || undefined,
      yaw: isFlyMode ? flyState!.yaw : undefined,
      pitch: isFlyMode ? flyState!.pitch : undefined,
    };
  }

  exportSceneImage(scene: SavedScene) {
    const cm = this.cameraManager;
    const perspCamera = cm.perspCamera;
    const orthoCamera = cm.orthoCamera;
    const controls = (cm as any).controls as OrbitControls;

    if (scene.isOrtho && scene.orthoZoom !== undefined) {
      const aspect = this.renderer.domElement.clientWidth / this.renderer.domElement.clientHeight;
      const halfHeight = scene.orthoZoom;
      const halfWidth = halfHeight * aspect;
      orthoCamera.left = -halfWidth;
      orthoCamera.right = halfWidth;
      orthoCamera.top = halfHeight;
      orthoCamera.bottom = -halfHeight;
      orthoCamera.position.set(scene.position.x, scene.position.y, scene.position.z);
      orthoCamera.up.set(0, 0, -1);
      orthoCamera.lookAt(scene.target.x, scene.target.y, scene.target.z);
      orthoCamera.updateProjectionMatrix();
      controls.object = orthoCamera;
      controls.target.set(scene.target.x, scene.target.y, scene.target.z);
      controls.enableRotate = false;
      controls.update();
      cm.activeCamera = orthoCamera;
    } else if (scene.isFlyMode && scene.yaw !== undefined && scene.pitch !== undefined) {
      perspCamera.position.set(scene.position.x, scene.position.y, scene.position.z);
      if (scene.fov !== undefined) perspCamera.fov = scene.fov;
      const qYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), scene.yaw);
      const qPitch = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), scene.pitch);
      perspCamera.quaternion.multiplyQuaternions(qYaw, qPitch);
      cm.updatePerspClipPlanes({ minNear: 0.1 });
      perspCamera.updateProjectionMatrix();
      cm.activeCamera = perspCamera;
      cm.flyState = {
        yaw: scene.yaw,
        pitch: scene.pitch,
        keys: new Set<string>(),
        dragging: false,
        active: true,
      };
      controls.enabled = false;
      this._emitState();
    } else {
      perspCamera.position.set(scene.position.x, scene.position.y, scene.position.z);
      if (scene.fov !== undefined) perspCamera.fov = scene.fov;
      cm.updatePerspClipPlanes({ target: new THREE.Vector3(scene.target.x, scene.target.y, scene.target.z) });
      controls.object = perspCamera;
      controls.target.set(scene.target.x, scene.target.y, scene.target.z);
      controls.enableRotate = true;
      controls.update();
      cm.activeCamera = perspCamera;
    }

    this.composer.render();

    const link = document.createElement("a");
    link.download = `${scene.name.replace(/[^a-z0-9_\-]/gi, "_")}.png`;
    link.href = this.renderer.domElement.toDataURL("image/png");
    link.click();
  }

  // ── Editor phase transitions ──────────────────────────────────────────────

  enterDrawingPolygon() {
    const scene = this.scene;
    this.polygonTool.clear();
    this.gizmoTool.remove();
    this.polygonTool.ensureGroup();
    this.cameraManager.switchToOrthoTopDown();

    // Pin tile LOD to perspective camera until first vertex placed
    this._tileCameraOverride = this.cameraManager.perspCamera;

    this.setEditorPhase("drawing_polygon");
  }

  enterPlacingBuilding() {
    const wrapper = this.modelWrapper;
    if (!wrapper) return false;

    const { polygonTool, cameraManager } = this;
    if (polygonTool.closed && polygonTool.vertices.length >= 3) {
      const center = polygonTool.getCenter();
      wrapper.position.set(center.x, center.y, center.z);
    }

    // Snap to terrain on entering placement
    this.snapModelToTerrain();

    // Activate TransformControls on the main perspective camera
    const controls = (cameraManager as any).controls as OrbitControls;
    this.placementControls.activate(
      cameraManager.perspCamera,
      this.renderer.domElement,
      controls,
      this.scene,
    );
    this.placementControls.attachModel(wrapper);
    this.placementControls.onTransformChange = (pos: THREE.Vector3) => {
      this.gizmoTool.rebuild(wrapper);
      this.opts.onModelPositionChange?.(pos.y - this._terrainBaseY);
    };

    // Switch to perspective view centred on model
    const target = new THREE.Vector3(wrapper.position.x, wrapper.position.y, wrapper.position.z);
    cameraManager.switchToPerspective(target);

    this.gizmoTool.rebuild(wrapper);
    this.setEditorPhase("placing_building");
    return true;
  }

  enterReady() {
    const wrapper = this.modelWrapper;
    this.gizmoTool.remove();
    this.placementControls.deactivate();

    const target = wrapper
      ? new THREE.Vector3(wrapper.position.x, 0, wrapper.position.z)
      : new THREE.Vector3(0, 0, 0);
    this.cameraManager.switchToPerspective(target);
    this.setEditorPhase("ready");
  }

  enterIdle() {
    this.polygonTool.clear();
    this.gizmoTool.remove();
    this.placementControls.deactivate();
    this.cameraManager.switchToPerspective();
    this.setEditorPhase("idle");
  }

  // ── Infinite grass plane ─────────────────────────────────────────────────

  /**
   * Creates and adds a very large grass-textured ground plane at y=0.
   * Shown when no Google Earth geometry is present.
   */
  private _showGrassPlane() {
    if (this._grassPlane) return; // already visible

    const PLANE_SIZE = 200_000;
    const TEXTURE_TILE_M = 8; // world-metres per texture repeat

    if (!this._grassTexture) {
      this._grassTexture = createGrassTexture();
    }
    const tex = this._grassTexture;
    const repeats = PLANE_SIZE / TEXTURE_TILE_M;
    tex.repeat.set(repeats, repeats);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = Math.min(this.renderer.capabilities.getMaxAnisotropy(), 16);

    const geo = new THREE.PlaneGeometry(PLANE_SIZE, PLANE_SIZE, 1, 1);
    geo.rotateX(-Math.PI / 2); // lay flat (XZ plane)

    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 1.0,
      metalness: 0.0,
    });

    const plane = new THREE.Mesh(geo, mat);
    plane.receiveShadow = true;
    plane.name = "infiniteGrassPlane";

    this.scene.add(plane);
    this._grassPlane = plane;
  }

  private _hideGrassPlane() {
    if (!this._grassPlane) return;
    this.scene.remove(this._grassPlane);
    this._grassPlane.geometry.dispose();
    (this._grassPlane.material as THREE.Material).dispose();
    this._grassPlane = null;
    // Keep texture cached for potential re-show
  }

  // ── Cleanup ───────────────────────────────────────────────────────────────

  dispose() {
    cancelAnimationFrame(this.frameId);

    const mountNode: HTMLElement = (this as any)._mountNode;
    const resizeObserver: ResizeObserver = (this as any)._resizeObserver;

    this.renderer.domElement.removeEventListener("pointerdown", this._onPointerDown);
    this.renderer.domElement.removeEventListener("pointermove", this._onPointerMove);
    this.renderer.domElement.removeEventListener("pointerup", this._onPointerUp);
    this.renderer.domElement.removeEventListener("dblclick", this._onDoubleClick);
    this.renderer.domElement.removeEventListener("contextmenu", this._onContextMenu);

    resizeObserver?.disconnect();
    const onResize: EventListener = (this as any)._onResize;
    if (onResize) window.removeEventListener("resize", onResize);

    this.tileManager.dispose();
    this.terrainMask.dispose();
    this.polygonTool.dispose();
    this.gizmoTool.dispose();
    this.placementControls.deactivate();
    this.cameraManager.dispose();

    if (this.modelWrapper) {
      this.scene.remove(this.modelWrapper);
      disposeObjectContent(this.modelWrapper);
    }
    this._hideGrassPlane();
    if (this._grassTexture) { this._grassTexture.dispose(); this._grassTexture = null; }
    if (this.envTexture) this.envTexture.dispose();
    if ((this as any)._flyState) (this as any)._flyState.active = false;

    (this as any)._controls?.dispose();
    this.composer.dispose();
    this.renderer.dispose();

    this.cleanupUrls.forEach((u) => URL.revokeObjectURL(u));
    mountNode.removeChild(this.renderer.domElement);
  }

  // ── Animation loop ────────────────────────────────────────────────────────

  private _animate = () => {
    this.frameId = requestAnimationFrame(this._animate);

    const now = performance.now();
    const delta = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;

    const cm = this.cameraManager;
    const activeCamera = cm.activeCamera ?? cm.perspCamera;
    const tileCamera = this._tileCameraOverride ?? activeCamera;

    // Camera tick (transitions + fly + orbit)
    cm.tick(delta, this._showRenderOverlay);

    // Terrain collision
    const tiles = this.tileManager.tiles;
    if (tiles && this.tileManager.phase === "frozen") {
      const camera = cm.perspCamera;
      const groundY = getTerrainHeightAt(camera.position.x, camera.position.z, tiles);
      if (groundY !== null) {
        const minY = groundY + MIN_CAMERA_ABOVE_TERRAIN;
        if (camera.position.y < minY) {
          camera.position.y = minY;
          const controls = (cm as any).controls as OrbitControls;
          if (!cm.isFlyActive && controls) {
            const tgY = getTerrainHeightAt(controls.target.x, controls.target.z, tiles);
            if (tgY !== null && controls.target.y < tgY) controls.target.y = tgY;
          }
        }
      }
    }

    // Tile manager tick
    if (this.tileManager.loader) {
      const frozen = this.tileManager.tick(tileCamera);
      if (frozen) {
        // TileManager fires onFrozen callback, which handles camera + step
      }
    }

    // Release tile camera override once first polygon vertex is placed
    // (handled by callers via setTileCameraOverride)

    // Sun light tracking
    const wrapper = this.modelWrapper;
    if (wrapper && this.sunLight.shadow) {
      this._updateSunShadowBounds(wrapper);
    }

    // Update composer cameras
    this.renderPass.camera = activeCamera;
    this.ssaoPass.camera = activeCamera;

    this.composer.render();
  };

  setTileCameraOverride(camera: THREE.Camera | null) {
    this._tileCameraOverride = camera;
  }

  // ── Resize ────────────────────────────────────────────────────────────────

  private _handleResize(mountNode: HTMLElement) {
    const w = Math.max(mountNode.clientWidth, 1);
    const h = Math.max(mountNode.clientHeight, 1);
    this.cameraManager.handleResize(w, h);
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);


  }

  private _updateSunShadowBounds(wrapper: THREE.Object3D) {
    const shadowCamera = this.sunLight.shadow.camera as THREE.OrthographicCamera;
    const bounds = this.shadowBounds.setFromObject(wrapper);
    if (bounds.isEmpty()) return;

    const size = bounds.getSize(this.shadowSize);
    const maxFootprint = Math.max(size.x, size.z, 12);
    const halfExtent = Math.max(18, maxFootprint * 0.9 + 12);
    const verticalSpan = Math.max(100, size.y + 140);
    const center = bounds.getCenter(this.shadowCenter);

    shadowCamera.left = -halfExtent;
    shadowCamera.right = halfExtent;
    shadowCamera.top = halfExtent;
    shadowCamera.bottom = -halfExtent;
    shadowCamera.near = 1;
    shadowCamera.far = verticalSpan;
    shadowCamera.updateProjectionMatrix();

    this.sunLight.position.set(center.x + 50, center.y + 80, center.z + 30);
    this.sunLight.target.position.copy(center);
    this.sunLight.target.updateMatrixWorld();
  }

  // ── Pointer events ────────────────────────────────────────────────────────

  private _screenToNDC(clientX: number, clientY: number): THREE.Vector2 {
    const rect = this.renderer.domElement.getBoundingClientRect();
    return new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
  }

  private _raycastTerrain(ndc: THREE.Vector2): THREE.Vector3 | null {
    const tiles = this.tileManager.tiles;
    const cam = this.cameraManager.activeCamera;
    if (!tiles || !cam) return null;
    _sharedRaycaster.setFromCamera(ndc, cam);
    _sharedRaycaster.far = RAYCASTER_FAR;
    const hits = _sharedRaycaster.intersectObject(tiles, true);
    return hits.length > 0 ? hits[0].point.clone() : null;
  }

  private _screenToWorldXZ(clientX: number, clientY: number): THREE.Vector3 | null {
    const cam = this.cameraManager.activeCamera;
    if (!cam) return null;
    const ndc = this._screenToNDC(clientX, clientY);
    _sharedRaycaster.setFromCamera(ndc, cam);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const target = new THREE.Vector3();
    return _sharedRaycaster.ray.intersectPlane(plane, target) ? target : null;
  }

  private _pickModelMaterialSlot(clientX: number, clientY: number) {
    const model = this.rawModel;
    const cam = this.cameraManager.activeCamera;
    if (!model || !cam) return null;

    _sharedRaycaster.setFromCamera(this._screenToNDC(clientX, clientY), cam);
    _sharedRaycaster.far = RAYCASTER_FAR;
    const hits = _sharedRaycaster.intersectObject(model, true);
    if (hits.length === 0) return null;

    return getMaterialSlotIdFromIntersection(hits[0]);
  }

  private _onPointerDown = (event: PointerEvent) => {
    this.pointerStart = { x: event.clientX, y: event.clientY };
    const phase = this._editorPhase;
    const controls = (this.cameraManager as any).controls as OrbitControls;

    if (phase === "drawing_polygon" && event.button === 0) {
      const ndc = this._screenToNDC(event.clientX, event.clientY);
      const vertexIndex = this.polygonTool.getHoveredVertex(ndc, this.cameraManager.activeCamera);
      if (vertexIndex !== null) {
        this.polygonTool.startVertexDrag(vertexIndex);
        this.pointerIsDown = true;
        controls.enabled = false;
        event.preventDefault();
        event.stopPropagation();
        return;
      }
    }

    if (event.button !== 0) {
      this.pointerIsDown = false;
      return;
    }
    this.pointerIsDown = true;

    if (phase === "placing_building") {
      // If TransformControls has an axis highlighted, let it handle the drag
      if (this.placementControls.isDragging) return;

      const ndc = this._screenToNDC(event.clientX, event.clientY);
      const cam = this.cameraManager.activeCamera;

      const gizmoHit = this.gizmoTool.raycast(ndc, cam, _sharedRaycaster);
      if (gizmoHit && this.modelWrapper) {
        const worldPos = this._screenToWorldXZ(event.clientX, event.clientY);
        if (worldPos) {
          this.gizmoTool.startDrag(gizmoHit.gizmoType, gizmoHit.handleIndex, worldPos, this.modelWrapper);
        }
        controls.enabled = false;
        event.preventDefault();
        event.stopPropagation();
      }
    }
  };

  private _onPointerMove = (event: PointerEvent) => {
    const phase = this._editorPhase;
    const controls = (this.cameraManager as any).controls as OrbitControls;

    if (phase === "drawing_polygon") {
      const ndc = this._screenToNDC(event.clientX, event.clientY);

      if (this.polygonTool.isDraggingVertex && this.pointerIsDown) {
        const terrainHit = this._raycastTerrain(ndc);
        if (terrainHit) this.polygonTool.moveVertex(terrainHit);
        event.preventDefault();
        return;
      }

      const hoveredVertex = this.polygonTool.getHoveredVertex(ndc, this.cameraManager.activeCamera);
      this.polygonTool.setHoverIndex(hoveredVertex);
      this._emitState();

      if (this.polygonTool.vertices.length > 0 && !this.polygonTool.closed) {
        const terrainHit = this._raycastTerrain(ndc);
        if (terrainHit) this.polygonTool.updatePreviewLine(terrainHit);
      }
    }

    if (phase === "placing_building") {
      // If TC is dragging, skip our own gizmo logic
      if (this.placementControls.isDragging) return;

      if (!this.pointerIsDown) {
        const ndc = this._screenToNDC(event.clientX, event.clientY);
        const gizmoHit = this.gizmoTool.raycast(ndc, this.cameraManager.activeCamera, _sharedRaycaster);
        const newHover = gizmoHit ? gizmoHit.gizmoType : "none";
        if (newHover !== this.gizmoTool.hoverType) {
          this.gizmoTool.hoverType = newHover;
          this._emitState();
        }
      }

      if (this.gizmoTool.action !== "none" && this.pointerIsDown && this.modelWrapper) {
        const currentWorld = this._screenToWorldXZ(event.clientX, event.clientY);
        if (currentWorld) {
          this.gizmoTool.applyDrag(currentWorld, this.modelWrapper);
          this.gizmoTool.rebuild(this.modelWrapper);
        }
        event.preventDefault();
      }
    }
  };

  private _onPointerUp = (event: PointerEvent) => {
    const phase = this._editorPhase;
    const controls = (this.cameraManager as any).controls as OrbitControls;
    const dx = event.clientX - this.pointerStart.x;
    const dy = event.clientY - this.pointerStart.y;
    const isClick = Math.sqrt(dx * dx + dy * dy) < 6;

    if (phase === "drawing_polygon" && this.polygonTool.isDraggingVertex) {
      const dragIdx = this.polygonTool.endVertexDrag();
      controls.enabled = true;
      this.pointerIsDown = false;
      if (isClick && dragIdx === 0 && !this.polygonTool.closed && this.polygonTool.vertices.length >= 3) {
        this.polygonTool.closePolygon();
        this.updateTerrainMask();
        this._emitState();
      }
      return;
    }

    if (event.button !== 0) {
      this.pointerIsDown = false;
      return;
    }

    if (phase === "placing_building" && this.gizmoTool.action !== "none") {
      this.gizmoTool.endDrag();
      controls.enabled = true;
      this.pointerIsDown = false;
      setTimeout(() => {
        if (this._editorPhase === "placing_building" && this.modelWrapper) {
          this.gizmoTool.rebuild(this.modelWrapper);
        }
      }, 0);
      return;
    }

    if (phase === "drawing_polygon" && isClick && !this.polygonTool.closed) {
      const ndc = this._screenToNDC(event.clientX, event.clientY);
      const terrainHit = this._raycastTerrain(ndc);
      if (terrainHit) {
        if (this.polygonTool.vertices.length >= 3) {
          const near = this.polygonTool.isNearFirstVertex(
            event.clientX, event.clientY,
            this.cameraManager.activeCamera,
            this.renderer.domElement,
          );
          if (near) {
            this.polygonTool.closePolygon();
            this.updateTerrainMask();
            this._emitState();
            this.pointerIsDown = false;
            return;
          }
        }
        const isFirst = this.polygonTool.addVertex(terrainHit);
        if (isFirst) this._tileCameraOverride = null;
        this.updateTerrainMask();
        this._emitState();
      }
    }

    if (phase === "drawing_polygon" && isClick && this.polygonTool.closed) {
      const ndc = this._screenToNDC(event.clientX, event.clientY);
      const clickedVertex = this.polygonTool.getHoveredVertex(ndc, this.cameraManager.activeCamera);
      if (clickedVertex === null) {
        const insertAfterIndex = this.polygonTool.getEdgeInsertIndex(
          event.clientX, event.clientY,
          this.cameraManager.activeCamera,
          this.renderer.domElement,
        );
        const terrainHit = this._raycastTerrain(ndc);
        if (insertAfterIndex !== null && terrainHit) {
          this.polygonTool.insertVertex(insertAfterIndex, terrainHit);
          this.updateTerrainMask();
        }
      }
    }

    if (
      isClick &&
      (phase === "placing_building" || phase === "ready")
    ) {
      this.opts.onModelSurfacePick?.(
        this._pickModelMaterialSlot(event.clientX, event.clientY),
      );
    }

    this.pointerIsDown = false;
  };

  private _onDoubleClick = () => {
    if (
      this._editorPhase === "drawing_polygon" &&
      !this.polygonTool.closed &&
      this.polygonTool.vertices.length >= 3
    ) {
      this.polygonTool.closePolygon();
      this.updateTerrainMask();
      this._emitState();
    }
  };

  private _onContextMenu = (event: MouseEvent) => {
    if (this._editorPhase !== "drawing_polygon" || !this.polygonTool.closed) return;
    const vertexIndex = this.polygonTool.getHoveredVertex(
      this._screenToNDC(event.clientX, event.clientY),
      this.cameraManager.activeCamera,
    );
    if (vertexIndex === null) return;
    event.preventDefault();
    this.polygonTool.removeVertex(vertexIndex);
    this.updateTerrainMask();
    this._emitState();
  };

  private _bindPointerEvents() {
    const el = this.renderer.domElement;
    el.addEventListener("pointerdown", this._onPointerDown);
    el.addEventListener("pointermove", this._onPointerMove);
    el.addEventListener("pointerup", this._onPointerUp);
    el.addEventListener("dblclick", this._onDoubleClick);
    el.addEventListener("contextmenu", this._onContextMenu);
  }

  private _emitState() {
    this.opts.onStateChange({
      editorPhase: this._editorPhase,
      gizmoHoverType: this.gizmoTool.hoverType,
      flyActive: this.cameraManager.isFlyActive,
      polygonClosed: this.polygonTool.closed,
      polygonVertexCount: this.polygonTool.vertices.length,
    });
  }
}
