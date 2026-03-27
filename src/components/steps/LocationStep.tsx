import { IconUpload, IconWorld } from "@tabler/icons-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { TerrainLoadPhase } from "@/types";

type Props = {
  terrainLoadPhase: TerrainLoadPhase;
  showChooser: boolean;
  onChooseAddress: () => void;
  onSkipPositioning: () => void;
};

export function LocationStep({
  terrainLoadPhase,
  showChooser,
  onChooseAddress,
  onSkipPositioning,
}: Props) {
  return (
    <>
      {showChooser && terrainLoadPhase !== "loading" && (
        <div className="absolute inset-0 z-[55] flex items-center justify-center bg-background/70 p-6 backdrop-blur-sm">
          <Card className="w-[min(760px,calc(100vw-48px))] bg-background/96 shadow-2xl">
            <CardHeader>
              <CardTitle className="text-2xl">Choose positioning mode</CardTitle>
              <CardDescription className="max-w-[540px] leading-6">
                Start with an address for real-world placement, or skip world positioning and go straight to model upload.
              </CardDescription>
            </CardHeader>

            <CardContent className="grid gap-3 md:grid-cols-2">
              <Button
                type="button"
                onClick={onChooseAddress}
                variant="outline"
                className="h-auto min-h-[180px] flex-col items-start justify-between rounded-none p-5 text-left whitespace-normal"
              >
                <IconWorld className="h-6 w-6 text-primary" stroke={1.9} />
                <div>
                  <div className="text-base font-semibold text-foreground">
                    Set address
                  </div>
                  <p className="mt-2 text-sm leading-5 text-muted-foreground">
                    Search for a location and place the model in world space.
                  </p>
                </div>
              </Button>

              <Button
                type="button"
                onClick={onSkipPositioning}
                variant="outline"
                className="h-auto min-h-[180px] flex-col items-start justify-between rounded-none p-5 text-left whitespace-normal"
              >
                <IconUpload className="h-6 w-6 text-primary" stroke={1.9} />
                <div>
                  <div className="text-base font-semibold text-foreground">
                    No world positioning
                  </div>
                  <p className="mt-2 text-sm leading-5 text-muted-foreground">
                    Skip the map and jump directly to uploading your model.
                  </p>
                </div>
              </Button>
            </CardContent>
          </Card>
        </div>
      )}
    </>
  );
}
