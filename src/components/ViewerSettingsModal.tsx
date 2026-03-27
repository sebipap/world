import { useEffect, type ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NumberField } from "@/components/ui/number-field";
import { Switch } from "@/components/ui/switch";
import type { WizardStep } from "@/types";

type ViewerSettingsModalProps = {
  open: boolean;
  wizardStep: WizardStep;
  fps: number;
  flyFov: number;
  hdriEnabled: boolean;
  hdriBackground: boolean;
  bloomIntensity: number;
  sunRotation: number;
  sceneBackgroundColor: string;
  fogEnabled: boolean;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  hdriIntensity: number;
  hdriBlur: number;
  hdriRotation: number;
  linkedRotation: number;
  toneMappingExposure: number;
  ambientOcclusionEnabled: boolean;
  bloomEnabled: boolean;
  toneMappingEnabled: boolean;
  antialiasEnabled: boolean;
  shadowsEnabled: boolean;
  autoShadowFramingEnabled: boolean;
  onClose: () => void;
  onFlyFovChange: (value: number) => void;
  onHdriEnabledToggle: () => void;
  onHdriBackgroundToggle: () => void;
  onBloomIntensityChange: (value: number) => void;
  onSunRotationChange: (value: number) => void;
  onSceneBackgroundColorChange: (value: string) => void;
  onFogEnabledToggle: () => void;
  onFogColorChange: (value: string) => void;
  onFogNearChange: (value: number) => void;
  onFogFarChange: (value: number) => void;
  onHdriIntensityChange: (value: number) => void;
  onHdriBlurChange: (value: number) => void;
  onHdriRotationChange: (value: number) => void;
  onLinkedRotationChange: (value: number) => void;
  onToneMappingExposureChange: (value: number) => void;
  onAmbientOcclusionToggle: () => void;
  onBloomEnabledToggle: () => void;
  onToneMappingEnabledToggle: () => void;
  onAntialiasToggle: () => void;
  onShadowsToggle: () => void;
  onAutoShadowFramingToggle: () => void;
};

type ModalSectionProps = {
  title: string;
  description: string;
  disabled?: boolean;
  children: ReactNode;
};

function ModalSection({
  title,
  description,
  disabled = false,
  children,
}: ModalSectionProps) {
  return (
    <Card className={disabled ? "opacity-60" : undefined}>
      <CardHeader className="pb-4">
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  );
}

function ToggleRow({
  label,
  checked,
  onToggle,
}: {
  label: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-none border border-border/70 bg-muted/30 px-4 py-3">
      <Label>{label}</Label>
      <Switch checked={checked} onCheckedChange={onToggle} />
    </div>
  );
}

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-none border border-border/70 bg-muted/30 px-4 py-3">
      <Label>{label}</Label>
      <Input
        type="color"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 w-14 cursor-pointer p-1"
      />
    </div>
  );
}

function MetricRow({
  label,
  value,
}: {
  label: string;
  value: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-none border border-border/70 bg-muted/30 px-4 py-3">
      <Label>{label}</Label>
      <Badge variant="outline" className="font-semibold tabular-nums">
        {value}
      </Badge>
    </div>
  );
}

