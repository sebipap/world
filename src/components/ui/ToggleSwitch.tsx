type Props = {
  label: string;
  checked: boolean;
  onToggle: () => void;
};

export function ToggleSwitch({ label, checked, onToggle }: Props) {
  return (
    <label className="flex items-center justify-between gap-3 text-xs text-[#9a9a9a]">
      <span>{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={onToggle}
        className="relative h-5 w-9 rounded-full transition-colors shrink-0"
        style={{
          background: checked ? "#d97a2a" : "#404040",
          border: "1px solid rgba(255,255,255,0.12)",
        }}
      >
        <span
          className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full transition-transform ${checked ? "translate-x-4" : "translate-x-0"}`}
          style={{ background: "#ffffff" }}
        />
      </button>
    </label>
  );
}
