import * as THREE from "three";

import { ACES_COMPENSATION_FACTOR } from "@/constants";

export const makePrng = (seed: number) => {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
};

export const darken = (value: number, factor: number) =>
  Math.min(255, Math.max(0, Math.round(value / factor)));

export const seamlessValueNoise = (
  size: number,
  gridCells: number,
  rand: () => number,
): Float32Array => {
  const grid = new Float32Array(gridCells * gridCells);
  for (let index = 0; index < gridCells * gridCells; index += 1) {
    grid[index] = rand();
  }

  const output = new Float32Array(size * size);
  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      const gx = (px / size) * gridCells;
      const gy = (py / size) * gridCells;
      const ix = Math.floor(gx) % gridCells;
      const iy = Math.floor(gy) % gridCells;
      const fx = gx - Math.floor(gx);
      const fy = gy - Math.floor(gy);
      const ux = fx * fx * (3 - 2 * fx);
      const uy = fy * fy * (3 - 2 * fy);
      const ix1 = (ix + 1) % gridCells;
      const iy1 = (iy + 1) % gridCells;
      const a = grid[iy * gridCells + ix];
      const b = grid[iy * gridCells + ix1];
      const c = grid[iy1 * gridCells + ix];
      const d = grid[iy1 * gridCells + ix1];
      output[py * size + px] =
        a +
        ux * (b - a) +
        uy * ((c + ux * (d - c)) - (a + ux * (b - a)));
    }
  }

  return output;
};

