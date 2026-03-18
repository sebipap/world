import { AltArrowLeft } from "@solar-icons/react";

type Props = {
  isMac: boolean;
  polygonClosed: boolean;
  onBack: () => void;
};

export function TerrainStep({ isMac, polygonClosed, onBack }: Props) {
  return (
    <>
      {/* Instruction hint — top centre */}
      <div className="absolute top-4 left-1/2 -translate-x-1/2 z-10 pointer-events-none">
        <div
          className="rounded-[3px] px-4 py-2 text-[12px] font-semibold text-[#e0e0e0] leading-relaxed text-center"
          style={{
            background: "rgba(45,45,45,0.92)",
            border: "1px solid #4a4a4a",
            maxWidth: 380,
          }}
        >
          {polygonClosed
            ? "Drag vertices to adjust · right-click to delete · click edge to insert"
            : `Click terrain to add vertices · double-click or click first vertex to close · ${isMac ? "Cmd" : "Ctrl"}+Z to undo`}
        </div>
      </div>

      {/* Back button */}
      <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-10 pointer-events-auto">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1.5 text-[11px] transition rounded-[3px] px-3 py-1.5"
          style={{
            background: "rgba(45,45,45,0.92)",
            border: "1px solid #4a4a4a",
            color: "#9a9a9a",
          }}
          onMouseEnter={(e) =>
            ((e.currentTarget as HTMLElement).style.color = "#e0e0e0")
          }
          onMouseLeave={(e) =>
            ((e.currentTarget as HTMLElement).style.color = "#9a9a9a")
          }
        >
          <AltArrowLeft className="h-3 w-3" />
          Back to location
        </button>
      </div>
    </>
  );
}
