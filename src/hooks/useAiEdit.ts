import { useCallback, useState } from "react";
import { fal } from "@fal-ai/client";

const falApiKey = import.meta.env.VITE_FAL_KEY as string | undefined;
if (falApiKey) {
  fal.config({ credentials: falApiKey });
}

type UseAiEditOpts = {
  activeSceneIdRef: React.MutableRefObject<string | null>;
  captureBlob: () => Promise<Blob | null>;
  onRenderReady: (sceneId: string, url: string) => void;
  onShowOverlay: (url: string | null) => void;
};

/**
 * Handles fal.ai image editing state and the generate flow.
 */
export function useAiEdit({
  activeSceneIdRef,
  captureBlob,
  onRenderReady,
  onShowOverlay,
}: UseAiEditOpts) {
  const [aiEditPrompt, setAiEditPrompt] = useState("");
  const [aiEditedImageUrl, setAiEditedImageUrl] = useState<string | null>(null);
  const [aiGeneratingSceneIds, setAiGeneratingSceneIds] = useState<Set<string>>(new Set());
  const [aiEditError, setAiEditError] = useState<string | null>(null);
  const [aiEditPanelOpen, setAiEditPanelOpen] = useState(true);

  const generateAiEdit = useCallback(
    async (prompt: string) => {
      if (!falApiKey) {
        setAiEditError("Set VITE_FAL_KEY in .env to enable AI image editing.");
        return;
      }
      if (!prompt.trim()) {
        setAiEditError("Enter a prompt describing the edit.");
        return;
      }

      const targetSceneId = activeSceneIdRef.current;

      setAiGeneratingSceneIds((prev) => {
        const next = new Set(prev);
        if (targetSceneId) next.add(targetSceneId);
        return next;
      });
      setAiEditError(null);
      setAiEditedImageUrl(null);

      try {
        const blob = await captureBlob();
        if (!blob) {
          setAiEditError("Could not capture scene image.");
          setAiGeneratingSceneIds((prev) => {
            const next = new Set(prev);
            if (targetSceneId) next.delete(targetSceneId);
            return next;
          });
          return;
        }

        const file = new File([blob], "scene.png", { type: "image/png" });
        const imageUrl = await fal.storage.upload(file);

        const result = await fal.subscribe("fal-ai/nano-banana-pro/edit", {
          input: {
            prompt: prompt.trim(),
            image_urls: [imageUrl],
            output_format: "png" as const,
            resolution: "4K" as const,
          },
          logs: false,
        });

        const images = (result.data as { images?: { url: string }[] })?.images;
        if (images && images.length > 0) {
          const url = images[0].url;
          if (targetSceneId) onRenderReady(targetSceneId, url);
          if (targetSceneId === activeSceneIdRef.current) {
            setAiEditedImageUrl(url);
            onShowOverlay(url);
          }
        } else {
          setAiEditError("No image returned from the model.");
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Unknown error occurred.";
        setAiEditError(msg);
      } finally {
        setAiGeneratingSceneIds((prev) => {
          const next = new Set(prev);
          if (targetSceneId) next.delete(targetSceneId);
          return next;
        });
      }
    },
    [activeSceneIdRef, captureBlob, onRenderReady, onShowOverlay],
  );

  return {
    aiEditPrompt,
    setAiEditPrompt,
    aiEditedImageUrl,
    setAiEditedImageUrl,
    aiGeneratingSceneIds,
    aiEditError,
    setAiEditError,
    aiEditPanelOpen,
    setAiEditPanelOpen,
    generateAiEdit,
  };
}
