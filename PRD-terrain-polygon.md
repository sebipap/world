# PRD: Terrain Polygon Feature

## Problem

Positioning a building on photogrammetric terrain (Google 3D Tiles) requires the user to define **where** the building sits and **at what elevation**. The previous approach — click-to-place plus sliders for scale/rotation/height — was imprecise and unintuitive. The terrain is irregular, elevations vary across a building footprint, and there was no way to indicate the area of interest or define a ground plane.

## Purpose of the Terrain Polygon

The terrain polygon serves three roles:

1. **Visual reference** — marks the area of interest on the terrain so the user has spatial context when positioning the building.
2. **Ground plane definition** — the polygon's vertex heights define the elevation at which the building sits. In "flatten" mode, a virtual surface replaces the visible terrain within the polygon.
3. **Placement anchor** — the polygon centroid is the default position for a newly loaded building model.

## Current State (MVP — implemented)

### What exists today

- **Drawing mode**: User enters `drawing_polygon` phase. Camera switches to orthographic top-down. OrbitControls locked to pan + zoom only (no rotation).
- **Adding vertices**: Left-click on terrain raycasts against Google 3D Tiles and adds a `Vector3` vertex.
- **Preview line**: A dashed line from the last vertex to the cursor updates on pointer move.
- **Closing**: Click near the first vertex (within 12px screen distance) or double-click with 3+ vertices.
- **Visuals**: White sphere on first vertex, mint spheres on others. Solid mint lines connecting edges. Semi-transparent mint fill (using `ShapeGeometry` on the XZ projection at average vertex Y).
- **Data**: Vertices stored as `Vector3[]` in `polygonVerticesRef`. Closed state in `polygonClosedRef`.
- **Clearing**: `clearPolygon()` removes all visuals and resets state.
- **Integration**: After closing, the user can click "Continue" to move to `placing_building` phase. The building model is centered on the polygon centroid.

### What does NOT exist yet

- Editing vertices after placement (move, delete, insert)
- Per-vertex height editing
- Flatten/unflatten toggle (virtual ground plane mesh)
- Undo/redo for vertex placement
- Snapping or alignment aids
- Polygon area/perimeter display
- Persistence (polygon is lost on page reload)

## Full Feature Spec

### P0 — Core (MVP+)

These are the minimum additions needed for the polygon to be functionally useful beyond a visual marker.

#### 1. Vertex editing after close

| Aspect | Detail |
|---|---|
| **Move vertex** | In `drawing_polygon` or a new `editing_polygon` sub-phase, click-drag an existing vertex sphere to reposition it on the terrain (raycast to get new XZ + Y). |
| **Delete vertex** | Right-click a vertex to remove it (minimum 3 vertices must remain). Rebuild visuals. |
| **Insert vertex** | Click on a polygon edge to insert a new vertex at that point, splitting the edge. |
| **UX** | Vertex spheres highlight on hover (color change or scale-up). Cursor changes to `grab` when hovering a vertex. |

#### 2. Undo during drawing

| Aspect | Detail |
|---|---|
| **Undo last vertex** | Press `Ctrl+Z` / `Cmd+Z` to remove the last-added vertex while drawing (before close). |
| **Redo** | Press `Ctrl+Shift+Z` / `Cmd+Shift+Z` to re-add. |
| **Scope** | Undo only applies to vertex additions within the current drawing session. Does not undo close. |

#### 3. Ground plane elevation (flat)

| Aspect | Detail |
|---|---|
| **Default height** | When the polygon closes, compute the average Y of all vertices. This is the building's ground plane. |
| **Height used for** | `wrapper.position.y` is set to this value when placing the building at the polygon centroid. |
| **Display** | Show the computed elevation value in the UI (e.g., "Ground: 42.3 m"). |

### P1 — Ground Plane

These make the polygon actually define the surface the building sits on.

#### 4. Flatten toggle

