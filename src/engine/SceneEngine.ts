import * as THREE from "three";
import { N8AOPostPass } from "n8ao";
import {
  BloomEffect,
  EffectComposer,
  EffectPass,
  FXAAEffect,
  RenderPass,
  ToneMappingEffect,
  ToneMappingMode,
} from "postprocessing";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { EXRLoader } from "three/examples/jsm/loaders/EXRLoader.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkeleton } from "three/examples/jsm/utils/SkeletonUtils.js";

import {
  DEFAULT_BLOOM_INTENSITY,
  DEFAULT_FOG_COLOR,
  DEFAULT_FOG_FAR,
  DEFAULT_FOG_NEAR,
  DEFAULT_HDRI_BACKGROUND,
  DEFAULT_HDRI_BLUR,
  DEFAULT_HDRI_INTENSITY,
  DEFAULT_HDRI_ROTATION,
  DEFAULT_HEIGHT,
  DEFAULT_SCENE_BACKGROUND_COLOR,
  DEFAULT_SUN_ROTATION,
  DEFAULT_TONE_MAPPING_EXPOSURE,
  MIN_CAMERA_ABOVE_TERRAIN,
  ORTHO_CAMERA_HEIGHT,
  RAYCASTER_FAR,
} from "@/constants";
import { getFileMaps } from "@/lib/geo";
import { disposeObjectContent } from "@/lib/scene";
import type {
  EditorPhase,
  GizmoAction,
  ModelPlacement,
  ModelStats,
  RenderFeatureSettings,
  SavedScene,
} from "@/types";

import { CameraManager, type OrbitTool } from "./CameraManager";
import { GizmoTool } from "./GizmoTool";
import { TileManager, getTerrainHeightAt } from "./TileManager";
import { PlacementControls } from "./PlacementControls";

// ── Shared raycaster (module-level, never GC'd) ───────────────────────────
const _sharedRaycaster = new THREE.Raycaster();
const LOWER_HEMISPHERE_COLOR = "#9ca0a5";
const LOWER_HEMISPHERE_RADIUS = 50_000;
const DEFAULT_RENDER_FEATURE_SETTINGS: RenderFeatureSettings = {
  ambientOcclusionEnabled: false,
  bloomEnabled: true,
  toneMappingEnabled: true,
  antialiasEnabled: true,
  shadowsEnabled: true,
  autoShadowFramingEnabled: true,
};

type HdriSettings = {
  enabled: boolean;
  background: boolean;
  backgroundColor: string;
  intensity: number;
  blur: number;
  rotation: number;
};

type FogSettings = {
  enabled: boolean;
  color: string;
  near: number;
  far: number;
};

type ObjectAssetDefinition = {
  template: THREE.Object3D;
  stats: ModelStats;
};

type RegisteredObjectAsset = {
  stats: ModelStats;
  thumbnailImageUrl: string | null;
};

type ObjectInstance = {
  assetId: string;
  wrapper: THREE.Group;
  model: THREE.Object3D;
};

type SceneEngineOptions = {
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
};

