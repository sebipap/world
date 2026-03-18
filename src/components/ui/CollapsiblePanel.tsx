import type { ReactNode } from "react";
import { AltArrowDown } from "@solar-icons/react";

type Props = {
  label: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
};

export function CollapsiblePanel({ label, open, onToggle, children }: Props) {
  return (
    <div className="rounded-[3px] overflow-hidden" style={{ border: "1px solid #4a4a4a", background: "#2d2d2d" }}>
      <button
        type="button"
        className="flex w-full items-center justify-between px-4 py-3 text-[11px] font-semibold tracking-[0.16em] uppercase transition"
        style={{ color: "#9a9a9a" }}
        onMouseEnter={(e) => (e.currentTarget.style.color = "#e0e0e0")}
        onMouseLeave={(e) => (e.currentTarget.style.color = "#9a9a9a")}
        onClick={onToggle}
      >
        <span>{label}</span>
        <AltArrowDown
          className={`h-3 w-3 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <div className="px-4 pb-3 flex flex-col gap-3 pt-3" style={{ borderTop: "1px solid #4a4a4a" }}>
          {children}
        </div>
      )}
    </div>
  );
}
