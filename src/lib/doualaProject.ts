import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

import type {
  ModelPlacement,
  ObjectAsset,
  RenderFeatureSettings,
  SavedScene,
} from "@/types";

const PROJECT_VERSION = 1;

type DoualaHdriSettings = {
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
};

type SerializedScene = SavedScene & {
  thumbnailPath?: string;
};

type SerializedObjectAsset = {
  id: string;
  name: string;
  filename: string;
  supportFiles: string[];
};

type SerializedPlacedObject = {
  id: string;
  assetId: string;
  placement: ModelPlacement;
};

type DoualaProject = {
  version: typeof PROJECT_VERSION;
  location: {
    lat: number;
    lng: number;
    earthDetail: number;
  } | null;
  hdri: DoualaHdriSettings;
  renderFeatures: RenderFeatureSettings;
  flyFov: number;
  savedScenes: SerializedScene[];
  activeSceneId: string | null;
  objectAssets: SerializedObjectAsset[];
  placedObjects: SerializedPlacedObject[];
};

export type DoualaProjectAssetInput = Pick<ObjectAsset, "id" | "name"> & {
  modelFile: File;
  supportFiles: File[];
};

export type SaveProjectParams = {
  location: DoualaProject["location"];
  hdri: DoualaHdriSettings;
  renderFeatures: RenderFeatureSettings;
  flyFov: number;
  savedScenes: SavedScene[];
  activeSceneId: string | null;
  objectAssets: DoualaProjectAssetInput[];
  placedObjects: SerializedPlacedObject[];
};

export type LoadedDoualaProjectAsset = Pick<ObjectAsset, "id" | "name"> & {
  modelFile: File;
  supportFiles: File[];
};

export type DoualaProjectData = {
  project: DoualaProject;
  objectAssets: LoadedDoualaProjectAsset[];
  savedScenes: SavedScene[];
};

function guessMimeType(filename: string) {
  const extension = filename.split(".").pop()?.toLowerCase();
  switch (extension) {
    case "glb":
      return "model/gltf-binary";
    case "gltf":
      return "model/gltf+json";
    case "bin":
      return "application/octet-stream";
    case "png":
      return "image/png";
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "webp":
      return "image/webp";
    case "avif":
      return "image/avif";
    case "bmp":
      return "image/bmp";
    case "tif":
    case "tiff":
      return "image/tiff";
    case "ktx2":
      return "image/ktx2";
    default:
      return "application/octet-stream";
  }
}

async function fileToUint8Array(file: File) {
  return new Uint8Array(await file.arrayBuffer());
}

async function dataUrlToUint8Array(dataUrl: string) {
  const response = await fetch(dataUrl);
  const blob = await response.blob();
  return {
    bytes: new Uint8Array(await blob.arrayBuffer()),
    mimeType: blob.type || "image/png",
  };
}

function uint8ArrayToDataUrl(bytes: Uint8Array, mimeType: string) {
  let binary = "";
  const chunkSize = 0x8000;

  for (let index = 0; index < bytes.length; index += chunkSize) {
    const chunk = bytes.subarray(index, index + chunkSize);
    binary += String.fromCharCode(...chunk);
  }

  return `data:${mimeType};base64,${btoa(binary)}`;
}

export async function saveProject(params: SaveProjectParams) {
  const archiveEntries: Record<string, Uint8Array> = {};

  const serializedScenes = await Promise.all(
    params.savedScenes.map(async (scene) => {
      let thumbnailPath: string | undefined;

      if (scene.thumbnailImageUrl) {
        thumbnailPath = `thumbnails/${scene.id}.png`;
        const { bytes } = await dataUrlToUint8Array(scene.thumbnailImageUrl);
        archiveEntries[thumbnailPath] = bytes;
      }

      return {
        ...scene,
        thumbnailImageUrl: undefined,
        thumbnailPath,
      };
    }),
  );

  const serializedAssets = await Promise.all(
    params.objectAssets.map(async (asset) => {
      const assetDir = `objects/${asset.id}`;
      const modelPath = `${assetDir}/${asset.modelFile.name}`;
      archiveEntries[modelPath] = await fileToUint8Array(asset.modelFile);

      const supportPaths = await Promise.all(
        asset.supportFiles.map(async (supportFile) => {
          const supportPath = `${assetDir}/${supportFile.name}`;
          archiveEntries[supportPath] = await fileToUint8Array(supportFile);
          return supportPath;
        }),
      );

      return {
        id: asset.id,
        name: asset.name,
        filename: modelPath,
        supportFiles: supportPaths,
      };
    }),
  );

  const project: DoualaProject = {
    version: PROJECT_VERSION,
    location: params.location,
    hdri: params.hdri,
    renderFeatures: params.renderFeatures,
    flyFov: params.flyFov,
    savedScenes: serializedScenes,
    activeSceneId: params.activeSceneId,
    objectAssets: serializedAssets,
    placedObjects: params.placedObjects,
  };

  archiveEntries["scene.json"] = strToU8(JSON.stringify(project, null, 2));

  return new Blob([zipSync(archiveEntries)], {
    type: "application/octet-stream",
  });
}

export async function loadProject(file: File): Promise<DoualaProjectData> {
  const archive = unzipSync(new Uint8Array(await file.arrayBuffer()));
  const sceneJson = archive["scene.json"];

  if (!sceneJson) {
    throw new Error("This .douala file is missing scene.json.");
  }

  const project = JSON.parse(strFromU8(sceneJson)) as DoualaProject;
  if (project.version !== PROJECT_VERSION) {
    throw new Error(`Unsupported .douala version: ${project.version}.`);
  }

  const savedScenes = project.savedScenes.map((scene) => {
    const thumbnailBytes = scene.thumbnailPath
      ? archive[scene.thumbnailPath]
      : null;

    return {
      ...scene,
      thumbnailImageUrl:
        thumbnailBytes && scene.thumbnailPath
          ? uint8ArrayToDataUrl(thumbnailBytes, guessMimeType(scene.thumbnailPath))
          : undefined,
    };
  });

  const objectAssets = project.objectAssets.map((asset) => {
    const modelBytes = archive[asset.filename];
    if (!modelBytes) {
      throw new Error(`Missing model asset: ${asset.filename}`);
    }

    const modelName = asset.filename.split("/").pop() || asset.name;
    const supportFiles = asset.supportFiles.map((supportPath) => {
      const supportBytes = archive[supportPath];
      if (!supportBytes) {
        throw new Error(`Missing support asset: ${supportPath}`);
      }

      const supportName = supportPath.split("/").pop() || supportPath;
      return new File([supportBytes], supportName, {
        type: guessMimeType(supportName),
      });
    });

    return {
      id: asset.id,
      name: asset.name,
      modelFile: new File([modelBytes], modelName, {
        type: guessMimeType(modelName),
      }),
      supportFiles,
    };
  });

  return {
    project,
    objectAssets,
    savedScenes,
  };
}
