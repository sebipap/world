import type * as THREE from "three";

export type ModelStats = {
  meshes: number;
  materials: number;
};

export type RenderFeatureSettings = {
  ambientOcclusionEnabled: boolean;
  bloomEnabled: boolean;
  toneMappingEnabled: boolean;
  antialiasEnabled: boolean;
  shadowsEnabled: boolean;
  autoShadowFramingEnabled: boolean;
};

export type MaterialPresetId = "original" | "leaking012a";

export type ModelMaterialSlot = {
  id: string;
  meshName: string;
  materialName: string;
  slotIndex: number;
};

export type ModelMaterialSettings = {
  roughness: number;
  metalness: number;
  envMapIntensity: number;
  normalScale: number;
  displacementScale: number;
  textureRepeat: number;
};

export type EarthPanelInfo = {
  lat: string;
  lon: string;
  altitude: string;
  tiles: string;
  copyright: string;
};

export type EditorPhase =
  | "idle"
  | "drawing_polygon"
  | "placing_building"
  | "ready";

export type GizmoAction = "none" | "move" | "move_z" | "scale" | "rotate";

export type PolygonPointerAction = "none" | "move_vertex";

export type TerrainTextureType = "concrete" | "grass" | "plain";

export type SavedScene = {
  id: string;
  name: string;
  position: { x: number; y: number; z: number };
  target: { x: number; y: number; z: number };
  isOrtho: boolean;
  orthoZoom?: number;
  fov?: number;
  /** Set when the scene was saved while in fly mode */
  isFlyMode?: boolean;
  /** Camera yaw (radians) at save time — only present when isFlyMode is true */
  yaw?: number;
  /** Camera pitch (radians) at save time — only present when isFlyMode is true */
  pitch?: number;
  /** Small preview captured when the scene is saved */
  thumbnailImageUrl?: string;
  /** URL of the nano-banana render associated with this scene */
  renderImageUrl?: string;
};

export type TerrainMaskUniforms = {
  uTerrainMaskEnabled: { value: number };
  uTerrainMaskVertexCount: { value: number };
  uTerrainMaskVertices: { value: THREE.Vector2[] };
};

export type WizardStep = "location" | "upload" | "scene";

export type TerrainLoadPhase = "streaming" | "loading" | "frozen";
