import { useState } from "react";

import type { MaterialPresetId, ModelMaterialSettings } from "@/types";

export const DEFAULT_MODEL_MATERIAL_SETTINGS: ModelMaterialSettings = {
  roughness: 0.95,
  metalness: 0.1,
  envMapIntensity: 1.0,
  normalScale: 1.0,
  displacementScale: 0.02,
  textureRepeat: 6,
};

export function useMaterialSettings() {
  const [materialAssignments, setMaterialAssignments] = useState<
    Record<string, MaterialPresetId>
  >({});
  const [materialRoughness, setMaterialRoughness] = useState(
    DEFAULT_MODEL_MATERIAL_SETTINGS.roughness,
  );
  const [materialMetalness, setMaterialMetalness] = useState(
    DEFAULT_MODEL_MATERIAL_SETTINGS.metalness,
  );
  const [materialEnvMapIntensity, setMaterialEnvMapIntensity] = useState(
    DEFAULT_MODEL_MATERIAL_SETTINGS.envMapIntensity,
  );
  const [materialNormalScale, setMaterialNormalScale] = useState(
    DEFAULT_MODEL_MATERIAL_SETTINGS.normalScale,
  );
  const [materialDisplacementScale, setMaterialDisplacementScale] = useState(
    DEFAULT_MODEL_MATERIAL_SETTINGS.displacementScale,
  );
  const [materialTextureRepeat, setMaterialTextureRepeat] = useState(
    DEFAULT_MODEL_MATERIAL_SETTINGS.textureRepeat,
  );

  const setMaterialPresetForSlot = (
    slotId: string,
    presetId: MaterialPresetId,
  ) => {
    setMaterialAssignments((current) => {
      if (presetId === "original") {
        if (!(slotId in current)) return current;
        const next = { ...current };
        delete next[slotId];
        return next;
      }

      return { ...current, [slotId]: presetId };
    });
  };

  return {
    materialAssignments,
    setMaterialAssignments,
    setMaterialPresetForSlot,
    materialRoughness,
    setMaterialRoughness,
    materialMetalness,
    setMaterialMetalness,
    materialEnvMapIntensity,
    setMaterialEnvMapIntensity,
    materialNormalScale,
    setMaterialNormalScale,
    materialDisplacementScale,
    setMaterialDisplacementScale,
    materialTextureRepeat,
    setMaterialTextureRepeat,
  };
}
