import * as THREE from "three";
import { ShapeUtils } from "three";

import {
  POLYGON_CLOSE_THRESHOLD_PX,
  POLYGON_EDGE_INSERT_THRESHOLD,
  RAYCASTER_FAR,
  TERRAIN_MASK_MAX_VERTICES,
} from "@/constants";
import {
  averageVertexHeight,
  disposeObjectContent,
  pointToSegmentDistance,
} from "@/lib/scene";
import { createConcreteTexture, createGrassTexture } from "@/lib/textures";
import type { EditorPhase, TerrainTextureType } from "@/types";

export type PolygonToolConfig = {
  terrainTextureType: TerrainTextureType;
  terrainPlainColor: string;
  terrainHeightOffset: number;
  flattenTerrain: boolean;
  editorPhase: EditorPhase;
};

/**
 * Manages the polygon drawing tool: vertices, visual rebuild (lines, fill,
 * vertex dots), and all raycasting helpers for hover / edge-insert / close.
 *
 * Call `setConfig(cfg)` whenever relevant React state changes.
 * Emits `"change"` whenever vertices / closed state changes.
 * Emits `"groundHeightChange"` (detail = `{ height: number | null }`) when
 * the average vertex Y changes.
 */
export class PolygonTool extends EventTarget {
  private scene: THREE.Scene;
  /** @internal – renamed to avoid private+getter pattern; access via this field directly. */
  group: THREE.Group | null = null;
  private previewLine: THREE.Line | null = null;
  private textureCache = new Map<TerrainTextureType, THREE.CanvasTexture>();

  vertices: THREE.Vector3[] = [];
  closed = false;
  private redoStack: THREE.Vector3[] = [];

  hoverVertexIndex: number | null = null;
  private pointerAction: "none" | "move_vertex" = "none";
  private dragVertexIndex: number | null = null;

  private config: PolygonToolConfig = {
    terrainTextureType: "concrete",
    terrainPlainColor: "#949aa6",
    terrainHeightOffset: 0,
    flattenTerrain: true,
    editorPhase: "idle",
  };

  private raycaster: THREE.Raycaster;

  constructor(scene: THREE.Scene, raycaster: THREE.Raycaster) {
    super();
    this.scene = scene;
    this.raycaster = raycaster;
  }

  // ── Config ────────────────────────────────────────────────────────────────

  setConfig(cfg: Partial<PolygonToolConfig>) {
    this.config = { ...this.config, ...cfg };
  }

  // ── Vertex management ─────────────────────────────────────────────────────

  ensureGroup() {
    if (!this.group) {
      const group = new THREE.Group();
      group.name = "terrain-polygon";
      this.scene.add(group);
      this.group = group;
    }
  }

  addVertex(worldPos: THREE.Vector3): boolean {
    const isFirst = this.vertices.length === 0;
    this.vertices.push(worldPos.clone());
    this.redoStack = [];
    this._emitChange();
    this._emitGroundHeight();
    this.rebuild();
    return isFirst;
  }

  undo(): boolean {
    if (this.closed || this.vertices.length === 0) return false;
    const removed = this.vertices.pop();
    if (!removed) return false;
    this.redoStack.push(removed.clone());
    const wasEmpty = this.vertices.length === 0;
    this._emitChange();
    this._emitGroundHeight();
    this.rebuild();
    return wasEmpty;
  }

  redo(): boolean {
    if (this.closed) return false;
    const restored = this.redoStack.pop();
    if (!restored) return false;
    const wasEmpty = this.vertices.length === 0;
    this.vertices.push(restored.clone());
    this._emitChange();
    this._emitGroundHeight();
    this.rebuild();
    return !wasEmpty && wasEmpty; // returns true when first vertex is placed (was empty)
  }

  closePolygon() {
    this.closed = true;
    this.redoStack = [];
    this._removePreviewLine();
    this._emitChange();
    this._emitGroundHeight();
    this.rebuild();
  }

