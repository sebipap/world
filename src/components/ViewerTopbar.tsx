import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  IconAperture,
  IconChevronDown,
  IconCubePlus,
  IconDeviceFloppy,
  IconDownload,
  IconDrone,
  IconFilePlus,
  IconFolderOpen,
  IconHandGrab,
  IconLoader2,
  IconPhoto,
  IconRotate360,
  IconSettings,
  IconWorld,
  IconWorldOff,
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
  worldGeometryLoaded: boolean;
  worldGeometryVisible: boolean;
  objectsPanelOpen: boolean;
  renderPanelOpen: boolean;
  onPlaceSelect: (lat: number, lng: number, address: string) => void;
  onPlaceSubmit: (place: ResolvedPlace) => void;
  onToggleObjectsPanel: () => void;
  onOpenSettings: () => void;
  onToggleRenderPanel: () => void;
  onToggleLocationPicker: () => void;
  onToggleWorldGeometry: () => void;
  onDownloadCurrentView: () => void;
  onSaveProject: () => void;
  onLoadProject: () => void;
  onNewProject: () => void;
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
  worldGeometryLoaded,
  worldGeometryVisible,
  objectsPanelOpen,
  renderPanelOpen,
  onPlaceSelect,
  onPlaceSubmit,
  onToggleObjectsPanel,
  onOpenSettings,
  onToggleRenderPanel,
  onToggleLocationPicker,
  onToggleWorldGeometry,
  onDownloadCurrentView,
  onSaveProject,
  onLoadProject,
  onNewProject,
  downloadInProgress,
  saveProjectInProgress,
  loadProjectInProgress,
  downloadTitle,
  onActivateOrbit,
  onActivateHand,
  onActivateFly,
}: ViewerTopbarProps) {
  const [projectMenuOpen, setProjectMenuOpen] = useState(false);
  const projectMenuRef = useRef<HTMLDivElement | null>(null);
  const controlsDisabled = wizardStep === "location";
  const projectActionsDisabled = saveProjectInProgress || loadProjectInProgress;
  const activeItem =
    !worldGeometryLoaded && locationPickerOpen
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

  useEffect(() => {
    if (!projectMenuOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (!projectMenuRef.current?.contains(event.target as Node)) {
        setProjectMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setProjectMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [projectMenuOpen]);

  const closeProjectMenu = () => {
    setProjectMenuOpen(false);
  };

  const runProjectAction = (action: () => void) => {
    closeProjectMenu();
    action();
  };

  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-30">
      <div className="pointer-events-auto w-full border-b border-border/70 bg-background/95 backdrop-blur-md">
        <div className="flex w-full flex-wrap items-center gap-0.5 px-1 py-0">
          <div
            ref={projectMenuRef}
            className="relative flex items-center gap-0.5 border-r border-border pr-1.5"
          >
            <Button
              type="button"
              title="Project menu"
              aria-label="Project menu"
              aria-haspopup="menu"
              aria-expanded={projectMenuOpen}
              onClick={() => setProjectMenuOpen((current) => !current)}
              size="icon"
              variant="ghost"
              className={cn(
                "relative h-9 w-12 rounded-none border-x-0 border-t-0 border-b-2 border-b-transparent bg-transparent p-0 text-foreground shadow-none hover:bg-accent/60 focus-visible:z-10 flex gap-1",
                projectMenuOpen &&
                  "border-b-primary text-primary hover:bg-accent/60",
              )}
            >
              <img
                src="/logo.png"
                alt=""
                className="h-5 w-5 object-contain rounded-[4px] invert border-1 border-gray-300"
                aria-hidden="true"
              />
              <IconChevronDown className="size-3.5" stroke={1.5} />
            </Button>

            {projectMenuOpen ? (
              <div
                role="menu"
                aria-label="Project menu"
                className="absolute left-0 top-[calc(100%+8px)] z-20 min-w-44 border border-border bg-background/95 p-1 shadow-lg backdrop-blur-md"
              >
                <button
                  type="button"
                  role="menuitem"
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-foreground transition-colors hover:bg-accent/60"
                  disabled={projectActionsDisabled}
                  onClick={() => runProjectAction(onNewProject)}
                >
                  <IconFilePlus className="size-4" stroke={1.5} />
                  <span>New project</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-foreground transition-colors hover:bg-accent/60"
                  disabled={projectActionsDisabled}
                  onClick={() => runProjectAction(onSaveProject)}
                >
                  {saveProjectInProgress ? (
                    <IconLoader2 className="size-4 animate-spin" stroke={1.7} />
                  ) : (
                    <IconDeviceFloppy className="size-4" stroke={1.5} />
                  )}
                  <span>Save project</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-foreground transition-colors hover:bg-accent/60"
                  disabled={projectActionsDisabled}
                  onClick={() => runProjectAction(onLoadProject)}
                >
                  {loadProjectInProgress ? (
                    <IconLoader2 className="size-4 animate-spin" stroke={1.7} />
                  ) : (
                    <IconFolderOpen className="size-4" stroke={1.5} />
                  )}
                  <span>Open project</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-foreground transition-colors hover:bg-accent/60"
                  onClick={() => runProjectAction(onOpenSettings)}
                >
                  <IconSettings className="size-4" stroke={1.5} />
                  <span>Settings</span>
                </button>
              </div>
            ) : null}
          </div>

          <div className="relative">
            <TopbarButton
              label={
                worldGeometryLoaded
                  ? worldGeometryVisible
                    ? "Hide world geometry"
                    : "Show world geometry"
                  : "Toggle location search"
              }
              title={
                worldGeometryLoaded
                  ? worldGeometryVisible
                    ? "Hide world geometry"
                    : "Show world geometry"
                  : "Location search"
              }
              active={
                worldGeometryLoaded
                  ? worldGeometryVisible
                  : activeItem === "location"
              }
              tooltipPosition="start"
              onClick={
                worldGeometryLoaded
                  ? onToggleWorldGeometry
                  : onToggleLocationPicker
              }
            >
              {worldGeometryLoaded && worldGeometryVisible ? (
                <IconWorldOff className="size-5" stroke={1.4} />
              ) : (
                <IconWorld className="size-5" stroke={1.4} />
              )}
            </TopbarButton>

            {!worldGeometryLoaded && locationPickerOpen ? (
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
