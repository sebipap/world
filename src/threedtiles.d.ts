import type * as THREE from "three";

declare module "../threedtiles/src/tileset/OGC3DTile.js" {
  export class OGC3DTile extends THREE.Object3D {
    constructor(options: Record<string, unknown>);
    dispose(): void;
    update(camera: THREE.Camera): {
      numTilesLoaded: number;
      numTilesRendered: number;
      maxLOD: number;
      percentageLoaded: number;
    };
    updateMatrices?(): void;
    setGeometricErrorMultiplier(value: number): void;
    setStaticLoadMode(
      center: THREE.Vector3,
      radius: number,
      qualityProfile?: ReadonlyArray<{ distance: number; multiplier: number }>,
    ): void;
    clearStaticLoadMode(): void;
    freeze(): void;
    unfreeze(): void;
    frozen: boolean;
  }

  export function getOGC3DTilesCopyrightInfo(): string[];
}

declare module "../threedtiles/src/tileset/TileLoader.js" {
  export class TileLoader {
    constructor(options: Record<string, unknown>);
    update(): void;
    flush(): void;
    dispose(): void;
  }
}