export type SceneEngineState = {
  editorPhase: EditorPhase;
  gizmoHoverType: GizmoAction;
  flyActive: boolean;
  orbitTool: OrbitTool;
  orbitPanning: boolean;
  worldGeometryLoaded: boolean;
  worldGeometryVisible: boolean;
  fps: number;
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
  private n8aoPass: N8AOPostPass;
  private bloomEffect: BloomEffect;
  private bloomPass: EffectPass;
  private toneMappingPass: EffectPass;
  private antialiasPass: EffectPass;
  private toneMappingEffect: ToneMappingEffect;
  private sunLight: THREE.DirectionalLight;
  private envTexture: THREE.Texture | null = null;
  private cleanupUrls: string[] = [];
  private frameId = 0;
  private lastFrameTime = performance.now();
  private fpsFrameCount = 0;
  private fpsElapsed = 0;
  private fps = 0;
  private earthInfoThrottle = 0;
  private sceneBackgroundColor = new THREE.Color(DEFAULT_SCENE_BACKGROUND_COLOR);
  private fogSettings: FogSettings = {
    enabled: true,
    color: DEFAULT_FOG_COLOR,
    near: DEFAULT_FOG_NEAR,
    far: DEFAULT_FOG_FAR,
  };
  private hdriSettings: HdriSettings = {
    enabled: true,
    background: DEFAULT_HDRI_BACKGROUND,
    backgroundColor: DEFAULT_SCENE_BACKGROUND_COLOR,
    intensity: DEFAULT_HDRI_INTENSITY,
    blur: DEFAULT_HDRI_BLUR,
    rotation: DEFAULT_HDRI_ROTATION,
  };
  private shadowBounds = new THREE.Box3();
  private shadowCenter = new THREE.Vector3();
  private shadowSize = new THREE.Vector3();
  private modelCenter = new THREE.Vector3();
  private sunRotation = DEFAULT_SUN_ROTATION;
  private readonly sunHeight = 80;
  private readonly sunHorizontalDistance = Math.sqrt(50 * 50 + 30 * 30);
  private renderFeatures: RenderFeatureSettings = {
    ...DEFAULT_RENDER_FEATURE_SETTINGS,
  };

  // ── Sub-systems ────────────────────────────────────────────────────────
  readonly cameraManager: CameraManager;
  readonly gizmoTool: GizmoTool;
  readonly tileManager: TileManager;
  readonly placementControls: PlacementControls;
  readonly objectsRoot: THREE.Group;

  // ── Model ──────────────────────────────────────────────────────────────
  modelWrapper: THREE.Group | null = null;
  rawModel: THREE.Object3D | null = null;
  private objectAssets = new Map<string, ObjectAssetDefinition>();
  private objectInstances = new Map<string, ObjectInstance>();
  private activeObjectInstanceId: string | null = null;
  modelHeightOffset = 0;
  /** Terrain surface Y at the model's XZ position — used as reference for absolute height offset */
  private _terrainBaseY = 0;

  // ── Scene background shell ─────────────────────────────────────────────
  private _lowerHemisphere: THREE.Mesh | null = null;

  // ── Editor state ───────────────────────────────────────────────────────
  private _editorPhase: EditorPhase = "idle";
  private _showRenderOverlay = false;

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
    scene.background = null;
    scene.fog = new THREE.Fog(
      this.fogSettings.color,
      this.fogSettings.near,
      this.fogSettings.far,
    );
    this.scene = scene;

    const objectsRoot = new THREE.Group();
    objectsRoot.name = "objects-root";
    scene.add(objectsRoot);
    this.objectsRoot = objectsRoot;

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
      antialias: false,
      alpha: true,
      logarithmicDepthBuffer: true,
      powerPreference: "high-performance",
      preserveDrawingBuffer: true,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.toneMappingExposure = DEFAULT_TONE_MAPPING_EXPOSURE;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mountNode.appendChild(renderer.domElement);
    this.renderer = renderer;

    // ── Controls ────────────────────────────────────────────────────────
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = false;
    controls.rotateSpeed = 0.5;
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

    this.cameraManager.addEventListener("navigationStateChanged", () =>
      this._emitState(),
    );

    // ── Lights ──────────────────────────────────────────────────────────
    const hemiLight = new THREE.HemisphereLight("#bfd8ff", "#352d24", 0.28);
    const ambientLight = new THREE.AmbientLight("#fff8ef", 0.03);
    const sunLight = new THREE.DirectionalLight("#fff0d6", 3.2);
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
    sunLight.shadow.radius = 2;
    this.sunLight = sunLight;
    scene.add(hemiLight, ambientLight, sunLight, sunLight.target);
    this._updateSunLight(new THREE.Vector3());

    // ── Lower hemisphere shell (keeps the world below the horizon gray) ──
    this._showLowerHemisphere();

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
    const composer = new EffectComposer(renderer, {
      depthBuffer: true,
      stencilBuffer: false,
    });
    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);
    const n8aoPass = new N8AOPostPass(
      scene,
      camera,
      mountNode.clientWidth,
      mountNode.clientHeight,
    );
    n8aoPass.setQualityMode("High");
    n8aoPass.configuration.screenSpaceRadius = true;
    n8aoPass.configuration.aoRadius = 48;
    n8aoPass.configuration.distanceFalloff = 0.15;
    n8aoPass.configuration.intensity = 4.0;
    n8aoPass.configuration.halfRes = false;
    composer.addPass(n8aoPass);

    const bloomEffect = new BloomEffect({
      mipmapBlur: true,
      luminanceThreshold: 0.35,
      luminanceSmoothing: 0.22,
      intensity: DEFAULT_BLOOM_INTENSITY,
      radius: 0.92,
    });
    const toneMappingEffect = new ToneMappingEffect({
      mode: ToneMappingMode.ACES_FILMIC,
    });
    const fxaaEffect = new FXAAEffect();
    fxaaEffect.minEdgeThreshold = 0.0312;
    fxaaEffect.maxEdgeThreshold = 0.125;
    fxaaEffect.subpixelQuality = 0.75;
    const bloomPass = new EffectPass(camera, bloomEffect);
    const toneMappingPass = new EffectPass(camera, toneMappingEffect);
    const antialiasPass = new EffectPass(camera, fxaaEffect);
    composer.addPass(bloomPass);
    composer.addPass(toneMappingPass);
    composer.addPass(antialiasPass);
    this.composer = composer;
    this.renderPass = renderPass;
    this.n8aoPass = n8aoPass;
    this.bloomEffect = bloomEffect;
    this.bloomPass = bloomPass;
    this.toneMappingPass = toneMappingPass;
    this.antialiasPass = antialiasPass;
    this.toneMappingEffect = toneMappingEffect;

    // ── Sub-systems ─────────────────────────────────────────────────────
    this.gizmoTool = new GizmoTool(scene);
    this.placementControls = new PlacementControls();

    this.tileManager = new TileManager({
      apiKey: opts.googleApiKey,
      renderer,
      scene,
      earthDetail: opts.earthDetail,
      onMesh: () => {},
      onLoadPhaseChange: opts.onLoadPhaseChange,
      onLoadProgressChange: opts.onLoadProgressChange,
      onEarthInfoChange: opts.onEarthInfoChange,
      onFrozen: (terrainY, autoHeight) => {
        camera.position.set(0, autoHeight, autoHeight * 0.6);
        controls.target.set(0, terrainY, 0);
        controls.enabled = true;
        controls.maxDistance = 2000;
        opts.onFrozen(terrainY, autoHeight);
      },
    });
    this.tileManager.addEventListener("tilesCreated", () => this._emitState());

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
    this.applyRenderFeatureSettings(this.renderFeatures);

    // Store for cleanup
    (this as any)._resizeObserver = resizeObserver;
    (this as any)._mountNode = mountNode;
  }

  // ── Public API ────────────────────────────────────────────────────────────

  setEditorPhase(phase: EditorPhase) {
    this._editorPhase = phase;
    this._emitState();
  }

  setShowRenderOverlay(value: boolean) {
    this._showRenderOverlay = value;
  }

  setEarthDetail(multiplier: number) {
    this.tileManager.setGeometricErrorMultiplier(multiplier);
  }

  setWorldGeometryVisible(visible: boolean) {
    const tiles = this.tileManager.tiles;
    if (!tiles || tiles.visible === visible) return false;
    tiles.visible = visible;
    this._emitState();
    return true;
  }

  toggleWorldGeometryVisibility() {
    const tiles = this.tileManager.tiles;
    if (!tiles) return false;
    tiles.visible = !tiles.visible;
    this._emitState();
    return tiles.visible;
  }

  applyRenderFeatureSettings(opts: RenderFeatureSettings) {
    this.renderFeatures = { ...opts };
    this.n8aoPass.enabled = opts.ambientOcclusionEnabled;
    this.bloomPass.enabled = opts.bloomEnabled;
    this.toneMappingPass.enabled = opts.toneMappingEnabled;
    this.antialiasPass.enabled = opts.antialiasEnabled;
    this._syncComposerOutputPass();
    this._syncShadowState();
  }

  private _syncFogState(activeCamera = this.cameraManager.activeCamera ?? this.cameraManager.perspCamera) {
    const fogEnabled =
      this.fogSettings.enabled && activeCamera !== this.cameraManager.orthoCamera;

    if (!fogEnabled) {
      this.scene.fog = null;
      return;
    }

    const sceneFog = this.scene.fog;
    if (sceneFog instanceof THREE.Fog) {
      sceneFog.color.set(this.fogSettings.color);
      sceneFog.near = this.fogSettings.near;
      sceneFog.far = this.fogSettings.far;
      return;
    }

    this.scene.fog = new THREE.Fog(
      this.fogSettings.color,
      this.fogSettings.near,
      this.fogSettings.far,
    );
  }

  applyFogSettings(opts: FogSettings) {
    const near = Math.max(0, Math.min(opts.near, opts.far));
    const far = Math.max(near, opts.far);
    this.fogSettings = {
      ...opts,
      near,
      far,
    };
    this._syncFogState();
  }

  applyHdriSettings(opts: {
    enabled: boolean;
    background: boolean;
    backgroundColor: string;
    intensity: number;
    blur: number;
    rotation: number;
  }) {
    const rotation = THREE.MathUtils.euclideanModulo(opts.rotation, 360);
    this.hdriSettings = { ...opts, rotation };
    this.sceneBackgroundColor.set(opts.backgroundColor);

    const scene = this.scene;
    const envMap = this.envTexture;
    const rotationRadians = THREE.MathUtils.degToRad(rotation);
    scene.environmentRotation.set(0, rotationRadians, 0);
    scene.backgroundRotation.set(0, rotationRadians, 0);

    if (opts.enabled && envMap) {
      scene.environment = envMap;
      scene.environmentIntensity = opts.intensity;
      scene.background = opts.background ? envMap : this.sceneBackgroundColor;
      scene.backgroundIntensity = opts.intensity;
      scene.backgroundBlurriness = opts.blur;
    } else if (opts.enabled) {
      scene.environment = null;
      scene.background = null;
      scene.backgroundIntensity = 1.0;
      scene.backgroundBlurriness = 0.0;
      scene.environmentIntensity = 0.0;
    } else {
      scene.environment = null;
      scene.background = this.sceneBackgroundColor;
      scene.backgroundIntensity = 1.0;
      scene.backgroundBlurriness = 0.0;
      scene.environmentIntensity = 0.0;
    }

    this.tileManager.refreshMaterialLighting();
  }

  setToneMappingExposure(value: number) {
    this.renderer.toneMappingExposure = value;
    this.toneMappingEffect.blendMode.opacity.value = this.renderFeatures.toneMappingEnabled
      ? 1
      : 0;
  }

  setBloomIntensity(value: number) {
    this.bloomEffect.intensity = Math.max(0, value);
  }

  setSunRotation(value: number) {
    const normalized = ((value % 360) + 360) % 360;
    this.sunRotation = normalized;
    if (this.objectsRoot.children.length > 0) {
      this._refreshSunTracking(this.objectsRoot);
      return;
    }

    this._updateSunLight(new THREE.Vector3());
  }

  private _applyModelMaterials(model: THREE.Object3D) {
    model.traverse((child) => {
      const mesh = child as THREE.Mesh & {
        material?: THREE.Material | THREE.Material[];
      };
      if (!mesh.isMesh || !mesh.material) return;

      mesh.castShadow = this.renderFeatures.shadowsEnabled;
      mesh.receiveShadow = this.renderFeatures.shadowsEnabled;

      const materials = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material];
      materials.forEach((material) => {
        material.clippingPlanes = [];
        material.needsUpdate = true;
      });
    });
  }

  private _gatherStats(root: THREE.Object3D): ModelStats {
    let materials = 0;
    let meshes = 0;

    root.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      meshes += 1;
      const material = mesh.material;
      materials += Array.isArray(material) ? material.length : 1;
    });

    return { meshes, materials };
  }

  private _prepareLoadedModel(model: THREE.Object3D) {
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const center = box.getCenter(new THREE.Vector3());
    model.position.set(-center.x, -box.min.y, -center.z);
    model.updateMatrixWorld(true);
    this._applyModelMaterials(model);
  }

  private _captureObjectThumbnail(model: THREE.Object3D) {
    let previewRenderer: THREE.WebGLRenderer | null = null;

    try {
      const previewCanvas = document.createElement("canvas");
      previewRenderer = new THREE.WebGLRenderer({
        canvas: previewCanvas,
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
        preserveDrawingBuffer: true,
      });
      previewRenderer.setPixelRatio(1);
      previewRenderer.setSize(160, 160, false);
      previewRenderer.outputColorSpace = THREE.SRGBColorSpace;
      previewRenderer.toneMapping = this.renderer.toneMapping;
      previewRenderer.toneMappingExposure = this.renderer.toneMappingExposure;
      previewRenderer.setClearColor(0xffffff, 0);

      const previewScene = new THREE.Scene();
      const previewModel = cloneSkeleton(model);
      previewScene.add(previewModel);
      previewModel.updateMatrixWorld(true);

      const bounds = new THREE.Box3().setFromObject(previewModel);
      if (bounds.isEmpty()) {
        return null;
      }

      const center = bounds.getCenter(new THREE.Vector3());
      const size = bounds.getSize(new THREE.Vector3());
      const maxDimension = Math.max(size.x, size.y, size.z, 0.01);
      const focusPoint = new THREE.Vector3(
        center.x,
        bounds.min.y + size.y * 0.55,
        center.z,
      );

      const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 1000);
      const fitDistance =
        maxDimension /
        (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)));
      const distance = fitDistance * 0.9;

      camera.position.set(
        focusPoint.x + distance * 0.72,
        focusPoint.y + size.y * 0.05 + distance * 0.3,
        focusPoint.z + distance * 0.72,
      );
      camera.near = Math.max(distance / 100, 0.01);
      camera.far = distance * 12;
      camera.lookAt(focusPoint);
      camera.updateProjectionMatrix();

      previewScene.add(new THREE.AmbientLight(0xffffff, 1.7));

      const keyLight = new THREE.DirectionalLight(0xffffff, 1.4);
      keyLight.position.set(4, 7, 5);
      previewScene.add(keyLight);

      const fillLight = new THREE.DirectionalLight(0xffffff, 0.75);
      fillLight.position.set(-4, 3, -5);
      previewScene.add(fillLight);

      previewRenderer.render(previewScene, camera);
      return previewRenderer.domElement.toDataURL("image/png");
    } catch {
      return null;
    } finally {
      if (previewRenderer) {
        previewRenderer.dispose();
        previewRenderer.forceContextLoss();
      }
    }
  }

  async registerObjectAsset(
    assetId: string,
    modelFile: File,
    supportFiles: File[] = [],
  ): Promise<RegisteredObjectAsset> {
    const loader = new GLTFLoader();
    const urlMap = getFileMaps(modelFile, supportFiles);
    const createdUrls: string[] = [];

    loader.manager.setURLModifier((url) => {
      const normalized = url.replace(/^\.\//, "");
      const matched =
        urlMap.get(url) ||
        urlMap.get(normalized) ||
        urlMap.get(decodeURIComponent(normalized));
      if (!matched) return url;
      const objectUrl = URL.createObjectURL(matched);
      createdUrls.push(objectUrl);
      return objectUrl;
    });

    try {
      const data = await modelFile.arrayBuffer();
      const isBinary = modelFile.name.toLowerCase().endsWith(".glb");

      return await new Promise<RegisteredObjectAsset>((resolve, reject) => {
        loader.parse(
          isBinary ? data : new TextDecoder().decode(data),
          "./",
          (gltf) => {
            const sourceModel = gltf.scene || gltf.scenes?.[0];
            if (!sourceModel) {
              reject(new Error("No scene data found in this file."));
              return;
            }

            const template = cloneSkeleton(sourceModel);
            this._prepareLoadedModel(template);
            const stats = this._gatherStats(template);
            const thumbnailImageUrl = this._captureObjectThumbnail(template);

            const existing = this.objectAssets.get(assetId);
            if (existing) {
              disposeObjectContent(existing.template);
            }

            this.objectAssets.set(assetId, { template, stats });
            resolve({ stats, thumbnailImageUrl });
          },
          (parseError) => {
            reject(new Error(parseError.message || "Unable to parse this model."));
          },
        );
      });
    } finally {
      loader.manager.setURLModifier(undefined);
      createdUrls.forEach((url) => URL.revokeObjectURL(url));
    }
  }

  createObjectInstance(assetId: string) {
    const definition = this.objectAssets.get(assetId);
    if (!definition) return null;

    const instanceId = `object-instance-${Date.now()}-${this.objectInstances.size + 1}`;
    const model = cloneSkeleton(definition.template);
    this._applyModelMaterials(model);

    const wrapper = new THREE.Group();
    wrapper.name = instanceId;
    wrapper.userData.assetId = assetId;
    wrapper.add(model);

    const controls = (this.cameraManager as unknown as { controls?: OrbitControls }).controls;
    const target = controls?.target ?? new THREE.Vector3();
    wrapper.position.set(target.x, 0, target.z);
    wrapper.updateMatrixWorld(true);

    this.objectsRoot.add(wrapper);
    this.objectInstances.set(instanceId, { assetId, wrapper, model });
    this.activeObjectInstanceId = instanceId;
    this.modelWrapper = wrapper;
    this.rawModel = model;
    this.modelHeightOffset = 0;
    this._terrainBaseY = 0;
    this._syncShadowState();

    return instanceId;
  }

  beginEditingObjectInstance(instanceId: string) {
    const instance = this.objectInstances.get(instanceId);
    if (!instance) return false;

    if (this.cameraManager.isFlyActive) {
      this.cameraManager.exitFlyMode();
    }

    if (this._editorPhase === "placing_building") {
      this.gizmoTool.remove();
      this.placementControls.deactivate();
    }

    this.activeObjectInstanceId = instanceId;
    this.modelWrapper = instance.wrapper;
    this.rawModel = instance.model;

    const tiles = this.tileManager.tiles;
    const terrainY = tiles
      ? getTerrainHeightAt(instance.wrapper.position.x, instance.wrapper.position.z, tiles)
      : null;
    this._terrainBaseY = terrainY ?? 0;
    this.modelHeightOffset = instance.wrapper.position.y - this._terrainBaseY;

    return this.enterPlacingBuilding();
  }

  focusObjectInstance(instanceId: string) {
    const instance = this.objectInstances.get(instanceId);
    if (!instance) return false;

    if (this.cameraManager.isFlyActive) {
      this.cameraManager.exitFlyMode();
    }

    if (this._editorPhase === "placing_building") {
      this.gizmoTool.remove();
      this.placementControls.deactivate();
      this.setEditorPhase(this.objectInstances.size > 0 ? "ready" : "idle");
    }

    const box = new THREE.Box3().setFromObject(instance.wrapper);
    const center = box.isEmpty()
      ? instance.wrapper.position.clone()
      : box.getCenter(new THREE.Vector3());
    const size = box.isEmpty()
      ? new THREE.Vector3(10, 10, 10)
      : box.getSize(new THREE.Vector3());
    const radius = Math.max(size.length() * 0.5, 12);

    const controls = (this.cameraManager as unknown as { controls?: OrbitControls }).controls;
    const currentTarget = controls?.target?.clone() ?? new THREE.Vector3();
    const currentPosition = this.cameraManager.activeCamera.position.clone();
    const direction = currentPosition.sub(currentTarget);
    if (direction.lengthSq() < 0.001) {
      direction.set(1, 0.7, 1);
    }
    direction.y = Math.max(direction.y, radius * 0.35);
    direction.normalize();

    const nextPosition = center.clone().add(direction.multiplyScalar(radius * 2.8));
    nextPosition.y = Math.max(nextPosition.y, center.y + radius * 1.1);

    const camera = this.cameraManager.perspCamera;
    camera.position.copy(nextPosition);

    if (controls) {
      controls.object = camera;
      controls.target.copy(center);
      controls.enabled = true;
      controls.enableRotate = true;
      controls.update();
    }

    this.cameraManager.activeCamera = camera;
    this.cameraManager.updatePerspClipPlanes({ target: center });
    this._syncFogState(camera);

    return true;
  }

  removeObjectInstance(instanceId: string) {
    const instance = this.objectInstances.get(instanceId);
    if (!instance) {
      return { removed: false, wasActive: false };
    }

    const wasActive = this.activeObjectInstanceId === instanceId;

    if (wasActive) {
      this.gizmoTool.remove();
      this.placementControls.deactivate();
    }

    this.objectsRoot.remove(instance.wrapper);
    this.objectInstances.delete(instanceId);

    if (wasActive) {
      this.activeObjectInstanceId = null;
      this.modelWrapper = null;
      this.rawModel = null;
      this.modelHeightOffset = 0;
      this._terrainBaseY = 0;
      this.setEditorPhase(this.objectInstances.size > 0 ? "ready" : "idle");
    }

    this._syncShadowState();

    return { removed: true, wasActive };
  }

  refreshModelMaterials() {
    this.objectInstances.forEach(({ model }) => {
      this._applyModelMaterials(model);
    });

    if (this._editorPhase === "placing_building" && this.modelWrapper) {
      this.gizmoTool.rebuild(this.modelWrapper);
    }

    this._syncShadowState();
  }

  removeModel() {
    const instanceId = this.activeObjectInstanceId;
    if (!instanceId) return;
    this.removeObjectInstance(instanceId);
  }

  clearObjects() {
    this.gizmoTool.remove();
    this.placementControls.deactivate();

    this.objectInstances.forEach(({ wrapper }) => {
      this.objectsRoot.remove(wrapper);
      disposeObjectContent(wrapper);
    });
    this.objectInstances.clear();

    this.objectAssets.forEach(({ template }) => {
      disposeObjectContent(template);
    });
    this.objectAssets.clear();

    this.activeObjectInstanceId = null;
    this.modelWrapper = null;
    this.rawModel = null;
    this.modelHeightOffset = 0;
    this._terrainBaseY = 0;
    this.setEditorPhase("idle");
    this._syncShadowState();
  }

  clearTerrain() {
    this.tileManager.dispose();
    this.tileManager.createLoader();
    this.resetEarthCamera(DEFAULT_HEIGHT);
    this._emitState();
  }

  getModelPlacement(instanceId?: string): ModelPlacement | null {
    const wrapper = instanceId
      ? this.objectInstances.get(instanceId)?.wrapper ?? null
      : this.modelWrapper;
    if (!wrapper) return null;

    return {
      position: {
        x: wrapper.position.x,
        y: wrapper.position.y,
        z: wrapper.position.z,
      },
      rotation: {
        x: wrapper.rotation.x,
        y: wrapper.rotation.y,
        z: wrapper.rotation.z,
      },
      scale: {
        x: wrapper.scale.x,
        y: wrapper.scale.y,
        z: wrapper.scale.z,
      },
    };
  }

  applyModelPlacement(placement: ModelPlacement, instanceId?: string) {
    const wrapper = instanceId
      ? this.objectInstances.get(instanceId)?.wrapper ?? null
      : this.modelWrapper;
    if (!wrapper) return false;

    wrapper.position.set(
      placement.position.x,
      placement.position.y,
      placement.position.z,
    );
    wrapper.rotation.set(
      placement.rotation.x,
      placement.rotation.y,
      placement.rotation.z,
    );
    wrapper.scale.set(
      placement.scale.x,
      placement.scale.y,
      placement.scale.z,
    );
    wrapper.updateMatrixWorld(true);

    if (wrapper === this.modelWrapper) {
      const tiles = this.tileManager.tiles;
      const terrainY = tiles
        ? getTerrainHeightAt(wrapper.position.x, wrapper.position.z, tiles)
        : null;
      this._terrainBaseY = terrainY ?? 0;
      this.modelHeightOffset = wrapper.position.y - this._terrainBaseY;
    }

    this._refreshSunTracking(wrapper);
    if (this._editorPhase === "placing_building" && wrapper === this.modelWrapper) {
      this.gizmoTool.rebuild(wrapper);
    }
    this._syncShadowState();

    return true;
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

    this._refreshSunTracking(wrapper);
  }

  nudgeModel(delta: number) {
    const wrapper = this.modelWrapper;
    if (!wrapper) return;
    wrapper.position.y += delta;
    this._refreshSunTracking(wrapper);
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
    this._refreshSunTracking(wrapper);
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

  /** Top-down bird's eye camera for the loading phase. */
  setTopDownCamera(height: number) {
    const cm = this.cameraManager;
    const camera = cm.perspCamera;
    const controls = (cm as any).controls as OrbitControls;
    // Straight above looking down — tiny Z offset to avoid gimbal lock
    camera.position.set(0, height, 0.01);
    controls.target.set(0, 0, 0);
    cm.updatePerspClipPlanes({ target: controls.target });
    controls.minPolarAngle = 0;
    controls.maxPolarAngle = Math.PI / 2;
    controls.update();
  }

  captureBlob(): Promise<Blob | null> {
    this._syncFogState();
    this.composer.render();
    return new Promise((resolve) => {
      this.renderer.domElement.toBlob((blob) => resolve(blob), "image/png");
    });
  }

  captureDataUrl(): string {
    this._syncFogState();
    this.composer.render();
    return this.renderer.domElement.toDataURL("image/png");
  }

  /** Apply a saved scene's camera state instantly. */
  applySceneImmediate(scene: SavedScene, _opts?: { skipOverlay?: boolean }) {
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
    this._syncFogState(cm.activeCamera);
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
      thumbnailImageUrl: this.captureDataUrl(),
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

    this._syncFogState(cm.activeCamera);
    this.composer.render();

    const link = document.createElement("a");
    link.download = `${scene.name.replace(/[^a-z0-9_-]/gi, "_")}.png`;
    link.href = this.renderer.domElement.toDataURL("image/png");
    link.click();
  }

  // ── Editor phase transitions ──────────────────────────────────────────────

  enterPlacingBuilding() {
    const wrapper = this.modelWrapper;
    if (!wrapper) return false;

    const { cameraManager } = this;

    this.snapModelToTerrain();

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
      this._refreshSunTracking(wrapper);
    };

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
    this.gizmoTool.remove();
    this.placementControls.deactivate();
    this.cameraManager.switchToPerspective();
    this.setEditorPhase("idle");
  }

  // ── Lower hemisphere shell ───────────────────────────────────────────────

  /**
   * Creates a camera-centered lower hemisphere so everything below the horizon
   * reads as neutral gray without relying on a large ground plane.
   */
  private _showLowerHemisphere() {
    if (this._lowerHemisphere) return;

    const geo = new THREE.SphereGeometry(
      LOWER_HEMISPHERE_RADIUS,
      48,
      24,
      0,
      Math.PI * 2,
      Math.PI / 2,
      Math.PI / 2,
    );
    const mat = new THREE.MeshBasicMaterial({
      color: LOWER_HEMISPHERE_COLOR,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    mat.toneMapped = false;

    const hemisphere = new THREE.Mesh(geo, mat);
    hemisphere.frustumCulled = false;
    hemisphere.renderOrder = -1000;
    hemisphere.name = "lowerSceneHemisphere";

    this.scene.add(hemisphere);
    this._lowerHemisphere = hemisphere;
  }

  private _hideLowerHemisphere() {
    if (!this._lowerHemisphere) return;
    this.scene.remove(this._lowerHemisphere);
    this._lowerHemisphere.geometry.dispose();
    (this._lowerHemisphere.material as THREE.Material).dispose();
    this._lowerHemisphere = null;
  }

  private _syncLowerHemisphere(camera: THREE.Camera) {
    if (!this._lowerHemisphere) return;
    this._lowerHemisphere.position.copy(camera.position);
  }

  // ── Cleanup ───────────────────────────────────────────────────────────────

  dispose() {
    cancelAnimationFrame(this.frameId);

    const mountNode: HTMLElement = (this as any)._mountNode;
    const resizeObserver: ResizeObserver = (this as any)._resizeObserver;

    this.renderer.domElement.removeEventListener("pointerdown", this._onPointerDown);
    this.renderer.domElement.removeEventListener("pointermove", this._onPointerMove);
    this.renderer.domElement.removeEventListener("pointerup", this._onPointerUp);

    resizeObserver?.disconnect();
    const onResize: EventListener = (this as any)._onResize;
    if (onResize) window.removeEventListener("resize", onResize);

    this.tileManager.dispose();
    this.gizmoTool.dispose();
    this.placementControls.deactivate();
    this.cameraManager.dispose();

    this.objectsRoot.clear();
    this.objectAssets.forEach(({ template }) => {
      disposeObjectContent(template);
    });
    this.objectAssets.clear();
    this.objectInstances.clear();
    this._hideLowerHemisphere();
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
    this._sampleFps(delta);
    this.tileManager.sampleFrameTime(delta * 1000);

    const cm = this.cameraManager;
    const activeCamera = cm.activeCamera ?? cm.perspCamera;

    cm.tick(delta, this._showRenderOverlay);
    this._syncFogState(cm.activeCamera ?? cm.perspCamera);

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

    if (this.tileManager.loader) {
      this.tileManager.tick(activeCamera);
    }

    if (this.objectsRoot.children.length > 0 && this.sunLight.shadow) {
      this._refreshSunTracking(
        this.objectsRoot,
        this.renderFeatures.shadowsEnabled &&
          this.renderFeatures.autoShadowFramingEnabled,
      );
    } else {
      this._updateSunLight(new THREE.Vector3());
    }

    this.composer.setMainCamera(activeCamera);
    this.n8aoPass.camera = activeCamera;
    this._syncLowerHemisphere(activeCamera);

    this.composer.render();
  };

  // ── Resize ────────────────────────────────────────────────────────────────

  private _handleResize(mountNode: HTMLElement) {
    const w = Math.max(mountNode.clientWidth, 1);
    const h = Math.max(mountNode.clientHeight, 1);
    this.cameraManager.handleResize(w, h);
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
  }

  private _syncComposerOutputPass() {
    const passes = [
      this.renderPass,
      this.n8aoPass,
      this.bloomPass,
      this.toneMappingPass,
      this.antialiasPass,
    ];

    passes.forEach((pass) => {
      pass.renderToScreen = false;
    });

    for (let index = passes.length - 1; index >= 0; index -= 1) {
      const pass = passes[index];
      if (!pass.enabled) continue;
      pass.renderToScreen = true;
      return;
    }

    this.renderPass.renderToScreen = true;
  }

  private _syncShadowState() {
    const shadowsEnabled = this.renderFeatures.shadowsEnabled;
    this.renderer.shadowMap.enabled = shadowsEnabled;
    this.sunLight.castShadow = shadowsEnabled;

    this.objectInstances.forEach(({ model }) => {
      model.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.castShadow = shadowsEnabled;
        mesh.receiveShadow = shadowsEnabled;
      });
    });

    if (this.objectsRoot.children.length > 0) {
      this._refreshSunTracking(this.objectsRoot);
    } else {
      this._updateSunLight(new THREE.Vector3());
    }
  }

  private _refreshSunTracking(
    wrapper: THREE.Object3D,
    recomputeModelCenter = true,
  ) {
    if (
      this.renderFeatures.shadowsEnabled &&
      this.renderFeatures.autoShadowFramingEnabled &&
      this.sunLight.shadow
    ) {
      this._updateSunShadowBounds(wrapper);
      return;
    }

    if (recomputeModelCenter) {
      this._getWrapperCenter(wrapper, this.modelCenter);
    }

    this._updateSunLight(this.modelCenter);
  }

  private _getWrapperCenter(wrapper: THREE.Object3D, target: THREE.Vector3) {
    const bounds = this.shadowBounds.setFromObject(wrapper);
    if (bounds.isEmpty()) {
      return target.set(0, 0, 0);
    }

    return bounds.getCenter(target);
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

    this._updateSunLight(center);
  }

  private _updateSunLight(target: THREE.Vector3) {
    const radians = THREE.MathUtils.degToRad(this.sunRotation);
    const horizontalX = Math.cos(radians) * this.sunHorizontalDistance;
    const horizontalZ = Math.sin(radians) * this.sunHorizontalDistance;
    this.sunLight.position.set(
      target.x + horizontalX,
      target.y + this.sunHeight,
      target.z + horizontalZ,
    );
    this.sunLight.target.position.copy(target);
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

  private _screenToWorldXZ(clientX: number, clientY: number): THREE.Vector3 | null {
    const cam = this.cameraManager.activeCamera;
    if (!cam) return null;
    const ndc = this._screenToNDC(clientX, clientY);
    _sharedRaycaster.setFromCamera(ndc, cam);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const target = new THREE.Vector3();
    return _sharedRaycaster.ray.intersectPlane(plane, target) ? target : null;
  }

  private _onPointerDown = (event: PointerEvent) => {
    this.pointerStart = { x: event.clientX, y: event.clientY };
    const phase = this._editorPhase;
    const controls = (this.cameraManager as any).controls as OrbitControls;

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

    if (phase === "placing_building") {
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
    const moved = Math.sqrt(dx * dx + dy * dy) >= 6;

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
    if (phase === "placing_building" && !moved) {
      controls.enabled = true;
    }

    this.pointerIsDown = false;
  };

  private _bindPointerEvents() {
    const el = this.renderer.domElement;
    el.addEventListener("pointerdown", this._onPointerDown);
    el.addEventListener("pointermove", this._onPointerMove);
    el.addEventListener("pointerup", this._onPointerUp);
  }

  private _emitState() {
    this.opts.onStateChange({
      editorPhase: this._editorPhase,
      gizmoHoverType: this.gizmoTool.hoverType,
      flyActive: this.cameraManager.isFlyActive,
      orbitTool: this.cameraManager.activeOrbitTool,
      orbitPanning: this.cameraManager.isOrbitPanning,
      worldGeometryLoaded: !!this.tileManager.tiles,
      worldGeometryVisible: this.tileManager.tiles?.visible ?? false,
      fps: this.fps,
    });
  }

  private _sampleFps(delta: number) {
    this.fpsFrameCount += 1;
    this.fpsElapsed += delta;

    if (this.fpsElapsed < 0.25) return;

    const nextFps = Math.round(this.fpsFrameCount / this.fpsElapsed);
    this.fpsFrameCount = 0;
    this.fpsElapsed = 0;

    if (nextFps === this.fps) return;

    this.fps = nextFps;
    this._emitState();
  }
}
