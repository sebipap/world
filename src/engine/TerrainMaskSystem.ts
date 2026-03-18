import * as THREE from "three";

import { TERRAIN_MASK_MAX_VERTICES } from "@/constants";
import { createTerrainMaskUniforms } from "@/lib/scene";
import type { TerrainMaskUniforms } from "@/types";

/**
 * Manages per-material GLSL terrain-mask shader injection.
 *
 * Call `register(object)` whenever new geometry is added to the scene that
 * should honour the polygon cut-out.  Call `updateUniforms(vertices, enabled)`
 * whenever the polygon changes.
 */
export class TerrainMaskSystem {
  private materials = new Set<THREE.Material>();

  /** Install the terrain-mask shader patch on every mesh material inside `object`. */
  register(object: THREE.Object3D) {
    object.traverse((child) => {
      const mesh = child as THREE.Mesh & {
        material?: THREE.Material | THREE.Material[];
      };
      if (!mesh.isMesh || !mesh.material) return;

      const mats = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material];
      mats.forEach((m) => this._installOnMaterial(m));
    });
  }

  /** Push updated polygon vertices (and enabled flag) into all registered materials. */
  updateUniforms(vertices: THREE.Vector3[], enabled: boolean) {
    const active = enabled && vertices.length >= 3;
    const verts = active
      ? vertices.slice(0, TERRAIN_MASK_MAX_VERTICES)
      : [];

    this.materials.forEach((material) => {
      const uniforms = material.userData.terrainMaskUniforms as
        | TerrainMaskUniforms
        | undefined;
      if (!uniforms) return;

      uniforms.uTerrainMaskEnabled.value = active ? 1 : 0;
      uniforms.uTerrainMaskVertexCount.value = verts.length;
      uniforms.uTerrainMaskVertices.value.forEach((point, index) => {
        const vertex =
          index < verts.length
            ? verts[index]
            : index === verts.length && verts.length > 0
              ? verts[0]
              : null;
        if (vertex) {
          point.set(vertex.x, vertex.z);
        } else {
          point.set(1e9, 1e9);
        }
      });
    });
  }

  dispose() {
    this.materials.clear();
  }

  // ── private ────────────────────────────────────────────────────────────────

  private _installOnMaterial(material: THREE.Material) {
    if (material.userData.terrainMaskInstalled) {
      const existing = material.userData.terrainMaskUniforms as
        | TerrainMaskUniforms
        | undefined;
      if (existing) this.materials.add(material);
      return;
    }

    const uniforms = createTerrainMaskUniforms();
    material.userData.terrainMaskInstalled = true;
    material.userData.terrainMaskUniforms = uniforms;
    this.materials.add(material);

    material.onBeforeCompile = (shader) => {
      if (
        !shader.vertexShader.includes("#include <begin_vertex>") ||
        !shader.fragmentShader.includes("#include <dithering_fragment>")
      ) {
        return;
      }

      Object.assign(shader.uniforms, uniforms);

      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nvarying vec3 vTerrainMaskWorldPosition;",
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
vec4 terrainMaskWorldPosition = modelMatrix * vec4( transformed, 1.0 );
vTerrainMaskWorldPosition = terrainMaskWorldPosition.xyz;`,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
varying vec3 vTerrainMaskWorldPosition;
uniform float uTerrainMaskEnabled;
uniform int uTerrainMaskVertexCount;
uniform vec2 uTerrainMaskVertices[${TERRAIN_MASK_MAX_VERTICES + 1}];

bool isInsideTerrainMask(vec2 point) {
  if (uTerrainMaskVertexCount < 3) return false;

  bool inside = false;
  for (int i = 0; i < ${TERRAIN_MASK_MAX_VERTICES}; i += 1) {
    if (i >= uTerrainMaskVertexCount) break;
    vec2 current = uTerrainMaskVertices[i];
    vec2 next = uTerrainMaskVertices[i + 1];
    float denominator = next.y - current.y;
    float safeDenominator = abs(denominator) < 0.000001 ? 0.000001 : denominator;
    bool intersects = ((current.y > point.y) != (next.y > point.y)) &&
      (point.x < (next.x - current.x) * (point.y - current.y) / safeDenominator + current.x);
    if (intersects) inside = !inside;
  }

  return inside;
}`,
        )
        .replace(
          "#include <dithering_fragment>",
          `if (uTerrainMaskEnabled > 0.5 && isInsideTerrainMask(vTerrainMaskWorldPosition.xz)) discard;
#include <dithering_fragment>`,
        );
    };

    material.needsUpdate = true;
  }
}
