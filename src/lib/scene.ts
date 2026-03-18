import * as THREE from "three";

import { TERRAIN_MASK_MAX_VERTICES } from "@/constants";
import type { TerrainMaskUniforms } from "@/types";

export function disposeObjectContent(object: THREE.Object3D) {
  object.traverse((child) => {
    const mesh = child as THREE.Mesh & {
      geometry?: THREE.BufferGeometry;
      material?: THREE.Material | THREE.Material[];
    };

    mesh.geometry?.dispose();
    if (Array.isArray(mesh.material)) {
      mesh.material.forEach((material) => material.dispose());
      return;
    }
    mesh.material?.dispose();
  });
}

export function averageVertexHeight(vertices: THREE.Vector3[]) {
  if (vertices.length === 0) return null;
  return vertices.reduce((sum, vertex) => sum + vertex.y, 0) / vertices.length;
}

export function pointToSegmentDistance(
  point: THREE.Vector2,
  start: THREE.Vector2,
  end: THREE.Vector2,
) {
  const segment = end.clone().sub(start);
  const lengthSq = segment.lengthSq();
  if (lengthSq === 0) return point.distanceTo(start);

  const t = THREE.MathUtils.clamp(
    point.clone().sub(start).dot(segment) / lengthSq,
    0,
    1,
  );
  const projection = start.clone().add(segment.multiplyScalar(t));
  return point.distanceTo(projection);
}

export function createTerrainMaskUniforms(): TerrainMaskUniforms {
  return {
    uTerrainMaskEnabled: { value: 0 },
    uTerrainMaskVertexCount: { value: 0 },
    uTerrainMaskVertices: {
      value: Array.from(
        { length: TERRAIN_MASK_MAX_VERTICES + 1 },
        () => new THREE.Vector2(1e9, 1e9),
      ),
    },
  };
}
