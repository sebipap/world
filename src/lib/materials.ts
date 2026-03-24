import * as THREE from "three";

import type {
  MaterialPresetId,
  ModelMaterialSettings,
  ModelMaterialSlot,
} from "@/types";

const leakingPreviewUrl = new URL(
  "../../material_example/Leaking012A.png",
  import.meta.url,
).href;
const leakingColorUrl = new URL(
  "../../material_example/Leaking012A_1K-JPG_Color.jpg",
  import.meta.url,
).href;
const leakingNormalUrl = new URL(
  "../../material_example/Leaking012A_1K-JPG_NormalGL.jpg",
  import.meta.url,
).href;
const leakingRoughnessUrl = new URL(
  "../../material_example/Leaking012A_1K-JPG_Roughness.jpg",
  import.meta.url,
).href;
const leakingMetalnessUrl = new URL(
  "../../material_example/Leaking012A_1K-JPG_Metalness.jpg",
  import.meta.url,
).href;
const leakingDisplacementUrl = new URL(
  "../../material_example/Leaking012A_1K-JPG_Displacement.jpg",
  import.meta.url,
).href;

type MeshWithMaterial = THREE.Mesh & {
  material?: THREE.Material | THREE.Material[];
  userData: {
    originalMaterialTemplates?: THREE.Material[];
    originalMaterialWasArray?: boolean;
    materialSlotIds?: string[];
  } & Record<string, unknown>;
};

type LoadedMaterialTextures = {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
  metalnessMap: THREE.Texture;
  displacementMap: THREE.Texture;
};

export const MODEL_MATERIAL_PRESET_OPTIONS: Array<{
  id: MaterialPresetId;
  label: string;
  description: string;
  previewUrl?: string;
}> = [
  {
    id: "original",
    label: "Original",
    description: "Keep the imported GLTF material setup.",
  },
  {
    id: "leaking012a",
    label: "Leaking 012A",
    description: "Apply the example PBR texture set with MeshStandardMaterial.",
    previewUrl: leakingPreviewUrl,
  },
];

const loader = new THREE.TextureLoader();
let leakingTexturePromise: Promise<LoadedMaterialTextures> | null = null;

function resolvePreferredSide(
  material: THREE.Material & {
    side?: THREE.Side;
    transparent?: boolean;
    alphaTest?: number;
  },
) {
  if (material.side !== undefined) {
    return material.side;
  }

  if ((material.alphaTest ?? 0) > 0 || material.transparent) {
    return THREE.DoubleSide;
  }

  return THREE.FrontSide;
}

function loadTexture(url: string, opts?: { color?: boolean }) {
  return new Promise<THREE.Texture>((resolve, reject) => {
    loader.load(
      url,
      (texture) => {
        texture.flipY = false;
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        if (opts?.color) {
          texture.colorSpace = THREE.SRGBColorSpace;
        }
        texture.needsUpdate = true;
        resolve(texture);
      },
      undefined,
      reject,
    );
  });
}

function getLeakingTextures() {
  if (!leakingTexturePromise) {
    leakingTexturePromise = Promise.all([
      loadTexture(leakingColorUrl, { color: true }),
      loadTexture(leakingNormalUrl),
      loadTexture(leakingRoughnessUrl),
      loadTexture(leakingMetalnessUrl),
      loadTexture(leakingDisplacementUrl),
    ]).then(([map, normalMap, roughnessMap, metalnessMap, displacementMap]) => ({
      map,
      normalMap,
      roughnessMap,
      metalnessMap,
      displacementMap,
    }));
  }
  return leakingTexturePromise;
}

function cloneMaterials(material: THREE.Material | THREE.Material[]) {
  return Array.isArray(material)
    ? material.map((entry) => entry.clone())
    : [material.clone()];
}

function disposeMaterials(material: THREE.Material | THREE.Material[]) {
  if (Array.isArray(material)) {
    material.forEach((entry) => entry.dispose());
    return;
  }
  material.dispose();
}

