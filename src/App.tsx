import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { IconRotate3d } from "@tabler/icons-react";
import * as THREE from "three";
import { useShallow } from "zustand/react/shallow";

import type { ResolvedPlace } from "@/components/PlacesAutocomplete";
import { ViewerAiRenderPanel } from "@/components/ViewerAiRenderPanel";
import { ViewerObjectsPanel } from "@/components/ViewerObjectsPanel";
import { ViewerScenesPanel } from "@/components/ViewerScenesPanel";
import { ViewerSettingsModal } from "@/components/ViewerSettingsModal";
import { ViewerTopbar } from "@/components/ViewerTopbar";
import { LocationStep } from "@/components/steps/LocationStep";
import { UploadStep } from "@/components/steps/UploadStep";
import { SceneStep } from "@/components/steps/SceneStep";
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
  DEFAULT_LAT,
  DEFAULT_LON,
  DEFAULT_SCENE_BACKGROUND_COLOR,
  DEFAULT_SUN_ROTATION,
  DEFAULT_TONE_MAPPING_EXPOSURE,
} from "@/constants";
import { useSceneEngine } from "@/hooks/useSceneEngine";
import { useAiEdit } from "@/hooks/useAiEdit";
import { useHdriSettings } from "@/hooks/useHdriSettings";
import { useSavedScenes } from "@/hooks/useSavedScenes";
import { loadProject, saveProject } from "@/lib/doualaProject";
import { applyEarthTransform } from "@/lib/geo";
import { useAppStore } from "@/store/appStore";
import { Button } from "@/components/ui/button";
import type { ObjectAsset, PlacedObject, SavedScene } from "@/types";

type PendingProjectFinalize = {
  activeScene: SavedScene | null;
  hasObjects: boolean;
  shouldWaitForTerrain: boolean;
  hasLocation: boolean;
};

type LocationStepStage = "project" | "positioning";

const DEFAULT_PROJECT_NAME = "project";
const DEFAULT_RENDER_FEATURES = {
  ambientOcclusionEnabled: false,
  bloomEnabled: true,
  toneMappingEnabled: true,
  antialiasEnabled: true,
  shadowsEnabled: true,
  autoShadowFramingEnabled: true,
} satisfies ReturnType<typeof useAppStore.getState>["renderFeatures"];

function sanitizeProjectName(value: string) {
  const sanitized = value
    .trim()
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return sanitized || DEFAULT_PROJECT_NAME;
}

