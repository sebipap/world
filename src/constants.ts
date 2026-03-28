export const GOOGLE_TILES_URL =
  "https://tile.googleapis.com/v1/3dtiles/root.json";

export const DEFAULT_LAT = 40.7484;
export const DEFAULT_LON = -73.9857;
export const DEFAULT_HEIGHT = 400;
export const DEFAULT_BLOOM_INTENSITY = 0.3;
export const DEFAULT_HDRI_BACKGROUND = true;
export const DEFAULT_HDRI_INTENSITY = 0.5;
export const DEFAULT_HDRI_BLUR = 0;
export const DEFAULT_HDRI_ROTATION = 187;
export const DEFAULT_SUN_ROTATION = 229;
export const DEFAULT_TONE_MAPPING_EXPOSURE = 0.85;
export const DEFAULT_SCENE_BACKGROUND_COLOR =
  (import.meta.env.VITE_SCENE_BACKGROUND_COLOR || "#79aad7").trim() ||
  "#79aad7";
export const DEFAULT_FOG_COLOR = "#6e7573";
export const DEFAULT_FOG_NEAR = 14.2;
export const DEFAULT_FOG_FAR = 3_000;

export const WGS84_A = 6378137.0;
export const WGS84_E2 = 0.006694379990141316;
export const DEG2RAD = Math.PI / 180;

export const ORTHO_CAMERA_HEIGHT = 8_000;
export const RAYCASTER_FAR = 100_000;
export const FLY_LOOK_SENSITIVITY = 0.004;
export const TILE_DOWNLOAD_CONCURRENCY = 1000;
export const TILE_REQUEST_TIMEOUT_MS = 8_000;
export const PLACEMENT_CAMERA_HEIGHT = 250;

/* ── Static terrain loading ─────────────────────────────────── */
export const STATIC_LOAD_RADIUS = 15_000; // metres – max distance from centre
export const STATIC_TILE_CACHE_SIZE = 1_000; // LRU cache slots for static mode

/**
 * Step-based quality profile for static terrain loading.
 * Each entry specifies a distance threshold (metres from centre) and a
 * multiplier that artificially inflates the perceived distance in the
 * screen-space-error formula.  Higher multiplier → less refinement → lower
 * quality.  Entries MUST be sorted by ascending distance.
 *
 * Exponential falloff: full quality within 90m, then quality drops
 * exponentially with distance.
 */
export const STATIC_QUALITY_PROFILE = [
  { distance: 0, multiplier: 0.85 },
  { distance: 90, multiplier: 0.85 },
  { distance: 200, multiplier: 3 },
  { distance: 500, multiplier: 10 },
  { distance: 1000, multiplier: 30 },
  { distance: 2500, multiplier: 100 },
  { distance: 5000, multiplier: 300 },
  { distance: 10000, multiplier: 1000 },
] as const;

/** How many seconds of no-new-tiles before we declare loading complete */
export const STATIC_LOAD_STABLE_SECONDS = 3;

/** Minimum camera height above terrain surface (metres) */
export const MIN_CAMERA_ABOVE_TERRAIN = 2;

/** Default camera height above terrain after auto-detection (metres) */
export const AUTO_CAMERA_OFFSET = 200;

/** Raycast origin height for terrain height queries (metres) */
export const TERRAIN_RAYCAST_HEIGHT = 20_000;
