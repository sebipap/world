import { useState } from "react";

import {
  DEFAULT_HDRI_BLUR,
  DEFAULT_HDRI_INTENSITY,
  DEFAULT_TONE_MAPPING_EXPOSURE,
} from "@/constants";

/**
 * HDRI/environment lighting settings.
 */
export function useHdriSettings() {
  const [hdriEnabled, setHdriEnabled] = useState(true);
  const [hdriBackground, setHdriBackground] = useState(true);
  const [hdriIntensity, setHdriIntensity] = useState(DEFAULT_HDRI_INTENSITY);
  const [hdriBlur, setHdriBlur] = useState(DEFAULT_HDRI_BLUR);
  const [toneMappingExposure, setToneMappingExposure] = useState(
    DEFAULT_TONE_MAPPING_EXPOSURE,
  );

  return {
    hdriEnabled,
    setHdriEnabled,
    hdriBackground,
    setHdriBackground,
    hdriIntensity,
    setHdriIntensity,
    hdriBlur,
    setHdriBlur,
    toneMappingExposure,
    setToneMappingExposure,
  };
}
