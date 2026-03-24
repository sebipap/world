import { useState } from "react";

import {
  DEFAULT_BLOOM_INTENSITY,
  DEFAULT_FOG_COLOR,
  DEFAULT_FOG_FAR,
  DEFAULT_FOG_NEAR,
  DEFAULT_HDRI_BACKGROUND,
  DEFAULT_HDRI_BLUR,
  DEFAULT_HDRI_INTENSITY,
  DEFAULT_HDRI_ROTATION,
  DEFAULT_SCENE_BACKGROUND_COLOR,
  DEFAULT_SUN_ROTATION,
  DEFAULT_TONE_MAPPING_EXPOSURE,
} from "@/constants";

function normalizeDegrees(value: number) {
  return ((value % 360) + 360) % 360;
}

/**
 * HDRI/environment lighting settings.
 */
export function useHdriSettings() {
  const [hdriEnabled, setHdriEnabled] = useState(true);
  const [hdriBackground, setHdriBackground] = useState(DEFAULT_HDRI_BACKGROUND);
  const [bloomIntensity, setBloomIntensity] = useState(DEFAULT_BLOOM_INTENSITY);
  const [sunRotationBase, setSunRotationBase] = useState(DEFAULT_SUN_ROTATION);
  const [sceneBackgroundColor, setSceneBackgroundColor] = useState(
    DEFAULT_SCENE_BACKGROUND_COLOR,
  );
  const [fogEnabled, setFogEnabled] = useState(true);
  const [fogColor, setFogColor] = useState(DEFAULT_FOG_COLOR);
  const [fogNear, setFogNear] = useState(DEFAULT_FOG_NEAR);
  const [fogFar, setFogFar] = useState(DEFAULT_FOG_FAR);
  const [hdriIntensity, setHdriIntensity] = useState(DEFAULT_HDRI_INTENSITY);
  const [hdriBlur, setHdriBlur] = useState(DEFAULT_HDRI_BLUR);
  const [hdriRotationBase, setHdriRotationBase] = useState(DEFAULT_HDRI_ROTATION);
  const [linkedRotation, setLinkedRotation] = useState(0);
  const [toneMappingExposure, setToneMappingExposure] = useState(
    DEFAULT_TONE_MAPPING_EXPOSURE,
  );

  const sunRotation = normalizeDegrees(sunRotationBase + linkedRotation);
  const hdriRotation = normalizeDegrees(hdriRotationBase + linkedRotation);

  const setSunRotation = (value: number) => {
    setSunRotationBase(normalizeDegrees(value - linkedRotation));
  };

  const setHdriRotation = (value: number) => {
    setHdriRotationBase(normalizeDegrees(value - linkedRotation));
  };

  return {
    hdriEnabled,
    setHdriEnabled,
    hdriBackground,
    setHdriBackground,
    bloomIntensity,
    setBloomIntensity,
    sunRotation,
    setSunRotation,
    sceneBackgroundColor,
    setSceneBackgroundColor,
    fogEnabled,
    setFogEnabled,
    fogColor,
    setFogColor,
    fogNear,
    setFogNear,
    fogFar,
    setFogFar,
    hdriIntensity,
    setHdriIntensity,
    hdriBlur,
    setHdriBlur,
    hdriRotation,
    setHdriRotation,
    linkedRotation,
    setLinkedRotation,
    toneMappingExposure,
    setToneMappingExposure,
  };
}
