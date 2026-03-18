import { MODEL_Z_NUDGE_FINE, MODEL_Z_NUDGE_STEP } from "@/constants";

type Props = {
  onNudge: (delta: number) => void;
};

export function ModelNudgeControls({ onNudge }: Props) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-1.5">
        <span className="text-[10px] w-10 shrink-0" style={{ color: "#9a9a9a" }}>Coarse</span>
        <button
          type="button"
          className="flex-1 text-center text-[11px] rounded-[3px] px-2 py-1 transition"
          style={{ border: "1px solid #4a4a4a", color: "#9a9a9a", background: "transparent" }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.borderColor = "#606060";
            (e.currentTarget as HTMLElement).style.color = "#e0e0e0";
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.borderColor = "#4a4a4a";
            (e.currentTarget as HTMLElement).style.color = "#9a9a9a";
          }}
          onClick={() => onNudge(MODEL_Z_NUDGE_STEP)}
        >
          ▲ +5m
        </button>
        <button
          type="button"
          className="flex-1 text-center text-[11px] rounded-[3px] px-2 py-1 transition"
          style={{ border: "1px solid #4a4a4a", color: "#9a9a9a", background: "transparent" }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.borderColor = "#606060";
            (e.currentTarget as HTMLElement).style.color = "#e0e0e0";
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.borderColor = "#4a4a4a";
            (e.currentTarget as HTMLElement).style.color = "#9a9a9a";
          }}
          onClick={() => onNudge(-MODEL_Z_NUDGE_STEP)}
        >
          ▼ −5m
        </button>
      </div>
      <div className="flex items-center gap-1.5">
        <span className="text-[10px] w-10 shrink-0" style={{ color: "#9a9a9a" }}>Fine</span>
        <button
          type="button"
          className="flex-1 text-center text-[11px] rounded-[3px] px-2 py-1 transition"
          style={{ border: "1px solid #4a4a4a", color: "#9a9a9a", background: "transparent" }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.borderColor = "#606060";
            (e.currentTarget as HTMLElement).style.color = "#e0e0e0";
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.borderColor = "#4a4a4a";
            (e.currentTarget as HTMLElement).style.color = "#9a9a9a";
          }}
          onClick={() => onNudge(MODEL_Z_NUDGE_FINE)}
        >
          ▲ +0.5m
        </button>
        <button
          type="button"
          className="flex-1 text-center text-[11px] rounded-[3px] px-2 py-1 transition"
          style={{ border: "1px solid #4a4a4a", color: "#9a9a9a", background: "transparent" }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.borderColor = "#606060";
            (e.currentTarget as HTMLElement).style.color = "#e0e0e0";
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.borderColor = "#4a4a4a";
            (e.currentTarget as HTMLElement).style.color = "#9a9a9a";
          }}
          onClick={() => onNudge(-MODEL_Z_NUDGE_FINE)}
        >
          ▼ −0.5m
        </button>
      </div>
    </div>
  );
}
