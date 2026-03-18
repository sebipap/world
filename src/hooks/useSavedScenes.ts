import { useCallback, useRef, useState } from "react";

import type { SavedScene } from "@/types";

/**
 * Manages the saved-scenes list, active/editing scene, and name editing.
 */
export function useSavedScenes() {
  const [savedScenes, setSavedScenes] = useState<SavedScene[]>([]);
  const [activeSceneId, setActiveSceneId] = useState<string | null>(null);
  const activeSceneIdRef = useRef<string | null>(null);
  const [editingSceneId, setEditingSceneId] = useState<string | null>(null);
  const [editingSceneName, setEditingSceneName] = useState("");

  // Keep ref in sync for async callbacks (AI edit, etc.)
  const updateActiveSceneId = useCallback((id: string | null) => {
    activeSceneIdRef.current = id;
    setActiveSceneId(id);
  }, []);

  const addScene = useCallback((scene: SavedScene) => {
    setSavedScenes((prev) => [...prev, scene]);
    updateActiveSceneId(scene.id);
  }, [updateActiveSceneId]);

  const renameScene = useCallback((id: string, newName: string) => {
    setSavedScenes((prev) =>
      prev.map((s) => (s.id === id ? { ...s, name: newName } : s)),
    );
  }, []);

  const deleteScene = useCallback(
    (id: string) => {
      setSavedScenes((prev) => prev.filter((s) => s.id !== id));
      if (activeSceneIdRef.current === id) {
        updateActiveSceneId(null);
      }
      if (editingSceneId === id) {
        setEditingSceneId(null);
        setEditingSceneName("");
      }
    },
    [editingSceneId, updateActiveSceneId],
  );

  const setSceneRenderUrl = useCallback((id: string, url: string) => {
    setSavedScenes((prev) =>
      prev.map((s) => (s.id === id ? { ...s, renderImageUrl: url } : s)),
    );
  }, []);

  const clearSceneRenderUrl = useCallback((id: string) => {
    setSavedScenes((prev) =>
      prev.map((s) => (s.id === id ? { ...s, renderImageUrl: undefined } : s)),
    );
  }, []);

  const startRename = useCallback((scene: SavedScene) => {
    setEditingSceneId(scene.id);
    setEditingSceneName(scene.name);
  }, []);

  const commitRename = useCallback(() => {
    if (!editingSceneId) return;
    const trimmed = editingSceneName.trim();
    if (trimmed) renameScene(editingSceneId, trimmed);
    setEditingSceneId(null);
    setEditingSceneName("");
  }, [editingSceneId, editingSceneName, renameScene]);

  const cancelRename = useCallback(() => {
    setEditingSceneId(null);
    setEditingSceneName("");
  }, []);

  return {
    savedScenes,
    activeSceneId,
    activeSceneIdRef,
    editingSceneId,
    editingSceneName,
    setEditingSceneName,
    updateActiveSceneId,
    addScene,
    renameScene,
    deleteScene,
    setSceneRenderUrl,
    clearSceneRenderUrl,
    startRename,
    commitRename,
    cancelRename,
  };
}
