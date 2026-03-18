import { useState } from "react";
import type { TerrainTextureType } from "@/types";

/**
 * Terrain settings state: flatten, texture type, plain color, height offset.
 * All setters are stable references (useState updaters).
 */
export function useTerrainSettings() {
  const [flattenTerrain, setFlattenTerrain] = useState(true);
  const [terrainTextureType, setTerrainTextureType] =
    useState<TerrainTextureType>("concrete");
  const [terrainPlainColor, setTerrainPlainColor] = useState("#949aa6");
  const [terrainHeightOffset, setTerrainHeightOffset] = useState(0);

  return {
    flattenTerrain,
    setFlattenTerrain,
    terrainTextureType,
    setTerrainTextureType,
    terrainPlainColor,
    setTerrainPlainColor,
    terrainHeightOffset,
    setTerrainHeightOffset,
  };
}
