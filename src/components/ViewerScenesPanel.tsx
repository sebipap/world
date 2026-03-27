import { useEffect, useState } from "react";
import {
  IconBox,
  IconChevronLeft,
  IconEye,
  IconLoader2,
  IconX,
} from "@tabler/icons-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { SavedScene } from "@/types";

type ViewerScenesPanelProps = {
  savedScenes: SavedScene[];
  activeSceneId: string | null;
  aiGeneratingSceneIds: Set<string>;
  onSaveScene: () => void;
  onRestoreScene: (scene: SavedScene) => void;
  onDeleteScene: (id: string) => void;
};

const VIEWPORT_HEIGHT_LIMIT = 0.8;
const PANEL_PADDING = 8;
const PANEL_GAP = 8;
const THUMBNAIL_HEIGHT = 104;
const MORE_BUTTON_HEIGHT = 32;

function SceneThumbnailButton({
  scene,
  isActive,
  isGenerating,
  onRestoreScene,
  onDeleteScene,
}: {
  scene: SavedScene;
  isActive: boolean;
  isGenerating: boolean;
  onRestoreScene: (scene: SavedScene) => void;
  onDeleteScene: (id: string) => void;
}) {
  const scenePreviewImageUrl = scene.renderImageUrl ?? scene.thumbnailImageUrl;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onRestoreScene(scene)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onRestoreScene(scene);
        }
      }}
      className={cn(
        "group relative flex h-[104px] w-32 cursor-pointer flex-col overflow-hidden rounded-none border bg-card text-left shadow-sm transition hover:border-primary/40 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-ring/20",
        isActive
          ? "border-primary/40 ring-2 ring-primary/10"
          : "border-border/80",
      )}
    >
      <Button
        type="button"
        title="Delete scene"
        onClick={(event) => {
          event.stopPropagation();
          onDeleteScene(scene.id);
        }}
        variant="ghost"
        size="icon-xs"
        className="absolute right-1 top-1 z-10 h-5 w-5 p-0 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100"
      >
        <IconX className="h-3.5 w-3.5" />
      </Button>

      <div className="relative h-full w-full overflow-hidden bg-muted">
        {scenePreviewImageUrl ? (
          <img
            src={scenePreviewImageUrl}
            alt={`${scene.name} preview`}
            className={cn(
              "h-full w-full object-cover transition-opacity",
              isGenerating ? "opacity-45" : "",
            )}
            draggable={false}
          />
        ) : (
          <div
            className={cn(
              "flex h-full w-full items-center justify-center text-muted-foreground transition-opacity",
              isGenerating ? "opacity-45" : "",
            )}
          >
            {scene.isOrtho ? (
              <IconBox className="h-9 w-9 opacity-80" stroke={1.75} />
            ) : (
              <IconEye className="h-9 w-9 opacity-80" stroke={1.75} />
            )}
          </div>
        )}

        {isGenerating ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-background/35 text-foreground">
            <IconLoader2 className="h-5 w-5 animate-spin" stroke={1.9} />
            <span className="text-[11px] font-medium uppercase tracking-[0.16em]">
              Rendering
            </span>
          </div>
        ) : null}

      </div>
    </div>
  );
}

