import { create } from "zustand";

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
import type {
  ModelStats,
  RenderFeatureSettings,
  SavedScene,
  WizardStep,
} from "@/types";

type Updater<T> = T | ((current: T) => T);

type AppStore = {
  wizardStep: WizardStep;
  setWizardStep: (value: Updater<WizardStep>) => void;
  settingsModalOpen: boolean;
  setSettingsModalOpen: (value: Updater<boolean>) => void;
  error: string;
  setError: (value: Updater<string>) => void;
  modelFile: File | null;
  setModelFile: (value: Updater<File | null>) => void;
  supportFiles: File[];
  setSupportFiles: (value: Updater<File[]>) => void;
  stats: ModelStats | null;
  setStats: (value: Updater<ModelStats | null>) => void;
  flyFov: number;
  setFlyFov: (value: Updater<number>) => void;
  modelHeightOffset: number;
  setModelHeightOffset: (value: Updater<number>) => void;
  showRenderOverlay: boolean;
  setShowRenderOverlay: (value: Updater<boolean>) => void;
  earthPendingLocation: { lat: number; lng: number } | null;
  setEarthPendingLocation: (
    value: Updater<{ lat: number; lng: number } | null>,
  ) => void;
  renderFeatures: RenderFeatureSettings;
  setRenderFeatures: (value: Updater<RenderFeatureSettings>) => void;
  toggleRenderFeature: (key: keyof RenderFeatureSettings) => void;
  hdriEnabled: boolean;
  setHdriEnabled: (value: Updater<boolean>) => void;
  hdriBackground: boolean;
  setHdriBackground: (value: Updater<boolean>) => void;
  bloomIntensity: number;
  setBloomIntensity: (value: Updater<number>) => void;
  sunRotation: number;
  setSunRotation: (value: number) => void;
  setSunRotationBase: (value: number) => void;
  sceneBackgroundColor: string;
  setSceneBackgroundColor: (value: Updater<string>) => void;
  fogEnabled: boolean;
  setFogEnabled: (value: Updater<boolean>) => void;
  fogColor: string;
  setFogColor: (value: Updater<string>) => void;
  fogNear: number;
  setFogNear: (value: Updater<number>) => void;
  fogFar: number;
  setFogFar: (value: Updater<number>) => void;
  hdriIntensity: number;
  setHdriIntensity: (value: Updater<number>) => void;
  hdriBlur: number;
  setHdriBlur: (value: Updater<number>) => void;
  hdriRotation: number;
  setHdriRotation: (value: number) => void;
  setHdriRotationBase: (value: number) => void;
  linkedRotation: number;
  setLinkedRotation: (value: number) => void;
  toneMappingExposure: number;
  setToneMappingExposure: (value: Updater<number>) => void;
  savedScenes: SavedScene[];
  setSavedScenes: (value: Updater<SavedScene[]>) => void;
  activeSceneId: string | null;
  editingSceneId: string | null;
  editingSceneName: string;
  setEditingSceneName: (value: Updater<string>) => void;
  updateActiveSceneId: (id: string | null) => void;
  addScene: (scene: SavedScene) => void;
  renameScene: (id: string, newName: string) => void;
  deleteScene: (id: string) => void;
  setSceneRenderUrl: (id: string, url: string) => void;
  clearSceneRenderUrl: (id: string) => void;
  startRename: (scene: SavedScene) => void;
  commitRename: () => void;
  cancelRename: () => void;
};

const DEFAULT_RENDER_FEATURES: RenderFeatureSettings = {
  ambientOcclusionEnabled: false,
  bloomEnabled: true,
  toneMappingEnabled: true,
  antialiasEnabled: true,
  shadowsEnabled: true,
  autoShadowFramingEnabled: true,
};

function applyUpdater<T>(current: T, next: Updater<T>) {
  if (typeof next === "function") {
    return (next as (value: T) => T)(current);
  }
  return next;
}

