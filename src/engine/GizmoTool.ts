import * as THREE from "three";

import { RAYCASTER_FAR } from "@/constants";
import { disposeObjectContent } from "@/lib/scene";
import type { GizmoAction } from "@/types";

type GizmoStartTransform = {
  position: THREE.Vector3;
  scale: number;
  rotation: number;
};

/**
 * Builds and manages the transform gizmo (bounding-box outline + scale /
 * rotate / move handles) around the model wrapper.
 */
export class GizmoTool {
  private scene: THREE.Scene;
  private group: THREE.Group | null = null;

  action: GizmoAction = "none";
  hoverType: GizmoAction = "none";

  private dragStart: THREE.Vector3 | null = null;
  private startTransform: GizmoStartTransform | null = null;
  private scaleHandleIndex = -1;

  onHoverChange?: (type: GizmoAction) => void;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  // ── Build / remove ────────────────────────────────────────────────────────

  rebuild(wrapper: THREE.Group) {
    const scene = this.scene;
    let group = this.group;

    if (!group) {
      group = new THREE.Group();
      group.name = "transform-gizmo";
      group.renderOrder = 1000;
      scene.add(group);
      this.group = group;
    }

    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      disposeObjectContent(child);
    }

    // Compute OBB: save rotation, get unrotated AABB to extract half-extents,
    // then rotate the corners by the wrapper's Y-rotation for a tight fit.
    const savedRotY = wrapper.rotation.y;
    wrapper.rotation.y = 0;
    wrapper.updateMatrixWorld(true);
    const unrotBbox = new THREE.Box3().setFromObject(wrapper);
    wrapper.rotation.y = savedRotY;
    wrapper.updateMatrixWorld(true);

    const halfW = (unrotBbox.max.x - unrotBbox.min.x) / 2;
    const halfD = (unrotBbox.max.z - unrotBbox.min.z) / 2;
    const yTop = unrotBbox.max.y;
    const y = yTop + 3;

    const cosR = Math.cos(savedRotY);
    const sinR = Math.sin(savedRotY);
    const px = wrapper.position.x;
    const pz = wrapper.position.z;

    // Build four OBB corners (top plane)
    const localCorners = [
      { x: -halfW, z: -halfD },
      { x: +halfW, z: -halfD },
      { x: +halfW, z: +halfD },
      { x: -halfW, z: +halfD },
    ];
    const corners = localCorners.map(
      (lc) =>
        new THREE.Vector3(
          px + lc.x * cosR + lc.z * sinR,
          y,
          pz - lc.x * sinR + lc.z * cosR,
        ),
    );