function createStandardMaterial(template: THREE.Material) {
  const typed = template as THREE.Material & {
    name?: string;
    color?: THREE.Color;
    map?: THREE.Texture | null;
    normalMap?: THREE.Texture | null;
    roughnessMap?: THREE.Texture | null;
    metalnessMap?: THREE.Texture | null;
    aoMap?: THREE.Texture | null;
    emissiveMap?: THREE.Texture | null;
    emissive?: THREE.Color;
    transparent?: boolean;
    opacity?: number;
    side?: THREE.Side;
    flatShading?: boolean;
    alphaTest?: number;
    wireframe?: boolean;
    vertexColors?: boolean;
    depthWrite?: boolean;
    depthTest?: boolean;
    normalScale?: THREE.Vector2;
    displacementScale?: number;
    displacementBias?: number;
    envMapIntensity?: number;
    roughness?: number;
    metalness?: number;
  };

  const material = new THREE.MeshStandardMaterial({
    color: typed.color?.clone() ?? new THREE.Color("#cccccc"),
    map: typed.map ?? null,
    normalMap: typed.normalMap ?? null,
    roughnessMap: typed.roughnessMap ?? null,
    metalnessMap: typed.metalnessMap ?? null,
    aoMap: typed.aoMap ?? null,
    emissiveMap: typed.emissiveMap ?? null,
    emissive: typed.emissive?.clone() ?? new THREE.Color("#000000"),
    transparent: typed.transparent ?? false,
    opacity: typed.opacity ?? 1,
    side: resolvePreferredSide(typed),
    flatShading: typed.flatShading ?? false,
    alphaTest: typed.alphaTest ?? 0,
    wireframe: typed.wireframe ?? false,
    vertexColors: typed.vertexColors ?? false,
    depthWrite: typed.depthWrite ?? true,
    depthTest: typed.depthTest ?? true,
    roughness: typed.roughness ?? 0.85,
    metalness: typed.metalness ?? 0.02,
    envMapIntensity: typed.envMapIntensity ?? 1.0,
  });
  material.name = typed.name ?? template.name;

  if (typed.normalScale) {
    material.normalScale.copy(typed.normalScale);
  }
  if (typed.displacementScale !== undefined) {
    material.displacementScale = typed.displacementScale;
  }
  if (typed.displacementBias !== undefined) {
    material.displacementBias = typed.displacementBias;
  }

  return material;
}

function getOriginalTemplates(mesh: MeshWithMaterial) {
  if (
    !mesh.userData.originalMaterialTemplates ||
    mesh.userData.originalMaterialTemplates.length === 0
  ) {
    const current = mesh.material;
    if (!current) return null;
    mesh.userData.originalMaterialTemplates = cloneMaterials(current);
    mesh.userData.originalMaterialWasArray = Array.isArray(current);
  }

  return {
    materials: mesh.userData.originalMaterialTemplates,
    wasArray: mesh.userData.originalMaterialWasArray ?? false,
  };
}

function getMaterialSlotIds(mesh: MeshWithMaterial, count: number) {
  const existing = mesh.userData.materialSlotIds ?? [];
  const next = Array.from({ length: count }, (_, index) => {
    return existing[index] ?? `${mesh.uuid}:${index}`;
  });
  mesh.userData.materialSlotIds = next;
  return next;
}

function replaceMeshMaterials(
  mesh: MeshWithMaterial,
  nextMaterials: THREE.Material[],
  wasArray: boolean,
) {
  const previous = mesh.material;
  mesh.material = wasArray ? nextMaterials : nextMaterials[0];
  if (previous) {
    disposeMaterials(previous);
  }
}

function createPresetMaterial(
  presetId: MaterialPresetId,
  template: THREE.Material,
  textures: LoadedMaterialTextures | null,
  settings: ModelMaterialSettings,
) {
  const typed = template as THREE.Material & {
    name?: string;
    transparent?: boolean;
    opacity?: number;
    side?: THREE.Side;
    flatShading?: boolean;
    alphaTest?: number;
    wireframe?: boolean;
    depthWrite?: boolean;
    depthTest?: boolean;
  };

  const material = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#ffffff"),
    emissive: new THREE.Color("#000000"),
    transparent: typed.transparent ?? false,
    opacity: typed.opacity ?? 1,
    side: resolvePreferredSide(typed),
    flatShading: typed.flatShading ?? false,
    alphaTest: typed.alphaTest ?? 0,
    wireframe: typed.wireframe ?? false,
    vertexColors: false,
    depthWrite: typed.depthWrite ?? true,
    depthTest: typed.depthTest ?? true,
  });
  material.name = typed.name ?? template.name;

  if (presetId === "leaking012a" && textures) {
    textures.map.repeat.setScalar(settings.textureRepeat);
    textures.normalMap.repeat.setScalar(settings.textureRepeat);
    textures.roughnessMap.repeat.setScalar(settings.textureRepeat);
    textures.metalnessMap.repeat.setScalar(settings.textureRepeat);
    textures.displacementMap.repeat.setScalar(settings.textureRepeat);
    textures.map.needsUpdate = true;
    textures.normalMap.needsUpdate = true;
    textures.roughnessMap.needsUpdate = true;
    textures.metalnessMap.needsUpdate = true;
    textures.displacementMap.needsUpdate = true;
    material.map = textures.map;
    material.normalMap = textures.normalMap;
    material.roughnessMap = textures.roughnessMap;
    material.metalnessMap = textures.metalnessMap;
    material.displacementMap =
      settings.displacementScale > 0 ? textures.displacementMap : null;
  }

  material.roughness = settings.roughness;
  material.metalness = settings.metalness;
  material.envMapIntensity = settings.envMapIntensity;
  material.normalScale.setScalar(settings.normalScale);
  material.displacementScale = settings.displacementScale;
  material.displacementBias = -settings.displacementScale * 0.5;
  material.needsUpdate = true;
  return material;
}

