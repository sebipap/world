import { useCallback, useEffect, useMemo, useRef } from "react";
import { DownloadMinimalistic, Eye } from "@solar-icons/react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { useShallow } from "zustand/react/shallow";

import { AppSidebar } from "@/components/AppSidebar";
import { LocationStep } from "@/components/steps/LocationStep";
import { UploadStep } from "@/components/steps/UploadStep";
import { SceneStep } from "@/components/steps/SceneStep";
import { DEFAULT_HEIGHT, DEFAULT_LAT, DEFAULT_LON } from "@/constants";
import { useSceneEngine } from "@/hooks/useSceneEngine";
import { useAiEdit } from "@/hooks/useAiEdit";
import { useHdriSettings } from "@/hooks/useHdriSettings";
import { useSavedScenes } from "@/hooks/useSavedScenes";
import { applyEarthTransform, getFileMaps } from "@/lib/geo";
import { useAppStore } from "@/store/appStore";
import type { SavedScene } from "@/types";

function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const googleApiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "").trim();
  const {
    wizardStep,
    setWizardStep,
    sidebarActiveId,
    setSidebarActiveId,
    sidebarCollapsed,
    setSidebarCollapsed,
    locationSelected,
    setLocationSelected,
    error,
    setError,
    modelFile,
    setModelFile,
    supportFiles,
    setSupportFiles,
    stats,
    setStats,
    flyFov,
    setFlyFov,
    modelHeightOffset,
    setModelHeightOffset,
    showRenderOverlay,
    setShowRenderOverlay,
    earthPendingLocation,
    setEarthPendingLocation,
    renderFeatures,
    toggleRenderFeature,
  } = useAppStore(
    useShallow((state) => ({
      wizardStep: state.wizardStep,
      setWizardStep: state.setWizardStep,
      sidebarActiveId: state.sidebarActiveId,
      setSidebarActiveId: state.setSidebarActiveId,
      sidebarCollapsed: state.sidebarCollapsed,
      setSidebarCollapsed: state.setSidebarCollapsed,
      locationSelected: state.locationSelected,
      setLocationSelected: state.setLocationSelected,
      error: state.error,
      setError: state.setError,
      modelFile: state.modelFile,
      setModelFile: state.setModelFile,
      supportFiles: state.supportFiles,
      setSupportFiles: state.setSupportFiles,
      stats: state.stats,
      setStats: state.setStats,
      flyFov: state.flyFov,
      setFlyFov: state.setFlyFov,
      modelHeightOffset: state.modelHeightOffset,
      setModelHeightOffset: state.setModelHeightOffset,
      showRenderOverlay: state.showRenderOverlay,
      setShowRenderOverlay: state.setShowRenderOverlay,
      earthPendingLocation: state.earthPendingLocation,
      setEarthPendingLocation: state.setEarthPendingLocation,
      renderFeatures: state.renderFeatures,
      toggleRenderFeature: state.toggleRenderFeature,
    })),
  );

  useEffect(() => {
    const stepToPanel = {
      location: "location",
      upload: "model",
      scene: "camera",
    };
    setSidebarActiveId(stepToPanel[wizardStep]);
  }, [setSidebarActiveId, wizardStep]);
  const cleanupUrlsRef = useRef<string[]>([]);
  const earthDetail = 0.5;
  const sceneCounter = useRef(0);

  const hdri = useHdriSettings();
  const scenes = useSavedScenes();

  const onTransitionEndRef = useRef<
    (scene: SavedScene, opts?: { skipOverlay?: boolean }) => void
  >(() => {});

  const {
    getEngine,
    engineState,
    terrainLoadPhase,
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
    onModelPositionChange: useCallback((heightOffset: number) => {
      setModelHeightOffset(Math.round(heightOffset * 10) / 10);
    }, [setModelHeightOffset]),
  });

  const hideRenderOverlay = useCallback(() => {
    setShowRenderOverlay(false);
  }, [setShowRenderOverlay]);

  const requestRenderOverlay = useCallback((url: string | null) => {
    setShowRenderOverlay(!!url);
  }, [setShowRenderOverlay]);

  useEffect(() => {
    onTransitionEndRef.current = (scene: SavedScene, opts?: { skipOverlay?: boolean }) => {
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
  }, [showRenderOverlay, getEngine]);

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
    getEngine,
  ]);

  useEffect(() => {
    getEngine()?.applyFogSettings({
      enabled: hdri.fogEnabled,
      color: hdri.fogColor,
      near: hdri.fogNear,
      far: hdri.fogFar,
    });
  }, [hdri.fogEnabled, hdri.fogColor, hdri.fogNear, hdri.fogFar, getEngine]);

  useEffect(() => {
    getEngine()?.setToneMappingExposure(hdri.toneMappingExposure);
  }, [hdri.toneMappingExposure, getEngine]);

  useEffect(() => {
    getEngine()?.setBloomIntensity(hdri.bloomIntensity);
  }, [hdri.bloomIntensity, getEngine]);

  useEffect(() => {
    getEngine()?.setSunRotation(hdri.sunRotation);
  }, [hdri.sunRotation, getEngine]);

  useEffect(() => {
    getEngine()?.applyRenderFeatureSettings(renderFeatures);
  }, [getEngine, renderFeatures]);

  useEffect(() => {
    getEngine()?.cameraManager.setFlyFov(flyFov);
  }, [flyFov, getEngine]);

  useEffect(() => {
    if (modelFile) return;
    getEngine()?.removeModel();
    setStats(null);
    setModelHeightOffset(0);
  }, [getEngine, modelFile, setModelHeightOffset, setStats]);

  useEffect(() => {
    const engine = getEngine();
    if (!modelFile || !engine) return undefined;

    const scene = engine.scene;
    const loader = new GLTFLoader();
    const urlMap = getFileMaps(modelFile, supportFiles);

    cleanupUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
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
        if (!mesh.isMesh) return;
        meshes += 1;
        const material = mesh.material;
        materials += Array.isArray(material) ? material.length : 1;
      });

      return { meshes, materials };
    };

    const readFile = async () => {
      setError("");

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
              return;
            }

            model.updateMatrixWorld(true);
            const box = new THREE.Box3().setFromObject(model);
            const center = box.getCenter(new THREE.Vector3());
            model.position.set(-center.x, -box.min.y, -center.z);
            model.updateMatrixWorld(true);

            const wrapper = new THREE.Group();
            wrapper.name = "model-placement-wrapper";
            wrapper.add(model);
            wrapper.position.set(0, 0, 0);

            scene.add(wrapper);
            engine.modelWrapper = wrapper;
            engine.rawModel = model;
            engine.refreshModelMaterials();

            setStats(gatherStats(model));
            engine.enterPlacingBuilding();
          },
          (parseError) => {
            setStats(null);
            setError(parseError.message || "Unable to parse this model.");
          },
        );
      } catch (loadError) {
        const typedError = loadError as Error;
        setStats(null);
        setError(typedError.message || "Unable to read this file.");
      }
    };

    readFile();

    return () => {
      cleanupUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      cleanupUrlsRef.current = [];
      loader.manager.setURLModifier(undefined);
    };
  }, [modelFile, supportFiles, getEngine]);

  const navigateToLocation = useCallback(
    (lat: number, lng: number, address?: string) => {
      setEarthPendingLocation({ lat, lng });
      setError("");
      setEarthInfo((current) => ({
        ...current,
        lat: lat.toFixed(5),
        lon: lng.toFixed(5),
      }));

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

      if (address) {
        setLocationSelected(true);
      }
    },
    [
      getEngine,
      setEarthInfo,
      setEarthPendingLocation,
      setError,
      setLocationSelected,
    ],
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

    const controls = (
      engine.cameraManager as unknown as { controls?: { enabled: boolean } }
    ).controls;
    if (controls) controls.enabled = false;
  }, [earthDetail, earthPendingLocation, getEngine, googleApiKey]);

  const handleEarthNavigate = useCallback(() => {
    if (!earthPendingLocation) {
      setError("Select a location from the address search.");
      return;
    }

    navigateToLocation(earthPendingLocation.lat, earthPendingLocation.lng);
  }, [earthPendingLocation, navigateToLocation]);

  useEffect(() => {
    if (terrainLoadPhase !== "frozen" || wizardStep !== "location") return;
    setWizardStep("upload");
  }, [setWizardStep, terrainLoadPhase, wizardStep]);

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

  const handleExportSceneImage = useCallback(
    (scene: SavedScene) => {
      getEngine()?.exportSceneImage(scene);
      scenes.updateActiveSceneId(scene.id);
    },
    [getEngine, scenes],
  );

  const { editorPhase, gizmoHoverType, flyActive, fps } = engineState;

  const cursorClass = useMemo(() => {
    if (flyActive) return "cursor-grab";
    if (editorPhase === "placing_building") {
      if (gizmoHoverType === "scale") return "cursor-nwse-resize";
      if (gizmoHoverType === "rotate") return "cursor-alias";
      return "cursor-move";
    }
    return "";
  }, [editorPhase, flyActive, gizmoHoverType]);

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
    editorPhase,
    modelFile,
    stats,
    error,
    onModelFileChange: (file: File | null) => {
      setModelFile(file);
      if (!file) {
        setSupportFiles([]);
        setError("");
        getEngine()?.gizmoTool.remove();
        getEngine()?.enterIdle();
      }
    },
    onRemoveModel: () => {
      setModelFile(null);
      setSupportFiles([]);
      setError("");
      getEngine()?.gizmoTool.remove();
      getEngine()?.enterIdle();
      if (wizardStep === "scene") setWizardStep("upload");
    },
    modelHeightOffset,
    onModelHeightChange: (value: number) => {
      getEngine()?.setModelHeightOffset(value);
      setModelHeightOffset(value);
    },
    onEnterPlacing: () => {
      if (wizardStep === "scene") setWizardStep("upload");
      getEngine()?.enterPlacingBuilding();
    },
    onDonePlacing: () => getEngine()?.enterReady(),
    onContinueToScene: () => setWizardStep("scene"),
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
    onHdriEnabledToggle: () => hdri.setHdriEnabled((value) => !value),
    onHdriBackgroundToggle: () => hdri.setHdriBackground((value) => !value),
    onBloomIntensityChange: hdri.setBloomIntensity,
    onSunRotationChange: hdri.setSunRotation,
    onSceneBackgroundColorChange: hdri.setSceneBackgroundColor,
    onFogEnabledToggle: () => hdri.setFogEnabled((value) => !value),
    onFogColorChange: hdri.setFogColor,
    onFogNearChange: hdri.setFogNear,
    onFogFarChange: hdri.setFogFar,
    onHdriIntensityChange: hdri.setHdriIntensity,
    onHdriBlurChange: hdri.setHdriBlur,
    onHdriRotationChange: hdri.setHdriRotation,
    onLinkedRotationChange: hdri.setLinkedRotation,
    onToneMappingExposureChange: hdri.setToneMappingExposure,
    ambientOcclusionEnabled: renderFeatures.ambientOcclusionEnabled,
    bloomEnabled: renderFeatures.bloomEnabled,
    toneMappingEnabled: renderFeatures.toneMappingEnabled,
    antialiasEnabled: renderFeatures.antialiasEnabled,
    shadowsEnabled: renderFeatures.shadowsEnabled,
    autoShadowFramingEnabled: renderFeatures.autoShadowFramingEnabled,
    onAmbientOcclusionToggle: () =>
      toggleRenderFeature("ambientOcclusionEnabled"),
    onBloomEnabledToggle: () => toggleRenderFeature("bloomEnabled"),
    onToneMappingEnabledToggle: () =>
      toggleRenderFeature("toneMappingEnabled"),
    onAntialiasToggle: () => toggleRenderFeature("antialiasEnabled"),
    onShadowsToggle: () => toggleRenderFeature("shadowsEnabled"),
    onAutoShadowFramingToggle: () =>
      toggleRenderFeature("autoShadowFramingEnabled"),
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
    onDiscardRender: () => {
      aiEdit.setAiEditedImageUrl(null);
      aiEdit.setAiEditError(null);
      hideRenderOverlay();
      if (scenes.activeSceneId) {
        scenes.clearSceneRenderUrl(scenes.activeSceneId);
      }
    },
    showRenderOverlay,
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#1a1a1a] text-[#e0e0e0]">
      <div
        ref={mountRef}
        className={`viewer-canvas absolute inset-0 h-full w-full ${cursorClass}`}
      />

      <div className="pointer-events-none absolute right-4 top-4 z-20">
        <div className="viewer-glass rounded-[10px] px-3 py-2">
          <div
            className="text-[9px] font-semibold uppercase tracking-[0.18em]"
            style={{ color: "#8f8f8f" }}
          >
            FPS
          </div>
          <div className="text-right text-[20px] font-semibold tabular-nums text-[#f4f4f4]">
            {fps}
          </div>
        </div>
      </div>

      {showRenderOverlay && aiEdit.aiEditedImageUrl && (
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
                (entry) => entry.id === scenes.activeSceneId,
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

      <div className="absolute inset-y-0 left-0 z-20 pointer-events-auto flex">
        <AppSidebar {...sidebarProps} />
      </div>

      {wizardStep === "location" && (
        <LocationStep
          terrainLoadPhase={terrainLoadPhase}
          engineReady={engineReady}
          locationSelected={locationSelected}
          onSetupTerrain={initGoogleTiles}
        />
      )}

      {wizardStep === "upload" && <UploadStep editorPhase={editorPhase} />}

      {wizardStep === "scene" && (
        <SceneStep
          aiEditedImageUrl={aiEdit.aiEditedImageUrl}
          onShowRenderOverlay={() => requestRenderOverlay(aiEdit.aiEditedImageUrl)}
          showRenderOverlay={showRenderOverlay}
        />
      )}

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
