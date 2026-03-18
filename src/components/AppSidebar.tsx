/**
 * AppSidebar
 *
 * A single, always-visible sidebar that consolidates panels from all wizard
 * steps.  The available panels adapt to the current wizard step but the
 * sidebar shell itself never unmounts — it stays in place across the whole
 * workflow.
 */

import {
  AltArrowRight,
  Box,
  CheckCircle,
  DownloadMinimalistic,
  Eye,
  GalleryWide,
  Layers,
  MapArrowSquare,
  PointOnMapPerspective,
  Refresh,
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
import { TerrainSettingsContent } from "@/components/TerrainSettingsContent";
import { PlacesAutocomplete } from "@/components/PlacesAutocomplete";
import { MODEL_MATERIAL_PRESET_OPTIONS } from "@/lib/materials";
import type {
  EarthPanelInfo,
  EditorPhase,
  MaterialPresetId,
  ModelMaterialSlot,
  ModelStats,
  SavedScene,
  TerrainLoadPhase,
  TerrainTextureType,
  WizardStep,
} from "@/types";

// ── Props ─────────────────────────────────────────────────────────────────────

type TerrainSettingsProps = {
  flattenTerrain: boolean;
  onToggleFlattenTerrain: () => void;
  terrainTextureType: TerrainTextureType;
  onTerrainTextureTypeChange: (value: TerrainTextureType) => void;
  terrainPlainColor: string;
  onTerrainPlainColorChange: (value: string) => void;
  terrainHeightOffset: number;
  onTerrainHeightOffsetChange: (value: number) => void;
};

export type AppSidebarProps = TerrainSettingsProps & {
  // Sidebar UI state (owned by parent so it persists across step changes)
  activeId: string;
  onActiveIdChange: (id: string) => void;
  collapsed: boolean;
  onCollapsedChange: (v: boolean) => void;

  // Wizard step — controls which panels are shown / enabled
  wizardStep: WizardStep;

  // Location step
  googleApiKey: string;
  earthInfo: EarthPanelInfo;
  terrainLoadPhase: TerrainLoadPhase;
  locationSelected: boolean;
  onLocationSelectedChange: (v: boolean) => void;
  onPlaceSelect: (lat: number, lng: number, address?: string) => void;
  onSetupTerrain: () => void;
  onNavigate: () => void;

  // Terrain step
  isMac: boolean;
  polygonClosed: boolean;
  polygonVertexCount: number;
  groundPlaneHeight: number | null;
  onClearPolygon: () => void;
  onContinueToUpload: () => void;

  // Upload step
  editorPhase: EditorPhase;
  modelFile: File | null;
  stats: ModelStats | null;
  error: string;
  onModelFileChange: (file: File | null) => void;
  onRemoveModel: () => void;
  onRedrawPolygon: () => void;
  onNudge: (delta: number) => void;
  modelHeightOffset: number;
  onModelHeightChange: (value: number) => void;
  onEnterPlacing: () => void;
  onDonePlacing: () => void;
  onContinueToScene: () => void;

  // Upload/scene step — materials
  materialSlots: ModelMaterialSlot[];
  materialAssignments: Record<string, MaterialPresetId>;
  selectedMaterialSlotId: string | null;
  onMaterialSlotPresetChange: (
    slotId: string,
    value: MaterialPresetId,
  ) => void;
  materialRoughness: number;
  onMaterialRoughnessChange: (value: number) => void;
  materialMetalness: number;
  onMaterialMetalnessChange: (value: number) => void;
  materialEnvMapIntensity: number;
  onMaterialEnvMapIntensityChange: (value: number) => void;
  materialNormalScale: number;
  onMaterialNormalScaleChange: (value: number) => void;
  materialDisplacementScale: number;
  onMaterialDisplacementScaleChange: (value: number) => void;
  materialTextureRepeat: number;
  onMaterialTextureRepeatChange: (value: number) => void;
  materialError: string;

  // Scene step — HDRI
  hdriEnabled: boolean;
  hdriBackground: boolean;
  hdriIntensity: number;
  hdriBlur: number;
  toneMappingExposure: number;
  onHdriEnabledToggle: () => void;
  onHdriBackgroundToggle: () => void;
  onHdriIntensityChange: (v: number) => void;
  onHdriBlurChange: (v: number) => void;
  onToneMappingExposureChange: (v: number) => void;

  // Scene step — fly mode
  flyActive: boolean;
  flyFov: number;
  onFlyFovChange: (v: number) => void;
  onActivateFlyMode: () => void;
  onExitFlyMode: () => void;

  // Scene step — scenes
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

  // Scene step — AI edit
  aiEditPrompt: string;
  onAiEditPromptChange: (v: string) => void;
  aiEditedImageUrl: string | null;
  aiEditError: string | null;
  onGenerateAiEdit: (prompt: string) => void;
  onShowRenderOverlay: () => void;
  onDiscardRender: () => void;
  showRenderOverlay: boolean;
};

// ── Helpers ───────────────────────────────────────────────────────────────────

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

// ── Sidebar item definitions ──────────────────────────────────────────────────

const ICON_LOCATION = (
  <PointOnMapPerspective className="h-5 w-5" />
);

const ICON_TERRAIN = (
  <Layers className="h-5 w-5" />
);

const ICON_ENVIRONMENT = (
  <Sun2 className="h-5 w-5" />
);

const ICON_MATERIALS = (
  <Widget className="h-5 w-5" />
);

const ICON_SCENES = (
  <GalleryWide className="h-5 w-5" />
);

function iconModel() {
  return (
    <Box className="h-5 w-5" />
  );
}

function iconCamera(flyActive: boolean) {
  return (
    <Videocamera
      className="h-5 w-5"
      style={{ color: flyActive ? "#d97a2a" : undefined }}
    />
  );
}

// ── Main component ────────────────────────────────────────────────────────────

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
  isMac,
  polygonClosed,
  polygonVertexCount,
  groundPlaneHeight,
  onClearPolygon,
  onContinueToUpload,
  editorPhase,
  modelFile,
  stats,
  error,
  onModelFileChange,
  onRemoveModel,
  onRedrawPolygon,
  onNudge: _onNudge,
  modelHeightOffset,
  onModelHeightChange,
  onEnterPlacing,
  onDonePlacing,
  onContinueToScene,
  materialSlots,
  materialAssignments,
  selectedMaterialSlotId,
  onMaterialSlotPresetChange,
  materialRoughness,
  onMaterialRoughnessChange,
  materialMetalness,
  onMaterialMetalnessChange,
  materialEnvMapIntensity,
  onMaterialEnvMapIntensityChange,
  materialNormalScale,
  onMaterialNormalScaleChange,
  materialDisplacementScale,
  onMaterialDisplacementScaleChange,
  materialTextureRepeat,
  onMaterialTextureRepeatChange,
  materialError,
  hdriEnabled,
  hdriBackground,
  hdriIntensity,
  hdriBlur,
  toneMappingExposure,
  onHdriEnabledToggle,
  onHdriBackgroundToggle,
  onHdriIntensityChange,
  onHdriBlurChange,
  onToneMappingExposureChange,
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
  onShowRenderOverlay,
  onDiscardRender,
  showRenderOverlay,
  ...terrainProps
}: AppSidebarProps) {
  const isLoading = terrainLoadPhase === "loading";
  const hasPolygon = polygonVertexCount > 0 || polygonClosed;
  const overriddenMaterialCount = Object.keys(materialAssignments).length;
  const hasPresetMaterials = Object.values(materialAssignments).some(
    (presetId) => presetId !== "original",
  );

  // Items that haven't been reached yet are shown dimmed
  const stepOrder: Record<string, number> = {
    location: 0,
    terrain: 1,
    model: 2,
    environment: 3,
    scenes: 3,
    camera: 3,
  };
  const currentStepOrder: Record<WizardStep, number> = {
    location: 0,
    terrain: 1,
    upload: 2,
    scene: 3,
  };
  const reachedOrder = currentStepOrder[wizardStep];

  const sidebarItems = [
    { id: "location", label: "Location", icon: ICON_LOCATION, dim: false },
    {
      id: "terrain",
      label: "Terrain",
      icon: ICON_TERRAIN,
      dim: stepOrder["terrain"] > reachedOrder,
    },
    {
      id: "model",
      label: "Model",
      icon: iconModel(),
      badge: !!modelFile,
      dim: stepOrder["model"] > reachedOrder,
    },
    {
      id: "environment",
      label: "Environment",
      icon: ICON_ENVIRONMENT,
      dim: stepOrder["environment"] > reachedOrder,
    },
    {
      id: "materials",
      label: "Materials",
      icon: ICON_MATERIALS,
      badge: overriddenMaterialCount > 0,
      dim: stepOrder["model"] > reachedOrder,
    },
    {
      id: "scenes",
      label: "Scenes",
      icon: ICON_SCENES,
      dim: stepOrder["scenes"] > reachedOrder,
    },
    {
      id: "camera",
      label: "Camera",
      icon: iconCamera(flyActive),
      dim: stepOrder["camera"] > reachedOrder,
    },
  ];

  const resolvedActiveId = activeId;

  const handlePlaceSelect = (lat: number, lng: number, address?: string) => {
    onPlaceSelect(lat, lng, address);
    onLocationSelectedChange(true);
  };

  return (
    <BlenderSidebar
      items={sidebarItems}
      activeId={resolvedActiveId}
      onSelect={onActiveIdChange}
      collapsed={collapsed}
      onCollapsedChange={onCollapsedChange}
    >
      {/* ══ LOCATION ═════════════════════════════════════════════════════════ */}
      {resolvedActiveId === "location" && (
        <div className="flex flex-col gap-0 p-0">
          {/* Search row */}
          <div
            className="border-b px-3 py-3"
            style={{ borderColor: "#4a4a4a" }}
          >
            <p className="mb-2 text-[11px]" style={{ color: "#9a9a9a" }}>
              {wizardStep === "location"
                ? "Search for a location to set up your terrain."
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
                /* Set-up terrain button */
                <button
                  type="button"
                  onClick={onSetupTerrain}
                  disabled={isLoading || !locationSelected}
                  title="Set up terrain"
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
                /* Fly-to button */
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

          {/* Current coordinates */}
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

          {/* Instructions — only on the initial location step */}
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
                  <span style={{ color: "#d97a2a" }}>3.</span> Press the arrow
                  to set up terrain
                </li>
              </ol>
            </div>
          )}
        </div>
      )}

      {/* ══ TERRAIN ══════════════════════════════════════════════════════════ */}
      {resolvedActiveId === "terrain" && (
        <div className="flex flex-col gap-2">
          {wizardStep === "terrain" ? (
            /* Polygon drawing controls */
            <SidebarSection
              label="Terrain area"
              open
              onToggle={() => {}}
              action={
                hasPolygon ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onClearPolygon();
                    }}
                    className="text-[10px] transition px-1.5 py-0.5 rounded-[3px]"
                    style={{ color: "#9a9a9a" }}
                    onMouseEnter={(e) =>
                      ((e.currentTarget as HTMLElement).style.color = "#e0e0e0")
                    }
                    onMouseLeave={(e) =>
                      ((e.currentTarget as HTMLElement).style.color = "#9a9a9a")
                    }
                  >
                    Reset
                  </button>
                ) : undefined
              }
            >
              {groundPlaneHeight !== null && (
                <div className="text-[11px]" style={{ color: "#e0e0e0" }}>
                  Ground: {groundPlaneHeight.toFixed(1)} m
                </div>
              )}

              {!hasPolygon && (
                <p className="text-[11px]" style={{ color: "#9a9a9a" }}>
                  Click terrain to start drawing a polygon.
                </p>
              )}

              {hasPolygon && !polygonClosed && (
                <p className="text-[11px]" style={{ color: "#9a9a9a" }}>
                  Keep adding vertices. {isMac ? "Cmd" : "Ctrl"}+Z to undo.
                </p>
              )}

              {polygonClosed && (
                <>
                  <TerrainSettingsContent {...terrainProps} />
                  <SidebarDivider />
                  <button
                    type="button"
                    onClick={onContinueToUpload}
                    className="flex w-full items-center justify-center gap-2 rounded-[3px] px-3 py-2 text-[12px] font-semibold transition hover:brightness-110 active:scale-[0.98]"
                    style={{ background: "#d97a2a", color: "#ffffff" }}
                  >
                    <AltArrowRight className="h-3.5 w-3.5" />
                    Continue to model upload
                  </button>
                </>
              )}
            </SidebarSection>
          ) : (
            /* Read-only terrain settings in later steps */
            <SidebarSection
              label="Terrain"
              open
              onToggle={() => {}}
              action={
                wizardStep === "upload" ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRedrawPolygon();
                    }}
                    className="text-[10px] px-1.5 py-0.5 rounded-[3px] transition"
                    style={{ color: "#9a9a9a" }}
                    onMouseEnter={(e) =>
                      ((e.currentTarget as HTMLElement).style.color = "#e0e0e0")
                    }
                    onMouseLeave={(e) =>
                      ((e.currentTarget as HTMLElement).style.color = "#9a9a9a")
                    }
                  >
                    Redraw
                  </button>
                ) : undefined
              }
            >
              {groundPlaneHeight !== null && (
                <div className="text-[11px]" style={{ color: "#e0e0e0" }}>
                  Ground: {groundPlaneHeight.toFixed(1)} m
                </div>
              )}
              {polygonClosed ? (
                <TerrainSettingsContent {...terrainProps} />
              ) : (
                <p className="text-[11px]" style={{ color: "#9a9a9a" }}>
                  No polygon drawn yet.
                </p>
              )}
            </SidebarSection>
          )}
        </div>
      )}

      {/* ══ MODEL ════════════════════════════════════════════════════════════ */}
      {resolvedActiveId === "model" && (
        <div className="flex flex-col gap-0">
          <SidebarSection label="Model" open onToggle={() => {}}>
            {!modelFile ? (
              /* Upload dropzone */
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
              /* Loaded model info */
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

      {/* ══ ENVIRONMENT ══════════════════════════════════════════════════════ */}
      {resolvedActiveId === "environment" && (
        <div className="flex flex-col gap-2 px-3 py-3">
          <SidebarToggle
            label="HDRI lighting"
            checked={hdriEnabled}
            onToggle={onHdriEnabledToggle}
          />
          {hdriEnabled && (
            <>
              <SidebarToggle
                label="Show as background"
                checked={hdriBackground}
                onToggle={onHdriBackgroundToggle}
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
            </>
          )}
          <BlenderNumberInput
            label="Exposure"
            value={toneMappingExposure}
            onChange={onToneMappingExposureChange}
            min={0.5}
            max={1.5}
            step={0.02}
            decimals={2}
            dragSpeed={0.3}
          />
        </div>
      )}

      {/* ══ MATERIALS ═══════════════════════════════════════════════════════ */}
      {resolvedActiveId === "materials" && (
        <div className="flex flex-col gap-0">
          <SidebarSection label="Materials" open onToggle={() => {}}>
            {!modelFile ? (
              <p className="text-[11px]" style={{ color: "#9a9a9a" }}>
                Upload a model first, then choose how to shade it.
              </p>
            ) : materialSlots.length === 0 ? (
              <p className="text-[11px]" style={{ color: "#9a9a9a" }}>
                No mesh materials were found on this import.
              </p>
            ) : (
              <>
                <p className="text-[11px]" style={{ color: "#9a9a9a" }}>
                  Every imported material slot appears below. You can keep the
                  original GLTF material or replace that slot with the Leaking
                  preset.
                </p>

                <div className="flex max-h-[320px] flex-col gap-2 overflow-y-auto pr-1">
                  {materialSlots.map((slot) => {
                    const assignedPreset =
                      materialAssignments[slot.id] ?? "original";
                    const isSelected = slot.id === selectedMaterialSlotId;
                    return (
                      <div
                        key={slot.id}
                        className="rounded-[4px] border px-2 py-2"
                        style={{
                          borderColor: isSelected
                            ? "#d97a2a"
                            : assignedPreset !== "original"
                              ? "rgba(217,122,42,0.45)"
                              : "#4a4a4a",
                          background:
                            isSelected
                              ? "rgba(217,122,42,0.14)"
                              : assignedPreset !== "original"
                              ? "rgba(217,122,42,0.08)"
                              : "rgba(255,255,255,0.01)",
                          boxShadow: isSelected
                            ? "inset 0 0 0 1px rgba(217,122,42,0.28)"
                            : undefined,
                        }}
                      >
                        <div className="mb-2 flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div
                              className="truncate text-[11px] font-semibold"
                              style={{ color: "#e0e0e0" }}
                            >
                              {slot.materialName}
                            </div>
                            <div
                              className="truncate text-[10px]"
                              style={{ color: "#9a9a9a" }}
                            >
                              {slot.meshName}
                              {slot.slotIndex > 0
                                ? ` · Slot ${slot.slotIndex + 1}`
                                : ""}
                            </div>
                          </div>
                          <div
                            className="shrink-0 rounded-[3px] px-1.5 py-0.5 text-[9px] uppercase"
                            style={{
                              color:
                                assignedPreset === "original"
                                  ? "#9a9a9a"
                                  : "#d97a2a",
                              background:
                                assignedPreset === "original"
                                  ? "rgba(255,255,255,0.04)"
                                  : "rgba(217,122,42,0.12)",
                            }}
                          >
                            {assignedPreset === "original"
                              ? "Original"
                              : "Leaking"}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                          {MODEL_MATERIAL_PRESET_OPTIONS.map((preset) => {
                            const isActive = preset.id === assignedPreset;
                            return (
                              <button
                                key={`${slot.id}-${preset.id}`}
                                type="button"
                                onClick={() =>
                                  onMaterialSlotPresetChange(slot.id, preset.id)
                                }
                                className="flex min-w-0 items-center gap-2 rounded-[3px] border px-2 py-1.5 text-left transition"
                                style={{
                                  borderColor: isActive
                                    ? "rgba(217,122,42,0.55)"
                                    : "#4a4a4a",
                                  background: isActive
                                    ? "rgba(217,122,42,0.10)"
                                    : "transparent",
                                }}
                              >
                                {preset.previewUrl ? (
                                  <img
                                    src={preset.previewUrl}
                                    alt={preset.label}
                                    className="h-7 w-7 shrink-0 rounded-[3px] border object-cover"
                                    style={{
                                      borderColor: "rgba(255,255,255,0.12)",
                                    }}
                                  />
                                ) : (
                                  <div
                                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[3px] border text-[8px] uppercase"
                                    style={{
                                      borderColor: "rgba(255,255,255,0.12)",
                                      color: "#9a9a9a",
                                    }}
                                  >
                                    GLTF
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <div
                                    className="truncate text-[10px] font-semibold"
                                    style={{ color: "#e0e0e0" }}
                                  >
                                    {preset.label}
                                  </div>
                                  <div
                                    className="truncate text-[9px]"
                                    style={{ color: "#9a9a9a" }}
                                  >
                                    {preset.description}
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {hasPresetMaterials && (
                  <>
                    <SidebarDivider />
                    <p className="text-[10px]" style={{ color: "#9a9a9a" }}>
                      Shared `MeshStandardMaterial` tuning for every slot using
                      the Leaking preset.
                    </p>
                    <BlenderNumberInput
                      label="Rough"
                      value={materialRoughness}
                      onChange={onMaterialRoughnessChange}
                      min={0}
                      max={1}
                      step={0.02}
                      decimals={2}
                      dragSpeed={0.4}
                    />
                    <BlenderNumberInput
                      label="Metal"
                      value={materialMetalness}
                      onChange={onMaterialMetalnessChange}
                      min={0}
                      max={1}
                      step={0.02}
                      decimals={2}
                      dragSpeed={0.4}
                    />
                    <BlenderNumberInput
                      label="Env"
                      value={materialEnvMapIntensity}
                      onChange={onMaterialEnvMapIntensityChange}
                      min={0}
                      max={3}
                      step={0.05}
                      decimals={2}
                      dragSpeed={0.4}
                    />
                    <BlenderNumberInput
                      label="Normal"
                      value={materialNormalScale}
                      onChange={onMaterialNormalScaleChange}
                      min={0}
                      max={4}
                      step={0.05}
                      decimals={2}
                      dragSpeed={0.4}
                    />
                    <BlenderNumberInput
                      label="Disp"
                      value={materialDisplacementScale}
                      onChange={onMaterialDisplacementScaleChange}
                      min={0}
                      max={0.2}
                      step={0.005}
                      decimals={3}
                      dragSpeed={0.35}
                    />
                    <BlenderNumberInput
                      label="Tile"
                      value={materialTextureRepeat}
                      onChange={onMaterialTextureRepeatChange}
                      min={1}
                      max={20}
                      step={0.5}
                      decimals={1}
                      dragSpeed={0.3}
                    />
                  </>
                )}
              </>
            )}

            {materialSlots.length > 0 && overriddenMaterialCount > 0 && (
              <>
                <SidebarDivider />
                <button
                  type="button"
                  onClick={() => {
                    materialSlots.forEach((slot) =>
                      onMaterialSlotPresetChange(slot.id, "original"),
                    );
                  }}
                  className="flex w-full items-center justify-center rounded-[3px] px-3 py-1.5 text-[11px] transition"
                  style={{
                    border: "1px solid #4a4a4a",
                    color: "#9a9a9a",
                  }}
                  onMouseEnter={(e) => {
                    (e.currentTarget as HTMLElement).style.borderColor =
                      "#606060";
                    (e.currentTarget as HTMLElement).style.color = "#e0e0e0";
                  }}
                  onMouseLeave={(e) => {
                    (e.currentTarget as HTMLElement).style.borderColor =
                      "#4a4a4a";
                    (e.currentTarget as HTMLElement).style.color = "#9a9a9a";
                  }}
                >
                  Restore all originals
                </button>
              </>
            )}

            {materialError && (
              <p
                className="rounded-[3px] px-2 py-1.5 text-[11px]"
                style={{
                  color: "#f87171",
                  background: "rgba(248,113,113,0.1)",
                  border: "1px solid rgba(248,113,113,0.25)",
                }}
              >
                {materialError}
              </p>
            )}
          </SidebarSection>
        </div>
      )}

      {/* ══ SCENES ═══════════════════════════════════════════════════════════ */}
      {resolvedActiveId === "scenes" && (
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
                {savedScenes.map((scene) => (
                  <div
                    key={scene.id}
                    className="group flex items-center gap-1.5 rounded-[3px] px-2 py-1.5 text-[11px] cursor-pointer transition"
                    style={{
                      background:
                        activeSceneId === scene.id
                          ? "rgba(217,122,42,0.12)"
                          : "transparent",
                      color: activeSceneId === scene.id ? "#d97a2a" : "#9a9a9a",
                    }}
                    onClick={() => onRestoreScene(scene)}
                    onMouseEnter={(e) => {
                      if (activeSceneId !== scene.id)
                        (e.currentTarget as HTMLElement).style.background =
                          "rgba(255,255,255,0.04)";
                    }}
                    onMouseLeave={(e) => {
                      if (activeSceneId !== scene.id)
                        (e.currentTarget as HTMLElement).style.background =
                          "transparent";
                    }}
                  >
                    {scene.isOrtho ? (
                      <Widget className="h-3 w-3 shrink-0 opacity-60" />
                    ) : (
                      <Eye className="h-3 w-3 shrink-0 opacity-60" />
                    )}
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
                ))}
              </div>
            )}
          </div>

          {/* ── AI Render ─────────────────────────────────────────────── */}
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
                  ) : aiEditedImageUrl ? (
                    "Regenerate"
                  ) : (
                    "Generate render"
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
                      <button
                        type="button"
                        className="text-[11px] font-semibold transition"
                        style={{ color: "#d97a2a" }}
                        onMouseEnter={(e) =>
                          ((e.currentTarget as HTMLElement).style.color =
                            "#e8924a")
                        }
                        onMouseLeave={(e) =>
                          ((e.currentTarget as HTMLElement).style.color =
                            "#d97a2a")
                        }
                        onClick={onShowRenderOverlay}
                      >
                        View
                      </button>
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

      {/* ══ CAMERA ════════════════════════════════════════════════════════════ */}
      {resolvedActiveId === "camera" && (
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