| Aspect | Detail |
|---|---|
| **Toggle** | A switch/checkbox in the UI: "Flatten terrain". Default OFF. |
| **When ON** | Render a solid mesh filling the polygon at the ground plane height. The mesh should: use a neutral material (matte gray or semi-transparent), render on top of the terrain (`depthTest: true`, `polygonOffset` to avoid z-fighting), be lit by the scene lights. |
| **When OFF** | Only the polygon outline and fill overlay are shown (current behavior). |
| **Mesh construction** | Triangulate the polygon using `earcut` (available as a Three.js dependency). Create a `BufferGeometry` with the triangulated faces. Position at the flat ground plane Y. |

#### 5. Per-vertex height editing

| Aspect | Detail |
|---|---|
| **Auto-sample** | On polygon close, raycast downward at each vertex to sample actual terrain elevation. Set each `vertex.y` to the terrain hit Y. |
| **Manual adjust** | In a perspective/iso view, select a vertex and drag it vertically (constrained to Y axis only). Visual: a vertical "post" line from terrain surface to the vertex. |
| **Interpolated ground plane** | When flatten is ON with varying vertex heights, the fill mesh uses per-vertex Y values. The building's Y at any XZ point is computed via barycentric interpolation within the triangulated polygon. |
| **UX consideration** | This is a power-user feature. The flat (average Y) mode should remain the default. Per-vertex editing is an opt-in refinement. |

### P2 — Polish & Advanced

#### 6. Snap and alignment aids

| Aspect | Detail |
|---|---|
| **Edge snapping** | When drawing, snap new vertices to align with existing edges (parallel/perpendicular) when within a threshold. Show dashed guide lines. |
| **Angle display** | Show the angle at each vertex when drawing. |
| **Grid snap** | Optional grid snap (configurable grid size in meters). |

#### 7. Polygon metrics display

| Aspect | Detail |
|---|---|
| **Area** | Compute and display the polygon area in m^2 (using the shoelace formula on XZ projection). |
| **Perimeter** | Sum of edge lengths. |
| **Edge lengths** | Show length labels on each edge (rendered as sprite text or HTML overlay). |
| **Location** | When available, display as "top-left" overlay in the editor panel. |

#### 8. Multiple polygons

| Aspect | Detail |
|---|---|
| **Use case** | Define separate terrain areas for multiple buildings or building + landscape features. |
| **Selection** | Click a polygon to select it. Selected polygon shown with brighter outline. |
| **Per-polygon flatten** | Each polygon can independently have flatten ON/OFF. |

#### 9. Persistence

| Aspect | Detail |
|---|---|
| **Local storage** | Save polygon vertices + settings to `localStorage` keyed by location (lat/lon). |
| **Export** | Export polygon as GeoJSON (converting from ECEF/local coords back to WGS84 lat/lon). |
| **Import** | Import a GeoJSON polygon to define the terrain area. |

## Technical Constraints

- **Raycasting dependency**: Vertex placement depends on Google 3D Tiles being loaded at that location. If tiles haven't streamed yet, the raycast returns no hit. The UI should indicate "waiting for terrain" and retry or queue the vertex.
- **Coordinate system**: All vertex positions are in the local Three.js coordinate system (ECEF-transformed so the target lat/lon is at the origin with Y-up). Converting back to WGS84 for export requires the inverse of `applyEarthTransform`.
- **Performance**: Polygon visuals use `depthTest: false` and high `renderOrder` to always render on top. This is acceptable for a single polygon with <100 vertices but would need optimization for multiple large polygons.
- **OrbitControls camera swap**: The current implementation swaps `controls.object` between perspective and ortho cameras. OrbitControls handles this but the zoom property semantics differ between camera types. The ortho frustum is resized on zoom, not the camera position.

## Out of Scope

- Curved/arc polygon edges
- Holes in polygons (inner cutouts)
- Terrain modification (actually deforming the Google Tiles geometry)
- 3D polygon extrusion (walls/volumes)