function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const objectInputRef = useRef<HTMLInputElement | null>(null);
  const projectInputRef = useRef<HTMLInputElement | null>(null);
  const pendingProjectFinalizeRef = useRef<PendingProjectFinalize | null>(null);
  const [locationStepStage, setLocationStepStage] =
    useState<LocationStepStage>("project");
  const [locationPickerOpen, setLocationPickerOpen] = useState(false);
  const [objectsPanelOpen, setObjectsPanelOpen] = useState(false);
  const [downloadInProgress, setDownloadInProgress] = useState(false);
  const [saveProjectInProgress, setSaveProjectInProgress] = useState(false);
  const [loadProjectInProgress, setLoadProjectInProgress] = useState(false);
  const [objectAssets, setObjectAssets] = useState<ObjectAsset[]>([]);
  const [placedObjects, setPlacedObjects] = useState<PlacedObject[]>([]);
  const [activePlacedObjectId, setActivePlacedObjectId] = useState<string | null>(
    null,
  );
  const googleApiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "").trim();
  const {
    wizardStep,
    setWizardStep,
    settingsModalOpen,
    setSettingsModalOpen,
    error,
    setError,
    flyFov,
    setFlyFov,
    showRenderOverlay,
    setShowRenderOverlay,
    earthPendingLocation,
    setEarthPendingLocation,
    renderFeatures,
    setRenderFeatures,
    toggleRenderFeature,
  } = useAppStore(
    useShallow((state) => ({
      wizardStep: state.wizardStep,
      setWizardStep: state.setWizardStep,
      settingsModalOpen: state.settingsModalOpen,
      setSettingsModalOpen: state.setSettingsModalOpen,
      error: state.error,
      setError: state.setError,
      flyFov: state.flyFov,
      setFlyFov: state.setFlyFov,
      showRenderOverlay: state.showRenderOverlay,
      setShowRenderOverlay: state.setShowRenderOverlay,
      earthPendingLocation: state.earthPendingLocation,
      setEarthPendingLocation: state.setEarthPendingLocation,
      renderFeatures: state.renderFeatures,
      setRenderFeatures: state.setRenderFeatures,
      toggleRenderFeature: state.toggleRenderFeature,
    })),
  );
  const earthDetail = 0.5;
  const sceneCounter = useRef(0);

  const hdri = useHdriSettings();
  const scenes = useSavedScenes();

  const onTransitionEndRef = useRef<
    (scene: SavedScene, opts?: { skipOverlay?: boolean }) => void
  >(() => {});

  const {
    getEngine,
    ensureEngine,
    engineState,
    terrainLoadPhase,
    terrainLoadProgress,
    setEarthInfo,
    engineReady,
    engineVersion,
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
  });

  const hideRenderOverlay = useCallback(() => {
    setShowRenderOverlay(false);
  }, [setShowRenderOverlay]);

  const requestRenderOverlay = useCallback(
    (url: string | null) => {
      setShowRenderOverlay(!!url);
    },
    [setShowRenderOverlay],
  );

  useEffect(() => {
    onTransitionEndRef.current = (
      scene: SavedScene,
      opts?: { skipOverlay?: boolean },
    ) => {
      getEngine()?.applySceneImmediate(scene, opts);
      if (!opts?.skipOverlay && scene.renderImageUrl) {
        requestRenderOverlay(scene.renderImageUrl);
      }
    };
  }, [getEngine, requestRenderOverlay]);

  const aiEdit = useAiEdit({
    getActiveSceneId: () => useAppStore.getState().activeSceneId,
    captureBlob: useCallback(
      () => getEngine()?.captureBlob() ?? Promise.resolve(null),
      [getEngine],
    ),
    onRenderReady: scenes.setSceneRenderUrl,
    onShowOverlay: requestRenderOverlay,
  });

  useEffect(() => {
    getEngine()?.setShowRenderOverlay(showRenderOverlay);
  }, [engineVersion, showRenderOverlay, getEngine]);

  useEffect(() => {
    getEngine()?.applyHdriSettings({
      enabled: hdri.hdriEnabled,
      background: hdri.hdriBackground,
      backgroundColor: hdri.sceneBackgroundColor,
      intensity: hdri.hdriIntensity,
      blur: hdri.hdriBlur,
      rotation: hdri.hdriRotation,
    });
  }, [
    hdri.hdriEnabled,
    hdri.hdriBackground,
    hdri.sceneBackgroundColor,
    hdri.hdriIntensity,
    hdri.hdriBlur,
    hdri.hdriRotation,
    engineVersion,
    getEngine,
  ]);

  useEffect(() => {
    getEngine()?.applyFogSettings({
      enabled: hdri.fogEnabled,
      color: hdri.fogColor,
      near: hdri.fogNear,
      far: hdri.fogFar,
    });
  }, [hdri.fogEnabled, hdri.fogColor, hdri.fogNear, hdri.fogFar, engineVersion, getEngine]);

  useEffect(() => {
    getEngine()?.setToneMappingExposure(hdri.toneMappingExposure);
  }, [hdri.toneMappingExposure, engineVersion, getEngine]);

  useEffect(() => {
    getEngine()?.setBloomIntensity(hdri.bloomIntensity);
  }, [hdri.bloomIntensity, engineVersion, getEngine]);

  useEffect(() => {
    getEngine()?.setSunRotation(hdri.sunRotation);
  }, [hdri.sunRotation, engineVersion, getEngine]);

  useEffect(() => {
    getEngine()?.applyRenderFeatureSettings(renderFeatures);
  }, [engineVersion, getEngine, renderFeatures]);

  useEffect(() => {
    getEngine()?.cameraManager.setFlyFov(flyFov);
  }, [flyFov, engineVersion, getEngine]);

  const handlePendingPlaceSelect = useCallback(
    (lat: number, lng: number, _address?: string) => {
      setEarthPendingLocation({ lat, lng });
      setError("");
      setEarthInfo((current) => ({
        ...current,
        lat: lat.toFixed(5),
        lon: lng.toFixed(5),
      }));
    },
    [setEarthInfo, setEarthPendingLocation, setError],
  );

  const navigateToLocation = useCallback(
    (lat: number, lng: number, address?: string) => {
      handlePendingPlaceSelect(lat, lng, address);

      const engine = getEngine();
      if (engine?.tileManager.tiles) {
        applyEarthTransform(engine.tileManager.tiles, lng, lat, 0);
        engine.resetEarthCamera(DEFAULT_HEIGHT);
        setEarthInfo((current) => ({
          ...current,
          lat: lat.toFixed(5),
          lon: lng.toFixed(5),
          altitude: `${Math.round(DEFAULT_HEIGHT)} m`,
        }));
      }
    },
    [getEngine, handlePendingPlaceSelect, setEarthInfo],
  );

  const initGoogleTiles = useCallback(
    (place?: ResolvedPlace, detailOverride?: number) => {
      const engine = ensureEngine();
      if (!engine) return;
      if (!googleApiKey) {
        setError(
          "Set VITE_GOOGLE_MAPS_API_KEY in .env to enable Google Earth.",
        );
        return;
      }

      const lat = place?.lat ?? earthPendingLocation?.lat ?? DEFAULT_LAT;
      const lon = place?.lng ?? earthPendingLocation?.lng ?? DEFAULT_LON;

      // Top-down view during loading so user sees tiles filling in from above
      engine.setTopDownCamera(DEFAULT_HEIGHT);
      const cam = engine.cameraManager.activeCamera ?? engine.cameraManager.perspCamera;
      engine.tileManager.init(lat, lon, detailOverride ?? earthDetail, cam);

      const controls = (
        engine.cameraManager as unknown as { controls?: { enabled: boolean } }
      ).controls;
      if (controls) controls.enabled = false;
      setLocationPickerOpen(false);
    },
    [earthDetail, earthPendingLocation, ensureEngine, googleApiKey, setError],
  );

  const handleEarthNavigate = useCallback(
    (place?: ResolvedPlace) => {
      const target = place ?? earthPendingLocation;
      if (!target) {
        setError("Select a location from the address search.");
        return;
      }

      navigateToLocation(target.lat, target.lng, place?.address);
      setLocationPickerOpen(false);
    },
    [earthPendingLocation, navigateToLocation, setError],
  );

  const handleLocationSubmit = useCallback(
    (place: ResolvedPlace) => {
      const engine = getEngine();
      if (engine?.tileManager.tiles) {
        handleEarthNavigate(place);
        return;
      }

      initGoogleTiles(place);
    },
    [getEngine, handleEarthNavigate, initGoogleTiles],
  );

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

      const didStart = engine.cameraManager.startTransition(scene, undefined);
      if (!didStart) {
        engine.applySceneImmediate(scene);
        aiEdit.setAiEditedImageUrl(scene.renderImageUrl ?? null);
        requestRenderOverlay(scene.renderImageUrl ?? null);
      } else {
        hideRenderOverlay();
        aiEdit.setAiEditedImageUrl(scene.renderImageUrl ?? null);
      }

      scenes.updateActiveSceneId(scene.id);
    },
    [aiEdit, getEngine, hideRenderOverlay, requestRenderOverlay, scenes],
  );

  const handleDeleteScene = useCallback(
    (id: string) => {
      scenes.deleteScene(id);
      if (scenes.activeSceneId === id) {
        aiEdit.setAiEditedImageUrl(null);
        hideRenderOverlay();
      }
    },
    [aiEdit, hideRenderOverlay, scenes],
  );

  const downloadBlob = useCallback((blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }, []);

  const resetProjectState = useCallback(
    (nextLocationStepStage: LocationStepStage = "project") => {
    const engine = getEngine();

    pendingProjectFinalizeRef.current = null;
    setLocationStepStage(nextLocationStepStage);

    hideRenderOverlay();
    aiEdit.setAiEditedImageUrl(null);
    aiEdit.setAiEditPrompt("");
    aiEdit.setAiEditError(null);
    aiEdit.setAiEditPanelOpen(false);

    setSettingsModalOpen(false);
    setLocationPickerOpen(false);
    setObjectsPanelOpen(false);
    setActivePlacedObjectId(null);

    scenes.setSavedScenes([]);
    scenes.updateActiveSceneId(null);
    scenes.cancelRename();
    sceneCounter.current = 0;

    setObjectAssets([]);
    setPlacedObjects([]);

    setEarthPendingLocation(null);
    setEarthInfo({
      lat: DEFAULT_LAT.toFixed(5),
      lon: DEFAULT_LON.toFixed(5),
      altitude: `${DEFAULT_HEIGHT} m`,
      tiles: "Waiting for stream",
      copyright: "",
    });

    hdri.setHdriEnabled(true);
    hdri.setHdriBackground(DEFAULT_HDRI_BACKGROUND);
    hdri.setBloomIntensity(DEFAULT_BLOOM_INTENSITY);
    hdri.setSceneBackgroundColor(DEFAULT_SCENE_BACKGROUND_COLOR);
    hdri.setFogEnabled(true);
    hdri.setFogColor(DEFAULT_FOG_COLOR);
    hdri.setFogNear(DEFAULT_FOG_NEAR);
    hdri.setFogFar(DEFAULT_FOG_FAR);
    hdri.setHdriIntensity(DEFAULT_HDRI_INTENSITY);
    hdri.setHdriBlur(DEFAULT_HDRI_BLUR);
    hdri.setLinkedRotation(0);
    hdri.setSunRotation(DEFAULT_SUN_ROTATION);
    hdri.setHdriRotation(DEFAULT_HDRI_ROTATION);
    hdri.setToneMappingExposure(DEFAULT_TONE_MAPPING_EXPOSURE);

    setRenderFeatures({ ...DEFAULT_RENDER_FEATURES });
    setFlyFov(60);
    setWizardStep("location");
    setError("");

    engine?.clearObjects();
    engine?.clearTerrain();
    engine?.enterIdle();
    },
    [
      aiEdit,
      getEngine,
      hdri,
      hideRenderOverlay,
      scenes,
      setEarthInfo,
      setEarthPendingLocation,
      setError,
      setFlyFov,
      setRenderFeatures,
      setSettingsModalOpen,
      setWizardStep,
    ],
  );

  const handleNewProject = useCallback(() => {
    if (saveProjectInProgress || loadProjectInProgress) return;
    resetProjectState("positioning");
  }, [loadProjectInProgress, resetProjectState, saveProjectInProgress]);

  const finalizeLoadedProject = useCallback(() => {
    const pending = pendingProjectFinalizeRef.current;
    if (!pending) return;
    if (pending.shouldWaitForTerrain && terrainLoadPhase !== "frozen") return;

    pendingProjectFinalizeRef.current = null;

    const engine = getEngine();
    if (pending.hasObjects) {
      engine?.enterReady();
    } else {
      engine?.enterIdle();
    }

    if (pending.activeScene) {
      engine?.applySceneImmediate(pending.activeScene, { skipOverlay: true });
      aiEdit.setAiEditedImageUrl(pending.activeScene.renderImageUrl ?? null);
    } else {
      aiEdit.setAiEditedImageUrl(null);
    }

    hideRenderOverlay();
    setActivePlacedObjectId(null);
    setWizardStep(
      pending.hasObjects || pending.activeScene || pending.hasLocation
        ? "scene"
        : "location",
    );
    setLoadProjectInProgress(false);
  }, [aiEdit, getEngine, hideRenderOverlay, setWizardStep, terrainLoadPhase]);

  useEffect(() => {
    finalizeLoadedProject();
  }, [finalizeLoadedProject]);

  const { editorPhase, gizmoHoverType, flyActive, orbitTool, orbitPanning, fps } =
    engineState;
  const { worldGeometryLoaded, worldGeometryVisible } = engineState;

  const cursorClass = useMemo(() => {
    if (flyActive) return "cursor-drone";
    if (editorPhase === "placing_building") {
      if (gizmoHoverType === "scale") return "cursor-nwse-resize";
      if (gizmoHoverType === "rotate") return "cursor-alias";
      return "cursor-move";
    }
    if (orbitTool === "hand" || orbitPanning) return "cursor-hand";
    if (wizardStep !== "location") return "cursor-orbit";
    return "";
  }, [editorPhase, flyActive, gizmoHoverType, orbitPanning, orbitTool, wizardStep]);

  const handleDonePlacing = useCallback(() => {
    getEngine()?.enterReady();
    setActivePlacedObjectId(null);
    setWizardStep("scene");
  }, [getEngine, setWizardStep]);

  const openObjectPicker = useCallback(() => {
    if (!objectInputRef.current) return;
    objectInputRef.current.value = "";
    objectInputRef.current.click();
  }, []);

  const openProjectPicker = useCallback(() => {
    if (!projectInputRef.current) return;
    projectInputRef.current.value = "";
    projectInputRef.current.click();
  }, []);

  const handlePlaceObject = useCallback(
    (assetId: string) => {
      const engine = getEngine();
      if (!engine) return;

      setError("");
      setObjectsPanelOpen(true);
      setLocationPickerOpen(false);
      aiEdit.setAiEditPanelOpen(false);

      if (engine.editorPhase === "placing_building") {
        engine.enterReady();
        setActivePlacedObjectId(null);
      }
      if (engine.cameraManager.isFlyActive) {
        engine.cameraManager.exitFlyMode();
      }

      const instanceId = engine.createObjectInstance(assetId);
      if (!instanceId) {
        setError("This object is not available yet.");
        return;
      }

      engine.enterPlacingBuilding();
      setActivePlacedObjectId(instanceId);
      setPlacedObjects((current) => [...current, { id: instanceId, assetId }]);
      setObjectAssets((current) =>
        current.map((asset) =>
          asset.id === assetId
            ? { ...asset, instanceCount: asset.instanceCount + 1 }
            : asset,
        ),
      );
      if (wizardStep === "location") {
        setWizardStep("upload");
      }
    },
    [aiEdit, getEngine, setError, setWizardStep, wizardStep],
  );

  const handleEditPlacedObject = useCallback(
    (instanceId: string) => {
      const engine = getEngine();
      if (!engine) return;

      setError("");
      setObjectsPanelOpen(true);
      setLocationPickerOpen(false);
      aiEdit.setAiEditPanelOpen(false);

      const editing = engine.beginEditingObjectInstance(instanceId);
      if (!editing) {
        setError("This placed object is not available anymore.");
        setPlacedObjects((current) =>
          current.filter((placedObject) => placedObject.id !== instanceId),
        );
        return;
      }

      setActivePlacedObjectId(instanceId);
      if (wizardStep === "location") {
        setWizardStep("upload");
      }
    },
    [aiEdit, getEngine, setError, setWizardStep, wizardStep],
  );

  const handleFocusPlacedObject = useCallback(
    (instanceId: string) => {
      const engine = getEngine();
      if (!engine) return;

      setError("");
      setObjectsPanelOpen(true);
      setLocationPickerOpen(false);
      aiEdit.setAiEditPanelOpen(false);

      const focused = engine.focusObjectInstance(instanceId);
      if (!focused) {
        setError("This placed object is not available anymore.");
        setPlacedObjects((current) =>
          current.filter((placedObject) => placedObject.id !== instanceId),
        );
        return;
      }

      if (wizardStep === "location") {
        setWizardStep("upload");
      }
    },
    [aiEdit, getEngine, setError, setWizardStep, wizardStep],
  );

  const handleRemovePlacedObject = useCallback(
    (instanceId: string, assetId: string) => {
      const engine = getEngine();
      if (!engine) return;

      setError("");
      const result = engine.removeObjectInstance(instanceId);
      if (!result.removed) {
        setError("This placed object is not available anymore.");
        return;
      }

      setPlacedObjects((current) =>
        current.filter((placedObject) => placedObject.id !== instanceId),
      );
      setObjectAssets((current) =>
        current.map((asset) =>
          asset.id === assetId
            ? { ...asset, instanceCount: Math.max(0, asset.instanceCount - 1) }
            : asset,
        ),
      );

      if (result.wasActive) {
        setActivePlacedObjectId(null);
      }
    },
    [getEngine, setError],
  );

  const handleObjectFilesSelected = useCallback(
    async (files: FileList | null) => {
      if (!files || files.length === 0) return;

      const engine = ensureEngine();
      if (!engine) return;

      const selectedFiles = Array.from(files);
      const modelFiles = selectedFiles.filter((file) =>
        /\.(glb|gltf)$/i.test(file.name),
      );
      const supportFiles = selectedFiles.filter(
        (file) => !/\.(glb|gltf)$/i.test(file.name),
      );

      if (modelFiles.length === 0) {
        setError("Select at least one .glb or .gltf file.");
        return;
      }

      if (modelFiles.length > 1 && supportFiles.length > 0) {
        setError(
          "Upload one .gltf with its support files at a time, or upload multiple self-contained .glb files.",
        );
        return;
      }

      setError("");
      setObjectsPanelOpen(true);
      setLocationPickerOpen(false);

      const uploadedAssets: ObjectAsset[] = [];

      for (const [index, modelFile] of modelFiles.entries()) {
        const assetId = `asset-${Date.now()}-${index}`;
        try {
          const { stats, thumbnailImageUrl } = await engine.registerObjectAsset(
            assetId,
            modelFile,
            modelFiles.length === 1 ? supportFiles : [],
          );
          uploadedAssets.push({
            id: assetId,
            name: modelFile.name,
            stats,
            instanceCount: 0,
            thumbnailImageUrl: thumbnailImageUrl ?? undefined,
            modelFile,
            supportFiles: modelFiles.length === 1 ? supportFiles : [],
          });
        } catch (loadError) {
          const typedError = loadError as Error;
          setError(typedError.message || `Unable to load ${modelFile.name}.`);
        }
      }

      if (uploadedAssets.length === 0) return;

      setObjectAssets((current) => [...current, ...uploadedAssets]);
      if (wizardStep === "location") {
        setWizardStep("upload");
      }

      handlePlaceObject(uploadedAssets[0].id);
    },
    [ensureEngine, handlePlaceObject, setError, setWizardStep, wizardStep],
  );

  const handleChooseAddressMode = useCallback(() => {
    setWizardStep("upload");
    setLocationPickerOpen(true);
    setObjectsPanelOpen(false);
  }, [setWizardStep]);

  const handleCreateProject = useCallback(() => {
    setError("");
    setLocationStepStage("positioning");
  }, [setError]);

  const handleImportProject = useCallback(() => {
    setError("");
    openProjectPicker();
  }, [openProjectPicker, setError]);

  const handleBackToProjectChoice = useCallback(() => {
    setError("");
    setLocationStepStage("project");
  }, [setError]);

  const handleSkipWorldPositioning = useCallback(() => {
    setWizardStep("upload");
    setLocationPickerOpen(false);
    setObjectsPanelOpen(false);
    openObjectPicker();
  }, [openObjectPicker, setWizardStep]);

  const handleActivateFlyMode = useCallback(() => {
    if (wizardStep === "location") return;
    getEngine()?.cameraManager.activateFlyMode(flyFov);
  }, [flyFov, getEngine, wizardStep]);

  const activateNavigationTool = useCallback(
    (tool: "orbit" | "hand") => {
      if (wizardStep === "location") return;

      const engine = getEngine();
      if (!engine) return;

      engine.cameraManager.setOrbitTool(tool);

      if (engine.cameraManager.isFlyActive) {
        engine.cameraManager.exitFlyMode();
        const eyePos = engine.cameraManager.perspCamera.position.clone();
        engine.cameraManager.switchToPerspective(
          new THREE.Vector3(eyePos.x, 0, eyePos.z),
        );
        return;
      }

      if (engine.cameraManager.activeCamera === engine.cameraManager.orthoCamera) {
        engine.cameraManager.switchToPerspective();
      }
    },
    [getEngine, wizardStep],
  );

  const handleActivateOrbitMode = useCallback(() => {
    activateNavigationTool("orbit");
  }, [activateNavigationTool]);

  const handleActivateHandMode = useCallback(() => {
    activateNavigationTool("hand");
  }, [activateNavigationTool]);

  const handleToggleObjectsPanel = useCallback(() => {
    if (wizardStep === "location") return;
    setLocationPickerOpen(false);
    aiEdit.setAiEditPanelOpen(false);
    setObjectsPanelOpen((current) => !current);
  }, [aiEdit, wizardStep]);

  const handleToggleRenderPanel = useCallback(() => {
    if (wizardStep === "location") return;

    if (!aiEdit.aiEditPanelOpen) {
      const engine = getEngine();
      if (engine) {
        if (engine.editorPhase === "placing_building") {
          engine.enterReady();
          setActivePlacedObjectId(null);
          if (wizardStep === "upload") {
            setWizardStep("scene");
          }
        }
        if (engine.cameraManager.isFlyActive) {
          engine.cameraManager.exitFlyMode();
        }
      }
      setLocationPickerOpen(false);
      setObjectsPanelOpen(false);
    }

    aiEdit.setAiEditPanelOpen(!aiEdit.aiEditPanelOpen);
  }, [aiEdit, getEngine, setWizardStep, wizardStep]);

  const handleToggleWorldGeometry = useCallback(() => {
    setLocationPickerOpen(false);
    getEngine()?.toggleWorldGeometryVisibility();
  }, [getEngine]);

  const handleSaveProject = useCallback(async () => {
    if (saveProjectInProgress || loadProjectInProgress) return;

    const engine = getEngine();
    if (!engine) {
      setError("The scene is not ready to save yet.");
      return;
    }

    const baseName = sanitizeProjectName(
      objectAssets[0]?.modelFile?.name.replace(/\.[^.]+$/, "") ||
        DEFAULT_PROJECT_NAME,
    );
    const requestedName = window.prompt("Project name", baseName);
    if (requestedName === null) {
      return;
    }

    const projectName = sanitizeProjectName(requestedName);

    setError("");
    setSaveProjectInProgress(true);

    try {
      const exportableAssets = objectAssets.map((asset) => {
        if (!asset.modelFile) {
          throw new Error(`Missing source file for ${asset.name}.`);
        }

        return {
          id: asset.id,
          name: asset.name,
          modelFile: asset.modelFile,
          supportFiles: asset.supportFiles ?? [],
        };
      });

      const serializedPlacedObjects = placedObjects.map((placedObject) => {
        const placement = engine.getModelPlacement(placedObject.id);
        if (!placement) {
          throw new Error("Could not read one of the placed object transforms.");
        }

        return {
          id: placedObject.id,
          assetId: placedObject.assetId,
          placement,
        };
      });

      const blob = await saveProject({
        location: earthPendingLocation
          ? {
              lat: earthPendingLocation.lat,
              lng: earthPendingLocation.lng,
              earthDetail,
            }
          : null,
        hdri: {
          hdriEnabled: hdri.hdriEnabled,
          hdriBackground: hdri.hdriBackground,
          bloomIntensity: hdri.bloomIntensity,
          sunRotation: hdri.sunRotation,
          sceneBackgroundColor: hdri.sceneBackgroundColor,
          fogEnabled: hdri.fogEnabled,
          fogColor: hdri.fogColor,
          fogNear: hdri.fogNear,
          fogFar: hdri.fogFar,
          hdriIntensity: hdri.hdriIntensity,
          hdriBlur: hdri.hdriBlur,
          hdriRotation: hdri.hdriRotation,
          linkedRotation: hdri.linkedRotation,
          toneMappingExposure: hdri.toneMappingExposure,
        },
        renderFeatures,
        flyFov,
        savedScenes: scenes.savedScenes,
        activeSceneId: scenes.activeSceneId,
        objectAssets: exportableAssets,
        placedObjects: serializedPlacedObjects,
      });

      downloadBlob(blob, `${projectName}.douala`);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Could not save this project.",
      );
    } finally {
      setSaveProjectInProgress(false);
    }
  }, [
    downloadBlob,
    earthDetail,
    earthPendingLocation,
    flyFov,
    getEngine,
    hdri.bloomIntensity,
    hdri.fogColor,
    hdri.fogEnabled,
    hdri.fogFar,
    hdri.fogNear,
    hdri.hdriBackground,
    hdri.hdriBlur,
    hdri.hdriEnabled,
    hdri.hdriIntensity,
    hdri.hdriRotation,
    hdri.linkedRotation,
    hdri.sceneBackgroundColor,
    hdri.sunRotation,
    hdri.toneMappingExposure,
    loadProjectInProgress,
    objectAssets,
    placedObjects,
    renderFeatures,
    saveProjectInProgress,
    scenes.activeSceneId,
    scenes.savedScenes,
    setError,
  ]);

  const handleProjectFilesSelected = useCallback(
    async (files: FileList | null) => {
      const selectedFile = files?.[0];
      if (!selectedFile) return;

      const engine = ensureEngine();
      if (!engine) return;

      setError("");
      setLoadProjectInProgress(true);
      resetProjectState();

      try {
        const { project, objectAssets: loadedAssets, savedScenes } =
          await loadProject(selectedFile);

        setWizardStep(
          project.location || loadedAssets.length > 0 || savedScenes.length > 0
            ? "upload"
            : "location",
        );

        if (project.location) {
          setEarthPendingLocation({
            lat: project.location.lat,
            lng: project.location.lng,
          });
          setEarthInfo((current) => ({
            ...current,
            lat: project.location!.lat.toFixed(5),
            lon: project.location!.lng.toFixed(5),
          }));

          if (googleApiKey) {
            engine.setEarthDetail(project.location.earthDetail);
            initGoogleTiles(
              {
                lat: project.location.lat,
                lng: project.location.lng,
                address: "",
              },
              project.location.earthDetail,
            );
          } else {
            engine.clearTerrain();
            setEarthInfo({
              lat: project.location.lat.toFixed(5),
              lon: project.location.lng.toFixed(5),
              altitude: `${DEFAULT_HEIGHT} m`,
              tiles: "Waiting for stream",
              copyright: "",
            });
            setError("Set VITE_GOOGLE_MAPS_API_KEY in .env to enable Google Earth.");
          }
        } else {
          setEarthPendingLocation(null);
          engine.clearTerrain();
          setEarthInfo({
            lat: DEFAULT_LAT.toFixed(5),
            lon: DEFAULT_LON.toFixed(5),
            altitude: `${DEFAULT_HEIGHT} m`,
            tiles: "Waiting for stream",
            copyright: "",
          });
        }

        hdri.setHdriEnabled(project.hdri.hdriEnabled);
        hdri.setHdriBackground(project.hdri.hdriBackground);
        hdri.setBloomIntensity(project.hdri.bloomIntensity);
        hdri.setSceneBackgroundColor(project.hdri.sceneBackgroundColor);
        hdri.setFogEnabled(project.hdri.fogEnabled);
        hdri.setFogColor(project.hdri.fogColor);
        hdri.setFogNear(project.hdri.fogNear);
        hdri.setFogFar(project.hdri.fogFar);
        hdri.setHdriIntensity(project.hdri.hdriIntensity);
        hdri.setHdriBlur(project.hdri.hdriBlur);
        hdri.setLinkedRotation(project.hdri.linkedRotation);
        hdri.setSunRotationBase(
          project.hdri.sunRotation - project.hdri.linkedRotation,
        );
        hdri.setHdriRotationBase(
          project.hdri.hdriRotation - project.hdri.linkedRotation,
        );
        hdri.setToneMappingExposure(project.hdri.toneMappingExposure);

        setRenderFeatures(project.renderFeatures);
        setFlyFov(project.flyFov);
        scenes.setSavedScenes(savedScenes);

        const activeScene = project.activeSceneId
          ? savedScenes.find((scene) => scene.id === project.activeSceneId) ?? null
          : null;
        scenes.updateActiveSceneId(activeScene?.id ?? null);
        sceneCounter.current = savedScenes.length;

        const restoredAssets: ObjectAsset[] = [];
        for (const asset of loadedAssets) {
          const { stats, thumbnailImageUrl } = await engine.registerObjectAsset(
            asset.id,
            asset.modelFile,
            asset.supportFiles,
          );
          restoredAssets.push({
            id: asset.id,
            name: asset.name,
            stats,
            instanceCount: 0,
            thumbnailImageUrl: thumbnailImageUrl ?? undefined,
            modelFile: asset.modelFile,
            supportFiles: asset.supportFiles,
          });
        }

        const restoredPlacedObjects: PlacedObject[] = [];
        const instanceCounts = new Map<string, number>();

        for (const placedObject of project.placedObjects) {
          const instanceId = engine.createObjectInstance(placedObject.assetId);
          if (!instanceId) {
            throw new Error("Could not recreate one of the placed objects.");
          }

          engine.applyModelPlacement(placedObject.placement, instanceId);
          restoredPlacedObjects.push({
            id: instanceId,
            assetId: placedObject.assetId,
          });
          instanceCounts.set(
            placedObject.assetId,
            (instanceCounts.get(placedObject.assetId) ?? 0) + 1,
          );
        }

        setObjectAssets(
          restoredAssets.map((asset) => ({
            ...asset,
            instanceCount: instanceCounts.get(asset.id) ?? 0,
          })),
        );
        setPlacedObjects(restoredPlacedObjects);

        pendingProjectFinalizeRef.current = {
          activeScene,
          hasObjects: restoredPlacedObjects.length > 0,
          shouldWaitForTerrain: !!(project.location && googleApiKey),
          hasLocation: !!project.location,
        };
        if (!(project.location && googleApiKey)) {
          finalizeLoadedProject();
        }
      } catch (err: unknown) {
        pendingProjectFinalizeRef.current = null;
        engine.clearObjects();
        setObjectAssets([]);
        setPlacedObjects([]);
        scenes.setSavedScenes([]);
        scenes.updateActiveSceneId(null);
        setLoadProjectInProgress(false);
        setError(
          err instanceof Error ? err.message : "Could not load this project.",
        );
      }
    },
    [
      ensureEngine,
      finalizeLoadedProject,
      googleApiKey,
      hdri,
      initGoogleTiles,
      resetProjectState,
      scenes,
      setEarthInfo,
      setEarthPendingLocation,
      setError,
      setFlyFov,
      setRenderFeatures,
      setWizardStep,
    ],
  );

  const handleDownloadCurrentView = useCallback(async () => {
    if (downloadInProgress) return;

    const downloadFromUrl = (url: string, filename: string) => {
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.click();
    };

    setError("");
    setDownloadInProgress(true);

    try {
      if (showRenderOverlay && aiEdit.aiEditedImageUrl) {
        try {
          const response = await fetch(aiEdit.aiEditedImageUrl);
          if (!response.ok) {
            throw new Error("Could not download the rendered image.");
          }
          downloadBlob(await response.blob(), "render.png");
        } catch {
          downloadFromUrl(aiEdit.aiEditedImageUrl, "render.png");
        }
        return;
      }

      const blob = await getEngine()?.captureBlob();
      if (!blob) {
        setError("Could not capture scene image.");
        return;
      }
      downloadBlob(blob, "view.png");
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Could not download the image.",
      );
    } finally {
      setDownloadInProgress(false);
    }
  }, [
    aiEdit.aiEditedImageUrl,
    downloadBlob,
    downloadInProgress,
    getEngine,
    setError,
    showRenderOverlay,
  ]);

  const uiUnlocked = wizardStep !== "location";
  const downloadTitle =
    showRenderOverlay && aiEdit.aiEditedImageUrl
      ? "Download rendered image"
      : "Download current view";

  return (
    <div className="relative h-full w-full overflow-hidden bg-background text-foreground">
      {!engineReady && (
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(255,255,255,0.55)_0%,_rgba(255,255,255,0)_34%),linear-gradient(180deg,_#9ed8ff_0%,_#73bdf2_42%,_#cfe9ff_100%)]" />
      )}

      <div
        ref={mountRef}
        className={`viewer-canvas absolute inset-0 h-full w-full ${cursorClass}`}
      />

      <input
        ref={objectInputRef}
        type="file"
        multiple
        accept=".glb,.gltf,.bin,.png,.jpg,.jpeg,.webp,.avif,.bmp,.tif,.tiff,.ktx2"
        onChange={(event) => handleObjectFilesSelected(event.target.files)}
        className="hidden"
      />
      <input
        ref={projectInputRef}
        type="file"
        accept=".douala,application/zip"
        onChange={(event) => handleProjectFilesSelected(event.target.files)}
        className="hidden"
      />

      <ViewerTopbar
        googleApiKey={googleApiKey}
        wizardStep={wizardStep}
        flyActive={flyActive}
        handToolActive={orbitTool === "hand"}
        locationPickerOpen={locationPickerOpen}
        worldGeometryLoaded={worldGeometryLoaded}
        worldGeometryVisible={worldGeometryVisible}
        objectsPanelOpen={
          objectsPanelOpen || editorPhase === "placing_building"
        }
        renderPanelOpen={aiEdit.aiEditPanelOpen}
        onPlaceSelect={handlePendingPlaceSelect}
        onPlaceSubmit={handleLocationSubmit}
        onToggleObjectsPanel={handleToggleObjectsPanel}
        onOpenSettings={() => setSettingsModalOpen(true)}
        onToggleRenderPanel={handleToggleRenderPanel}
        onToggleLocationPicker={() =>
          setLocationPickerOpen((current) => !current)
        }
        onToggleWorldGeometry={handleToggleWorldGeometry}
        onDownloadCurrentView={handleDownloadCurrentView}
        onSaveProject={handleSaveProject}
        onLoadProject={openProjectPicker}
        onNewProject={handleNewProject}
        downloadInProgress={downloadInProgress}
        saveProjectInProgress={saveProjectInProgress}
        loadProjectInProgress={loadProjectInProgress}
        downloadTitle={downloadTitle}
        onActivateOrbit={handleActivateOrbitMode}
        onActivateHand={handleActivateHandMode}
        onActivateFly={handleActivateFlyMode}
      />

      {showRenderOverlay && aiEdit.aiEditedImageUrl && (
        <div className="absolute inset-0 z-10">
          <img
            src={aiEdit.aiEditedImageUrl}
            alt="Rendered scene"
            className="h-full w-full object-cover"
          />
          <Button
            type="button"
            variant="outline"
            className="absolute bottom-5 left-1/2 z-20 -translate-x-1/2 bg-background/90 shadow-lg backdrop-blur-md"
            onClick={() => {
              const scene = scenes.savedScenes.find(
                (entry) => entry.id === scenes.activeSceneId,
              );
              if (scene)
                getEngine()?.applySceneImmediate(scene, { skipOverlay: true });
              hideRenderOverlay();
            }}
          >
            <IconRotate3d className="h-3.5 w-3.5" stroke={1.9} />
            Show 3D view
          </Button>
        </div>
      )}

      {terrainLoadPhase === "loading" && (
        <div className="pointer-events-none absolute inset-0 z-[60] flex items-center justify-center">
          <div className="rounded-lg border border-border/70 bg-background/92 px-6 py-4 shadow-lg backdrop-blur-md">
            <div className="text-center text-[11px] font-medium tracking-[0.16em] text-muted-foreground uppercase">
              Loading terrain
            </div>
            <div className="mt-2 h-1.5 w-48 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-200 ease-out"
                style={{ width: `${terrainLoadProgress}%` }}
              />
            </div>
            <div className="mt-1 text-center text-xs tabular-nums text-muted-foreground">
              {terrainLoadProgress}%
            </div>
          </div>
        </div>
      )}

      <ViewerSettingsModal
        open={settingsModalOpen}
        wizardStep={wizardStep}
        fps={fps}
        flyFov={flyFov}
        hdriEnabled={hdri.hdriEnabled}
        hdriBackground={hdri.hdriBackground}
        bloomIntensity={hdri.bloomIntensity}
        sunRotation={hdri.sunRotation}
        sceneBackgroundColor={hdri.sceneBackgroundColor}
        fogEnabled={hdri.fogEnabled}
        fogColor={hdri.fogColor}
        fogNear={hdri.fogNear}
        fogFar={hdri.fogFar}
        hdriIntensity={hdri.hdriIntensity}
        hdriBlur={hdri.hdriBlur}
        hdriRotation={hdri.hdriRotation}
        linkedRotation={hdri.linkedRotation}
        toneMappingExposure={hdri.toneMappingExposure}
        ambientOcclusionEnabled={renderFeatures.ambientOcclusionEnabled}
        bloomEnabled={renderFeatures.bloomEnabled}
        toneMappingEnabled={renderFeatures.toneMappingEnabled}
        antialiasEnabled={renderFeatures.antialiasEnabled}
        shadowsEnabled={renderFeatures.shadowsEnabled}
        autoShadowFramingEnabled={renderFeatures.autoShadowFramingEnabled}
        onClose={() => setSettingsModalOpen(false)}
        onFlyFovChange={setFlyFov}
        onHdriEnabledToggle={() => hdri.setHdriEnabled((value) => !value)}
        onHdriBackgroundToggle={() => hdri.setHdriBackground((value) => !value)}
        onBloomIntensityChange={hdri.setBloomIntensity}
        onSunRotationChange={hdri.setSunRotation}
        onSceneBackgroundColorChange={hdri.setSceneBackgroundColor}
        onFogEnabledToggle={() => hdri.setFogEnabled((value) => !value)}
        onFogColorChange={hdri.setFogColor}
        onFogNearChange={hdri.setFogNear}
        onFogFarChange={hdri.setFogFar}
        onHdriIntensityChange={hdri.setHdriIntensity}
        onHdriBlurChange={hdri.setHdriBlur}
        onHdriRotationChange={hdri.setHdriRotation}
        onLinkedRotationChange={hdri.setLinkedRotation}
        onToneMappingExposureChange={hdri.setToneMappingExposure}
        onAmbientOcclusionToggle={() =>
          toggleRenderFeature("ambientOcclusionEnabled")
        }
        onBloomEnabledToggle={() => toggleRenderFeature("bloomEnabled")}
        onToneMappingEnabledToggle={() =>
          toggleRenderFeature("toneMappingEnabled")
        }
        onAntialiasToggle={() => toggleRenderFeature("antialiasEnabled")}
        onShadowsToggle={() => toggleRenderFeature("shadowsEnabled")}
        onAutoShadowFramingToggle={() =>
          toggleRenderFeature("autoShadowFramingEnabled")
        }
      />

      <ViewerObjectsPanel
        open={objectsPanelOpen || editorPhase === "placing_building"}
        editorPhase={editorPhase}
        objectAssets={objectAssets}
        placedObjects={placedObjects}
        activePlacedObjectId={activePlacedObjectId}
        error={error}
        onClose={() => setObjectsPanelOpen(false)}
        onUpload={openObjectPicker}
        onPlaceObject={handlePlaceObject}
        onEditPlacedObject={handleEditPlacedObject}
        onFocusPlacedObject={handleFocusPlacedObject}
        onRemovePlacedObject={handleRemovePlacedObject}
        onDonePlacing={handleDonePlacing}
      />

      {uiUnlocked ? (
        <>
          {aiEdit.aiEditPanelOpen ? (
            <ViewerAiRenderPanel
              error={aiEdit.aiEditError}
              activeSceneId={scenes.activeSceneId}
              aiEditPrompt={aiEdit.aiEditPrompt}
              aiGeneratingSceneIds={aiEdit.aiGeneratingSceneIds}
              onClose={() => aiEdit.setAiEditPanelOpen(false)}
              onAiEditPromptChange={aiEdit.setAiEditPrompt}
              onGenerateAiEdit={aiEdit.generateAiEdit}
            />
          ) : null}
          <ViewerScenesPanel
            savedScenes={scenes.savedScenes}
            activeSceneId={scenes.activeSceneId}
            aiGeneratingSceneIds={aiEdit.aiGeneratingSceneIds}
            onSaveScene={handleSaveScene}
            onRestoreScene={handleRestoreScene}
            onDeleteScene={handleDeleteScene}
          />
        </>
      ) : null}

      {wizardStep === "location" && (
        <LocationStep
          terrainLoadPhase={terrainLoadPhase}
          stage={locationStepStage}
          showChooser
          onImportProject={handleImportProject}
          onCreateProject={handleCreateProject}
          onChooseAddress={handleChooseAddressMode}
          onSkipPositioning={handleSkipWorldPositioning}
          onBackToProjectChoice={handleBackToProjectChoice}
        />
      )}

      {wizardStep === "upload" && <UploadStep editorPhase={editorPhase} />}

      {wizardStep === "scene" && (
        <SceneStep
          aiEditedImageUrl={aiEdit.aiEditedImageUrl}
          onShowRenderOverlay={() =>
            requestRenderOverlay(aiEdit.aiEditedImageUrl)
          }
          showRenderOverlay={showRenderOverlay}
        />
      )}

      {error &&
        wizardStep !== "location" &&
        !objectsPanelOpen &&
        editorPhase !== "placing_building" && (
          <div className="pointer-events-none absolute bottom-4 left-1/2 z-30 -translate-x-1/2 sm:bottom-5">
            <div className="pointer-events-auto rounded-none border border-destructive/20 bg-background/95 px-4 py-2 text-sm text-destructive shadow-lg backdrop-blur-md">
              {error}
            </div>
          </div>
        )}
    </div>
  );
}

export default App;
