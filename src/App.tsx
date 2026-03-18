import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DownloadMinimalistic, Eye } from "@solar-icons/react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

import { AppSidebar } from "@/components/AppSidebar";
import { LocationStep } from "@/components/steps/LocationStep";
import { TerrainStep } from "@/components/steps/TerrainStep";
import { UploadStep } from "@/components/steps/UploadStep";
import { SceneStep } from "@/components/steps/SceneStep";
import { DEFAULT_HEIGHT, DEFAULT_LAT, DEFAULT_LON } from "@/constants";
import { useSceneEngine } from "@/hooks/useSceneEngine";
import { useAiEdit } from "@/hooks/useAiEdit";
import { useHdriSettings } from "@/hooks/useHdriSettings";
import { useMaterialSettings } from "@/hooks/useMaterialSettings";
import { useSavedScenes } from "@/hooks/useSavedScenes";
import { useTerrainSettings } from "@/hooks/useTerrainSettings";
import { applyEarthTransform, formatBytes, getFileMaps } from "@/lib/geo";
import {
  applyModelMaterialAssignments,
  createModelMaterialSlots,
  prepareLoadedModelMaterials,
} from "@/lib/materials";
import { disposeObjectContent } from "@/lib/scene";
import type {
  ModelMaterialSlot,
  ModelStats,
  SavedScene,
  WizardStep,
} from "@/types";

/* ─────────────────────────────────────────────────────────────────────────── */

