import * as THREE from "three";

import { DEG2RAD, WGS84_A, WGS84_E2 } from "@/constants";

type EarthTransformTarget = {
  matrix: THREE.Matrix4;
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  scale: THREE.Vector3;
  updateMatrices?: () => void;
};

export function llhToCartesian(
  longitude: number,
  latitude: number,
  height: number,
) {
  const lon = longitude * DEG2RAD;
  const lat = latitude * DEG2RAD;
  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);
  const sinLon = Math.sin(lon);
  const cosLon = Math.cos(lon);
  const n = WGS84_A / Math.sqrt(1 - WGS84_E2 * sinLat * sinLat);
  const nph = n + height;

  return new THREE.Vector3(
    nph * cosLat * cosLon,
    nph * cosLat * sinLon,
    ((1 - WGS84_E2) * n + height) * sinLat,
  );
}

export function applyEarthTransform(
  tiles: EarthTransformTarget,
  longitude: number,
  latitude: number,
  height: number,
) {
  const cartesian = llhToCartesian(longitude, latitude, height);
  const quat = new THREE.Quaternion();
  quat.setFromUnitVectors(
    cartesian.clone().normalize(),
    new THREE.Vector3(0, 1, 0),
  );

  const rotation = new THREE.Matrix4().makeRotationFromQuaternion(quat);
  const translation = new THREE.Matrix4().makeTranslation(
    -cartesian.x,
    -cartesian.y,
    -cartesian.z,
  );

  tiles.matrix.multiplyMatrices(rotation, translation);
  tiles.matrix.decompose(tiles.position, tiles.quaternion, tiles.scale);
  tiles.updateMatrices?.();
}

export function formatBytes(bytes?: number) {
  if (!bytes) return "0 B";

  const units = ["B", "KB", "MB", "GB"];
  const value = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1,
  );
  const size = bytes / 1024 ** value;
  return `${size.toFixed(size >= 10 || value === 0 ? 0 : 1)} ${units[value]}`;
}

export function getFileMaps(modelFile: File | null, supportFiles: File[]) {
  const supportMap = new Map<string, File>();

  supportFiles.forEach((file) => {
    supportMap.set(file.name, file);
    supportMap.set(`./${file.name}`, file);
  });

  if (modelFile) {
    supportMap.set(modelFile.name, modelFile);
    supportMap.set(`./${modelFile.name}`, modelFile);
  }

  return supportMap;
}
