import { IconPhoto } from "@tabler/icons-react";

import { Button } from "@/components/ui/button";

type Props = {
  aiEditedImageUrl: string | null;
  onShowRenderOverlay: () => void;
  showRenderOverlay: boolean;
};

export function SceneStep({ aiEditedImageUrl, onShowRenderOverlay, showRenderOverlay }: Props) {
  return (
    <>
      {/* Show render button — bottom centre when AI render is ready */}
      {!showRenderOverlay && aiEditedImageUrl && (
        <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-10 pointer-events-auto">
          <Button
            type="button"
            onClick={onShowRenderOverlay}
            variant="outline"
            className="bg-background/90 shadow-lg backdrop-blur-md"
          >
            <IconPhoto className="h-3.5 w-3.5" stroke={1.9} />
            Show render
          </Button>
        </div>
      )}
    </>
  );
}