function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const googleApiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "").trim();
  const isMac = navigator.platform.toLowerCase().includes("mac");

  /* ── Wizard ──────────────────────────────────────────────────────────────── */
  const [wizardStep, setWizardStep] = useState<WizardStep>("location");

  /* ── Sidebar state (persists across wizard steps) ───────────────────────── */
  const [sidebarActiveId, setSidebarActiveId] = useState("location");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [locationSelected, setLocationSelected] = useState(false);

  // Auto-advance the active sidebar panel when the wizard step changes
  useEffect(() => {
    const stepToPanel: Record<WizardStep, string> = {
      location: "location",
      terrain: "terrain",
      upload: "model",
      scene: "camera",
    };
    setSidebarActiveId(stepToPanel[wizardStep]);
  }, [wizardStep]);

  /* ── Status / error ──────────────────────────────────────────────────────── */
  const [status, setStatus] = useState(
    "Navigate the Earth. Import a GLTF model to place it on the terrain.",
  );
  const [error, setError] = useState("");
  const [materialError, setMaterialError] = useState("");

  /* ── Model ───────────────────────────────────────────────────────────────── */
  const [modelFile, setModelFile] = useState<File | null>(null);
  const [supportFiles, setSupportFiles] = useState<File[]>([]);
  const [stats, setStats] = useState<ModelStats | null>(null);
  const [materialSlots, setMaterialSlots] = useState<ModelMaterialSlot[]>([]);
  const [selectedMaterialSlotId, setSelectedMaterialSlotId] = useState<string | null>(null);
  const cleanupUrlsRef = useRef<string[]>([]);

  /* ── Fly FOV ─────────────────────────────────────────────────────────────── */
  const [flyFov, setFlyFov] = useState(60);

  /* ── Model height offset ─────────────────────────────────────────────────── */
  const [modelHeightOffset, setModelHeightOffset] = useState(0);

  /* ── Ground plane height (driven by polygon) ────────────────────────────── */
  const [groundPlaneHeight, setGroundPlaneHeight] = useState<number | null>(null);

  /* ── Render overlay ──────────────────────────────────────────────────────── */
  const [showRenderOverlay, setShowRenderOverlay] = useState(false);
  const pendingOverlayUrlRef = useRef<string | null>(null);

  /* ── Earth location pending ──────────────────────────────────────────────── */
  const [earthPendingLocation, setEarthPendingLocation] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [earthDetail, setEarthDetail] = useState(0.5);

  /* ── Scene counter for naming ────────────────────────────────────────────── */
  const sceneCounter = useRef(0);

  /* ── Domain hooks ────────────────────────────────────────────────────────── */
  const terrain = useTerrainSettings();
  const hdri = useHdriSettings();
  const materials = useMaterialSettings();
  const scenes = useSavedScenes();

  // Stable ref used by onTransitionEnd to avoid circular dependency
  const onTransitionEndRef = useRef<(scene: SavedScene, opts?: { skipOverlay?: boolean }) => void>(
    () => {},
  );

  /* ── Engine ──────────────────────────────────────────────────────────────── */
  const {
    engineRef,
    getEngine,
    engineState,
    terrainLoadPhase,
    terrainLoadProgress,
    earthInfo,
    setEarthInfo,
    engineReady,
  } = useSceneEngine({
    mountRef,
    googleApiKey,
    earthDetail,
    onTransitionEnd: useCallback(
      (scene: SavedScene, opts?: { skipOverlay?: boolean }) => {
        onTransitionEndRef.current(scene, opts);
      },
      [],
    ),
    onModelPositionChange: useCallback(
      (heightOffset: number) => {
        // TransformControls moved the model — sync React height state
        setModelHeightOffset(Math.round(heightOffset * 10) / 10);
      },
      [],
    ),
    onModelSurfacePick: useCallback((slotId: string | null) => {
      if (!slotId) return;
      setSelectedMaterialSlotId(slotId);
      setSidebarActiveId("materials");
    }, []),
  });

  // Now that getEngine is defined, wire up the ref
  const hideRenderOverlay = useCallback(() => {
    pendingOverlayUrlRef.current = null;
    setShowRenderOverlay(false);
  }, []);

  const requestRenderOverlay = useCallback((url: string | null) => {
    pendingOverlayUrlRef.current = url;
    if (!url) {
      setShowRenderOverlay(false);
      return;
    }

    const img = new Image();
    img.onload = () => {
      if (pendingOverlayUrlRef.current === url) {
        setShowRenderOverlay(true);
      }
    };
    img.onerror = () => {
      if (pendingOverlayUrlRef.current === url) {
        setShowRenderOverlay(true);
      }
    };
    img.src = url;
  }, []);

  useEffect(() => {
    onTransitionEndRef.current = (scene: SavedScene, opts?: { skipOverlay?: boolean }) => {
      getEngine()?.applySceneImmediate(scene, opts);
      // After transition, show render overlay if this scene has a render
      if (!opts?.skipOverlay && scene.renderImageUrl) {
        requestRenderOverlay(scene.renderImageUrl);
      }
    };
  }, [getEngine, requestRenderOverlay]);

  /* ── AI edit ─────────────────────────────────────────────────────────────── */
  const aiEdit = useAiEdit({
    activeSceneIdRef: scenes.activeSceneIdRef,
    captureBlob: useCallback(
      () => getEngine()?.captureBlob() ?? Promise.resolve(null),
      [getEngine],
    ),
    onRenderReady: scenes.setSceneRenderUrl,
    onShowOverlay: requestRenderOverlay,
  });

  /* ── Sync engine render overlay ref ──────────────────────────────────────── */
  useEffect(() => {
    getEngine()?.setShowRenderOverlay(showRenderOverlay);
  }, [showRenderOverlay, getEngine]);

  /* ── Sync polygon config → engine ───────────────────────────────────────── */
  useEffect(() => {
    getEngine()?.setPolygonConfig({
      terrainTextureType: terrain.terrainTextureType,
      terrainPlainColor: terrain.terrainPlainColor,
      terrainHeightOffset: terrain.terrainHeightOffset,
      flattenTerrain: terrain.flattenTerrain,
    });
    getEngine()?.polygonTool.rebuild();
    getEngine()?.updateTerrainMask();
  }, [
    terrain.terrainTextureType,
    terrain.terrainPlainColor,
    terrain.terrainHeightOffset,
    terrain.flattenTerrain,
    getEngine,
  ]);

  /* ── Sync ground plane height from polygon changes ───────────────────────── */
  useEffect(() => {
    const engine = getEngine();
    if (!engine) return;
    const handler = (e: Event) => {
      const { height } = e as Event & { height: number | null };
      setGroundPlaneHeight(
        height !== null ? height + terrain.terrainHeightOffset : null,
      );
    };
    engine.polygonTool.addEventListener("groundHeightChange", handler);
    return () => engine.polygonTool.removeEventListener("groundHeightChange", handler);
  }, [getEngine, terrain.terrainHeightOffset]);

  /* ── HDRI settings → engine ──────────────────────────────────────────────── */
  useEffect(() => {
    getEngine()?.applyHdriSettings({
      enabled: hdri.hdriEnabled,
      background: hdri.hdriBackground,
      intensity: hdri.hdriIntensity,
      blur: hdri.hdriBlur,
    });
  }, [hdri.hdriEnabled, hdri.hdriBackground, hdri.hdriIntensity, hdri.hdriBlur, getEngine]);

  useEffect(() => {
    getEngine()?.setToneMappingExposure(hdri.toneMappingExposure);
  }, [hdri.toneMappingExposure, getEngine]);

  /* ── Material settings → model ──────────────────────────────────────────── */
  useEffect(() => {
    const engine = getEngine();
    const model = engine?.rawModel;
    if (!engine || !model || !modelFile || materialSlots.length === 0) return;

    let cancelled = false;

    const run = async () => {
      try {
        await applyModelMaterialAssignments(model, materials.materialAssignments, {
          roughness: materials.materialRoughness,
          metalness: materials.materialMetalness,
          envMapIntensity: materials.materialEnvMapIntensity,
          normalScale: materials.materialNormalScale,
          displacementScale: materials.materialDisplacementScale,
          textureRepeat: materials.materialTextureRepeat,
        });
        if (cancelled) return;
        setMaterialError("");
        engine.refreshModelMaterials();
      } catch (materialLoadError) {
        if (cancelled) return;
        const typedError = materialLoadError as Error;
        setMaterialError(
          typedError.message || "Unable to load the selected material preset.",
        );
      }
    };

    run();

    return () => {
      cancelled = true;
    };
  }, [
    getEngine,
    modelFile,
    materialSlots,
    materials.materialAssignments,
    materials.materialRoughness,
    materials.materialMetalness,
    materials.materialEnvMapIntensity,
    materials.materialNormalScale,
    materials.materialDisplacementScale,
    materials.materialTextureRepeat,
  ]);

  /* ── Fly FOV → engine ────────────────────────────────────────────────────── */
  useEffect(() => {
    getEngine()?.cameraManager.setFlyFov(flyFov);
  }, [flyFov, getEngine]);

  /* ── Clear model when flattenTerrain turns on ────────────────────────────── */
  useEffect(() => {
    if (!terrain.flattenTerrain) return;
    const engine = getEngine();
    if (!engine) return;
    engine.removeModel();
    engine.gizmoTool.remove();
    setModelFile(null);
    setSupportFiles([]);
    setStats(null);
    setMaterialSlots([]);
    setSelectedMaterialSlotId(null);
    materials.setMaterialAssignments({});
    const phase = engine.polygonTool.closed ? "drawing_polygon" : "idle";
    engine.setEditorPhase(phase);
    setStatus("Flatten terrain enabled. Existing building removed.");
  }, [terrain.flattenTerrain, getEngine, materials.setMaterialAssignments]);

  /* ── Clear model when file removed ─────────────────────────────────────────*/
  useEffect(() => {
    if (modelFile) return;
    getEngine()?.removeModel();
    setStats(null);
    setMaterialSlots([]);
    setSelectedMaterialSlotId(null);
    materials.setMaterialAssignments({});
    setModelHeightOffset(0);
  }, [modelFile, getEngine, materials.setMaterialAssignments]);

  /* ── Load GLTF model ─────────────────────────────────────────────────────── */
  useEffect(() => {
    const engine = getEngine();
    if (!modelFile || !engine) return undefined;

    const scene = engine.scene;
    const loader = new GLTFLoader();
    const urlMap = getFileMaps(modelFile, supportFiles);

    cleanupUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    cleanupUrlsRef.current = [];

    loader.manager.setURLModifier((url) => {
      const normalized = url.replace(/^\.\//, "");
      const matched =
        urlMap.get(url) ||
        urlMap.get(normalized) ||
        urlMap.get(decodeURIComponent(normalized));
      if (!matched) return url;
      const objectUrl = URL.createObjectURL(matched);
      cleanupUrlsRef.current.push(objectUrl);
      return objectUrl;
    });

    const gatherStats = (root: THREE.Object3D) => {
      let materials = 0;
      let meshes = 0;
      root.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.isMesh) {
          meshes += 1;
          const mat = mesh.material;
          materials += Array.isArray(mat) ? mat.length : 1;
        }
      });
      return { meshes, materials };
    };

    const readFile = async () => {
      setError("");
      setStatus(`Loading ${modelFile.name}...`);

      try {
        const data = await modelFile.arrayBuffer();
        const isBinary = modelFile.name.toLowerCase().endsWith(".glb");

        loader.parse(
          isBinary ? data : new TextDecoder().decode(data),
          "./",
          (gltf) => {
            engine.removeModel();
            const model = gltf.scene || gltf.scenes?.[0];
            if (!model) {
              setError("No scene data found in this file.");
              setStatus("Upload a valid GLTF/GLB scene to continue.");
              return;
            }

            prepareLoadedModelMaterials(model);
            const slots = createModelMaterialSlots(model);

            // Center model at local origin
            model.updateMatrixWorld(true);
            const box = new THREE.Box3().setFromObject(model);
            const center = box.getCenter(new THREE.Vector3());
            model.position.set(-center.x, -box.min.y, -center.z);
            model.updateMatrixWorld(true);

            const wrapper = new THREE.Group();
            wrapper.name = "model-placement-wrapper";
            wrapper.add(model);

            const { polygonTool } = engine;
            if (polygonTool.closed && polygonTool.vertices.length >= 3) {
              const polyCenter = polygonTool.getCenter();
              wrapper.position.set(polyCenter.x, polyCenter.y, polyCenter.z);
            } else {
              wrapper.position.set(0, 0, 0);
            }

            scene.add(wrapper);
            engine.modelWrapper = wrapper;
            engine.rawModel = model;
            engine.refreshModelMaterials();

            setMaterialSlots(slots);
            setSelectedMaterialSlotId(slots[0]?.id ?? null);
            materials.setMaterialAssignments({});
            setStats(gatherStats(model));
            setStatus(`Loaded ${modelFile.name}. Entering placement mode...`);
            engine.enterPlacingBuilding();
          },
          (parseError) => {
            setStats(null);
            setError(parseError.message || "Unable to parse this model.");
            setStatus("The model could not be loaded.");
          },
        );
      } catch (loadError) {
        const typedError = loadError as Error;
        setStats(null);
        setError(typedError.message || "Unable to read this file.");
        setStatus("The model could not be loaded.");
      }
    };

    readFile();

    return () => {
      cleanupUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
      cleanupUrlsRef.current = [];
      loader.manager.setURLModifier(undefined);
    };
  }, [modelFile, supportFiles, getEngine]);

  /* ── Navigation helpers ──────────────────────────────────────────────────── */

  const navigateToLocation = useCallback(
    (lat: number, lng: number, address?: string) => {
      setEarthPendingLocation({ lat, lng });
      setError("");
      setStatus(
        address
          ? `Location set: ${address}`
          : `Location set: ${lat.toFixed(4)}, ${lng.toFixed(4)}`,
      );
      setEarthInfo((c) => ({
        ...c,
        lat: lat.toFixed(5),
        lon: lng.toFixed(5),
      }));

      const engine = getEngine();
      if (engine?.tileManager.tiles) {
        applyEarthTransform(engine.tileManager.tiles, lng, lat, 0);
        engine.resetEarthCamera(DEFAULT_HEIGHT);
        setEarthInfo((c) => ({
          ...c,
          lat: lat.toFixed(5),
          lon: lng.toFixed(5),
          altitude: `${Math.round(DEFAULT_HEIGHT)} m`,
        }));
      }
    },
    [getEngine, setEarthInfo],
  );

  const initGoogleTiles = useCallback(() => {
    const engine = getEngine();
    if (!engine) return;
    if (!googleApiKey) {
      setError("Set VITE_GOOGLE_MAPS_API_KEY in .env to enable Google Earth.");
      return;
    }

    const lat = earthPendingLocation?.lat ?? DEFAULT_LAT;
    const lon = earthPendingLocation?.lng ?? DEFAULT_LON;

    engine.tileManager.init(lat, lon, earthDetail);
    engine.resetEarthCamera(DEFAULT_HEIGHT);

    const controls = (engine.cameraManager as any).controls;
    if (controls) controls.enabled = false;
  }, [getEngine, googleApiKey, earthPendingLocation, earthDetail]);

  const handleEarthNavigate = useCallback(() => {
    if (!earthPendingLocation) {
      setError("Select a location from the address search.");
      return;
    }
    navigateToLocation(earthPendingLocation.lat, earthPendingLocation.lng);
  }, [earthPendingLocation, navigateToLocation]);

  /* ── Terrain load triggers wizard step change ────────────────────────────── */
  useEffect(() => {
    if (terrainLoadPhase !== "frozen") return;
    // Enter drawing polygon (triggered after terrain freezes)
    const engine = getEngine();
    if (!engine) return;
    setWizardStep("terrain");
    engine.enterDrawingPolygon();
  }, [terrainLoadPhase, getEngine]);

  /* ── Scene management ────────────────────────────────────────────────────── */

  const handleSaveScene = useCallback(() => {
    const engine = getEngine();
    if (!engine) return;
    const savedScene = engine.saveCurrentScene(sceneCounter);
    scenes.addScene(savedScene);
  }, [getEngine, scenes]);

  const handleRestoreScene = useCallback(
    (scene: SavedScene) => {
      const engine = getEngine();
      if (!engine) return;

      const cm = engine.cameraManager;
      const didStart = cm.startTransition(scene, undefined);
      if (!didStart) {
        engine.applySceneImmediate(scene);
        // Immediate transition — show render overlay if scene has a render
        aiEdit.setAiEditedImageUrl(scene.renderImageUrl ?? null);
        requestRenderOverlay(scene.renderImageUrl ?? null);
      } else {
        // Hide overlay during fly-through; it will be restored on transition end
        hideRenderOverlay();
        aiEdit.setAiEditedImageUrl(scene.renderImageUrl ?? null);
      }
      scenes.updateActiveSceneId(scene.id);
    },
    [getEngine, scenes, aiEdit, hideRenderOverlay, requestRenderOverlay],
  );

  const handleDeleteScene = useCallback(
    (id: string) => {
      scenes.deleteScene(id);
      if (scenes.activeSceneId === id) {
        aiEdit.setAiEditedImageUrl(null);
        hideRenderOverlay();
      }
    },
    [scenes, aiEdit, hideRenderOverlay],
  );

  const handleExportSceneImage = useCallback(
    (scene: SavedScene) => {
      getEngine()?.exportSceneImage(scene);
      scenes.updateActiveSceneId(scene.id);
    },
    [getEngine, scenes],
  );

  /* ── Cursor class ─────────────────────────────────────────────────────────── */

  const { editorPhase, gizmoHoverType, flyActive, polygonClosed, polygonVertexCount } =
    engineState;

  const cursorClass = useMemo(() => {
    if (flyActive) return "cursor-grab";
    if (editorPhase === "drawing_polygon") {
      return "cursor-crosshair";
    }
    if (editorPhase === "placing_building") {
      if (gizmoHoverType === "scale") return "cursor-nwse-resize";
      if (gizmoHoverType === "rotate") return "cursor-alias";
      return "cursor-move";
    }
    return "";
  }, [flyActive, editorPhase, gizmoHoverType]);

  /* ── Terrain settings props ──────────────────────────────────────────────── */

  const terrainSettingsProps = {
    flattenTerrain: terrain.flattenTerrain,
    onToggleFlattenTerrain: () => terrain.setFlattenTerrain((v) => !v),
    terrainTextureType: terrain.terrainTextureType,
    onTerrainTextureTypeChange: terrain.setTerrainTextureType,
    terrainPlainColor: terrain.terrainPlainColor,
    onTerrainPlainColorChange: terrain.setTerrainPlainColor,
    terrainHeightOffset: terrain.terrainHeightOffset,
    onTerrainHeightOffsetChange: terrain.setTerrainHeightOffset,
  };

  /* ── Render ──────────────────────────────────────────────────────────────── */

  /* ── Shared sidebar props ────────────────────────────────────────────────── */

  const sidebarProps = {
    activeId: sidebarActiveId,
    onActiveIdChange: setSidebarActiveId,
    collapsed: sidebarCollapsed,
    onCollapsedChange: setSidebarCollapsed,
    wizardStep,
    googleApiKey,
    earthInfo,
    terrainLoadPhase,
    locationSelected,
    onLocationSelectedChange: setLocationSelected,
    onPlaceSelect: navigateToLocation,
    onSetupTerrain: initGoogleTiles,
    onNavigate: handleEarthNavigate,
    isMac,
    polygonClosed,
    polygonVertexCount,
    groundPlaneHeight,
    onClearPolygon: () => {
      getEngine()?.polygonTool.clear();
      getEngine()?.setEditorPhase("drawing_polygon");
    },
    onContinueToUpload: () => {
      setWizardStep("upload");
      const engine = getEngine();
      if (!engine) return;
      engine.cameraManager.switchToPerspective(engine.polygonTool.getCenter());
      engine.setEditorPhase(terrain.flattenTerrain ? "ready" : "idle");
    },
    editorPhase,
    modelFile,
    stats,
    error,
    onModelFileChange: (file: File | null) => {
      setModelFile(file);
      if (!file) {
        setSupportFiles([]);
        setError("");
        setMaterialError("");
        setMaterialSlots([]);
        setSelectedMaterialSlotId(null);
        materials.setMaterialAssignments({});
        getEngine()?.gizmoTool.remove();
        getEngine()?.enterIdle();
      }
    },
    onRemoveModel: () => {
      setModelFile(null);
      setSupportFiles([]);
      setError("");
      setMaterialError("");
      setMaterialSlots([]);
      setSelectedMaterialSlotId(null);
      materials.setMaterialAssignments({});
      getEngine()?.gizmoTool.remove();
      getEngine()?.enterIdle();
      if (wizardStep === "scene") setWizardStep("upload");
    },
    onRedrawPolygon: () => {
      setWizardStep("terrain");
      getEngine()?.enterDrawingPolygon();
    },
    onNudge: (delta: number) => {
      const newVal = modelHeightOffset + delta;
      getEngine()?.setModelHeightOffset(newVal);
      setModelHeightOffset(newVal);
    },
    modelHeightOffset,
    onModelHeightChange: (newVal: number) => {
      getEngine()?.setModelHeightOffset(newVal);
      setModelHeightOffset(newVal);
    },
    onEnterPlacing: () => {
      if (wizardStep === "scene") setWizardStep("upload");
      getEngine()?.enterPlacingBuilding();
    },
    onDonePlacing: () => getEngine()?.enterReady(),
    onContinueToScene: () => setWizardStep("scene"),
    materialSlots,
    materialAssignments: materials.materialAssignments,
    selectedMaterialSlotId,
    onMaterialSlotPresetChange: materials.setMaterialPresetForSlot,
    materialRoughness: materials.materialRoughness,
    onMaterialRoughnessChange: materials.setMaterialRoughness,
    materialMetalness: materials.materialMetalness,
    onMaterialMetalnessChange: materials.setMaterialMetalness,
    materialEnvMapIntensity: materials.materialEnvMapIntensity,
    onMaterialEnvMapIntensityChange: materials.setMaterialEnvMapIntensity,
    materialNormalScale: materials.materialNormalScale,
    onMaterialNormalScaleChange: materials.setMaterialNormalScale,
    materialDisplacementScale: materials.materialDisplacementScale,
    onMaterialDisplacementScaleChange: materials.setMaterialDisplacementScale,
    materialTextureRepeat: materials.materialTextureRepeat,
    onMaterialTextureRepeatChange: materials.setMaterialTextureRepeat,
    materialError,
    hdriEnabled: hdri.hdriEnabled,
    hdriBackground: hdri.hdriBackground,
    hdriIntensity: hdri.hdriIntensity,
    hdriBlur: hdri.hdriBlur,
    toneMappingExposure: hdri.toneMappingExposure,
    onHdriEnabledToggle: () => hdri.setHdriEnabled((v) => !v),
    onHdriBackgroundToggle: () => hdri.setHdriBackground((v) => !v),
    onHdriIntensityChange: hdri.setHdriIntensity,
    onHdriBlurChange: hdri.setHdriBlur,
    onToneMappingExposureChange: hdri.setToneMappingExposure,
    flyActive,
    flyFov,
    onFlyFovChange: setFlyFov,
    onActivateFlyMode: () => getEngine()?.cameraManager.activateFlyMode(flyFov),
    onExitFlyMode: () => {
      const engine = getEngine();
      if (!engine) return;
      engine.cameraManager.exitFlyMode();
      const eyePos = engine.cameraManager.perspCamera.position.clone();
      engine.cameraManager.switchToPerspective(
        new THREE.Vector3(eyePos.x, 0, eyePos.z),
      );
    },
    savedScenes: scenes.savedScenes,
    activeSceneId: scenes.activeSceneId,
    editingSceneId: scenes.editingSceneId,
    editingSceneName: scenes.editingSceneName,
    onEditingSceneNameChange: scenes.setEditingSceneName,
    aiGeneratingSceneIds: aiEdit.aiGeneratingSceneIds,
    onSaveScene: handleSaveScene,
    onRestoreScene: handleRestoreScene,
    onDeleteScene: handleDeleteScene,
    onExportSceneImage: handleExportSceneImage,
    onStartRename: scenes.startRename,
    onCommitRename: scenes.commitRename,
    onCancelRename: scenes.cancelRename,
    aiEditPrompt: aiEdit.aiEditPrompt,
    onAiEditPromptChange: aiEdit.setAiEditPrompt,
    aiEditedImageUrl: aiEdit.aiEditedImageUrl,
    aiEditError: aiEdit.aiEditError,
    onGenerateAiEdit: aiEdit.generateAiEdit,
    onShowRenderOverlay: () => requestRenderOverlay(aiEdit.aiEditedImageUrl),
    onDiscardRender: () => {
      aiEdit.setAiEditedImageUrl(null);
      aiEdit.setAiEditError(null);
      hideRenderOverlay();
      if (scenes.activeSceneId) {
        scenes.clearSceneRenderUrl(scenes.activeSceneId);
      }
    },
    showRenderOverlay,
    ...terrainSettingsProps,
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#1a1a1a] text-[#e0e0e0]">
      {/* Three.js canvas */}
      <div
        ref={mountRef}
        className={`viewer-canvas absolute inset-0 h-full w-full ${cursorClass}`}
      />



      {/* Fullscreen render overlay */}
      {showRenderOverlay && aiEdit.aiEditedImageUrl && wizardStep === "scene" && (
        <div className="absolute inset-0 z-10">
          <img
            src={aiEdit.aiEditedImageUrl}
            alt="Rendered scene"
            className="h-full w-full object-cover"
          />
          <button
            type="button"
            className="absolute bottom-5 left-1/2 z-20 -translate-x-1/2 viewer-glass flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold text-[#9a9a9a] transition hover:text-[#e0e0e0] hover:border-white/40"
            onClick={() => {
              const scene = scenes.savedScenes.find(
                (s) => s.id === scenes.activeSceneId,
              );
              if (scene) getEngine()?.applySceneImmediate(scene, { skipOverlay: true });
              hideRenderOverlay();
            }}
          >
            <Eye className="h-3.5 w-3.5" />
            Show 3D view
          </button>
          <a
            href={aiEdit.aiEditedImageUrl}
            download="render.png"
            target="_blank"
            rel="noopener noreferrer"
            className="absolute bottom-5 right-5 z-20 viewer-glass flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold text-[#9a9a9a] transition hover:text-[#e0e0e0] hover:border-white/40"
          >
            <DownloadMinimalistic className="h-3.5 w-3.5" />
            Download
          </a>
        </div>
      )}

      {editorPhase === "drawing_polygon" && (
        <div className="placement-crosshair" />
      )}

      {/* Always-visible sidebar */}
      <div className="absolute inset-y-0 left-0 z-20 pointer-events-auto flex">
        <AppSidebar {...sidebarProps} />
      </div>

      {/* STEP 1 — LOCATION */}
      {wizardStep === "location" && (
        <LocationStep
          terrainLoadPhase={terrainLoadPhase}
          engineReady={engineReady}
          locationSelected={locationSelected}
          onSetupTerrain={initGoogleTiles}
        />
      )}

      {/* STEP 2 — TERRAIN */}
      {wizardStep === "terrain" && (
        <TerrainStep
          isMac={isMac}
          polygonClosed={polygonClosed}
          onBack={() => {
            setWizardStep("location");
            getEngine()?.enterIdle();
          }}
        />
      )}

      {/* STEP 3 — UPLOAD */}
      {wizardStep === "upload" && (
        <UploadStep
          editorPhase={editorPhase}
        />
      )}

      {/* STEP 4 — SCENE */}
      {wizardStep === "scene" && (
        <SceneStep
          aiEditedImageUrl={aiEdit.aiEditedImageUrl}
          onShowRenderOverlay={() => requestRenderOverlay(aiEdit.aiEditedImageUrl)}
          showRenderOverlay={showRenderOverlay}
        />
      )}

      {/* Global error toast */}
      {error && wizardStep !== "location" && (
        <div className="pointer-events-none absolute bottom-4 left-1/2 z-30 -translate-x-1/2 sm:bottom-5">
          <div className="pointer-events-auto rounded-[3px] border border-[rgba(248,113,113,0.28)] bg-[rgba(45,20,20,0.95)] px-4 py-2 text-xs text-coral-400 shadow-lg backdrop-blur-md">
            {error}
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
