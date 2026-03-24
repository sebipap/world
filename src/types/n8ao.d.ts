declare module "n8ao" {
  import * as THREE from "three";
  import { Pass } from "postprocessing";

  export type N8AOQualityMode =
    | "Performance"
    | "Low"
    | "Medium"
    | "High"
    | "Ultra";

  export type N8AODisplayMode =
    | "Combined"
    | "AO"
    | "No AO"
    | "Split"
    | "Split AO";

  export class N8AOPostPass extends Pass {
    constructor(
      scene: THREE.Scene,
      camera: THREE.Camera,
      width?: number,
      height?: number,
    );

    scene: THREE.Scene;
    camera: THREE.Camera;
    configuration: {
      aoRadius: number;
      aoSamples: number;
      denoiseSamples: number;
      denoiseRadius: number;
      denoiseIterations: number;
      distanceFalloff: number;
      intensity: number;
      gammaCorrection: boolean;
      screenSpaceRadius: boolean;
      halfRes: boolean;
      depthAwareUpsampling: boolean;
      transparencyAware: boolean;
    };

    setQualityMode(mode: N8AOQualityMode): void;
    setDisplayMode(mode: N8AODisplayMode): void;
  }
}
