import { GalleryWide } from "@solar-icons/react";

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
          <button
            type="button"
            onClick={onShowRenderOverlay}
            className="flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold transition"
            style={{
              background: "rgba(45,45,45,0.92)",
              border: "1px solid #4a4a4a",
              color: "#e0e0e0",
              backdropFilter: "blur(8px)",
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.borderColor = "#d97a2a";
              (e.currentTarget as HTMLElement).style.color = "#d97a2a";
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.borderColor = "#4a4a4a";
              (e.currentTarget as HTMLElement).style.color = "#e0e0e0";
            }}
          >
            <GalleryWide className="h-3.5 w-3.5" />
            Show render
          </button>
        </div>
      )}
    </>
  );
}
