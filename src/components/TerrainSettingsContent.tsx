import { BlenderNumberInput } from "@/components/ui/BlenderNumberInput";
import type { TerrainTextureType } from "@/types";

interface TerrainSettingsContentProps {
  flattenTerrain: boolean;
  onToggleFlattenTerrain: () => void;
  terrainTextureType: TerrainTextureType;
  onTerrainTextureTypeChange: (value: TerrainTextureType) => void;
  terrainPlainColor: string;
  onTerrainPlainColorChange: (value: string) => void;
  terrainHeightOffset: number;
  onTerrainHeightOffsetChange: (value: number) => void;
}

export function TerrainSettingsContent({
  flattenTerrain,
  onToggleFlattenTerrain,
  terrainTextureType,
  onTerrainTextureTypeChange,
  terrainPlainColor,
  onTerrainPlainColorChange,
  terrainHeightOffset,
  onTerrainHeightOffsetChange,
}: TerrainSettingsContentProps) {
  return (
    <div className="flex flex-col gap-2">
      <label className="flex items-center justify-between gap-3 text-xs text-[#9a9a9a]">
        <span>Flatten terrain</span>
        <button
          type="button"
          role="switch"
          aria-checked={flattenTerrain}
          onClick={onToggleFlattenTerrain}
          className="relative h-5 w-9 rounded-full transition-colors shrink-0"
          style={{
            background: flattenTerrain ? "#d97a2a" : "#404040",
            border: "1px solid rgba(255,255,255,0.12)",
          }}
        >
          <span
            className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full transition-transform ${
              flattenTerrain ? "translate-x-4" : "translate-x-0"
            }`}
            style={{ background: "#ffffff" }}
          />
        </button>
      </label>

      {flattenTerrain && (
        <>
          <label className="flex items-center justify-between gap-3 text-xs text-[#9a9a9a]">
            <span>Surface</span>
            <select
              value={terrainTextureType}
              onChange={(event) =>
                onTerrainTextureTypeChange(
                  event.target.value as TerrainTextureType,
                )
              }
              className="rounded-[3px] px-2 py-1 text-xs text-[#e0e0e0] outline-none cursor-pointer"
              style={{
                background: "#404040",
                border: "1px solid #4a4a4a",
                boxShadow: "inset 0 1px 0 0 rgba(0,0,0,0.35)",
              }}
            >
              <option value="concrete">Concrete</option>
              <option value="grass">Grass</option>
              <option value="plain">Plain color</option>
            </select>
          </label>

          {terrainTextureType === "plain" && (
            <label className="flex items-center justify-between gap-3 text-xs text-[#9a9a9a]">
              <span>Color</span>
              <input
                type="color"
                value={terrainPlainColor}
                onChange={(event) =>
                  onTerrainPlainColorChange(event.target.value)
                }
                className="h-6 w-8 cursor-pointer rounded-[3px] p-0"
                style={{ border: "1px solid #4a4a4a", background: "transparent" }}
              />
            </label>
          )}

          <div className="flex flex-col gap-1 pt-1">
            <span className="text-xs text-[#9a9a9a]">Cut height</span>
            <BlenderNumberInput
              value={terrainHeightOffset}
              onChange={onTerrainHeightOffsetChange}
              min={-50}
              max={10}
              step={0.5}
              suffix="m"
              decimals={1}
              dragSpeed={0.3}
            />
          </div>
        </>
      )}
    </div>
  );
}
