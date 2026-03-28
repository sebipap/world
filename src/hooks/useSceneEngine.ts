import { useCallback, useEffect, useRef, useState } from "react";

import { DEFAULT_HEIGHT, DEFAULT_LAT, DEFAULT_LON } from "@/constants";
import type { EarthPanelInfo, SavedScene, TerrainLoadPhase } from "@/types";
import { SceneEngine, type SceneEngineState } from "@/engine/SceneEngine";

const DEFAULT_EARTH_INFO: EarthPanelInfo = {
  lat: DEFAULT_LAT.toFixed(5),
  lon: DEFAULT_LON.toFixed(5),
  altitude: `${DEFAULT_HEIGHT} m`,
  tiles: "Waiting for stream",
  copyright: "",
};

/**
 * Creates and owns the SceneEngine for the lifetime of the component.
 * Returns a stable engine ref and reactive UI state slices.
 */
export function useSceneEngine(opts: {
  mountRef: React.RefObject<HTMLDivElement | null>;
  googleApiKey: string;
  earthDetail: number;
  onTransitionEnd: (scene: SavedScene, opts?: { skipOverlay?: boolean }) => void;
  onModelPositionChange?: (heightOffset: number) => void;
}) {
  const engineRef = useRef<SceneEngine | null>(null);

  const [engineState, setEngineState] = useState<SceneEngineState>({
    editorPhase: "idle",
    gizmoHoverType: "none",
    flyActive: false,
    orbitTool: "orbit",
    orbitPanning: false,
    worldGeometryLoaded: false,
    worldGeometryVisible: false,
    fps: 0,
  });

  const [terrainLoadPhase, setTerrainLoadPhase] = useState<TerrainLoadPhase>("streaming");
  const [terrainLoadProgress, setTerrainLoadProgress] = useState(0);
  const [earthInfo, setEarthInfo] = useState<EarthPanelInfo>(DEFAULT_EARTH_INFO);
  const [tileLoaderReady, setTileLoaderReady] = useState(false);
  const [engineReady, setEngineReady] = useState(false);
  const [engineVersion, setEngineVersion] = useState(0);

  // Stable ref to onTransitionEnd so the engine closure doesn't go stale
  const onTransitionEndRef = useRef(opts.onTransitionEnd);
  useEffect(() => { onTransitionEndRef.current = opts.onTransitionEnd; }, [opts.onTransitionEnd]);

  const onModelPositionChangeRef = useRef(opts.onModelPositionChange);
  useEffect(() => { onModelPositionChangeRef.current = opts.onModelPositionChange; }, [opts.onModelPositionChange]);

  const ensureEngine = useCallback(() => {
    const mountNode = opts.mountRef.current;
    if (!mountNode) return null;
    if (engineRef.current) return engineRef.current;

    const engine = new SceneEngine({
      mountNode,
      googleApiKey: opts.googleApiKey,
      earthDetail: opts.earthDetail,
      onStateChange: setEngineState,
      onLoadPhaseChange: (phase) => {
        setTerrainLoadPhase(phase);
      },
      onLoadProgressChange: setTerrainLoadProgress,
      onEarthInfoChange: (partial) => {
        setEarthInfo((prev) => {
          const next = { ...prev, ...partial };
          // Skip re-render if nothing changed
          for (const key of Object.keys(partial) as (keyof EarthPanelInfo)[]) {
            if (next[key] !== prev[key]) return next;
          }
          return prev;
        });
      },
      onFrozen: (_terrainY, _autoHeight) => {
        // Camera positioning is handled inside TileManager / SceneEngine
        // React just needs to know it froze — terrainLoadPhase update handles that
      },
      onTransitionEnd: (scene, transOpts) => {
        onTransitionEndRef.current(scene, transOpts);
      },
      onEngineReady: () => {
        setEngineReady(true);
      },
      onModelPositionChange: (heightOffset) => {
        onModelPositionChangeRef.current?.(heightOffset);
      },
    });

    // Create tile loader immediately after engine is ready
    engine.tileManager.createLoader();
    setTileLoaderReady(true);

    engineRef.current = engine;
    setEngineVersion((value) => value + 1);
    return engine;
  }, [opts.earthDetail, opts.googleApiKey, opts.mountRef]);

  // ── Dispose engine on unmount ─────────────────────────────────────────────
  useEffect(() => {
    return () => {
      if (!engineRef.current) return;
      engineRef.current.dispose();
      engineRef.current = null;
    };
  }, []);

  // ── Prevent browser zoom ───────────────────────────────────────────────────
  useEffect(() => {
    const zoomKeys = new Set(["+", "=", "-", "0"]);

    const preventKey = (e: KeyboardEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      if (!zoomKeys.has(e.key)) return;
      e.preventDefault();
    };
    const preventWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
    };
    const preventGesture = (e: Event) => e.preventDefault();

    window.addEventListener("keydown", preventKey);
    window.addEventListener("wheel", preventWheel, { passive: false });
    document.addEventListener("gesturestart", preventGesture, { passive: false });
    document.addEventListener("gesturechange", preventGesture, { passive: false });
    document.addEventListener("gestureend", preventGesture, { passive: false });

    return () => {
      window.removeEventListener("keydown", preventKey);
      window.removeEventListener("wheel", preventWheel);
      document.removeEventListener("gesturestart", preventGesture);
      document.removeEventListener("gesturechange", preventGesture);
      document.removeEventListener("gestureend", preventGesture);
    };
  }, []);

  // ── earthDetail changes ───────────────────────────────────────────────────
  useEffect(() => {
    engineRef.current?.setEarthDetail(opts.earthDetail);
  }, [opts.earthDetail]);

  const getEngine = useCallback(() => engineRef.current, []);

  return {
    engineRef,
    getEngine,
    ensureEngine,
    engineState,
    terrainLoadPhase,
    terrainLoadProgress,
    earthInfo,
    setEarthInfo,
    tileLoaderReady,
    engineReady,
    engineVersion,
  };
}
