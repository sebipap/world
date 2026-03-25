# three-js-gltf-previewer

## JR developer onboarding

This repo is a Vite + React + TypeScript app that lets a user:

- pick a real-world location with Google Maps
- stream Google 3D Tiles terrain into a Three.js scene
- upload a `.glb` or `.gltf` model
- place and adjust that model on terrain
- save camera scenes and export images
- generate an AI-edited render overlay through fal.ai

If you are new to the team, the main thing to know is that this is **not** a typical CRUD app. The hard part of the codebase is the boundary between React state and the long-lived Three.js engine.

## Current repo health

Verified on **March 24, 2026**:

- `npm run build` succeeds
- production bundle is large: the main JS output is about `2.4 MB` minified and Vite reports a chunk-size warning
- there are **no app-level test scripts** in `package.json`
- there is **no lint script** yet

## What you need before you can work here

### 1. Node / npm

Use the repo with the existing `package-lock.json` and install dependencies with:

```bash
npm install
```

### 2. Environment variables

The app expects these Vite env vars:

- `VITE_GOOGLE_MAPS_API_KEY`
- `VITE_FAL_KEY`
- `VITE_SCENE_BACKGROUND_COLOR` (optional visual default)

Recommended setup:

1. create a local `.env`
2. ask the team for the current values
3. do not hardcode keys anywhere in source

### 3. The local `threedtiles` dependency

This project depends on:

```json
"@jdultra/threedtiles": "file:threedtiles"
```

Important: the `threedtiles/` folder is currently ignored by git. That means a fresh clone may **not** be runnable unless that folder already exists on your machine.

If install/build fails around `@jdultra/threedtiles`, ask the team:

- where the expected local copy comes from
- whether we should vendor it properly
- whether we should switch to a registry or git-based dependency instead

That is the biggest onboarding trap in this repo right now.

## Daily dev commands

```bash
npm run dev
npm run build
npm run preview
```

There are currently no first-class commands for:

- tests
- linting
- formatting

## Product flow

The user flow is basically:

1. choose a location
2. load terrain
3. upload a model
4. place the model on the terrain
5. tweak environment / camera
6. save scenes
7. optionally generate an AI render

The wizard states in code are:

- `location`
- `upload`
- `scene`

## Repo map

### App shell

- `src/App.tsx`
  - the main orchestrator
  - owns a lot of UI state and wires React to the engine
- `src/components/AppSidebar.tsx`
  - the main editor UI
  - location, model, environment, scenes, camera, and performance controls

### Engine layer

- `src/hooks/useSceneEngine.ts`
  - creates and owns one `SceneEngine` instance for the app lifetime
  - exposes reactive slices back to React
- `src/engine/SceneEngine.ts`
  - the heart of the app
  - renderer, scene, cameras, controls, lighting, post-processing, model lifecycle, placement, capture, transitions
- `src/engine/TileManager.ts`
  - Google 3D Tiles loading, terrain freeze state, terrain height queries, tile material normalization
- `src/engine/CameraManager.ts`
  - perspective/ortho switching, fly mode, saved-scene transitions
- `src/engine/GizmoTool.ts`
  - custom transform gizmo for placement
- `src/engine/PlacementControls.ts`
  - wraps `TransformControls` during model placement

### Hooks and helpers

- `src/hooks/useHdriSettings.ts`
  - environment, fog, bloom, exposure, linked sun/HDRI rotation
- `src/hooks/useSavedScenes.ts`
  - in-memory saved scene management
- `src/hooks/useAiEdit.ts`
  - fal.ai image edit flow
- `src/lib/geo.ts`
  - lat/lon/height math and GLTF support-file URL mapping
- `src/lib/scene.ts`
  - disposal helpers and some geometry utilities

### Files that look active but are not in the main flow today

These are worth knowing about so you do not assume they are already shipped:

- `src/engine/PolygonTool.ts`
- `src/engine/TerrainMaskSystem.ts`
- `src/engine/ViewportManager.ts`
- `src/components/steps/TerrainStep.tsx`
- `src/components/TerrainSettingsContent.tsx`
- `src/hooks/useTerrainSettings.ts`
- `src/hooks/useMaterialSettings.ts`
- `src/lib/materials.ts`

Some of these look like work-in-progress or future-facing systems rather than current product-critical paths.

## How the architecture works

### Mental model

React is the control panel.

`SceneEngine` is the running machine.

That split matters because Three.js objects are stateful, imperative, and expensive to recreate. The app handles this by creating one engine instance and pushing settings into it over time.

### The important boundary

The cleanest pattern in the repo is:

- React owns form state and workflow state
- the engine owns WebGL, cameras, scene graph, tiles, and frame loop
- hooks/effects push React state into engine methods
- the engine emits narrow state back to React through callbacks

If you change this boundary carelessly, bugs tend to show up as:

- stale closures
- controls breaking after a re-render
- duplicated WebGL resources
- leaking textures / geometries
- “works once, then stops” behavior

### Typical change examples

If you are adding:

