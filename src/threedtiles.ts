// Thin bridge that imports only the pieces needed by this app.
// @ts-expect-error Local vendored module does not ship TypeScript declarations.
export { OGC3DTile, getOGC3DTilesCopyrightInfo } from "../threedtiles/src/tileset/OGC3DTile.js";
// @ts-expect-error Local vendored module does not ship TypeScript declarations.
export { TileLoader } from "../threedtiles/src/tileset/TileLoader.js";