  clear() {
    const group = this.group;
    if (group) {
      while (group.children.length > 0) {
        const child = group.children[0];
        group.remove(child);
        disposeObjectContent(child);
      }
    }
    this.vertices = [];
    this.closed = false;
    this.redoStack = [];
    this.dragVertexIndex = null;
    this.pointerAction = "none";
    this.hoverVertexIndex = null;
    this._emitChange();
    this._emitGroundHeight();
  }

  insertVertex(afterIndex: number, pos: THREE.Vector3) {
    this.vertices.splice(afterIndex + 1, 0, pos.clone());
    this._emitChange();
    this._emitGroundHeight();
    this.rebuild();
  }

  removeVertex(index: number) {
    if (this.vertices.length <= 3) return;
    this.vertices.splice(index, 1);
    this._emitChange();
    this._emitGroundHeight();
    this.rebuild();
  }

  setHoverIndex(index: number | null) {
    if (this.hoverVertexIndex === index) return;
    this.hoverVertexIndex = index;
    this.dispatchEvent(Object.assign(new Event("hoverIndexChange"), { index }));
    this.rebuild();
  }

  getCenter(): THREE.Vector3 {
    const verts = this.vertices;
    if (verts.length === 0) return new THREE.Vector3();
    const center = new THREE.Vector3();
    verts.forEach((v) => center.add(v));
    center.divideScalar(verts.length);
    const groundY = averageVertexHeight(verts);
    if (groundY !== null) center.y = groundY + this.config.terrainHeightOffset;
    return center;
  }

  getAverageHeight(): number | null {
    return averageVertexHeight(this.vertices);
  }

  // ── Pointer drag ──────────────────────────────────────────────────────────

  startVertexDrag(index: number) {
    this.pointerAction = "move_vertex";
    this.dragVertexIndex = index;
  }

  moveVertex(terrainHit: THREE.Vector3) {
    const idx = this.dragVertexIndex;
    if (idx === null) return;
    this.vertices[idx] = terrainHit.clone();
    this._emitGroundHeight();
    this.rebuild();
  }

  endVertexDrag(): number | null {
    const idx = this.dragVertexIndex;
    this.pointerAction = "none";
    this.dragVertexIndex = null;
    return idx;
  }

  get isDraggingVertex() {
    return this.pointerAction === "move_vertex";
  }

  get dragIndex() {
    return this.dragVertexIndex;
  }

  // ── Preview line ──────────────────────────────────────────────────────────

  updatePreviewLine(terrainHit: THREE.Vector3) {
    const group = this.group;
    if (!group || this.vertices.length === 0 || this.closed) return;

    if (this.previewLine) {
      group.remove(this.previewLine);
      disposeObjectContent(this.previewLine);
    }

    const lastVert = this.vertices[this.vertices.length - 1];
    const points = [
      new THREE.Vector3(lastVert.x, lastVert.y + 2, lastVert.z),
      new THREE.Vector3(terrainHit.x, terrainHit.y + 2, terrainHit.z),
    ];
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    const mat = new THREE.LineDashedMaterial({
      color: 0xffffff,
      dashSize: 5,
      gapSize: 3,
      depthTest: false,
    });
    const line = new THREE.Line(geo, mat);
    line.computeLineDistances();
    line.renderOrder = 999;
    group.add(line);
    this.previewLine = line;
  }

  // ── Raycasting ────────────────────────────────────────────────────────────

  getHoveredVertex(ndc: THREE.Vector2, camera: THREE.Camera): number | null {
    const group = this.group;
    if (!group) return null;
    const rc = this.raycaster;
    rc.setFromCamera(ndc, camera);
    rc.far = RAYCASTER_FAR;
    const vertexMeshes = group.children.filter((c) =>
      c.name.startsWith("polygon-vertex-"),
    );
    const hits = rc.intersectObjects(vertexMeshes, false);
    const index = hits[0]?.object.userData.vertexIndex;
    return typeof index === "number" ? index : null;
  }