- a new sidebar toggle: React state + effect that calls an engine method
- a new rendering behavior: engine implementation first, then UI hook-up
- a new saved scene field: update the `SavedScene` type, save/apply/restore paths, and UI together

## Things that are actually smart here

These are good patterns already in the repo and worth preserving:

- **Long-lived engine instance.**
  `useSceneEngine` creates `SceneEngine` once and avoids re-instantiating WebGL state on normal React updates.

- **Explicit engine public API.**
  A lot of complexity is hidden behind methods like `applyHdriSettings`, `applySceneImmediate`, `saveCurrentScene`, and `enterPlacingBuilding`.

- **Good disposal mindset.**
  There is real effort to dispose textures, materials, geometry, controls, and object contents instead of pretending the browser will handle it.

- **Stable callback refs for async boundaries.**
  The code uses refs in places like scene transitions and async AI flows to avoid stale callback bugs.

- **Reasonable subsystem split.**
  Camera behavior, tile streaming, gizmo behavior, and placement controls are broken into separate files instead of all living inside one render loop.

- **Practical GLTF support-file mapping.**
  `getFileMaps()` plus `GLTFLoader.manager.setURLModifier()` is a smart way to resolve local file references.

- **Terrain-specific camera safety.**
  The engine clamps the camera above terrain and tracks terrain height instead of treating the world as flat.

- **Post-processing is switchable.**
  AO, bloom, tone mapping, anti-aliasing, and shadows are modeled as feature flags instead of being hardcoded forever.

## Things that should be improved

These are not “the repo is bad” notes. They are the clearest places where future work will pay off.

### 1. The onboarding story is fragile

- the app depends on a git-ignored local package: `threedtiles/`
- the app depends on external API keys
- there was no root README before this doc

This should become a reproducible setup, not tribal knowledge.

### 2. A few files are getting too big

Large files are not automatically wrong, but these are hard to hold in your head:

- `src/App.tsx` about `629` lines
- `src/components/AppSidebar.tsx` about `1242` lines
- `src/engine/SceneEngine.ts` about `1222` lines

This increases the chance that a “small change” breaks something far away.

### 3. Missing quality rails

Right now we do not have:

- app tests
- rendering smoke tests
- lint script
- formatting script
- CI checks described in-repo

That means confidence depends too much on manual clicking.

### 4. Some features appear partially wired

There are terrain/material/polygon-related modules in the repo that are not clearly part of the current main flow. That creates ambiguity for new developers:

- is this feature active?
- is it abandoned?
- should I build on it or ignore it?

We should either wire these paths up fully or document them as experimental.

### 5. Support-file UX for `.gltf` looks incomplete

`App.tsx` has `supportFiles` state and GLTF URL remapping logic, which suggests multi-file GLTF support was planned. But the visible sidebar upload flow appears to only expose the main model file.

That is a mismatch between underlying capability and actual UI.

### 6. Secrets / dependency handling should be cleaner

- API keys should stay local and be documented through an example env file
- the local `file:threedtiles` dependency should be made reproducible

### 7. Bundle size should be watched

The current production build succeeds, but the main JS bundle is large enough for Vite to warn. This is probably acceptable during active prototyping, but we should eventually review:

- code splitting
- what really needs to ship on first load
- whether heavy editor-only features can load later

## What I would tell a junior dev to be careful with

- Do not recreate the Three.js engine inside normal React render paths.
- Be cautious with `useEffect` dependencies when the effect talks to the engine.
- When touching camera logic, test perspective, ortho, fly mode, and saved scene restore.
- When touching model placement, test both fresh upload and re-entering placement mode.
- When touching terrain loading, test both “still loading” and “frozen” states.
- When touching render/export behavior, test capture, saved scene thumbnails, and overlay behavior together.
- If you add new Three.js objects, also think about disposal.

## Good first tasks for a junior dev

If you are new, these are safer wins than rewriting engine internals:

- add an `.env.example`
- add a real setup section for the `threedtiles` dependency
- add lint and format scripts
- add one or two smoke tests around the sidebar workflow
- split `AppSidebar` into smaller sections
- document experimental vs shipped modules
- expose support-file upload for `.gltf` if that is still a product goal

## How to contribute safely

A good workflow for changes in this repo:

1. understand whether the change belongs in React state, engine state, or both
2. make the smallest possible change in one layer first
3. test the full user flow manually
4. run `npm run build`
5. note any camera/placement/terrain regressions in your PR

## If something is broken and you are stuck

Start with these questions:

- Is the engine created and mounted?
- Did the required env vars load?
- Is `threedtiles/` present locally?
- Are we in the expected wizard step?
- Did a React effect stop pushing state into the engine?
- Did a camera/control mode change without restoring the right control state?

If you can answer those six questions, you can usually narrow the bug down pretty fast.

## Team note

This codebase has real complexity, but it also has good instincts in it. The engine separation, disposal care, and subsystem boundaries are all solid foundations. The next step is less about “rewriting everything” and more about making the repo easier to set up, safer to change, and clearer about what is production path versus work in progress.