    // Outline
    const boxGeo = new THREE.BufferGeometry().setFromPoints([
      ...corners,
      corners[0],
    ]);
    const boxMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      depthTest: false,
    });
    const boxLine = new THREE.Line(boxGeo, boxMat);
    boxLine.renderOrder = 1001;
    group.add(boxLine);

    // Scale handles (corners)
    const HANDLE_SIZE = 3;
    const handleGeo = new THREE.BoxGeometry(
      HANDLE_SIZE,
      HANDLE_SIZE,
      HANDLE_SIZE,
    );
    const handleMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      depthTest: false,
    });
    corners.forEach((c, i) => {
      const handle = new THREE.Mesh(handleGeo, handleMat);
      handle.position.copy(c);
      handle.renderOrder = 1002;
      handle.name = `gizmo-scale-handle-${i}`;
      handle.userData.gizmoType = "scale";
      handle.userData.handleIndex = i;
      group!.add(handle);
    });

    // Rotation handle — extends outward from the midpoint of the first edge
    const center = new THREE.Vector3(px, y, pz);
    const topMid = new THREE.Vector3(
      (corners[0].x + corners[1].x) / 2,
      y,
      (corners[0].z + corners[1].z) / 2,
    );
    const rotDir = topMid.clone().sub(center).normalize();
    const rotEnd = topMid.clone().add(rotDir.multiplyScalar(15));

    const rotLineGeo = new THREE.BufferGeometry().setFromPoints([
      topMid,
      rotEnd,
    ]);
    const rotLineMat = new THREE.LineBasicMaterial({
      color: 0xff3333,
      depthTest: false,
    });
    const rotLine = new THREE.Line(rotLineGeo, rotLineMat);
    rotLine.renderOrder = 1001;
    group.add(rotLine);

    const rotHandleGeo = new THREE.SphereGeometry(3, 12, 8);
    const rotHandleMat = new THREE.MeshBasicMaterial({
      color: 0xff3333,
      depthTest: false,
    });
    const rotHandle = new THREE.Mesh(rotHandleGeo, rotHandleMat);
    rotHandle.position.copy(rotEnd);
    rotHandle.renderOrder = 1002;
    rotHandle.name = "gizmo-rotate-handle";
    rotHandle.userData.gizmoType = "rotate";
    group.add(rotHandle);

    // Move handle (invisible oriented footprint)
    const moveGeo = new THREE.BoxGeometry(halfW * 2, 1, halfD * 2);
    const moveMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.05,
      depthTest: false,
    });
    const moveHandle = new THREE.Mesh(moveGeo, moveMat);
    moveHandle.position.set(center.x, y, center.z);
    moveHandle.rotation.y = savedRotY;
    moveHandle.renderOrder = 1000;
    moveHandle.name = "gizmo-move-handle";
    moveHandle.userData.gizmoType = "move";
    group.add(moveHandle);

    // Prevent clipping planes from hiding gizmo elements
    group.traverse((child) => {
      const obj = child as THREE.Mesh | THREE.Line;
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) m.clippingPlanes = [];
      }
    });
  }

  remove() {
    const group = this.group;
    if (!group) return;
    this.scene.remove(group);
    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      disposeObjectContent(child);
    }
    this.group = null;
  }

  // ── Raycasting helpers ────────────────────────────────────────────────────

  raycast(
    ndc: THREE.Vector2,
    camera: THREE.Camera,
    raycaster: THREE.Raycaster,
  ): { gizmoType: GizmoAction; handleIndex?: number } | null {
    const group = this.group;
    if (!group) return null;
    raycaster.setFromCamera(ndc, camera);
    raycaster.far = RAYCASTER_FAR;
    const testObjects = group.children.filter((c) => c.userData.gizmoType);
    const hits = raycaster.intersectObjects(testObjects, false);
    if (hits.length === 0) return null;
    const hit = hits[0].object;
    return {
      gizmoType: hit.userData.gizmoType as GizmoAction,
      handleIndex: hit.userData.handleIndex,
    };
  }

  // ── Drag lifecycle ────────────────────────────────────────────────────────

  startDrag(
    action: GizmoAction,
    handleIndex: number | undefined,
    dragStartWorld: THREE.Vector3,
    wrapper: THREE.Group,
  ) {
    this.action = action;
    this.scaleHandleIndex = handleIndex ?? -1;
    this.dragStart = dragStartWorld.clone();
    this.startTransform = {
      position: wrapper.position.clone(),
      scale: wrapper.scale.x,
      rotation: wrapper.rotation.y,
    };
  }

  applyDrag(currentWorld: THREE.Vector3, wrapper: THREE.Group) {
    const startTransform = this.startTransform;
    const dragStart = this.dragStart;
    if (!startTransform || !dragStart) return;

    const delta = currentWorld.clone().sub(dragStart);

    if (this.action === "move") {
      wrapper.position.x = startTransform.position.x + delta.x;
      wrapper.position.z = startTransform.position.z + delta.z;
    } else if (this.action === "move_z") {
      wrapper.position.z = startTransform.position.z + delta.z;
    } else if (this.action === "scale") {
      const bbox = new THREE.Box3().setFromObject(wrapper);
      const center = bbox.getCenter(new THREE.Vector3());
      const startDist = dragStart.distanceTo(
        new THREE.Vector3(center.x, 0, center.z),
      );
      const currentDist = currentWorld.distanceTo(
        new THREE.Vector3(center.x, 0, center.z),
      );
      if (startDist > 0.001) {
        const scaleFactor = currentDist / startDist;
        const newScale = Math.max(
          0.05,
          Math.min(10, startTransform.scale * scaleFactor),
        );
        wrapper.scale.setScalar(newScale);
      }
    } else if (this.action === "rotate") {
      const bbox = new THREE.Box3().setFromObject(wrapper);
      const center = bbox.getCenter(new THREE.Vector3());
      const startAngle = Math.atan2(
        dragStart.z - center.z,
        dragStart.x - center.x,
      );
      const currentAngle = Math.atan2(
        currentWorld.z - center.z,
        currentWorld.x - center.x,
      );
      wrapper.rotation.y =
        startTransform.rotation - (currentAngle - startAngle);
    }
  }

  endDrag() {
    this.action = "none";
    this.dragStart = null;
    this.startTransform = null;
    this.scaleHandleIndex = -1;
  }

  dispose() {
    this.remove();
  }
}