export function ViewerSettingsModal({
  open,
  wizardStep,
  fps,
  flyFov,
  hdriEnabled,
  hdriBackground,
  bloomIntensity,
  sunRotation,
  sceneBackgroundColor,
  fogEnabled,
  fogColor,
  fogNear,
  fogFar,
  hdriIntensity,
  hdriBlur,
  hdriRotation,
  linkedRotation,
  toneMappingExposure,
  ambientOcclusionEnabled,
  bloomEnabled,
  toneMappingEnabled,
  antialiasEnabled,
  shadowsEnabled,
  autoShadowFramingEnabled,
  onClose,
  onFlyFovChange,
  onHdriEnabledToggle,
  onHdriBackgroundToggle,
  onBloomIntensityChange,
  onSunRotationChange,
  onSceneBackgroundColorChange,
  onFogEnabledToggle,
  onFogColorChange,
  onFogNearChange,
  onFogFarChange,
  onHdriIntensityChange,
  onHdriBlurChange,
  onHdriRotationChange,
  onLinkedRotationChange,
  onToneMappingExposureChange,
  onAmbientOcclusionToggle,
  onBloomEnabledToggle,
  onToneMappingEnabledToggle,
  onAntialiasToggle,
  onShadowsToggle,
  onAutoShadowFramingToggle,
}: ViewerSettingsModalProps) {
  useEffect(() => {
    if (!open) return undefined;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const sectionsDisabled = wizardStep === "location";

  return (
    <div className="absolute inset-0 z-40">
      <button
        type="button"
        aria-label="Close settings"
        onClick={onClose}
        className="absolute inset-0 bg-background/70 backdrop-blur-sm"
      />

      <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
        <Card
          role="dialog"
          aria-modal="true"
          aria-label="Settings"
          className="pointer-events-auto flex w-full max-w-6xl max-h-[88vh] flex-col overflow-hidden bg-background/96 shadow-2xl"
        >
          <div className="flex items-start justify-between gap-4 border-b border-border/70 p-6">
            <div className="space-y-1">
              <CardTitle className="text-2xl">Viewer controls</CardTitle>
              <CardDescription>
                Adjust lighting, performance, and camera settings for the current view.
              </CardDescription>
            </div>
            <Button type="button" variant="outline" onClick={onClose}>
              Close
            </Button>
          </div>

          <div className="grid gap-4 overflow-y-auto p-6 lg:grid-cols-[1.1fr_0.9fr]">
            <ModalSection
              title="Environment"
              description="Lighting, sky, fog, and exposure settings for the active scene."
              disabled={sectionsDisabled}
            >
              <ToggleRow
                label="HDRI lighting"
                checked={hdriEnabled}
                onToggle={onHdriEnabledToggle}
              />
              {!hdriEnabled || !hdriBackground ? (
                <ColorField
                  label="Background color"
                  value={sceneBackgroundColor}
                  onChange={onSceneBackgroundColorChange}
                />
              ) : null}
              {hdriEnabled ? (
                <>
                  <ToggleRow
                    label="Show HDRI as background"
                    checked={hdriBackground}
                    onToggle={onHdriBackgroundToggle}
                  />
                  <NumberField
                    label="Bloom"
                    value={bloomIntensity}
                    onChange={onBloomIntensityChange}
                    disabled={!bloomEnabled}
                    min={0}
                    max={5}
                    step={0.02}
                    decimals={2}
                  />
                  <NumberField
                    label="Intensity"
                    value={hdriIntensity}
                    onChange={onHdriIntensityChange}
                    min={0}
                    max={3}
                    step={0.05}
                    decimals={2}
                  />
                  {hdriBackground ? (
                    <NumberField
                      label="Background blur"
                      value={hdriBlur}
                      onChange={onHdriBlurChange}
                      min={0}
                      max={1}
                      step={0.02}
                      decimals={2}
                    />
                  ) : null}
                  <NumberField
                    label="HDRI rotation"
                    value={hdriRotation}
                    onChange={onHdriRotationChange}
                    min={0}
                    max={360}
                    step={1}
                    suffix="degrees"
                    decimals={0}
                  />
                </>
              ) : null}
              <NumberField
                label="Linked rotation"
                value={linkedRotation}
                onChange={onLinkedRotationChange}
                min={0}
                max={360}
                step={1}
                suffix="degrees"
                decimals={0}
              />
              <NumberField
                label="Sun rotation"
                value={sunRotation}
                onChange={onSunRotationChange}
                min={0}
                max={360}
                step={1}
                suffix="degrees"
                decimals={0}
              />
              <ToggleRow
                label="Fog"
                checked={fogEnabled}
                onToggle={onFogEnabledToggle}
              />
              {fogEnabled ? (
                <>
                  <ColorField
                    label="Fog color"
                    value={fogColor}
                    onChange={onFogColorChange}
                  />
                  <NumberField
                    label="Fog near"
                    value={fogNear}
                    onChange={onFogNearChange}
                    min={0}
                    max={50000}
                    step={0.1}
                    decimals={2}
                  />
                  <NumberField
                    label="Fog far"
                    value={fogFar}
                    onChange={onFogFarChange}
                    min={0}
                    max={100000}
                    step={10}
                    decimals={2}
                  />
                </>
              ) : null}
              <NumberField
                label="Exposure"
                value={toneMappingExposure}
                onChange={onToneMappingExposureChange}
                disabled={!toneMappingEnabled}
                min={0.5}
                max={1.5}
                step={0.02}
                decimals={2}
              />
            </ModalSection>

            <div className="flex flex-col gap-4">
              <ModalSection
                title="Performance"
                description="Toggle viewport effects when you need a lighter scene."
                disabled={sectionsDisabled}
              >
                <MetricRow label="FPS" value={fps} />
                <ToggleRow
                  label="Ambient occlusion"
                  checked={ambientOcclusionEnabled}
                  onToggle={onAmbientOcclusionToggle}
                />
                <ToggleRow
                  label="Bloom"
                  checked={bloomEnabled}
                  onToggle={onBloomEnabledToggle}
                />
                <ToggleRow
                  label="Filmic tone mapping"
                  checked={toneMappingEnabled}
                  onToggle={onToneMappingEnabledToggle}
                />
                <ToggleRow
                  label="FXAA antialiasing"
                  checked={antialiasEnabled}
                  onToggle={onAntialiasToggle}
                />
                <ToggleRow
                  label="Shadows"
                  checked={shadowsEnabled}
                  onToggle={onShadowsToggle}
                />
                <ToggleRow
                  label="Auto-fit shadow bounds"
                  checked={autoShadowFramingEnabled}
                  onToggle={onAutoShadowFramingToggle}
                />
                <p className="rounded-none border border-border/70 bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
                  Auto-fit keeps the sun shadow camera tracking the model every frame.
                </p>
              </ModalSection>

              <ModalSection
                title="Camera"
                description="Field of view for fly mode shots."
                disabled={sectionsDisabled}
              >
                <NumberField
                  label="Fly FOV"
                  value={flyFov}
                  onChange={onFlyFovChange}
                  min={20}
                  max={120}
                  step={1}
                  suffix="degrees"
                  decimals={0}
                />
              </ModalSection>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
