// js/textures.js — Hand-painted procedural textures.
//
// Every surface in the theater is painted at runtime onto a canvas: stage
// planks, velvet folds, the tiny landscape painting (in three layers, so
// it can unfold), palace walls, carpets and skies. No image assets.

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function gradient(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [offset, color] of stops) g.addColorStop(offset, color);
  return g;
}

// --- Stage floor: warm wooden planks --------------------------------------
export function woodFloorTexture() {
  const canvas = makeCanvas(512, 512);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#8a5a30';
  ctx.fillRect(0, 0, 512, 512);
  const rows = 8;
  for (let r = 0; r < rows; r++) {
    const y = (r * 512) / rows;
    const shade = 0.9 + ((r * 37) % 10) / 40;
    ctx.fillStyle = `rgb(${Math.round(138 * shade)}, ${Math.round(90 * shade)}, ${Math.round(48 * shade)})`;
    ctx.fillRect(0, y, 512, 512 / rows);
    ctx.fillStyle = 'rgba(40,20,8,0.55)';
    ctx.fillRect(0, y, 512, 2);
    // plank seams
    const seam = ((r * 173) % 512);
    ctx.fillRect(seam, y, 2, 512 / rows);
    // grain
    ctx.strokeStyle = 'rgba(60,35,12,0.25)';
    ctx.lineWidth = 1;
    for (let g = 0; g < 5; g++) {
      const gy = y + 6 + ((r * 31 + g * 17) % 50);
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(150, gy + 3, 350, gy - 3, 512, gy + 2);
      ctx.stroke();
    }
  }
  return canvas;
}

// --- Velvet curtain: deep folds with a gold fringe -------------------------
export function curtainTexture() {
  const canvas = makeCanvas(512, 512);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#5e0f1e';
  ctx.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 4) {
    const wave = Math.sin((x / 512) * Math.PI * 10);
    const light = 0.5 + wave * 0.5;
    ctx.fillStyle = `rgb(${Math.round(70 + light * 60)}, ${Math.round(10 + light * 14)}, ${Math.round(20 + light * 22)})`;
    ctx.fillRect(x, 0, 4, 512);
  }
  // subtle damask speckle
  ctx.fillStyle = 'rgba(255,190,120,0.05)';
  for (let i = 0; i < 260; i++) {
    const x = (i * 97) % 512;
    const y = (i * 57) % 512;
    ctx.fillRect(x, y, 3, 3);
  }
  // gold fringe along the bottom
  ctx.fillStyle = '#c9a227';
  ctx.fillRect(0, 496, 512, 6);
  ctx.fillStyle = '#8a6d1a';
  for (let x = 0; x < 512; x += 8) ctx.fillRect(x, 502, 3, 10);
  return canvas;
}

// --- The tiny painted landscape, in three unfoldable layers -----------------
// Sky layer: gradient, sun, clouds. Mid layer: far hills. Foreground:
// valley and pines. Each is drawn with transparency above its silhouette,
// so the three planes read as one painting when folded together.

export function paintingSkyTexture() {
  const canvas = makeCanvas(640, 384);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = gradient(ctx, 0, 0, 0, 384, [
    [0, '#7fb2dd'], [0.55, '#cfe4f2'], [1, '#f6e8c8'],
  ]);
  ctx.fillRect(0, 0, 640, 384);
  // sun
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.arc(470, 96, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,243,196,0.35)';
  ctx.beginPath();
  ctx.arc(470, 96, 58, 0, Math.PI * 2);
  ctx.fill();
  // clouds
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  const clouds = [[120, 70, 60], [300, 50, 44], [520, 130, 52], [200, 130, 38]];
  for (const [cx, cy, r] of clouds) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, r, r * 0.42, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + r * 0.7, cy + 4, r * 0.6, r * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // distant birds
  ctx.strokeStyle = 'rgba(40,50,70,0.7)';
  ctx.lineWidth = 2;
  for (const [bx, by, s] of [[180, 110, 7], [210, 96, 5], [250, 118, 6]]) {
    ctx.beginPath();
    ctx.moveTo(bx - s, by);
    ctx.quadraticCurveTo(bx - s / 2, by - s, bx, by);
    ctx.quadraticCurveTo(bx + s / 2, by - s, bx + s, by);
    ctx.stroke();
  }
  return canvas;
}

