import type { EditorPhase } from "@/types";

type Props = {
  editorPhase: EditorPhase;
};

export function UploadStep({ editorPhase }: Props) {
  return (
    <>
      {/* Gizmo hint — shown while actively placing the model */}
      {editorPhase === "placing_building" && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-10 pointer-events-none">
          <div
            className="rounded-[3px] px-4 py-2 text-[12px] font-semibold text-[#e0e0e0]"
            style={{
              background: "rgba(45,45,45,0.92)",
              border: "1px solid #4a4a4a",
            }}
          >
            Drag to move · corners scale · red handle rotates
          </div>
        </div>
      )}
    </>
  );
}
