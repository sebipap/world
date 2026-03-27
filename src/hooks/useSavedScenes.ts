import { useShallow } from "zustand/react/shallow";

import { useAppStore } from "@/store/appStore";

/**
 * Manages the saved-scenes list, active/editing scene, and name editing.
 */
export function useSavedScenes() {
  return useAppStore(
    useShallow((state) => ({
      savedScenes: state.savedScenes,
      setSavedScenes: state.setSavedScenes,
      activeSceneId: state.activeSceneId,
      editingSceneId: state.editingSceneId,
      editingSceneName: state.editingSceneName,
      setEditingSceneName: state.setEditingSceneName,
      updateActiveSceneId: state.updateActiveSceneId,
      addScene: state.addScene,
      renameScene: state.renameScene,
      deleteScene: state.deleteScene,
      setSceneRenderUrl: state.setSceneRenderUrl,
      clearSceneRenderUrl: state.clearSceneRenderUrl,
      startRename: state.startRename,
      commitRename: state.commitRename,
      cancelRename: state.cancelRename,
    })),
  );
}
