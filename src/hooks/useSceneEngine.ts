import { useCallback, useEffect, useRef, useState } from "react";

import { DEFAULT_HEIGHT, DEFAULT_LAT, DEFAULT_LON } from "@/constants";
import type { EarthPanelInfo, SavedScene, TerrainLoadPhase } from "@/types";
import { SceneEngine, type SceneEngineState } from "@/engine/SceneEngine";

export type { SceneEngineState };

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
  onModelSurfacePick?: (slotId: string | null) => void;
}) {
  const engineRef = useRef<SceneEngine | null>(null);

  const [engineState, setEngineState] = useState<SceneEngineState>({
    editorPhase: "idle",
    gizmoHoverType: "none",
    flyActive: false,
    polygonClosed: false,
    polygonVertexCount: 0,
  });

  const [terrainLoadPhase, setTerrainLoadPhase] = useState<TerrainLoadPhase>("streaming");
  const [terrainLoadProgress, setTerrainLoadProgress] = useState(0);
  const [earthInfo, setEarthInfo] = useState<EarthPanelInfo>(DEFAULT_EARTH_INFO);
  const [tileLoaderReady, setTileLoaderReady] = useState(false);
  const [engineReady, setEngineReady] = useState(false);

  // Stable ref to onTransitionEnd so the engine closure doesn't go stale
  const onTransitionEndRef = useRef(opts.onTransitionEnd);
  useEffect(() => { onTransitionEndRef.current = opts.onTransitionEnd; }, [opts.onTransitionEnd]);

  const onModelPositionChangeRef = useRef(opts.onModelPositionChange);
  useEffect(() => { onModelPositionChangeRef.current = opts.onModelPositionChange; }, [opts.onModelPositionChange]);

  const onModelSurfacePickRef = useRef(opts.onModelSurfacePick);
  useEffect(() => { onModelSurfacePickRef.current = opts.onModelSurfacePick; }, [opts.onModelSurfacePick]);

  // ── Create engine once ────────────────────────────────────────────────────
  useEffect(() => {
    const mountNode = opts.mountRef.current;
    if (!mountNode || engineRef.current) return;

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
      onModelSurfacePick: (slotId) => {
        onModelSurfacePickRef.current?.(slotId);
      },
    });

    // Create tile loader immediately after engine is ready
    engine.tileManager.createLoader();
    setTileLoaderReady(true);

    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opts.mountRef]); // Only re-create if mount node changes (never in practice)

  // ── Undo/redo keyboard handler ────────────────────────────────────────────
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;
      if (engine.editorPhase !== "drawing_polygon" || engine.polygonTool.closed) return;
      if (event.key.toLowerCase() !== "z") return;
      if (!event.metaKey && !event.ctrlKey) return;
      event.preventDefault();
      if (event.shiftKey) {
        const wasEmpty = engine.polygonTool.redo();
        if (!wasEmpty) engine.setTileCameraOverride(null);
      } else {
        const wentEmpty = engine.polygonTool.undo();
        if (wentEmpty) engine.setTileCameraOverride(engine.cameraManager.perspCamera);
      }
      engine.updateTerrainMask();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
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
    engineState,
    terrainLoadPhase,
    terrainLoadProgress,
    earthInfo,
    setEarthInfo,
    tileLoaderReady,
    engineReady,
  };
}
