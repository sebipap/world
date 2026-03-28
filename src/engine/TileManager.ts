import * as THREE from "three";

import {
  AUTO_CAMERA_OFFSET,
  DEFAULT_HEIGHT,
  GOOGLE_TILES_URL,
  STATIC_LOAD_RADIUS,
  STATIC_LOAD_STABLE_SECONDS,
  STATIC_QUALITY_PROFILE,
  STATIC_TILE_CACHE_SIZE,
  TERRAIN_RAYCAST_HEIGHT,
  TILE_DOWNLOAD_CONCURRENCY,
  TILE_REQUEST_TIMEOUT_MS,
} from "@/constants";
import { applyEarthTransform } from "@/lib/geo";
import type { EarthPanelInfo, TerrainLoadPhase } from "@/types";
import {
  OGC3DTile,
  TileLoader,
  getOGC3DTilesCopyrightInfo,
} from "../threedtiles";

const _terrainRay = new THREE.Raycaster();
_terrainRay.far = TERRAIN_RAYCAST_HEIGHT * 2;
const _terrainRayOrigin = new THREE.Vector3();
const _terrainRayDir = new THREE.Vector3(0, -1, 0);
const TILE_ENV_INTENSITY = 0.65;
const DEV_TERRAIN_PROFILING = import.meta.env.DEV;
const DEV_POST_FREEZE_SAMPLE_MS = 3_000;
const DEV_FRAME_SAMPLE_LIMIT = 240;

type TileMaterial = THREE.Material & {
  color?: THREE.Color;
  map?: THREE.Texture | null;
  lightMap?: THREE.Texture | null;
  aoMap?: THREE.Texture | null;
  normalMap?: THREE.Texture | null;
  roughnessMap?: THREE.Texture | null;
  metalnessMap?: THREE.Texture | null;
  alphaMap?: THREE.Texture | null;
  emissive?: THREE.Color;
  emissiveMap?: THREE.Texture | null;
  emissiveIntensity?: number;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
  flatShading?: boolean;
  alphaTest?: number;
  depthWrite?: boolean;
  depthTest?: boolean;
  wireframe?: boolean;
  fog?: boolean;
  vertexColors?: boolean;
  toneMapped?: boolean;
  metalness?: number;
  roughness?: number;
  envMapIntensity?: number;
  normalScale?: THREE.Vector2;
  isMeshBasicMaterial?: boolean;
  isMeshStandardMaterial?: boolean;
  isMeshPhysicalMaterial?: boolean;
};

type TileUpdateInfo = {
  numTilesLoaded: number;
  numTilesRendered: number;
  maxLOD: number;
  percentageLoaded: number;
};

type FrameSampleSummary = {
  samples: number;
  medianMs: number;
  p95Ms: number;
};

function summarizeFrameSamples(samples: number[]): FrameSampleSummary | null {
  if (samples.length === 0) return null;

  const sorted = [...samples].sort((a, b) => a - b);
  const percentile = (value: number) => {
    const index = Math.min(
      sorted.length - 1,
      Math.max(0, Math.ceil(sorted.length * value) - 1),
    );
    return Number(sorted[index].toFixed(2));
  };

  return {
    samples: sorted.length,
    medianMs: percentile(0.5),
    p95Ms: percentile(0.95),
  };
}

class TerrainLoadProfiler {
  private startTime = 0;
  private freezeTimeMs: number | null = null;
  private loadingFrames: number[] = [];
  private frozenFrames: number[] = [];
  private latestStats: TileUpdateInfo | null = null;
  private postFreezeLogged = false;

  begin() {
    if (!DEV_TERRAIN_PROFILING) return;
    this.startTime = performance.now();
    this.freezeTimeMs = null;
    this.loadingFrames = [];
    this.frozenFrames = [];
    this.latestStats = null;
    this.postFreezeLogged = false;
  }

  updateStats(info?: TileUpdateInfo) {
    if (!DEV_TERRAIN_PROFILING || !info) return;
    this.latestStats = {
      numTilesLoaded: info.numTilesLoaded,
      numTilesRendered: info.numTilesRendered,
      maxLOD: info.maxLOD,
      percentageLoaded: info.percentageLoaded,
    };
  }

