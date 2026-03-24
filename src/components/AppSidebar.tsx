/**
 * AppSidebar
 *
 * A single, always-visible sidebar that consolidates the location, model,
 * environment, scene, and camera controls. The shell stays mounted for the
 * whole workflow.
 */

import {
  AltArrowRight,
  Box,
  CheckCircle,
  DownloadMinimalistic,
  Eye,
  GalleryWide,
  MapArrowSquare,
  PointOnMapPerspective,
  Refresh,
  SettingsMinimalistic,
  Sun2,
  TrashBinMinimalistic,
  UploadMinimalistic,
  Videocamera,
  Widget,
} from "@solar-icons/react";

import {
  BlenderSidebar,
  SidebarDivider,
  SidebarSection,
  SidebarToggle,
} from "@/components/ui/BlenderSidebar";
import { BlenderNumberInput } from "@/components/ui/BlenderNumberInput";
import { PlacesAutocomplete } from "@/components/PlacesAutocomplete";
import type {
  EarthPanelInfo,
  EditorPhase,
  ModelStats,
  SavedScene,
  TerrainLoadPhase,
  WizardStep,
} from "@/types";

type AppSidebarProps = {
  activeId: string;
  onActiveIdChange: (id: string) => void;
  collapsed: boolean;
  onCollapsedChange: (value: boolean) => void;
  wizardStep: WizardStep;
  googleApiKey: string;
  earthInfo: EarthPanelInfo;
  terrainLoadPhase: TerrainLoadPhase;
  locationSelected: boolean;
  onLocationSelectedChange: (value: boolean) => void;
  onPlaceSelect: (lat: number, lng: number, address?: string) => void;
  onSetupTerrain: () => void;
  onNavigate: () => void;
  editorPhase: EditorPhase;
  modelFile: File | null;
  stats: ModelStats | null;
  error: string;
  onModelFileChange: (file: File | null) => void;
  onRemoveModel: () => void;
  modelHeightOffset: number;
  onModelHeightChange: (value: number) => void;
  onEnterPlacing: () => void;
  onDonePlacing: () => void;
  onContinueToScene: () => void;
  hdriEnabled: boolean;
  hdriBackground: boolean;
  bloomIntensity: number;
  sunRotation: number;
  sceneBackgroundColor: string;
  fogEnabled: boolean;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  hdriIntensity: number;
  hdriBlur: number;
  hdriRotation: number;
  linkedRotation: number;
  toneMappingExposure: number;
  onHdriEnabledToggle: () => void;
  onHdriBackgroundToggle: () => void;
  onBloomIntensityChange: (value: number) => void;
  onSunRotationChange: (value: number) => void;
  onSceneBackgroundColorChange: (value: string) => void;
  onFogEnabledToggle: () => void;
  onFogColorChange: (value: string) => void;
  onFogNearChange: (value: number) => void;
  onFogFarChange: (value: number) => void;
  onHdriIntensityChange: (value: number) => void;
  onHdriBlurChange: (value: number) => void;
  onHdriRotationChange: (value: number) => void;
  onLinkedRotationChange: (value: number) => void;
  onToneMappingExposureChange: (value: number) => void;
  ambientOcclusionEnabled: boolean;
  bloomEnabled: boolean;
  toneMappingEnabled: boolean;
  antialiasEnabled: boolean;
  shadowsEnabled: boolean;
  autoShadowFramingEnabled: boolean;
  onAmbientOcclusionToggle: () => void;
  onBloomEnabledToggle: () => void;
  onToneMappingEnabledToggle: () => void;
  onAntialiasToggle: () => void;
  onShadowsToggle: () => void;
  onAutoShadowFramingToggle: () => void;
  flyActive: boolean;
  flyFov: number;
  onFlyFovChange: (value: number) => void;
  onActivateFlyMode: () => void;
  onExitFlyMode: () => void;
  savedScenes: SavedScene[];
  activeSceneId: string | null;
  editingSceneId: string | null;
  editingSceneName: string;
  onEditingSceneNameChange: (name: string) => void;
  aiGeneratingSceneIds: Set<string>;
  onSaveScene: () => void;
  onRestoreScene: (scene: SavedScene) => void;
  onDeleteScene: (id: string) => void;
  onExportSceneImage: (scene: SavedScene) => void;
  onStartRename: (scene: SavedScene) => void;
  onCommitRename: () => void;
  onCancelRename: () => void;
  aiEditPrompt: string;
  onAiEditPromptChange: (value: string) => void;
  aiEditedImageUrl: string | null;
  aiEditError: string | null;
  onGenerateAiEdit: (prompt: string) => void;
  onDiscardRender: () => void;
  showRenderOverlay: boolean;
};