export const drawTiledEllipse = (
  ctx: CanvasRenderingContext2D,
  size: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  angle: number,
  color: string,
  alpha: number,
) => {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;

  for (let dx = -1; dx <= 1; dx += 1) {
    for (let dy = -1; dy <= 1; dy += 1) {
      ctx.beginPath();
      ctx.ellipse(
        cx + dx * size,
        cy + dy * size,
        rx,
        ry,
        angle,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  }

  ctx.restore();
};

export const createConcreteTexture = (): THREE.CanvasTexture => {
  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Unable to create concrete texture canvas context.");
  }

  const rand = makePrng(42);
  const noise1 = seamlessValueNoise(size, 4, makePrng(101));
  const noise2 = seamlessValueNoise(size, 8, makePrng(102));
  const imageData = ctx.createImageData(size, size);
  const pixels = imageData.data;

  for (let index = 0; index < size * size; index += 1) {
    const noise = noise1[index] * 0.65 + noise2[index] * 0.35;
    const perceived = 138 + Math.round(noise * 20) - 10;
    const red = darken(
      Math.min(255, perceived + 4),
      ACES_COMPENSATION_FACTOR,
    );
    const green = darken(
      Math.min(255, perceived + 2),
      ACES_COMPENSATION_FACTOR,
    );
    const blue = darken(
      Math.min(255, perceived - 4),
      ACES_COMPENSATION_FACTOR,
    );
    const grain = Math.floor((rand() - 0.5) * 12);

    pixels[index * 4] = Math.min(255, Math.max(0, red + grain));
    pixels[index * 4 + 1] = Math.min(255, Math.max(0, green + grain - 1));
    pixels[index * 4 + 2] = Math.min(255, Math.max(0, blue + grain - 2));
    pixels[index * 4 + 3] = 255;
  }

  ctx.putImageData(imageData, 0, 0);

  for (let index = 0; index < 10; index += 1) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rx = 60 + rand() * 140;
    const ry = 40 + rand() * 110;
    const angle = rand() * Math.PI;
    const bright = rand() > 0.5 ? 1 : -1;
    const base = 148 + bright * Math.floor(rand() * 16);
    const red = darken(
      Math.min(255, base + 4),
      ACES_COMPENSATION_FACTOR,
    );
    const green = darken(
      Math.min(255, base + 2),
      ACES_COMPENSATION_FACTOR,
    );
    const blue = darken(
      Math.min(255, base - 4),
      ACES_COMPENSATION_FACTOR,
    );

    drawTiledEllipse(
      ctx,
      size,
      cx,
      cy,
      rx,
      ry,
      angle,
      `rgb(${red},${green},${blue})`,
      0.12 + rand() * 0.12,
    );
  }

  for (let index = 0; index < 6; index += 1) {
    drawTiledEllipse(
      ctx,
      size,
      rand() * size,
      rand() * size,
      18 + rand() * 55,
      10 + rand() * 28,
      rand() * Math.PI,
      `rgb(${darken(38, ACES_COMPENSATION_FACTOR)},${darken(36, ACES_COMPENSATION_FACTOR)},${darken(32, ACES_COMPENSATION_FACTOR)})`,
      0.18 + rand() * 0.16,
    );
  }

  const slabCols = 8;
  const slabRows = 8;
  const slabWidth = size / slabCols;
  const slabHeight = size / slabRows;

  ctx.save();
  ctx.strokeStyle = `rgba(${darken(38, ACES_COMPENSATION_FACTOR)},${darken(36, ACES_COMPENSATION_FACTOR)},${darken(30, ACES_COMPENSATION_FACTOR)},0.75)`;
  ctx.lineWidth = 1.4;

  for (let col = 0; col <= slabCols; col += 1) {
    const x = col * slabWidth;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, size);
    ctx.stroke();
  }

  for (let row = 0; row <= slabRows; row += 1) {
    const y = row * slabHeight;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }

  ctx.restore();

  for (let row = 0; row < slabRows; row += 1) {
    for (let col = 0; col < slabCols; col += 1) {
      if (rand() >= 0.38) continue;

      const shift = Math.floor((rand() - 0.5) * 26);
      const base = 148 + shift;
      const red = darken(
        Math.min(255, Math.max(100, base + 4)),
        ACES_COMPENSATION_FACTOR,
      );
      const green = darken(
        Math.min(255, Math.max(100, base + 2)),
        ACES_COMPENSATION_FACTOR,
      );
      const blue = darken(
        Math.min(255, Math.max(90, base - 4)),
        ACES_COMPENSATION_FACTOR,
      );

      ctx.save();
      ctx.globalAlpha = 0.18 + rand() * 0.18;
      ctx.fillStyle = `rgb(${red},${green},${blue})`;
      ctx.fillRect(
        col * slabWidth + 1,
        row * slabHeight + 1,
        slabWidth - 2,
        slabHeight - 2,
      );
      ctx.restore();
    }
  }

  ctx.save();
  ctx.strokeStyle = `rgba(${darken(46, ACES_COMPENSATION_FACTOR)},${darken(44, ACES_COMPENSATION_FACTOR)},${darken(40, ACES_COMPENSATION_FACTOR)},0.5)`;
  ctx.lineWidth = 0.6;

  for (let index = 0; index < 16; index += 1) {
    const cx = rand() * size;
    const cy = rand() * size;

    ctx.save();
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        ctx.beginPath();
        ctx.moveTo(cx + dx * size, cy + dy * size);

        let tx = cx;
        let ty = cy;
        for (let step = 0; step < 5; step += 1) {
          tx += (rand() - 0.5) * 35;
          ty += (rand() - 0.5) * 35;
          ctx.lineTo(tx + dx * size, ty + dy * size);
        }

        ctx.stroke();
      }
    }
    ctx.restore();
  }

  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 1);
  texture.anisotropy = 8;
  return texture;
};