  sampleFrame(deltaMs: number, phase: TerrainLoadPhase) {
    if (!DEV_TERRAIN_PROFILING || this.startTime === 0) return;

    if (phase === "loading") {
      if (this.loadingFrames.length < DEV_FRAME_SAMPLE_LIMIT) {
        this.loadingFrames.push(deltaMs);
      }
      return;
    }

    if (
      phase !== "frozen" ||
      this.freezeTimeMs === null ||
      this.postFreezeLogged
    ) {
      return;
    }

    if (this.frozenFrames.length < DEV_FRAME_SAMPLE_LIMIT) {
      this.frozenFrames.push(deltaMs);
    }

    const elapsedSinceFreeze = performance.now() - (this.startTime + this.freezeTimeMs);
    if (elapsedSinceFreeze < DEV_POST_FREEZE_SAMPLE_MS) return;

    console.info("[terrain-profiler] post-freeze", {
      freezeTimeMs: Number(this.freezeTimeMs.toFixed(1)),
      frameTime: summarizeFrameSamples(this.frozenFrames),
      ...this.latestStats,
    });
    this.postFreezeLogged = true;
  }

  markFrozen() {
    if (!DEV_TERRAIN_PROFILING || this.startTime === 0 || this.freezeTimeMs !== null) {
      return;
    }

    this.freezeTimeMs = performance.now() - this.startTime;
    console.info("[terrain-profiler] freeze", {
      freezeTimeMs: Number(this.freezeTimeMs.toFixed(1)),
      frameTime: summarizeFrameSamples(this.loadingFrames),
      ...this.latestStats,
    });
  }
}

function normalizeTileMaterial(material: TileMaterial) {
  if (material.isMeshStandardMaterial || material.isMeshPhysicalMaterial) {
    material.metalness = 0;
    material.roughness = Math.max(material.roughness ?? 1, 0.95);
    material.envMapIntensity = TILE_ENV_INTENSITY;
    if (material.emissive) material.emissive.setScalar(0);
    if (typeof material.emissiveIntensity === "number") material.emissiveIntensity = 0;
    material.toneMapped = true;
    material.side = THREE.FrontSide;
    material.needsUpdate = true;
    return material;
  }

  if (!material.isMeshBasicMaterial) {
    material.side = THREE.FrontSide;
    material.toneMapped = true;
    material.needsUpdate = true;
    return material;
  }

  const replacement = new THREE.MeshStandardMaterial({
    color: material.color?.clone() ?? new THREE.Color("#ffffff"),
    map: material.map ?? null,
    lightMap: material.lightMap ?? null,
    aoMap: material.aoMap ?? null,
    normalMap: material.normalMap ?? null,
    roughnessMap: material.roughnessMap ?? null,
    metalnessMap: material.metalnessMap ?? null,
    alphaMap: material.alphaMap ?? null,
    transparent: material.transparent ?? false,
    opacity: material.opacity ?? 1,
    side: THREE.FrontSide,
    flatShading: material.flatShading ?? false,
    alphaTest: material.alphaTest ?? 0,
    depthWrite: material.depthWrite ?? true,
    depthTest: material.depthTest ?? true,
    wireframe: material.wireframe ?? false,
    fog: material.fog ?? true,
    vertexColors: material.vertexColors ?? false,
    roughness: 1,
    metalness: 0,
    envMapIntensity: TILE_ENV_INTENSITY,
  });
  replacement.name = material.name;
  replacement.toneMapped = true;
  if (material.normalScale) {
    replacement.normalScale.copy(material.normalScale);
  }
  material.dispose();
  return replacement;
}

function updateTileMaterialResponse(material: TileMaterial) {
  if (material.isMeshStandardMaterial || material.isMeshPhysicalMaterial) {
    material.envMapIntensity = TILE_ENV_INTENSITY;
    if (material.emissive) material.emissive.setScalar(0);
    if (typeof material.emissiveIntensity === "number") material.emissiveIntensity = 0;
  }
  material.toneMapped = true;
  material.side = THREE.FrontSide;
  material.needsUpdate = true;
}

export function getTerrainHeightAt(
  x: number,
  z: number,
  tilesObject: THREE.Object3D,
): number | null {
  _terrainRayOrigin.set(x, TERRAIN_RAYCAST_HEIGHT, z);
  _terrainRay.set(_terrainRayOrigin, _terrainRayDir);
  const hits = _terrainRay.intersectObject(tilesObject, true);
  return hits.length > 0 ? hits[0].point.y : null;
}

type TileManagerOptions = {
  apiKey: string;
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  earthDetail: number;
  onMesh: (mesh: THREE.Mesh) => void;
  onLoadPhaseChange: (phase: TerrainLoadPhase) => void;
  onLoadProgressChange: (pct: number) => void;
  onEarthInfoChange: (info: Partial<EarthPanelInfo>) => void;
  onFrozen: (terrainY: number, autoHeight: number) => void;
};

