/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SCENE_BACKGROUND_COLOR?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