export function ViewerScenesPanel({
  savedScenes,
  activeSceneId,
  aiGeneratingSceneIds,
  onSaveScene,
  onRestoreScene,
  onDeleteScene,
}: ViewerScenesPanelProps) {
  const [viewportHeight, setViewportHeight] = useState(() =>
    typeof window === "undefined" ? 900 : window.innerHeight,
  );
  const [showOverflowScenes, setShowOverflowScenes] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") {
      return undefined;
    }

    const updateViewportHeight = () => {
      setViewportHeight(window.innerHeight);
    };

    updateViewportHeight();
    window.addEventListener("resize", updateViewportHeight);

    return () => window.removeEventListener("resize", updateViewportHeight);
  }, []);

  const maxPanelHeight = viewportHeight * VIEWPORT_HEIGHT_LIMIT;
  const fullPanelHeight =
    PANEL_PADDING * 2 +
    savedScenes.length * THUMBNAIL_HEIGHT +
    THUMBNAIL_HEIGHT +
    savedScenes.length * PANEL_GAP;

  const hasOverflowScenes = fullPanelHeight > maxPanelHeight;
  const maxVisibleScenes = hasOverflowScenes
    ? Math.max(
        1,
        Math.floor(
          (maxPanelHeight -
            PANEL_PADDING * 2 -
            THUMBNAIL_HEIGHT -
            MORE_BUTTON_HEIGHT -
            PANEL_GAP) /
            (THUMBNAIL_HEIGHT + PANEL_GAP),
        ),
      )
    : savedScenes.length;

  let visibleScenes = savedScenes;
  let overflowScenes: SavedScene[] = [];

  if (hasOverflowScenes) {
    const activeSceneIndex = activeSceneId
      ? savedScenes.findIndex((scene) => scene.id === activeSceneId)
      : -1;

    if (activeSceneIndex >= maxVisibleScenes) {
      visibleScenes = [
        ...savedScenes.slice(0, Math.max(maxVisibleScenes - 1, 0)),
        savedScenes[activeSceneIndex],
      ];
      const visibleSceneIds = new Set(visibleScenes.map((scene) => scene.id));
      overflowScenes = savedScenes.filter(
        (scene) => !visibleSceneIds.has(scene.id),
      );
    } else {
      visibleScenes = savedScenes.slice(0, maxVisibleScenes);
      overflowScenes = savedScenes.slice(maxVisibleScenes);
    }
  }

  useEffect(() => {
    if (!hasOverflowScenes) {
      setShowOverflowScenes(false);
    }
  }, [hasOverflowScenes]);

  if (savedScenes.length === 0) {
    return (
      <div className="pointer-events-none absolute right-0 top-1/2 z-20 -translate-y-1/2">
        <Card className="pointer-events-auto flex max-h-[80vh] flex-col gap-2 bg-background/88 p-2 shadow-xl backdrop-blur-md">
          <Button
            type="button"
            onClick={onSaveScene}
            variant="outline"
            className="h-[104px] w-32 flex-col rounded-none border-dashed"
          >
            <span className="text-2xl leading-none text-primary">+</span>
            Save scene
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="pointer-events-none absolute right-0 top-1/2 z-20 -translate-y-1/2">
      <div className="pointer-events-auto relative">
        <Card className="flex max-h-[80vh] flex-col gap-2 overflow-visible bg-background/88 p-2 shadow-xl backdrop-blur-md">
          {visibleScenes.map((scene) => (
            <SceneThumbnailButton
              key={scene.id}
              scene={scene}
              isActive={activeSceneId === scene.id}
              isGenerating={aiGeneratingSceneIds.has(scene.id)}
              onRestoreScene={(selectedScene) => {
                setShowOverflowScenes(false);
                onRestoreScene(selectedScene);
              }}
              onDeleteScene={onDeleteScene}
            />
          ))}

          {overflowScenes.length > 0 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowOverflowScenes((value) => !value)}
              className="w-32 justify-between px-3"
            >
              <span>{showOverflowScenes ? "Hide extra" : "More scenes"}</span>
              <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                {overflowScenes.length}
                <IconChevronLeft
                  className={cn(
                    "h-3.5 w-3.5 transition-transform",
                    showOverflowScenes ? "rotate-180" : "",
                  )}
                />
              </span>
            </Button>
          ) : null}

          <Button
            type="button"
            onClick={onSaveScene}
            variant="outline"
            className="h-[104px] w-32 flex-col rounded-none border-dashed"
          >
            <span className="text-2xl leading-none text-primary">+</span>
            Save scene
          </Button>
        </Card>

        {showOverflowScenes && overflowScenes.length > 0 ? (
          <Card className="absolute right-full top-0 mr-2 flex max-h-[80vh] flex-col gap-2 overflow-y-auto bg-background/92 p-2 shadow-xl backdrop-blur-md">
            {overflowScenes.map((scene) => (
              <SceneThumbnailButton
                key={scene.id}
                scene={scene}
                isActive={activeSceneId === scene.id}
                isGenerating={aiGeneratingSceneIds.has(scene.id)}
                onRestoreScene={(selectedScene) => {
                  setShowOverflowScenes(false);
                  onRestoreScene(selectedScene);
                }}
                onDeleteScene={onDeleteScene}
              />
            ))}
          </Card>
        ) : null}
      </div>
    </div>
  );
}
