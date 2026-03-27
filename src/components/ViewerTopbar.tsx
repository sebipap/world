import type { ReactNode } from "react";
import {
  IconAperture,
  IconCubePlus,
  IconDeviceFloppy,
  IconDownload,
  IconDrone,
  IconFolderOpen,
  IconHandGrab,
  IconLoader2,
  IconPhoto,
  IconRotate360,
  IconSettings,
  IconWorld,
} from "@tabler/icons-react";

import {
  PlacesAutocomplete,
  type ResolvedPlace,
} from "@/components/PlacesAutocomplete";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { WizardStep } from "@/types";

type ViewerTopbarProps = {
  googleApiKey: string;
  wizardStep: WizardStep;
  flyActive: boolean;
  handToolActive: boolean;
  locationPickerOpen: boolean;
  objectsPanelOpen: boolean;
  renderPanelOpen: boolean;
  onPlaceSelect: (lat: number, lng: number, address: string) => void;
  onPlaceSubmit: (place: ResolvedPlace) => void;
  onToggleObjectsPanel: () => void;
  onOpenSettings: () => void;
  onToggleRenderPanel: () => void;
  onToggleLocationPicker: () => void;
  onDownloadCurrentView: () => void;
  onSaveProject: () => void;
  onLoadProject: () => void;
  downloadInProgress: boolean;
  saveProjectInProgress: boolean;
  loadProjectInProgress: boolean;
  downloadTitle: string;
  onActivateOrbit: () => void;
  onActivateHand: () => void;
  onActivateFly: () => void;
};

type TopbarButtonProps = {
  label: string;
  title: string;
  active?: boolean;
  disabled?: boolean;
  badge?: boolean;
  tooltipPosition?: "center" | "start" | "end";
  onClick: () => void;
  children: ReactNode;
};

function TopbarButton({
  label,
  title,
  active = false,
  disabled = false,
  badge = false,
  tooltipPosition = "center",
  onClick,
  children,
}: TopbarButtonProps) {
  return (
    <Button
      type="button"
      title={title}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      size="icon"
      variant="ghost"
      className={cn(
        "group relative h-9 w-10 rounded-none border-x-0 border-t-0 border-b-2 border-b-transparent bg-transparent p-0 text-foreground shadow-none hover:bg-accent/60 focus-visible:z-10",
        active && "border-b-primary text-primary hover:bg-accent/60",
      )}
    >
      <span className="relative flex items-center justify-center">
        {children}
        {badge ? (
          <span className="absolute -right-1 -top-1 h-2.5 w-2.5 bg-primary" />
        ) : null}
      </span>
      <span
        className={cn(
          "pointer-events-none absolute top-[calc(100%+8px)] z-20 whitespace-nowrap border border-border bg-background px-2 py-1 text-[11px] text-foreground opacity-0 shadow-md transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100",
          tooltipPosition === "center" && "left-1/2 -translate-x-1/2",
          tooltipPosition === "start" && "left-0",
          tooltipPosition === "end" && "right-0",
        )}
      >
        {title}
      </span>
    </Button>
  );
}