export function paintingMidTexture() {
  const canvas = makeCanvas(640, 384);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 640, 384);
  // far blue range
  ctx.fillStyle = '#7d97b8';
  ctx.beginPath();
  ctx.moveTo(0, 384);
  ctx.lineTo(0, 210);
  ctx.bezierCurveTo(90, 150, 170, 190, 260, 150);
  ctx.bezierCurveTo(340, 116, 420, 170, 510, 140);
  ctx.bezierCurveTo(570, 122, 610, 160, 640, 150);
  ctx.lineTo(640, 384);
  ctx.closePath();
  ctx.fill();
  // snow caps
  ctx.fillStyle = 'rgba(245,250,255,0.9)';
  const caps = [[260, 150, 26], [510, 140, 22], [90, 190, 16]];
  for (const [cx, cy, r] of caps) {
    ctx.beginPath();
    ctx.moveTo(cx - r, cy + r * 0.7);
    ctx.lineTo(cx, cy - r * 0.4);
    ctx.lineTo(cx + r, cy + r * 0.7);
    ctx.lineTo(cx + r * 0.4, cy + r * 0.5);
    ctx.lineTo(cx, cy + r * 0.9);
    ctx.lineTo(cx - r * 0.4, cy + r * 0.5);
    ctx.closePath();
    ctx.fill();
  }
  // near green hills
  ctx.fillStyle = '#5f8266';
  ctx.beginPath();
  ctx.moveTo(0, 384);
  ctx.lineTo(0, 280);
  ctx.bezierCurveTo(120, 230, 240, 280, 360, 250);
  ctx.bezierCurveTo(470, 222, 560, 270, 640, 250);
  ctx.lineTo(640, 384);
  ctx.closePath();
  ctx.fill();
  return canvas;
}

export function paintingForeTexture() {
  const canvas = makeCanvas(640, 384);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 640, 384);
  // valley floor
  ctx.fillStyle = '#3d5c40';
  ctx.beginPath();
  ctx.moveTo(0, 384);
  ctx.lineTo(0, 320);
  ctx.bezierCurveTo(160, 292, 320, 330, 480, 306);
  ctx.bezierCurveTo(560, 296, 610, 314, 640, 308);
  ctx.lineTo(640, 384);
  ctx.closePath();
  ctx.fill();
  // winding river
  ctx.strokeStyle = '#9fc8e8';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(320, 384);
  ctx.bezierCurveTo(300, 350, 360, 340, 330, 318);
  ctx.stroke();
  // pine silhouettes
  ctx.fillStyle = '#24402c';
  const pines = [[60, 330, 46], [110, 344, 34], [540, 332, 50], [590, 348, 36], [480, 352, 26], [170, 356, 24]];
  for (const [px, py, h] of pines) {
    ctx.beginPath();
    ctx.moveTo(px, py - h);
    ctx.lineTo(px - h * 0.34, py);
    ctx.lineTo(px + h * 0.34, py);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(px - 2, py, 4, 8);
  }
  return canvas;
}

// --- Palace wall: panelled walls with glowing windows ----------------------
export function palaceWallTexture() {
  const canvas = makeCanvas(1024, 512);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#e8dcc4';
  ctx.fillRect(0, 0, 1024, 512);
  // wall panels
  ctx.strokeStyle = '#b8a888';
  ctx.lineWidth = 4;
  for (let i = 0; i < 6; i++) {
    const x = 40 + i * 170;
    ctx.strokeRect(x, 90, 120, 330);
    ctx.strokeRect(x + 14, 104, 92, 302);
  }
  // windows with warm light
  for (let i = 0; i < 6; i++) {
    const x = 40 + i * 170;
    ctx.fillStyle = gradient(ctx, x, 90, x, 420, [[0, '#ffe9b0'], [1, '#d8a860']]);
    ctx.fillRect(x + 22, 110, 76, 290);
    ctx.strokeStyle = '#8a6d3a';
    ctx.lineWidth = 5;
    ctx.strokeRect(x + 22, 110, 76, 290);
    ctx.beginPath();
    ctx.moveTo(x + 60, 110);
    ctx.lineTo(x + 60, 400);
    ctx.moveTo(x + 22, 255);
    ctx.lineTo(x + 98, 255);
    ctx.stroke();
  }
  // gold trim top and bottom
  ctx.fillStyle = '#c9a227';
  ctx.fillRect(0, 0, 1024, 18);
  ctx.fillRect(0, 494, 1024, 18);
  return canvas;
}

// --- Palace carpet ----------------------------------------------------------
export function carpetTexture() {
  const canvas = makeCanvas(256, 512);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#7a1420';
  ctx.fillRect(0, 0, 256, 512);
  ctx.strokeStyle = '#c9a227';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, 228, 484);
  ctx.lineWidth = 2;
  ctx.strokeRect(30, 30, 196, 452);
  ctx.fillStyle = 'rgba(201,162,39,0.5)';
  for (let y = 70; y < 480; y += 60) {
    ctx.beginPath();
    ctx.moveTo(128, y - 16);
    ctx.lineTo(146, y);
    ctx.lineTo(128, y + 16);
    ctx.lineTo(110, y);
    ctx.closePath();
    ctx.fill();
  }
  return canvas;
}

// --- Sky dome gradient -------------------------------------------------------
export function skyTexture(topColor, bottomColor) {
  const canvas = makeCanvas(64, 256);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = gradient(ctx, 0, 0, 0, 256, [[0, topColor], [1, bottomColor]]);
  ctx.fillRect(0, 0, 64, 256);
  return canvas;
}

// --- Soft round sprite (clouds, mist, particles) -----------------------------
export function softCircleTexture() {
  const canvas = makeCanvas(128, 128);
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return canvas;
}

// --- Moon / sun disc ----------------------------------------------------------
export function discTexture(inner, outer) {
  const canvas = makeCanvas(128, 128);
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 64);
  g.addColorStop(0, inner);
  g.addColorStop(0.6, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return canvas;
}
