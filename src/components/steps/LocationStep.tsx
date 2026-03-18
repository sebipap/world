import type { TerrainLoadPhase } from "@/types";
import { Refresh } from "@solar-icons/react";

type Props = {
  terrainLoadPhase: TerrainLoadPhase;
  engineReady: boolean;
  locationSelected: boolean;
  onSetupTerrain: () => void;
};

export function LocationStep({
  terrainLoadPhase,
  engineReady,
  locationSelected,
  onSetupTerrain,
}: Props) {
  const isLoading = terrainLoadPhase === "loading";

  return (
    <>
      {/* Initial engine loading overlay */}
      {!engineReady && (
        <div
          className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-4"
          style={{ background: "#1a1a1a" }}
        >
          <Refresh
            className="h-8 w-8 animate-spin"
            style={{ color: "#d97a2a" }}
          />
        </div>
      )}

      {/* Terrain loading overlay */}
      {isLoading && (
        <div
          className="z-[60] absolute inset-0 flex flex-col items-center justify-center gap-4"
          style={{
            background: "rgba(26,26,26,0.88)",
            backdropFilter: "blur(6px)",
          }}
        >
          <Refresh
            className="h-10 w-10 animate-spin"
            style={{ color: "#d97a2a" }}
          />
        </div>
      )}
    </>
  );
}