export const createGrassTexture = (): THREE.CanvasTexture => {
  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Unable to create grass texture canvas context.");
  }

  const rand = makePrng(77);
  const noise1 = seamlessValueNoise(size, 3, makePrng(201));
  const noise2 = seamlessValueNoise(size, 7, makePrng(202));
  const noise3 = seamlessValueNoise(size, 18, makePrng(203));
  const imageData = ctx.createImageData(size, size);
  const pixels = imageData.data;

  for (let index = 0; index < size * size; index += 1) {
    const noise =
      noise1[index] * 0.55 + noise2[index] * 0.3 + noise3[index] * 0.15;
    const perceivedRed = Math.round(50 + noise * 58);
    const perceivedGreen = Math.round(72 + noise * 46);
    const perceivedBlue = Math.round(30 + noise * 14);
    const grain = Math.floor((rand() - 0.5) * 14);

    pixels[index * 4] = Math.min(
      255,
      Math.max(0, darken(perceivedRed, ACES_COMPENSATION_FACTOR) + grain),
    );
    pixels[index * 4 + 1] = Math.min(
      255,
      Math.max(
        0,
        darken(perceivedGreen, ACES_COMPENSATION_FACTOR) +
          Math.floor(grain * 1.1),
      ),
    );
    pixels[index * 4 + 2] = Math.min(
      255,
      Math.max(
        0,
        darken(perceivedBlue, ACES_COMPENSATION_FACTOR) +
          Math.floor(grain * 0.5),
      ),
    );
    pixels[index * 4 + 3] = 255;
  }

  ctx.putImageData(imageData, 0, 0);

  for (let index = 0; index < 10; index += 1) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rx = 50 + rand() * 130;
    const ry = 40 + rand() * 100;

    drawTiledEllipse(
      ctx,
      size,
      cx,
      cy,
      rx,
      ry,
      rand() * Math.PI,
      `rgb(${darken(52 + Math.floor(rand() * 14), ACES_COMPENSATION_FACTOR)},${darken(74 + Math.floor(rand() * 18), ACES_COMPENSATION_FACTOR)},${darken(30 + Math.floor(rand() * 10), ACES_COMPENSATION_FACTOR)})`,
      0.18 + rand() * 0.16,
    );
  }

  for (let index = 0; index < 8; index += 1) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rx = 40 + rand() * 110;
    const ry = 30 + rand() * 80;

    drawTiledEllipse(
      ctx,
      size,
      cx,
      cy,
      rx,
      ry,
      rand() * Math.PI,
      `rgb(${darken(105 + Math.floor(rand() * 18), ACES_COMPENSATION_FACTOR)},${darken(115 + Math.floor(rand() * 16), ACES_COMPENSATION_FACTOR)},${darken(42 + Math.floor(rand() * 10), ACES_COMPENSATION_FACTOR)})`,
      0.16 + rand() * 0.14,
    );
  }

  const earthRed = darken(118, ACES_COMPENSATION_FACTOR);
  const earthGreen = darken(102, ACES_COMPENSATION_FACTOR);
  const earthBlue = darken(68, ACES_COMPENSATION_FACTOR);

  for (let index = 0; index < 2; index += 1) {
    const cx = rand() * size;
    const cy = rand() * size;
    const length = 180 + rand() * 220;
    const pathAngle = rand() * Math.PI;
    const x2 = cx + Math.cos(pathAngle) * length;
    const y2 = cy + Math.sin(pathAngle) * length;
    const mx = (cx + x2) / 2 + (rand() - 0.5) * 80;
    const my = (cy + y2) / 2 + (rand() - 0.5) * 80;

    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        const offsetX = dx * size;
        const offsetY = dy * size;
        const gradient = ctx.createLinearGradient(
          cx + offsetX,
          cy + offsetY,
          x2 + offsetX,
          y2 + offsetY,
        );

        gradient.addColorStop(0, `rgba(${earthRed},${earthGreen},${earthBlue},0)`);
        gradient.addColorStop(
          0.25,
          `rgba(${earthRed},${earthGreen},${earthBlue},0.28)`,
        );
        gradient.addColorStop(
          0.75,
          `rgba(${earthRed},${earthGreen},${earthBlue},0.28)`,
        );
        gradient.addColorStop(1, `rgba(${earthRed},${earthGreen},${earthBlue},0)`);

        ctx.save();
        ctx.strokeStyle = gradient;
        ctx.lineWidth = 16 + rand() * 18;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(cx + offsetX, cy + offsetY);
        ctx.quadraticCurveTo(mx + offsetX, my + offsetY, x2 + offsetX, y2 + offsetY);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  for (let index = 0; index < 1800; index += 1) {
    drawTiledEllipse(
      ctx,
      size,
      rand() * size,
      rand() * size,
      1 + rand() * 2.5,
      1 + rand() * 2.5,
      0,
      `rgb(${darken(58 + Math.floor(rand() * 26), ACES_COMPENSATION_FACTOR)},${darken(84 + Math.floor(rand() * 36), ACES_COMPENSATION_FACTOR)},${darken(26 + Math.floor(rand() * 14), ACES_COMPENSATION_FACTOR)})`,
      0.07 + rand() * 0.1,
    );
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 1);
  texture.anisotropy = 8;
  return texture;
};