function BlenderReadonlyField({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center h-[30px] gap-2">
      <span
        className="text-[10px] font-medium w-6 text-right shrink-0"
        style={{ color: "#9a9a9a" }}
      >
        {label}
      </span>
      <div
        className="flex-1 rounded-[3px] px-2 h-[26px] flex items-center text-[11px] font-mono tabular-nums"
        style={{
          background: "#404040",
          color: "#e0e0e0",
          boxShadow: "inset 0 1px 0 0 rgba(0,0,0,0.35)",
        }}
      >
        {value}
      </div>
    </div>
  );
}

const ICON_LOCATION = <PointOnMapPerspective className="h-5 w-5" />;
const ICON_ENVIRONMENT = <Sun2 className="h-5 w-5" />;
const ICON_SCENES = <GalleryWide className="h-5 w-5" />;
const ICON_PERFORMANCE = <SettingsMinimalistic className="h-5 w-5" />;

function iconModel() {
  return <Box className="h-5 w-5" />;
}

function iconCamera(flyActive: boolean) {
  return (
    <Videocamera
      className="h-5 w-5"
      style={{ color: flyActive ? "#d97a2a" : undefined }}
    />
  );
}

export function AppSidebar({
  activeId,
  onActiveIdChange,
  collapsed,
  onCollapsedChange,
  wizardStep,
  googleApiKey,
  earthInfo,
  terrainLoadPhase,
  locationSelected,
  onLocationSelectedChange,
  onPlaceSelect,
  onSetupTerrain,
  onNavigate,
  editorPhase,
  modelFile,
  stats,
  error,
  onModelFileChange,
  onRemoveModel,
  modelHeightOffset,
  onModelHeightChange,
  onEnterPlacing,
  onDonePlacing,
  onContinueToScene,
  hdriEnabled,
  hdriBackground,
  bloomIntensity,
  sunRotation,
  sceneBackgroundColor,
  fogEnabled,
  fogColor,
  fogNear,
  fogFar,
  hdriIntensity,
  hdriBlur,
  hdriRotation,
  linkedRotation,
  toneMappingExposure,
  onHdriEnabledToggle,
  onHdriBackgroundToggle,
  onBloomIntensityChange,
  onSunRotationChange,
  onSceneBackgroundColorChange,
  onFogEnabledToggle,
  onFogColorChange,
  onFogNearChange,
  onFogFarChange,
  onHdriIntensityChange,
  onHdriBlurChange,
  onHdriRotationChange,
  onLinkedRotationChange,
  onToneMappingExposureChange,
  ambientOcclusionEnabled,
  bloomEnabled,
  toneMappingEnabled,
  antialiasEnabled,
  shadowsEnabled,
  autoShadowFramingEnabled,
  onAmbientOcclusionToggle,
  onBloomEnabledToggle,
  onToneMappingEnabledToggle,
  onAntialiasToggle,
  onShadowsToggle,
  onAutoShadowFramingToggle,
  flyActive,
  flyFov,
  onFlyFovChange,
  onActivateFlyMode,
  onExitFlyMode,
  savedScenes,
  activeSceneId,
  editingSceneId,
  editingSceneName,
  onEditingSceneNameChange,
  aiGeneratingSceneIds,
  onSaveScene,
  onRestoreScene,
  onDeleteScene,
  onExportSceneImage,
  onStartRename,
  onCommitRename,
  onCancelRename,
  aiEditPrompt,
  onAiEditPromptChange,
  aiEditedImageUrl,
  aiEditError,
  onGenerateAiEdit,
  onDiscardRender,
}: AppSidebarProps) {
  const isLoading = terrainLoadPhase === "loading";

  const stepOrder: Record<string, number> = {
    location: 0,
    model: 1,
    environment: 2,
    performance: 2,
    scenes: 2,
    camera: 2,
  };
  const currentStepOrder: Record<WizardStep, number> = {
    location: 0,
    upload: 1,
    scene: 2,
  };
  const reachedOrder = currentStepOrder[wizardStep];

  const sidebarItems = [
    { id: "location", label: "Location", icon: ICON_LOCATION, dim: false },
    {
      id: "model",
      label: "Model",
      icon: iconModel(),
      badge: !!modelFile,
      dim: stepOrder.model > reachedOrder,
    },
    {
      id: "environment",
      label: "Environment",
      icon: ICON_ENVIRONMENT,
      dim: stepOrder.environment > reachedOrder,
    },
    {
      id: "performance",
      label: "Render",
      icon: ICON_PERFORMANCE,
      dim: stepOrder.performance > reachedOrder,
    },
    {
      id: "scenes",
      label: "Scenes",
      icon: ICON_SCENES,
      dim: stepOrder.scenes > reachedOrder,
    },
    {
      id: "camera",
      label: "Camera",
      icon: iconCamera(flyActive),
      dim: stepOrder.camera > reachedOrder,
    },
  ];

  const handlePlaceSelect = (lat: number, lng: number, address?: string) => {
    onPlaceSelect(lat, lng, address);
    onLocationSelectedChange(true);
  };

  return (
    <BlenderSidebar
      items={sidebarItems}
      activeId={activeId}
      onSelect={onActiveIdChange}
      collapsed={collapsed}
      onCollapsedChange={onCollapsedChange}
    >
      {activeId === "location" && (
        <div className="flex flex-col gap-0 p-0">
          <div
            className="border-b px-3 py-3"
            style={{ borderColor: "#4a4a4a" }}
          >
            <p className="mb-2 text-[11px]" style={{ color: "#9a9a9a" }}>
              {wizardStep === "location"
                ? "Search for a location to load the scene."
                : "Navigate to a new location."}
            </p>
            <div className="flex items-center gap-1.5">
              <div className="flex-1 min-w-0">
                <PlacesAutocomplete
                  apiKey={googleApiKey}
                  onPlaceSelect={handlePlaceSelect}
                  onSubmit={
                    wizardStep === "location" ? onSetupTerrain : undefined
                  }
                  blenderStyle
                />
              </div>
              {wizardStep === "location" ? (
                <button
                  type="button"
                  onClick={onSetupTerrain}
                  disabled={isLoading || !locationSelected}
                  title="Load location"
                  className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-[3px] transition disabled:opacity-40 disabled:cursor-not-allowed"
                  style={{
                    background:
                      locationSelected && !isLoading ? "#d97a2a" : "#404040",
                    color: "#ffffff",
                  }}
                >
                  {isLoading ? (
                    <Refresh className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <AltArrowRight className="h-3.5 w-3.5" />
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  title="Fly to location"
                  onClick={onNavigate}
                  className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-[3px] transition"
                  style={{ background: "#404040", color: "#9a9a9a" }}
                  onMouseEnter={(e) => {
                    (e.currentTarget as HTMLElement).style.background =
                      "#d97a2a";
                    (e.currentTarget as HTMLElement).style.color = "#ffffff";
                  }}
                  onMouseLeave={(e) => {
                    (e.currentTarget as HTMLElement).style.background =
                      "#404040";
                    (e.currentTarget as HTMLElement).style.color = "#9a9a9a";
                  }}
                >
                  <MapArrowSquare className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div
            className="border-b px-3 py-2.5"
            style={{ borderColor: "#4a4a4a" }}
          >
            <div
              className="mb-1 text-[10px] uppercase tracking-wider"
              style={{ color: "#9a9a9a", letterSpacing: "0.12em" }}
            >
              Current position
            </div>
            <div className="flex flex-col gap-1">
              <BlenderReadonlyField label="Lat" value={earthInfo.lat} />
              <BlenderReadonlyField label="Lon" value={earthInfo.lon} />
              <BlenderReadonlyField label="Alt" value={earthInfo.altitude} />
            </div>
          </div>

          {wizardStep === "location" && (
            <div className="px-3 py-3">
              <div
                className="mb-1 text-[10px] uppercase tracking-wider"
                style={{ color: "#9a9a9a", letterSpacing: "0.12em" }}
              >
                How to use
              </div>
              <ol
                className="flex flex-col gap-1.5 text-[11px]"
                style={{ color: "#9a9a9a" }}
              >
                <li className="flex gap-2">
                  <span style={{ color: "#d97a2a" }}>1.</span> Search for a
                  location
                </li>
                <li className="flex gap-2">
                  <span style={{ color: "#d97a2a" }}>2.</span> Select from
                  suggestions or press Enter
                </li>
                <li className="flex gap-2">
                  <span style={{ color: "#d97a2a" }}>3.</span> Load the
                  location
                </li>
              </ol>
            </div>
          )}
        </div>
      )}

      {activeId === "model" && (
        <div className="flex flex-col gap-0">
          <SidebarSection label="Model" open onToggle={() => {}}>
            {!modelFile ? (
              <label
                className="flex flex-col items-center gap-2 rounded-[3px] cursor-pointer py-4 text-center transition"
                style={{ border: "1px dashed #4a4a4a" }}
                onMouseEnter={(e) =>
                  ((e.currentTarget as HTMLElement).style.borderColor =
                    "#d97a2a")
                }
                onMouseLeave={(e) =>
                  ((e.currentTarget as HTMLElement).style.borderColor =
                    "#4a4a4a")
                }
              >
                <UploadMinimalistic
                  className="h-7 w-7"
                  style={{ color: "#9a9a9a" }}
                />
                <div>
                  <p className="text-[12px] font-semibold text-[#e0e0e0]">
                    Upload 3D model
                  </p>
                  <p className="text-[10px]" style={{ color: "#9a9a9a" }}>
                    GLB or GLTF
                  </p>
                </div>
                <input
                  type="file"
                  accept=".gltf,.glb,model/gltf-binary,model/gltf+json"
                  onChange={(e) =>
                    onModelFileChange(e.target.files?.[0] || null)
                  }
                  className="hidden"
                />
              </label>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[12px] text-[#e0e0e0] font-medium">
                    {modelFile.name}
                  </span>
                  <button
                    type="button"
                    title="Remove model"
                    onClick={onRemoveModel}
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[3px] transition"
                    style={{
                      color: "#f87171",
                      border: "1px solid rgba(248,113,113,0.3)",
                    }}
                    onMouseEnter={(e) =>
                      ((e.currentTarget as HTMLElement).style.background =
                        "rgba(248,113,113,0.15)")
                    }
                    onMouseLeave={(e) =>
                      ((e.currentTarget as HTMLElement).style.background =
                        "transparent")
                    }
                  >
                    <TrashBinMinimalistic className="h-3 w-3" />
                  </button>
                </div>

                {stats && (
                  <p className="text-[11px]" style={{ color: "#9a9a9a" }}>
                    {stats.meshes} mesh{stats.meshes !== 1 ? "es" : ""},{" "}
                    {stats.materials} material{stats.materials !== 1 ? "s" : ""}
                  </p>
                )}

                {(editorPhase === "placing_building" ||
                  editorPhase === "ready") && (
                  <>
                    <SidebarDivider />
                    <BlenderNumberInput
                      label="Height"
                      value={modelHeightOffset}
                      onChange={onModelHeightChange}
                      min={-50}
                      max={50}
                      step={0.5}
                      suffix="m"
                      decimals={1}
                      dragSpeed={0.3}
                    />
                    {editorPhase === "placing_building" ? (
                      <button
                        type="button"
                        onClick={onDonePlacing}
                        className="flex w-full items-center justify-center rounded-[3px] px-3 py-1.5 text-[11px] font-semibold transition"
                        style={{
                          border: "1px solid #d97a2a",
                          color: "#d97a2a",
                        }}
                        onMouseEnter={(e) =>
                          ((e.currentTarget as HTMLElement).style.background =
                            "rgba(217,122,42,0.12)")
                        }
                        onMouseLeave={(e) =>
                          ((e.currentTarget as HTMLElement).style.background =
                            "transparent")
                        }
                      >
                        Done placing
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onEnterPlacing}
                        className="flex w-full items-center justify-center rounded-[3px] px-3 py-1.5 text-[11px] transition"
                        style={{
                          border: "1px solid #4a4a4a",
                          color: "#9a9a9a",
                        }}
                        onMouseEnter={(e) => {
                          (e.currentTarget as HTMLElement).style.borderColor =
                            "#d97a2a";
                          (e.currentTarget as HTMLElement).style.color =
                            "#d97a2a";
                        }}
                        onMouseLeave={(e) => {
                          (e.currentTarget as HTMLElement).style.borderColor =
                            "#4a4a4a";
                          (e.currentTarget as HTMLElement).style.color =
                            "#9a9a9a";
                        }}
                      >
                        Edit placement
                      </button>
                    )}
                  </>
                )}

                {wizardStep === "upload" && (
                  <>
                    <SidebarDivider />
                    <label
                      className="flex items-center justify-center gap-1.5 rounded-[3px] px-3 py-1.5 text-[11px] cursor-pointer transition"
                      style={{ border: "1px solid #4a4a4a", color: "#9a9a9a" }}
                      onMouseEnter={(e) => {
                        (e.currentTarget as HTMLElement).style.borderColor =
                          "#606060";
                        (e.currentTarget as HTMLElement).style.color =
                          "#e0e0e0";
                      }}
                      onMouseLeave={(e) => {
                        (e.currentTarget as HTMLElement).style.borderColor =
                          "#4a4a4a";
                        (e.currentTarget as HTMLElement).style.color =
                          "#9a9a9a";
                      }}
                    >
                      <UploadMinimalistic className="h-3 w-3" />
                      Replace model
                      <input
                        type="file"
                        accept=".gltf,.glb,model/gltf-binary,model/gltf+json"
                        onChange={(e) =>
                          onModelFileChange(e.target.files?.[0] || null)
                        }
                        className="hidden"
                      />
                    </label>
                  </>
                )}
              </>
            )}

            {error && (
              <p
                className="rounded-[3px] px-2 py-1.5 text-[11px]"
                style={{
                  color: "#f87171",
                  background: "rgba(248,113,113,0.1)",
                  border: "1px solid rgba(248,113,113,0.25)",
                }}
              >
                {error}
              </p>
            )}

            {wizardStep === "upload" &&
              modelFile &&
              editorPhase === "ready" && (
                <>
                  <SidebarDivider />
                  <button
                    type="button"
                    onClick={onContinueToScene}
                    className="flex w-full items-center justify-center gap-2 rounded-[3px] px-3 py-2 text-[12px] font-semibold transition hover:brightness-110 active:scale-[0.98]"
                    style={{ background: "#d97a2a", color: "#ffffff" }}
                  >
                    <AltArrowRight className="h-3.5 w-3.5" />
                    Camera &amp; scene settings
                  </button>
                </>
              )}
          </SidebarSection>
        </div>
      )}

      {activeId === "environment" && (
        <div className="flex flex-col gap-2 px-3 py-3">
          <SidebarToggle
            label="HDRI lighting"
            checked={hdriEnabled}
            onToggle={onHdriEnabledToggle}
          />
          {(!hdriEnabled || !hdriBackground) && (
            <label className="flex items-center justify-between gap-3 text-xs text-[#9a9a9a]">
              <span>BG Color</span>
              <input
                type="color"
                value={sceneBackgroundColor}
                onChange={(event) =>
                  onSceneBackgroundColorChange(event.target.value)
                }
                className="h-6 w-8 cursor-pointer rounded-[3px] p-0"
                style={{
                  border: "1px solid #4a4a4a",
                  background: "transparent",
                }}
              />
            </label>
          )}
          {hdriEnabled && (
            <>
              <SidebarToggle
                label="Show as background"
                checked={hdriBackground}
                onToggle={onHdriBackgroundToggle}
              />
              <BlenderNumberInput
                label="Bloom"
                value={bloomIntensity}
                onChange={onBloomIntensityChange}
                disabled={!bloomEnabled}
                min={0}
                max={5}
                step={0.02}
                decimals={2}
                dragSpeed={0.3}
              />
              <BlenderNumberInput
                label="Intensity"
                value={hdriIntensity}
                onChange={onHdriIntensityChange}
                min={0}
                max={3}
                step={0.05}
                decimals={2}
                dragSpeed={0.4}
              />
              {hdriBackground && (
                <BlenderNumberInput
                  label="BG Blur"
                  value={hdriBlur}
                  onChange={onHdriBlurChange}
                  min={0}
                  max={1}
                  step={0.02}
                  decimals={2}
                  dragSpeed={0.4}
                />
              )}
              <BlenderNumberInput
                label="HDRI Rot"
                value={hdriRotation}
                onChange={onHdriRotationChange}
                min={0}
                max={360}
                step={1}
                decimals={0}
                suffix="°"
                dragSpeed={0.5}
              />
            </>
          )}
          <BlenderNumberInput
            label="Both Rot"
            value={linkedRotation}
            onChange={onLinkedRotationChange}
            min={0}
            max={360}
            step={1}
            decimals={0}
            suffix="°"
            dragSpeed={0.5}
          />
          <BlenderNumberInput
            label="Sun Rot"
            value={sunRotation}
            onChange={onSunRotationChange}
            min={0}
            max={360}
            step={1}
            decimals={0}
            suffix="°"
            dragSpeed={0.5}
          />
          <SidebarDivider />
          <SidebarToggle
            label="Fog"
            checked={fogEnabled}
            onToggle={onFogEnabledToggle}
          />
          {fogEnabled && (
            <>
              <label className="flex items-center justify-between gap-3 text-xs text-[#9a9a9a]">
                <span>Fog Color</span>
                <input
                  type="color"
                  value={fogColor}
                  onChange={(event) => onFogColorChange(event.target.value)}
                  className="h-6 w-8 cursor-pointer rounded-[3px] p-0"
                  style={{
                    border: "1px solid #4a4a4a",
                    background: "transparent",
                  }}
                />
              </label>
              <BlenderNumberInput
                label="Fog Near"
                value={fogNear}
                onChange={onFogNearChange}
                min={0}
                max={50_000}
                step={0.1}
                decimals={2}
                dragSpeed={0.5}
              />
              <BlenderNumberInput
                label="Fog Far"
                value={fogFar}
                onChange={onFogFarChange}
                min={0}
                max={100_000}
                step={10}
                decimals={2}
                dragSpeed={10}
              />
            </>
          )}
          <SidebarDivider />
          <BlenderNumberInput
            label="Exposure"
            value={toneMappingExposure}
            onChange={onToneMappingExposureChange}
            disabled={!toneMappingEnabled}
            min={0.5}
            max={1.5}
            step={0.02}
            decimals={2}
            dragSpeed={0.3}
          />
        </div>
      )}

      {activeId === "performance" && (
        <div className="flex flex-col gap-2 px-3 py-3">
          <p className="text-[11px]" style={{ color: "#9a9a9a" }}>
            Toggle the optional per-frame extras here when you want a lighter
            viewport.
          </p>
          <SidebarDivider />
          <SidebarToggle
            label="Ambient occlusion"
            checked={ambientOcclusionEnabled}
            onToggle={onAmbientOcclusionToggle}
          />
          <SidebarToggle
            label="Bloom"
            checked={bloomEnabled}
            onToggle={onBloomEnabledToggle}
          />
          <SidebarToggle
            label="Filmic tone mapping"
            checked={toneMappingEnabled}
            onToggle={onToneMappingEnabledToggle}
          />
          <SidebarToggle
            label="FXAA antialiasing"
            checked={antialiasEnabled}
            onToggle={onAntialiasToggle}
          />
          <SidebarDivider />
          <SidebarToggle
            label="Shadows"
            checked={shadowsEnabled}
            onToggle={onShadowsToggle}
          />
          <SidebarToggle
            label="Auto-fit shadow bounds"
            checked={autoShadowFramingEnabled}
            onToggle={onAutoShadowFramingToggle}
          />
          <p className="text-[10px]" style={{ color: "#7f7f7f" }}>
            Auto-fit keeps the sun shadow camera tracking the model every
            frame. Turning it off saves work, especially while placing heavy
            assets.
          </p>
        </div>
      )}

      {activeId === "scenes" && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-end px-3 py-2">
            <button
              type="button"
              onClick={onSaveScene}
              className="text-[10px] px-2 py-0.5 rounded-[3px] transition font-semibold"
              style={{
                border: "1px solid rgba(217,122,42,0.5)",
                color: "#d97a2a",
              }}
              onMouseEnter={(e) =>
                ((e.currentTarget as HTMLElement).style.background =
                  "rgba(217,122,42,0.12)")
              }
              onMouseLeave={(e) =>
                ((e.currentTarget as HTMLElement).style.background =
                  "transparent")
              }
            >
              + Save
            </button>
          </div>
          <div className="px-3 pb-2">
            {savedScenes.length === 0 ? (
              <p className="text-[11px]" style={{ color: "#9a9a9a" }}>
                Navigate to a view and save it.
              </p>
            ) : (
              <div className="flex flex-col gap-0.5 max-h-52 overflow-y-auto">
                {savedScenes.map((scene) => {
                  const scenePreviewImageUrl =
                    scene.thumbnailImageUrl ?? scene.renderImageUrl;

                  return (
                    <div
                      key={scene.id}
                      className="group flex items-center gap-2 rounded-[3px] px-2 py-1.5 text-[11px] cursor-pointer transition"
                      style={{
                        background:
                          activeSceneId === scene.id
                            ? "rgba(217,122,42,0.12)"
                            : "transparent",
                        color:
                          activeSceneId === scene.id ? "#d97a2a" : "#9a9a9a",
                      }}
                      onClick={() => onRestoreScene(scene)}
                      onMouseEnter={(e) => {
                        if (activeSceneId !== scene.id) {
                          (e.currentTarget as HTMLElement).style.background =
                            "rgba(255,255,255,0.04)";
                        }
                      }}
                      onMouseLeave={(e) => {
                        if (activeSceneId !== scene.id) {
                          (e.currentTarget as HTMLElement).style.background =
                            "transparent";
                        }
                      }}
                    >
                      <div
                        className="relative h-10 w-14 shrink-0 overflow-hidden rounded-[3px]"
                        style={{
                          background: "#2b2b2b",
                          border: "1px solid rgba(255,255,255,0.08)",
                        }}
                      >
                        {scenePreviewImageUrl ? (
                          <img
                            src={scenePreviewImageUrl}
                            alt={`${scene.name} thumbnail`}
                            className="h-full w-full object-cover"
                            draggable={false}
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center">
                            {scene.isOrtho ? (
                              <Widget className="h-3.5 w-3.5 opacity-60" />
                            ) : (
                              <Eye className="h-3.5 w-3.5 opacity-60" />
                            )}
                          </div>
                        )}
                        <div
                          className="absolute bottom-1 left-1 flex h-4 w-4 items-center justify-center rounded-[3px]"
                          style={{
                            background: "rgba(15,15,15,0.72)",
                            color: "#d8d8d8",
                          }}
                        >
                          {scene.isOrtho ? (
                            <Widget className="h-2.5 w-2.5 shrink-0" />
                          ) : (
                            <Eye className="h-2.5 w-2.5 shrink-0" />
                          )}
                        </div>
                      </div>
                      <div className="flex min-w-0 flex-1 items-center gap-1.5">
                        {editingSceneId === scene.id ? (
                          <input
                            autoFocus
                            type="text"
                            value={editingSceneName}
                            onChange={(e) =>
                              onEditingSceneNameChange(e.target.value)
                            }
                            onClick={(e) => e.stopPropagation()}
                            onBlur={onCommitRename}
                            onKeyDown={(e) => {
                              e.stopPropagation();
                              if (e.key === "Enter") onCommitRename();
                              else if (e.key === "Escape") onCancelRename();
                            }}
                            className="flex-1 rounded-[3px] px-1.5 py-0.5 text-[11px] text-[#e0e0e0] outline-none"
                            style={{
                              background: "#404040",
                              border: "1px solid #d97a2a",
                            }}
                          />
                        ) : (
                          <span
                            className="flex-1 truncate flex items-center gap-1.5"
                            onDoubleClick={(e) => {
                              e.stopPropagation();
                              onStartRename(scene);
                            }}
                            title="Double-click to rename"
                          >
                            {scene.name}
                            {aiGeneratingSceneIds.has(scene.id) ? (
                              <Refresh
                                className="h-3 w-3 animate-spin shrink-0"
                                style={{ color: "#d97a2a" }}
                              />
                            ) : scene.renderImageUrl ? (
                              <span
                                className="inline-block h-1.5 w-1.5 rounded-full shrink-0"
                                style={{ background: "#d97a2a" }}
                                title="Has render"
                              />
                            ) : null}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[3px] opacity-0 transition group-hover:opacity-100"
                        title="Export image"
                        onClick={(e) => {
                          e.stopPropagation();
                          onExportSceneImage(scene);
                        }}
                        style={{ color: "#9a9a9a" }}
                        onMouseEnter={(e) =>
                          ((e.currentTarget as HTMLElement).style.color =
                            "#e0e0e0")
                        }
                        onMouseLeave={(e) =>
                          ((e.currentTarget as HTMLElement).style.color =
                            "#9a9a9a")
                        }
                      >
                        <DownloadMinimalistic className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[3px] opacity-0 transition group-hover:opacity-100"
                        title="Delete"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteScene(scene.id);
                        }}
                        style={{ color: "#9a9a9a" }}
                        onMouseEnter={(e) =>
                          ((e.currentTarget as HTMLElement).style.color =
                            "#f87171")
                        }
                        onMouseLeave={(e) =>
                          ((e.currentTarget as HTMLElement).style.color =
                            "#9a9a9a")
                        }
                      >
                        <TrashBinMinimalistic className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {savedScenes.length > 0 && (
            <div className="px-3 pb-3">
              <SidebarDivider />
              <div
                className="mb-2 mt-1 text-[10px] uppercase tracking-wider"
                style={{ color: "#9a9a9a", letterSpacing: "0.12em" }}
              >
                AI Render
              </div>
              <div className="flex flex-col gap-2">
                <textarea
                  rows={2}
                  value={aiEditPrompt}
                  onChange={(e) => onAiEditPromptChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                      e.preventDefault();
                      onGenerateAiEdit(aiEditPrompt);
                    }
                  }}
                  placeholder="e.g. make it a sunny afternoon with warm light"
                  className="w-full rounded-[3px] px-2 py-2 text-[11px] text-[#e0e0e0] outline-none resize-none transition"
                  style={{
                    background: "#404040",
                    border: "1px solid #4a4a4a",
                    boxShadow: "inset 0 1px 0 0 rgba(0,0,0,0.35)",
                    color: "#e0e0e0",
                  }}
                  onFocus={(e) =>
                    ((e.currentTarget as HTMLElement).style.borderColor =
                      "#d97a2a")
                  }
                  onBlur={(e) =>
                    ((e.currentTarget as HTMLElement).style.borderColor =
                      "#4a4a4a")
                  }
                />
                <button
                  type="button"
                  disabled={
                    !!(
                      activeSceneId && aiGeneratingSceneIds.has(activeSceneId)
                    ) || !aiEditPrompt.trim()
                  }
                  onClick={() => onGenerateAiEdit(aiEditPrompt)}
                  className="flex w-full items-center justify-center gap-2 rounded-[3px] py-1.5 text-[11px] font-semibold transition hover:brightness-110 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
                  style={{ background: "#d97a2a", color: "#ffffff" }}
                >
                  {activeSceneId && aiGeneratingSceneIds.has(activeSceneId) ? (
                    <>
                      <Refresh className="h-3 w-3 animate-spin" />
                      Generating...
                    </>
                  ) : (
                    "Render"
                  )}
                </button>
                {aiEditError && (
                  <p
                    className="rounded-[3px] px-2 py-1.5 text-[11px]"
                    style={{
                      color: "#f87171",
                      background: "rgba(248,113,113,0.1)",
                      border: "1px solid rgba(248,113,113,0.25)",
                    }}
                  >
                    {aiEditError}
                  </p>
                )}
                {aiEditedImageUrl && (
                  <div className="flex flex-col gap-1.5">
                    <div
                      className="flex items-center gap-2 rounded-[3px] px-2 py-1.5"
                      style={{
                        background: "rgba(217,122,42,0.10)",
                        border: "1px solid rgba(217,122,42,0.35)",
                      }}
                    >
                      <CheckCircle
                        className="h-3.5 w-3.5 shrink-0"
                        style={{ color: "#d97a2a" }}
                      />
                      <span
                        className="text-[11px] flex-1"
                        style={{ color: "#e0e0e0" }}
                      >
                        Render ready
                      </span>
                    </div>
                    <div className="flex gap-1.5">
                      <a
                        href={aiEditedImageUrl}
                        download="render.png"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 rounded-[3px] px-2 py-1 text-center text-[11px] transition"
                        style={{
                          border: "1px solid #4a4a4a",
                          color: "#9a9a9a",
                        }}
                        onMouseEnter={(e) =>
                          ((e.currentTarget as HTMLElement).style.color =
                            "#e0e0e0")
                        }
                        onMouseLeave={(e) =>
                          ((e.currentTarget as HTMLElement).style.color =
                            "#9a9a9a")
                        }
                      >
                        Download
                      </a>
                      <button
                        type="button"
                        onClick={onDiscardRender}
                        className="flex-1 rounded-[3px] px-2 py-1 text-center text-[11px] transition"
                        style={{
                          border: "1px solid #4a4a4a",
                          color: "#9a9a9a",
                        }}
                        onMouseEnter={(e) =>
                          ((e.currentTarget as HTMLElement).style.color =
                            "#f87171")
                        }
                        onMouseLeave={(e) =>
                          ((e.currentTarget as HTMLElement).style.color =
                            "#9a9a9a")
                        }
                      >
                        Discard
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {activeId === "camera" && (
        <div className="flex flex-col gap-2 px-3 py-3">
          <BlenderNumberInput
            label="FOV"
            value={flyFov}
            onChange={onFlyFovChange}
            min={20}
            max={120}
            step={1}
            decimals={0}
            suffix="°"
            dragSpeed={0.5}
          />
          <SidebarDivider />
          {flyActive ? (
            <>
              <p className="text-[11px]" style={{ color: "#d97a2a" }}>
                WASD · Shift to sprint · drag to look
              </p>
              <button
                type="button"
                onClick={onExitFlyMode}
                className="flex w-full items-center justify-center rounded-[3px] px-3 py-1.5 text-[11px] transition"
                style={{ border: "1px solid #4a4a4a", color: "#9a9a9a" }}
                onMouseEnter={(e) =>
                  ((e.currentTarget as HTMLElement).style.color = "#e0e0e0")
                }
                onMouseLeave={(e) =>
                  ((e.currentTarget as HTMLElement).style.color = "#9a9a9a")
                }
              >
                Exit fly mode
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onActivateFlyMode}
              className="flex w-full items-center justify-center gap-2 rounded-[3px] px-3 py-2 text-[12px] font-semibold transition"
              style={{ background: "#404040", color: "#9a9a9a" }}
              onMouseEnter={(e) => {
                (e.currentTarget as HTMLElement).style.background = "#d97a2a";
                (e.currentTarget as HTMLElement).style.color = "#ffffff";
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLElement).style.background = "#404040";
                (e.currentTarget as HTMLElement).style.color = "#9a9a9a";
              }}
            >
              Activate fly mode
            </button>
          )}
        </div>
      )}
    </BlenderSidebar>
  );
}
