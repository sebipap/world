import { IconLoader2, IconX } from "@tabler/icons-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";

type ViewerAiRenderPanelProps = {
  error: string | null;
  activeSceneId: string | null;
  aiEditPrompt: string;
  aiGeneratingSceneIds: Set<string>;
  onClose: () => void;
  onAiEditPromptChange: (value: string) => void;
  onGenerateAiEdit: (prompt: string) => void;
};

export function ViewerAiRenderPanel({
  error,
  activeSceneId,
  aiEditPrompt,
  aiGeneratingSceneIds,
  onClose,
  onAiEditPromptChange,
  onGenerateAiEdit,
}: ViewerAiRenderPanelProps) {
  const isGenerating = !!(activeSceneId && aiGeneratingSceneIds.has(activeSceneId));
  const canRender = !!activeSceneId && aiEditPrompt.trim().length > 0 && !isGenerating;

  return (
    <div className="pointer-events-none absolute left-4 top-20 z-20 w-[min(360px,calc(100vw-32px))]">
      <Card className="pointer-events-auto bg-background/88 shadow-xl backdrop-blur-md">
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <CardTitle>AI render</CardTitle>
              <CardDescription>
                Save a scene, then describe the lighting or atmosphere you want.
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onClose}
              aria-label="Close render panel"
            >
              <IconX className="h-4 w-4" stroke={1.9} />
            </Button>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <Textarea
            rows={4}
            value={aiEditPrompt}
            onChange={(event) => onAiEditPromptChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && canRender) {
                event.preventDefault();
                onGenerateAiEdit(aiEditPrompt);
              }
            }}
            placeholder={activeSceneId ? "e.g. golden hour, warmer shadows, stronger skyline glow" : "Save a scene first to enable rendering"}
            disabled={!activeSceneId}
          />

          {error ? (
            <div className="rounded-none border border-destructive/20 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </div>
          ) : null}

          <Button
            type="button"
            disabled={!canRender}
            onClick={() => onGenerateAiEdit(aiEditPrompt)}
            className="w-full"
          >
            {isGenerating ? (
              <>
                <IconLoader2 className="h-4 w-4 animate-spin" stroke={1.9} />
                Generating...
              </>
            ) : (
              "Render"
            )}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