function normalizeDegrees(value: number) {
  return ((value % 360) + 360) % 360;
}

export const useAppStore = create<AppStore>((set) => ({
  wizardStep: "location",
  setWizardStep: (value) =>
    set((state) => ({ wizardStep: applyUpdater(state.wizardStep, value) })),
  settingsModalOpen: false,
  setSettingsModalOpen: (value) =>
    set((state) => ({
      settingsModalOpen: applyUpdater(state.settingsModalOpen, value),
    })),
  error: "",
  setError: (value) => set((state) => ({ error: applyUpdater(state.error, value) })),
  modelFile: null,
  setModelFile: (value) =>
    set((state) => ({ modelFile: applyUpdater(state.modelFile, value) })),
  supportFiles: [],
  setSupportFiles: (value) =>
    set((state) => ({ supportFiles: applyUpdater(state.supportFiles, value) })),
  stats: null,
  setStats: (value) => set((state) => ({ stats: applyUpdater(state.stats, value) })),
  flyFov: 60,
  setFlyFov: (value) =>
    set((state) => ({ flyFov: applyUpdater(state.flyFov, value) })),
  modelHeightOffset: 0,
  setModelHeightOffset: (value) =>
    set((state) => ({
      modelHeightOffset: applyUpdater(state.modelHeightOffset, value),
    })),
  showRenderOverlay: false,
  setShowRenderOverlay: (value) =>
    set((state) => ({
      showRenderOverlay: applyUpdater(state.showRenderOverlay, value),
    })),
  earthPendingLocation: null,
  setEarthPendingLocation: (value) =>
    set((state) => ({
      earthPendingLocation: applyUpdater(state.earthPendingLocation, value),
    })),
  renderFeatures: DEFAULT_RENDER_FEATURES,
  setRenderFeatures: (value) =>
    set((state) => ({
      renderFeatures: applyUpdater(state.renderFeatures, value),
    })),
  toggleRenderFeature: (key) =>
    set((state) => ({
      renderFeatures: {
        ...state.renderFeatures,
        [key]: !state.renderFeatures[key],
      },
    })),
  hdriEnabled: true,
  setHdriEnabled: (value) =>
    set((state) => ({ hdriEnabled: applyUpdater(state.hdriEnabled, value) })),
  hdriBackground: DEFAULT_HDRI_BACKGROUND,
  setHdriBackground: (value) =>
    set((state) => ({
      hdriBackground: applyUpdater(state.hdriBackground, value),
    })),
  bloomIntensity: DEFAULT_BLOOM_INTENSITY,
  setBloomIntensity: (value) =>
    set((state) => ({
      bloomIntensity: applyUpdater(state.bloomIntensity, value),
    })),
  sunRotation: DEFAULT_SUN_ROTATION,
  setSunRotation: (value) => set({ sunRotation: normalizeDegrees(value) }),
  setSunRotationBase: (value) =>
    set((state) => ({
      sunRotation: normalizeDegrees(value + state.linkedRotation),
    })),
  sceneBackgroundColor: DEFAULT_SCENE_BACKGROUND_COLOR,
  setSceneBackgroundColor: (value) =>
    set((state) => ({
      sceneBackgroundColor: applyUpdater(state.sceneBackgroundColor, value),
    })),
  fogEnabled: true,
  setFogEnabled: (value) =>
    set((state) => ({ fogEnabled: applyUpdater(state.fogEnabled, value) })),
  fogColor: DEFAULT_FOG_COLOR,
  setFogColor: (value) =>
    set((state) => ({ fogColor: applyUpdater(state.fogColor, value) })),
  fogNear: DEFAULT_FOG_NEAR,
  setFogNear: (value) =>
    set((state) => ({ fogNear: applyUpdater(state.fogNear, value) })),
  fogFar: DEFAULT_FOG_FAR,
  setFogFar: (value) =>
    set((state) => ({ fogFar: applyUpdater(state.fogFar, value) })),
  hdriIntensity: DEFAULT_HDRI_INTENSITY,
  setHdriIntensity: (value) =>
    set((state) => ({
      hdriIntensity: applyUpdater(state.hdriIntensity, value),
    })),
  hdriBlur: DEFAULT_HDRI_BLUR,
  setHdriBlur: (value) =>
    set((state) => ({ hdriBlur: applyUpdater(state.hdriBlur, value) })),
  hdriRotation: DEFAULT_HDRI_ROTATION,
  setHdriRotation: (value) => set({ hdriRotation: normalizeDegrees(value) }),
  setHdriRotationBase: (value) =>
    set((state) => ({
      hdriRotation: normalizeDegrees(value + state.linkedRotation),
    })),
  linkedRotation: 0,
  setLinkedRotation: (value) =>
    set((state) => {
      const sunRotationBase = normalizeDegrees(
        state.sunRotation - state.linkedRotation,
      );
      const hdriRotationBase = normalizeDegrees(
        state.hdriRotation - state.linkedRotation,
      );

      return {
        linkedRotation: value,
        sunRotation: normalizeDegrees(sunRotationBase + value),
        hdriRotation: normalizeDegrees(hdriRotationBase + value),
      };
    }),
  toneMappingExposure: DEFAULT_TONE_MAPPING_EXPOSURE,
  setToneMappingExposure: (value) =>
    set((state) => ({
      toneMappingExposure: applyUpdater(state.toneMappingExposure, value),
    })),
  savedScenes: [],
  setSavedScenes: (value) =>
    set((state) => ({
      savedScenes: applyUpdater(state.savedScenes, value),
    })),
  activeSceneId: null,
  editingSceneId: null,
  editingSceneName: "",
  setEditingSceneName: (value) =>
    set((state) => ({
      editingSceneName: applyUpdater(state.editingSceneName, value),
    })),
  updateActiveSceneId: (id) => set({ activeSceneId: id }),
  addScene: (scene) =>
    set((state) => ({
      savedScenes: [...state.savedScenes, scene],
      activeSceneId: scene.id,
    })),
  renameScene: (id, newName) =>
    set((state) => ({
      savedScenes: state.savedScenes.map((scene) =>
        scene.id === id ? { ...scene, name: newName } : scene,
      ),
    })),
  deleteScene: (id) =>
    set((state) => ({
      savedScenes: state.savedScenes.filter((scene) => scene.id !== id),
      activeSceneId: state.activeSceneId === id ? null : state.activeSceneId,
      editingSceneId: state.editingSceneId === id ? null : state.editingSceneId,
      editingSceneName: state.editingSceneId === id ? "" : state.editingSceneName,
    })),
  setSceneRenderUrl: (id, url) =>
    set((state) => ({
      savedScenes: state.savedScenes.map((scene) =>
        scene.id === id ? { ...scene, renderImageUrl: url } : scene,
      ),
    })),
  clearSceneRenderUrl: (id) =>
    set((state) => ({
      savedScenes: state.savedScenes.map((scene) =>
        scene.id === id ? { ...scene, renderImageUrl: undefined } : scene,
      ),
    })),
  startRename: (scene) =>
    set({
      editingSceneId: scene.id,
      editingSceneName: scene.name,
    }),
  commitRename: () =>
    set((state) => {
      if (!state.editingSceneId) {
        return state;
      }

      const trimmedName = state.editingSceneName.trim();
      return {
        savedScenes: trimmedName
          ? state.savedScenes.map((scene) =>
              scene.id === state.editingSceneId
                ? { ...scene, name: trimmedName }
                : scene,
            )
          : state.savedScenes,
        editingSceneId: null,
        editingSceneName: "",
      };
    }),
  cancelRename: () =>
    set({
      editingSceneId: null,
      editingSceneName: "",
    }),
}));