/**
 * Owns the OGC3DTile Google Earth tiles and TileLoader.
 * Call `init(lat, lon)` once.  Call `tick(camera, infoThrottle)` every frame.
 */
export class TileManager extends EventTarget {
  private opts: TileManagerOptions;
  private terrainProfiler = DEV_TERRAIN_PROFILING ? new TerrainLoadProfiler() : null;

  tiles: OGC3DTile | null = null;
  loader: TileLoader | null = null;
  phase: TerrainLoadPhase = "streaming";

  private stableTimestamp: number | null = null;
  private lastTileCount = 0;
  private infoThrottleRef = 0;
  private loadLoopTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(opts: TileManagerOptions) {
    super();
    this.opts = opts;
  }

  /** Create the TileLoader (call after renderer is ready). */
  createLoader() {
    if (this.loader) return;

    this.loader = new TileLoader({
      downloadParallelism: TILE_DOWNLOAD_CONCURRENCY,
      renderer: this.opts.renderer,
      maxCachedItems: STATIC_TILE_CACHE_SIZE,
      timeout: TILE_REQUEST_TIMEOUT_MS,
      meshCallback: (mesh: any) => {
        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map((material: TileMaterial) =>
            normalizeTileMaterial(material),
          );
        } else if (mesh.material) {
          mesh.material = normalizeTileMaterial(mesh.material as TileMaterial);
        }
        this.opts.onMesh(mesh);
      },
      pointsCallback: (points: any, geometricError: number) => {
        points.material.size = Math.min(1.0, 0.03 * Math.sqrt(geometricError));
        points.material.sizeAttenuation = true;
      },
    });
  }

  /**
   * Create the Google 3D Tiles object and position it at the given lat/lon.
   * Starts a tight loading loop that pumps tile updates as fast as possible
   * instead of waiting for requestAnimationFrame.
   */
  init(lat: number, lon: number, earthDetail: number, camera: THREE.Camera) {
    const { apiKey, renderer, scene, onEarthInfoChange, onLoadPhaseChange, onLoadProgressChange } = this.opts;

    if (!this.loader) {
      throw new Error("TileManager.createLoader() must be called first");
    }

    // Stop any previous loading loop
    if (this.loadLoopTimer !== null) {
      clearTimeout(this.loadLoopTimer);
      this.loadLoopTimer = null;
    }

    if (!this.tiles) {
      const tiles = new OGC3DTile({
        url: GOOGLE_TILES_URL,
        queryParams: { key: apiKey },
        geometricErrorMultiplier: earthDetail,
        loadOutsideView: true,
        tileLoader: this.loader,
        renderer,
        displayCopyright: true,
        static: false,
        loadingStrategy: "IMMEDIATE",
      });
      scene.add(tiles);
      this.tiles = tiles;
      this.dispatchEvent(Object.assign(new Event("tilesCreated"), { tiles }));
    }

    applyEarthTransform(this.tiles, lon, lat, 0);

    onEarthInfoChange({
      lat: lat.toFixed(5),
      lon: lon.toFixed(5),
      altitude: `${Math.round(DEFAULT_HEIGHT)} m`,
      tiles: "Loading",
      copyright: "",
    });

    this.tiles.setStaticLoadMode(
      new THREE.Vector3(0, 0, 0),
      STATIC_LOAD_RADIUS,
      [...STATIC_QUALITY_PROFILE],
    );
    this.terrainProfiler?.begin();

    // Reset stability tracking
    this.stableTimestamp = performance.now();
    this.lastTileCount = 0;
    onLoadProgressChange(0);
    onLoadPhaseChange("loading");
    this.phase = "loading";

    // Start tight loading loop — pumps tile updates via setTimeout(0)
    // instead of once per animation frame, so tree expansion and mesh
    // batch processing run as fast as the event loop allows.
    this._startLoadingLoop(camera);
  }

  /** Apply earth transform without initialising static-load (re-navigate). */
  flyTo(lat: number, lon: number) {
    if (!this.tiles) return;
    applyEarthTransform(this.tiles, lon, lat, 0);
  }

  setGeometricErrorMultiplier(multiplier: number) {
    this.tiles?.setGeometricErrorMultiplier(multiplier);
  }

  sampleFrameTime(deltaMs: number) {
    this.terrainProfiler?.sampleFrame(deltaMs, this.phase);
  }

  refreshMaterialLighting() {
    this.tiles?.traverse((child: THREE.Object3D) => {
      const mesh = child as THREE.Mesh & {
        material?: THREE.Material | THREE.Material[];
      };
      if (!mesh.isMesh || !mesh.material) return;

      const materials = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material];
      materials.forEach((material) =>
        updateTileMaterialResponse(material as TileMaterial),
      );
    });
  }

  /**
   * Tight loading loop that runs via setTimeout(0).
   * Pumps loader.update() + tiles.update() as fast as the event loop allows
   * instead of once per animation frame.  Freezes tiles when stable.
   */
  private _startLoadingLoop(camera: THREE.Camera) {
    const { tiles, loader } = this;
    if (!tiles || !loader) return;

    const { onEarthInfoChange, onLoadPhaseChange, onLoadProgressChange, onFrozen } = this.opts;

    // Each setTimeout(0) has ~4ms browser-imposed delay.  Run multiple
    // pump cycles per task to amortise that cost — yield only when we've
    // spent enough time to keep the UI responsive.
    const BUDGET_MS = 50; // yield to the browser every 50ms

    const task = () => {
      if (this.phase !== "loading") return;

      const deadline = performance.now() + BUDGET_MS;

      while (this.phase === "loading" && performance.now() < deadline) {
        loader.flush();
        const info = tiles.update(camera);
        loader.flush();
        this.terrainProfiler?.updateStats(info);

        const nowMs = performance.now();
        const loaded = info?.numTilesLoaded ?? 0;
        const pct = info?.percentageLoaded ?? 0;

        // Throttle UI progress updates
        if (nowMs - this.infoThrottleRef > 200) {
          this.infoThrottleRef = nowMs;
          onLoadProgressChange(Math.round(pct * 100));
        }

        // Stability check — freeze when no new tiles for N seconds and >=98% loaded
        if (loaded !== this.lastTileCount) {
          this.lastTileCount = loaded;
          this.stableTimestamp = nowMs;
        } else if (this.stableTimestamp !== null) {
          const stableSec = (nowMs - this.stableTimestamp) / 1000;
          if (
            stableSec >= STATIC_LOAD_STABLE_SECONDS &&
            loaded > 0 &&
            pct >= 0.98
          ) {
            tiles.freeze();
            this.phase = "frozen";
            this.loadLoopTimer = null;
            this.terrainProfiler?.markFrozen();
            onLoadPhaseChange("frozen");
            onLoadProgressChange(100);

            const terrainY = getTerrainHeightAt(0, 0, tiles);
            const autoHeight = (terrainY ?? 0) + AUTO_CAMERA_OFFSET;
            onFrozen(terrainY ?? 0, autoHeight);
            onEarthInfoChange({ altitude: `${Math.round(autoHeight)} m` });
            return; // stop the loop
          }
        }
      }

      this.loadLoopTimer = setTimeout(task, 0);
    };

    task();
  }

  /**
   * Called every animation frame.  During loading phase this is a no-op
   * because the tight loading loop handles everything.  After freezing,
   * nothing to do either.
   */
  tick(tileCamera: THREE.Camera): boolean {
    const { tiles, loader } = this;
    if (!tiles || !loader) return false;

    // Loading is handled by _startLoadingLoop, frozen means done
    if (this.phase === "loading" || this.phase === "frozen") return false;

    // Streaming phase (kept for completeness, not used in static-load flow)
    const { onEarthInfoChange } = this.opts;
    loader.update();
    const info = tiles.update(tileCamera);
    this.terrainProfiler?.updateStats(info);
    const now = performance.now();
    if (now - this.infoThrottleRef > 250) {
      this.infoThrottleRef = now;
      const vendors = getOGC3DTilesCopyrightInfo();
      const tilesText = info
        ? Object.entries(info)
            .filter(([k]) => k.toLowerCase().includes("tiles"))
            .map(
              ([k, v]) =>
                `${k}: ${typeof v === "number" ? Math.round(v) : v}`,
            )
            .join(", ") || "Streaming"
        : "Streaming";

      onEarthInfoChange({
        altitude: `${Math.round(tileCamera.position.length())} m`,
        tiles: tilesText,
        copyright: vendors.join(" | "),
      });
    }

    return false;
  }

  dispose() {
    if (this.loadLoopTimer !== null) {
      clearTimeout(this.loadLoopTimer);
      this.loadLoopTimer = null;
    }
    if (this.tiles) {
      this.opts.scene.remove(this.tiles);
      this.tiles.dispose();
      this.tiles = null;
    }
    if (this.loader) {
      this.loader.dispose();
      this.loader = null;
    }
  }
}