  isNearFirstVertex(
    screenX: number,
    screenY: number,
    camera: THREE.Camera,
    rendererElement: HTMLCanvasElement,
  ): boolean {
    const verts = this.vertices;
    if (verts.length < 3) return false;

    const first = verts[0].clone();
    first.y += 2;
    first.project(camera);

    const rect = rendererElement.getBoundingClientRect();
    const sx = (first.x * 0.5 + 0.5) * rect.width;
    const sy = (-first.y * 0.5 + 0.5) * rect.height;

    const dx = screenX - rect.left - sx;
    const dy = screenY - rect.top - sy;
    return Math.sqrt(dx * dx + dy * dy) < POLYGON_CLOSE_THRESHOLD_PX;
  }

  getEdgeInsertIndex(
    screenX: number,
    screenY: number,
    camera: THREE.Camera,
    rendererElement: HTMLCanvasElement,
  ): number | null {
    const verts = this.vertices;
    if (!this.closed || verts.length < 3) return null;

    const rect = rendererElement.getBoundingClientRect();
    const point = new THREE.Vector2(screenX - rect.left, screenY - rect.top);
    let bestIndex: number | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;

    const toScreen = (vertex: THREE.Vector3) => {
      const projected = vertex.clone();
      projected.y += 2;
      projected.project(camera);
      return new THREE.Vector2(
        (projected.x * 0.5 + 0.5) * rect.width,
        (-projected.y * 0.5 + 0.5) * rect.height,
      );
    };

    for (let i = 0; i < verts.length; i++) {
      const start = toScreen(verts[i]);
      const end = toScreen(verts[(i + 1) % verts.length]);
      const distance = pointToSegmentDistance(point, start, end);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = i;
      }
    }

