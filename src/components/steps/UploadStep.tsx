import { Badge } from "@/components/ui/badge";
import type { EditorPhase } from "@/types";

type Props = {
  editorPhase: EditorPhase;
};

export function UploadStep({ editorPhase }: Props) {
  return (
    <>
      {/* Gizmo hint — shown while actively placing the model */}
      {editorPhase === "placing_building" && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 pointer-events-none sm:bottom-5">
          <Badge variant="outline" className="bg-background/90 px-4 py-2 text-xs shadow-lg backdrop-blur-md">
            Drag to move · corners scale · red handle rotates
          </Badge>
        </div>
      )}
    </>
  );
}
