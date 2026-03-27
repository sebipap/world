export type ModelStats = {
  meshes: number;
  materials: number;
};

export type Vec3 = {
  x: number;
  y: number;
  z: number;
};

export type ModelPlacement = {
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
};

export type ObjectAsset = {
  id: string;
  name: string;
  stats: ModelStats;
  instanceCount: number;
  thumbnailImageUrl?: string;
  modelFile?: File;
  supportFiles?: File[];
};

export type PlacedObject = {
  id: string;
  assetId: string;
};

export type RenderFeatureSettings = {
  ambientOcclusionEnabled: boolean;
  bloomEnabled: boolean;
  toneMappingEnabled: boolean;
  antialiasEnabled: boolean;
  shadowsEnabled: boolean;
  autoShadowFramingEnabled: boolean;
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

export type SavedScene = {
  id: string;
  name: string;
  position: Vec3;
  target: Vec3;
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

export type WizardStep = "location" | "upload" | "scene";

export type TerrainLoadPhase = "streaming" | "loading" | "frozen";
