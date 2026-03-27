import { useShallow } from "zustand/react/shallow";

import { useAppStore } from "@/store/appStore";

/**
 * HDRI/environment lighting settings.
 */
export function useHdriSettings() {
  return useAppStore(
    useShallow((state) => ({
      hdriEnabled: state.hdriEnabled,
      setHdriEnabled: state.setHdriEnabled,
      hdriBackground: state.hdriBackground,
      setHdriBackground: state.setHdriBackground,
      bloomIntensity: state.bloomIntensity,
      setBloomIntensity: state.setBloomIntensity,
      sunRotation: state.sunRotation,
      setSunRotation: state.setSunRotation,
      setSunRotationBase: state.setSunRotationBase,
      sceneBackgroundColor: state.sceneBackgroundColor,
      setSceneBackgroundColor: state.setSceneBackgroundColor,
      fogEnabled: state.fogEnabled,
      setFogEnabled: state.setFogEnabled,
      fogColor: state.fogColor,
      setFogColor: state.setFogColor,
      fogNear: state.fogNear,
      setFogNear: state.setFogNear,
      fogFar: state.fogFar,
      setFogFar: state.setFogFar,
      hdriIntensity: state.hdriIntensity,
      setHdriIntensity: state.setHdriIntensity,
      hdriBlur: state.hdriBlur,
      setHdriBlur: state.setHdriBlur,
      hdriRotation: state.hdriRotation,
      setHdriRotation: state.setHdriRotation,
      setHdriRotationBase: state.setHdriRotationBase,
      linkedRotation: state.linkedRotation,
      setLinkedRotation: state.setLinkedRotation,
      toneMappingExposure: state.toneMappingExposure,
      setToneMappingExposure: state.setToneMappingExposure,
    })),
  );
}