    return bestDistance <= POLYGON_EDGE_INSERT_THRESHOLD ? bestIndex : null;
  }

  // ── Visual rebuild ────────────────────────────────────────────────────────

  rebuild() {
    const scene = this.scene;
    const group = this.group;
    if (!scene || !group) return;

    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      disposeObjectContent(child);
    }
    this.previewLine = null;

    const verts = this.vertices;
    if (verts.length === 0) return;

    const VERTEX_COLOR = 0xffffff;
    const VERTEX_HOVER_COLOR = 0xffffff;
    const LINE_COLOR = 0xffffff;
    const {
      terrainHeightOffset,
      flattenTerrain,
      terrainTextureType,
      terrainPlainColor,
      editorPhase,
    } = this.config;
    const groundY = (averageVertexHeight(verts) ?? 0) + terrainHeightOffset;

    if (!this.closed) {
      const dotGeo = new THREE.SphereGeometry(1.5, 12, 8);
      const firstDotMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        depthTest: false,
      });

      verts.forEach((v, i) => {
        const isHovered = this.hoverVertexIndex === i;
        const dotMat = new THREE.MeshBasicMaterial({
          color: isHovered
            ? VERTEX_HOVER_COLOR
            : i === 0
              ? 0xffffff
              : VERTEX_COLOR,
          depthTest: false,
        });
        const dot = new THREE.Mesh(
          dotGeo,
          i === 0 && !isHovered ? firstDotMat : dotMat,
        );
        dot.position.copy(v);
        dot.position.y += 2;
        if (isHovered) dot.scale.setScalar(1.35);
        dot.renderOrder = 999;
        dot.name = `polygon-vertex-${i}`;
        dot.userData.vertexIndex = i;
        group.add(dot);
      });

      if (verts.length >= 2) {
        const linePoints = verts.map(
          (v) => new THREE.Vector3(v.x, v.y + 2, v.z),
        );
        const lineGeo = new THREE.BufferGeometry().setFromPoints(linePoints);
        const lineMat = new THREE.LineBasicMaterial({
          color: LINE_COLOR,
          depthTest: false,
          linewidth: 2,
        });
        const line = new THREE.Line(lineGeo, lineMat);
        line.renderOrder = 998;
        group.add(line);
      }
    }

    if (this.closed && verts.length >= 3) {
      if (flattenTerrain) {
        const contour = verts.map((v) => new THREE.Vector2(v.x, v.z));
        const triangles = ShapeUtils.triangulateShape(contour, []);
        const positions: number[] = [];
        triangles.forEach((tri) =>
          tri.forEach((idx) => {
            const v = verts[idx];
            positions.push(v.x, groundY, v.z);
          }),
        );

        if (positions.length > 0) {
          const flatGeo = new THREE.BufferGeometry();
          flatGeo.setAttribute(
            "position",
            new THREE.Float32BufferAttribute(positions, 3),
          );
          flatGeo.computeVertexNormals();

          const posArray = flatGeo.getAttribute("position");
          const uvs: number[] = [];
          let minX = Infinity,
            minZ = Infinity;
          for (let i = 0; i < posArray.count; i++) {
            const px = posArray.getX(i);
            const pz = posArray.getZ(i);
            if (px < minX) minX = px;
            if (pz < minZ) minZ = pz;
          }
          const worldScale = terrainTextureType === "concrete" ? 2.4 : 3.2;
          for (let i = 0; i < posArray.count; i++) {
            uvs.push(
              (posArray.getX(i) - minX) / worldScale,
              (posArray.getZ(i) - minZ) / worldScale,
            );
          }
          flatGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));

          let flatMat: THREE.Material;
          if (terrainTextureType !== "plain") {
            let tex = this.textureCache.get(terrainTextureType);
            if (!tex) {
              tex =
                terrainTextureType === "grass"
                  ? createGrassTexture()
                  : createConcreteTexture();
              this.textureCache.set(terrainTextureType, tex);
            }
            tex.repeat.set(1, 1);
            flatMat = new THREE.MeshStandardMaterial({
              map: tex,
              side: THREE.DoubleSide,
              polygonOffset: true,
              polygonOffsetFactor: -2,
              polygonOffsetUnits: -2,
              roughness: 1.0,
              metalness: 0.0,
              envMapIntensity: 0.0,
            });
          } else {
            flatMat = new THREE.MeshStandardMaterial({
              color: terrainPlainColor,
              side: THREE.DoubleSide,
              polygonOffset: true,
              polygonOffsetFactor: -2,
              polygonOffsetUnits: -2,
              roughness: 0.9,
              metalness: 0.0,
            });
          }
          const flatMesh = new THREE.Mesh(flatGeo, flatMat);
          flatMesh.renderOrder = 996;
          group.add(flatMesh);
        }
      }

      // Closed outline during editing
      if (verts.length >= 2 && editorPhase === "drawing_polygon") {
        const loopPoints = [
          ...verts.map((v) => new THREE.Vector3(v.x, v.y + 2, v.z)),
          new THREE.Vector3(verts[0].x, verts[0].y + 2, verts[0].z),
        ];
        const loopGeo = new THREE.BufferGeometry().setFromPoints(loopPoints);
        const loopMat = new THREE.LineBasicMaterial({
          color: LINE_COLOR,
          depthTest: false,
        });
        const loopLine = new THREE.Line(loopGeo, loopMat);
        loopLine.renderOrder = 998;
        group.add(loopLine);
      }
    }
  }

  dispose() {
    const group = this.group;
    if (group) {
      this.scene.remove(group);
      while (group.children.length > 0) {
        const child = group.children[0];
        group.remove(child);
        disposeObjectContent(child);
      }
      this.group = null;
    }
    this.textureCache.clear();
  }

  // ── Private ───────────────────────────────────────────────────────────────

  private _removePreviewLine() {
    if (this.previewLine && this.group) {
      this.group.remove(this.previewLine);
      disposeObjectContent(this.previewLine);
      this.previewLine = null;
    }
  }

  private _emitChange() {
    this.dispatchEvent(new Event("change"));
  }

  private _emitGroundHeight() {
    const avg = averageVertexHeight(this.vertices);
    const height = avg !== null ? avg + this.config.terrainHeightOffset : null;
    this.dispatchEvent(
      Object.assign(new Event("groundHeightChange"), { height }),
    );
  }
}