export function ViewerTopbar({
  googleApiKey,
  wizardStep,
  flyActive,
  handToolActive,
  locationPickerOpen,
  objectsPanelOpen,
  renderPanelOpen,
  onPlaceSelect,
  onPlaceSubmit,
  onToggleObjectsPanel,
  onOpenSettings,
  onToggleRenderPanel,
  onToggleLocationPicker,
  onDownloadCurrentView,
  onSaveProject,
  onLoadProject,
  downloadInProgress,
  saveProjectInProgress,
  loadProjectInProgress,
  downloadTitle,
  onActivateOrbit,
  onActivateHand,
  onActivateFly,
}: ViewerTopbarProps) {
  const controlsDisabled = wizardStep === "location";
  const activeItem = locationPickerOpen
    ? "location"
    : objectsPanelOpen
      ? "objects"
      : renderPanelOpen
        ? "render"
        : controlsDisabled
          ? null
          : flyActive
            ? "fly"
            : handToolActive
              ? "hand"
            : "orbit";

  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-30">
      <div className="pointer-events-auto w-full border-b border-border/70 bg-background/95 backdrop-blur-md">
        <div className="flex w-full flex-wrap items-center gap-0.5 px-1 py-0">
          <div className="relative">
            <TopbarButton
              label="Toggle location search"
              title="Location search"
              active={activeItem === "location"}
              tooltipPosition="start"
              onClick={onToggleLocationPicker}
            >
              <IconWorld className="size-5" stroke={1.4} />
            </TopbarButton>

            {locationPickerOpen ? (
              <div className="pointer-events-auto absolute left-0 top-[calc(100%+8px)] z-20 w-[min(360px,calc(100vw-32px))]">
                <PlacesAutocomplete
                  apiKey={googleApiKey}
                  onPlaceSelect={onPlaceSelect}
                  onSubmit={onPlaceSubmit}
                  variant="topbar"
                  placeholder="Search location"
                />
              </div>
            ) : null}
          </div>

          <TopbarButton
            label="Open objects panel"
            title="Objects"
            active={activeItem === "objects"}
            onClick={onToggleObjectsPanel}
          >
            <IconCubePlus className="size-5" stroke={1.4} />
          </TopbarButton>

          <TopbarButton
            label="Open render panel"
            title="Render"
            active={activeItem === "render"}
            disabled={controlsDisabled}
            onClick={onToggleRenderPanel}
          >
            <IconAperture className="size-5" stroke={1.4} />
          </TopbarButton>

          <div className="ml-0.5 flex items-center gap-0.5 border-l border-border pl-1.5">
            <TopbarButton
              label="Orbit mode"
              title={
                controlsDisabled
                  ? "Complete the start choice first"
                  : "Orbit mode"
              }
              active={activeItem === "orbit"}
              disabled={controlsDisabled}
              onClick={onActivateOrbit}
            >
              <IconRotate360 className="size-5" stroke={1.4} />
            </TopbarButton>
            <TopbarButton
              label="Hand tool"
              title={
                controlsDisabled
                  ? "Complete the start choice first"
                  : "Hand tool"
              }
              active={activeItem === "hand"}
              disabled={controlsDisabled}
              onClick={onActivateHand}
            >
              <IconHandGrab className="size-5" stroke={1.4} />
            </TopbarButton>
            <TopbarButton
              label="Fly mode"
              title={
                controlsDisabled
                  ? "Complete the start choice first"
                  : "Fly mode"
              }
              active={activeItem === "fly"}
              disabled={controlsDisabled}
              onClick={onActivateFly}
            >
              <IconDrone className="size-5" stroke={1.4} />
            </TopbarButton>
          </div>

          <div className="ml-0.5 flex items-center gap-0.5 border-l border-border pl-1.5">
            <TopbarButton
              label={saveProjectInProgress ? "Saving project" : "Save project"}
              title={saveProjectInProgress ? "Saving project" : "Save project"}
              onClick={onSaveProject}
              disabled={saveProjectInProgress || loadProjectInProgress}
            >
              {saveProjectInProgress ? (
                <IconLoader2 className="size-5 animate-spin" stroke={1.7} />
              ) : (
                <IconDeviceFloppy className="size-5" stroke={1.4} />
              )}
            </TopbarButton>
            <TopbarButton
              label={loadProjectInProgress ? "Loading project" : "Load project"}
              title={loadProjectInProgress ? "Loading project" : "Load project"}
              onClick={onLoadProject}
              disabled={saveProjectInProgress || loadProjectInProgress}
            >
              {loadProjectInProgress ? (
                <IconLoader2 className="size-5 animate-spin" stroke={1.7} />
              ) : (
                <IconFolderOpen className="size-5" stroke={1.4} />
              )}
            </TopbarButton>
            <TopbarButton
              label="Open settings"
              title="Open settings"
              onClick={onOpenSettings}
            >
              <IconSettings className="size-5" stroke={1.4} />
            </TopbarButton>
          </div>

          <div className="ml-auto">
            <TopbarButton
              label={downloadInProgress ? "Downloading image" : downloadTitle}
              title={downloadInProgress ? "Downloading image" : downloadTitle}
              tooltipPosition="end"
              disabled={downloadInProgress}
              onClick={onDownloadCurrentView}
            >
              {downloadInProgress ? (
                <IconLoader2 className="size-5 animate-spin" stroke={1.7} />
              ) : (
                <div className="relative">
                  <IconPhoto className="size-5" stroke={1.4} />
                  <IconDownload
                    className="absolute -bottom-1 -right-1 h-3.5 w-3.5 bg-background p-0.5"
                    stroke={1.4}
                  />
                </div>
              )}
            </TopbarButton>
          </div>
        </div>
      </div>
    </div>
  );
}
