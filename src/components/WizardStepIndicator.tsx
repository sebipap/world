import type { WizardStep } from "@/types";
import { CheckCircle } from "@solar-icons/react";

const STEPS: Array<{ key: WizardStep; label: string }> = [
  { key: "location", label: "Location" },
  { key: "terrain", label: "Terrain" },
  { key: "upload", label: "Model" },
  { key: "scene", label: "Scene" },
];

interface WizardStepIndicatorProps {
  current: WizardStep;
}

export function WizardStepIndicator({
  current,
}: WizardStepIndicatorProps) {
  const currentIndex = STEPS.findIndex((step) => step.key === current);

  return (
    <div className="flex items-center gap-1.5">
      {STEPS.map((step, index) => {
        const done = index < currentIndex;
        const active = index === currentIndex;

        return (
          <div key={step.key} className="flex items-center gap-1.5">
            <div
              className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold transition ${
                active
                  ? "bg-mint-400 text-ink-900"
                  : done
                    ? "bg-[rgba(94,234,212,0.25)] text-mint-400"
                    : "bg-white/8 text-ink-200"
              }`}
            >
              {done ? (
                <CheckCircle className="h-2.5 w-2.5" />
              ) : (
                <span>{index + 1}</span>
              )}
            </div>
            <span
              className={`hidden text-[10px] font-semibold tracking-wide transition sm:block ${
                active
                  ? "text-mint-400"
                  : done
                    ? "text-mint-400/60"
                    : "text-ink-200"
              }`}
            >
              {step.label}
            </span>
            {index < STEPS.length - 1 && (
              <div
                className={`h-px w-4 transition ${
                  done ? "bg-mint-400/40" : "bg-white/10"
                }`}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
