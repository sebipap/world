import { IconArrowLeft, IconFileImport, IconUpload, IconWorld } from "@tabler/icons-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { TerrainLoadPhase } from "@/types";

type Props = {
  terrainLoadPhase: TerrainLoadPhase;
  stage: "project" | "positioning";
  showChooser: boolean;
  onImportProject: () => void;
  onCreateProject: () => void;
  onChooseAddress: () => void;
  onSkipPositioning: () => void;
  onBackToProjectChoice: () => void;
};

export function LocationStep({
  terrainLoadPhase,
  stage,
  showChooser,
  onImportProject,
  onCreateProject,
  onChooseAddress,
  onSkipPositioning,
  onBackToProjectChoice,
}: Props) {
  return (
    <>
      {showChooser && terrainLoadPhase !== "loading" && (
        <div className="absolute inset-0 z-[55] flex items-center justify-center bg-background/70 p-6 backdrop-blur-sm">
          <Card className="w-[min(760px,calc(100vw-48px))] bg-background/96 shadow-2xl">
            <CardHeader>
              {stage === "project" ? (
                <>
                  <CardTitle className="text-2xl">Start your project</CardTitle>
                  <CardDescription className="max-w-[540px] leading-6">
                    Import an existing project file, or create a new project and choose how you want to begin.
                  </CardDescription>
                </>
              ) : (
                <>
                  <div className="mb-4">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="rounded-none px-0"
                      onClick={onBackToProjectChoice}
                    >
                      <IconArrowLeft className="h-4 w-4" stroke={1.8} />
                      Back
                    </Button>
                  </div>
                  <CardTitle className="text-2xl">Choose positioning mode</CardTitle>
                  <CardDescription className="max-w-[540px] leading-6">
                    Start with an address for real-world placement, or skip world positioning and go straight to model upload.
                  </CardDescription>
                </>
              )}
            </CardHeader>

            <CardContent className="grid gap-3 md:grid-cols-2">
              {stage === "project" ? (
                <>
                  <Button
                    type="button"
                    onClick={onImportProject}
                    variant="outline"
                    className="h-auto min-h-[180px] flex-col items-start justify-between rounded-none p-5 text-left whitespace-normal"
                  >
                    <IconFileImport className="h-6 w-6 text-primary" stroke={1.9} />
                    <div>
                      <div className="text-base font-semibold text-foreground">
                        Import file
                      </div>
                      <p className="mt-2 text-sm leading-5 text-muted-foreground">
                        Open an existing `.douala` project and continue working from where you left off.
                      </p>
                    </div>
                  </Button>

                  <Button
                    type="button"
                    onClick={onCreateProject}
                    variant="outline"
                    className="h-auto min-h-[180px] flex-col items-start justify-between rounded-none p-5 text-left whitespace-normal"
                  >
                    <IconUpload className="h-6 w-6 text-primary" stroke={1.9} />
                    <div>
                      <div className="text-base font-semibold text-foreground">
                        Create new project
                      </div>
                      <p className="mt-2 text-sm leading-5 text-muted-foreground">
                        Start from scratch, then choose whether to begin with a 3D model or a world address.
                      </p>
                    </div>
                  </Button>
                </>
              ) : (
                <>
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
                        Start from 3D model
                      </div>
                      <p className="mt-2 text-sm leading-5 text-muted-foreground">
                        Skip the map and jump directly to uploading your model.
                      </p>
                    </div>
                  </Button>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </>
  );
}
