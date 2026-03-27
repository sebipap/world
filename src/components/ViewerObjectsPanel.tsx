import type { ComponentProps } from "react";
import {
  IconBox,
  IconCamera,
  IconCheck,
  IconCopy,
  IconPencil,
  IconUpload,
  IconX,
} from "@tabler/icons-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ObjectAsset, EditorPhase, PlacedObject } from "@/types";

type ViewerObjectsPanelProps = {
  open: boolean;
  editorPhase: EditorPhase;
  objectAssets: ObjectAsset[];
  placedObjects: PlacedObject[];
  activePlacedObjectId: string | null;
  error: string;
  onClose: () => void;
  onUpload: () => void;
  onPlaceObject: (assetId: string) => void;
  onEditPlacedObject: (instanceId: string) => void;
  onFocusPlacedObject: (instanceId: string) => void;
  onRemovePlacedObject: (instanceId: string, assetId: string) => void;
  onDonePlacing: () => void;
};

type IconActionButtonProps = ComponentProps<typeof Button> & {
  tooltip: string;
};

function IconActionButton({
  tooltip,
  className,
  children,
  ...props
}: IconActionButtonProps) {
  return (
    <div className="group relative">
      <Button className={className} {...props}>
        {children}
      </Button>
      <span className="pointer-events-none absolute bottom-[calc(100%+6px)] left-1/2 z-30 -translate-x-1/2 whitespace-nowrap border border-border bg-background px-2 py-1 text-[11px] text-foreground opacity-0 shadow-md transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
        {tooltip}
      </span>
    </div>
  );
}

export function ViewerObjectsPanel({
  open,
  editorPhase,
  objectAssets,
  placedObjects,
  activePlacedObjectId,
  error,
  onClose,
  onUpload,
  onPlaceObject,
  onEditPlacedObject,
  onFocusPlacedObject,
  onRemovePlacedObject,
  onDonePlacing,
}: ViewerObjectsPanelProps) {
  if (!open) return null;

  const isPlacing = editorPhase === "placing_building";

  return (
    <div className="pointer-events-none absolute left-0 top-[42px] z-20 w-[320px] max-w-[100vw]">
      <Card className="pointer-events-auto flex max-h-[80vh] w-full flex-col bg-background/88 shadow-xl backdrop-blur-md">
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between gap-3">
            <CardTitle>Objects</CardTitle>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onClose}
              aria-label="Close objects panel"
            >
              <IconX className="h-4 w-4" stroke={1.9} />
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-4 overflow-y-auto">
          <Button type="button" variant="outline" className="w-full" onClick={onUpload}>
            <IconUpload className="h-4 w-4" stroke={1.9} />
            Upload objects
          </Button>

          {error ? (
            <div className="rounded-none border border-destructive/20 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </div>
          ) : null}

          <div className="space-y-2">
            {objectAssets.length === 0 ? (
              <div className="rounded-none border border-dashed border-border px-4 py-6 text-sm text-muted-foreground">
                No objects yet. Upload a `.glb` or `.gltf` model to start building your library.
              </div>
            ) : (
              objectAssets.map((asset) => {
                const placedForAsset = placedObjects.filter(
                  (placedObject) => placedObject.assetId === asset.id,
                );

                if (placedForAsset.length === 0) {
                  return (
                    <div
                      key={asset.id}
                      className="flex h-24 items-stretch justify-between rounded-none border border-border/70 bg-card/80"
                    >
                      <div
                        className="flex h-full w-24 shrink-0 items-center justify-center overflow-hidden bg-muted"
                        title={asset.name}
                      >
                        {asset.thumbnailImageUrl ? (
                          <img
                            src={asset.thumbnailImageUrl}
                            alt=""
                            className="h-full w-full object-cover"
                            draggable={false}
                          />
                        ) : (
                          <IconBox className="h-9 w-9 text-muted-foreground" stroke={1.7} />
                        )}
                      </div>
                      <div className="flex items-center gap-2 px-3">
                        <IconActionButton
                          type="button"
                          variant="outline"
                          size="icon-sm"
                          tooltip="Place copy"
                          aria-label={`Place a copy of ${asset.name}`}
                          onClick={() => onPlaceObject(asset.id)}
                        >
                          <IconCopy className="h-4 w-4" stroke={1.9} />
                        </IconActionButton>
                      </div>
                    </div>
                  );
                }

                return placedForAsset.map((placedObject, index) => {
                  const isActiveInstance =
                    isPlacing && placedObject.id === activePlacedObjectId;

                  return (
                    <div
                      key={placedObject.id}
                      className="flex h-24 items-stretch justify-between rounded-none border border-border/70 bg-card/80"
                    >
                      <div
                        className="flex h-full w-24 shrink-0 items-center justify-center overflow-hidden bg-muted"
                        title={asset.name}
                      >
                            {asset.thumbnailImageUrl ? (
                              <img
                                src={asset.thumbnailImageUrl}
                                alt=""
                                className="h-full w-full object-cover"
                                draggable={false}
                              />
                            ) : (
                              <IconBox className="h-9 w-9 text-muted-foreground" stroke={1.7} />
                            )}
                      </div>
                      <div className="flex items-center gap-2 px-3">
                        {isActiveInstance ? (
                          <IconActionButton
                            type="button"
                            size="icon-sm"
                            variant="outline"
                            tooltip="Done positioning"
                            aria-label={`Done positioning ${asset.name} ${index + 1}`}
                            onClick={onDonePlacing}
                          >
                            <IconCheck className="h-4 w-4" stroke={1.9} />
                          </IconActionButton>
                        ) : (
                          <>
                            <IconActionButton
                              type="button"
                              size="icon-sm"
                              variant="outline"
                              tooltip="Place copy"
                              aria-label={`Place a copy of ${asset.name}`}
                              onClick={() => onPlaceObject(asset.id)}
                            >
                              <IconCopy className="h-4 w-4" stroke={1.9} />
                            </IconActionButton>
                            <IconActionButton
                              type="button"
                              size="icon-sm"
                              variant="outline"
                              tooltip="Edit position"
                              aria-label={`Edit ${asset.name} ${index + 1}`}
                              onClick={() => onEditPlacedObject(placedObject.id)}
                            >
                              <IconPencil className="h-4 w-4" stroke={1.9} />
                            </IconActionButton>
                          </>
                        )}
                        <IconActionButton
                          type="button"
                          size="icon-sm"
                          variant="outline"
                          tooltip="Center camera"
                          aria-label={`Center camera on ${asset.name} ${index + 1}`}
                          onClick={() => onFocusPlacedObject(placedObject.id)}
                        >
                          <IconCamera className="h-4 w-4" stroke={1.9} />
                        </IconActionButton>
                        <IconActionButton
                          type="button"
                          size="icon-sm"
                          variant="outline"
                          tooltip="Remove"
                          aria-label={`Remove ${asset.name} ${index + 1}`}
                          onClick={() =>
                            onRemovePlacedObject(placedObject.id, asset.id)
                          }
                        >
                          <IconX className="h-4 w-4" stroke={1.9} />
                        </IconActionButton>
                      </div>
                    </div>
                  );
                });
              })
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