export function prepareLoadedModelMaterials(root: THREE.Object3D) {
  root.traverse((child) => {
    const mesh = child as THREE.Mesh & {
      material?: THREE.Material | THREE.Material[];
    };
    if (!mesh.isMesh || !mesh.material) return;

    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const originals = Array.isArray(mesh.material)
      ? mesh.material
      : [mesh.material];
    const upgraded = originals.map((material) => {
      const typed = material as THREE.MeshStandardMaterial & {
        isMeshPhysicalMaterial?: boolean;
      };
      if (typed.isMeshStandardMaterial || typed.isMeshPhysicalMaterial) {
        typed.envMapIntensity = 1.0;
        typed.needsUpdate = true;
        return typed;
      }
      const replacement = createStandardMaterial(material);
      material.dispose();
      replacement.needsUpdate = true;
      return replacement;
    });

    const finalMaterials = upgraded.map((material) => {
      const typed = material as THREE.Material & {
        side?: THREE.Side;
        transparent?: boolean;
        alphaTest?: number;
      };
      typed.side = resolvePreferredSide(typed);
      material.needsUpdate = true;
      return material;
    });

    mesh.material = Array.isArray(mesh.material) ? finalMaterials : finalMaterials[0];
  });
}

export function captureOriginalMaterialTemplates(root: THREE.Object3D) {
  root.traverse((child) => {
    const mesh = child as MeshWithMaterial;
    if (!mesh.isMesh || !mesh.material) return;
    getOriginalTemplates(mesh);
  });
}

export function createModelMaterialSlots(root: THREE.Object3D) {
  captureOriginalMaterialTemplates(root);

  const slots: ModelMaterialSlot[] = [];
  let unnamedMeshCount = 0;
  let unnamedMaterialCount = 0;

  root.traverse((child) => {
    const mesh = child as MeshWithMaterial;
    if (!mesh.isMesh || !mesh.material) return;

    const original = getOriginalTemplates(mesh);
    if (!original) return;

    const meshName = mesh.name?.trim() || `Mesh ${++unnamedMeshCount}`;
    const slotIds = getMaterialSlotIds(mesh, original.materials.length);

    original.materials.forEach((material, index) => {
      const fallbackName = `Material ${++unnamedMaterialCount}`;
      slots.push({
        id: slotIds[index],
        meshName,
        materialName: material.name?.trim() || fallbackName,
        slotIndex: index,
      });
    });
  });

  return slots;
}

export function getMaterialSlotIdFromIntersection(
  intersection: THREE.Intersection<THREE.Object3D>,
) {
  const mesh = intersection.object as MeshWithMaterial;
  if (!mesh.isMesh || !mesh.material) return null;

  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const slotIds = getMaterialSlotIds(mesh, materials.length);
  const materialIndex =
    Array.isArray(mesh.material) && intersection.face?.materialIndex !== undefined
      ? intersection.face.materialIndex
      : 0;

  return slotIds[materialIndex] ?? null;
}

export async function applyModelMaterialAssignments(
  root: THREE.Object3D,
  assignments: Record<string, MaterialPresetId>,
  settings: ModelMaterialSettings,
) {
  captureOriginalMaterialTemplates(root);

  const needsLeaking = Object.values(assignments).includes("leaking012a");
  const textures = needsLeaking ? await getLeakingTextures() : null;

  root.traverse((child) => {
    const mesh = child as MeshWithMaterial;
    if (!mesh.isMesh || !mesh.material) return;

    const original = getOriginalTemplates(mesh);
    if (!original) return;

    const slotIds = getMaterialSlotIds(mesh, original.materials.length);
    const nextMaterials = original.materials.map((template, index) => {
      const presetId = assignments[slotIds[index]] ?? "original";
      if (presetId === "original") {
        return template.clone();
      }
      return createPresetMaterial(presetId, template, textures, settings);
    });

    replaceMeshMaterials(mesh, nextMaterials, original.wasArray);
  });
}
