// BLOODWORLD — Procedural PBR texture factory (albedo + Sobel normal + roughness + alpha foliage cards)
// Zero external URLs; crisp, tileable textures generated once at boot on offscreen canvases.
import * as THREE from 'three';

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix, iy, seed) {
  let h = (seed ^ Math.imul(ix | 0, 374761393) ^ Math.imul(iy | 0, 668265263)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Tileable 2D value noise (periodic over `period`)
function tileNoise(u, v, period, seed) {
  const x = u * period, y = v * period;
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const wx = i => ((i % period) + period) % period;
  const a = hash2(wx(x0), wx(y0), seed);
  const b = hash2(wx(x0 + 1), wx(y0), seed);
  const c = hash2(wx(x0), wx(y0 + 1), seed);
  const d = hash2(wx(x0 + 1), wx(y0 + 1), seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function tileFbm(u, v, basePeriod, octaves, seed) {
  let sum = 0, norm = 0, amp = 1, p = basePeriod;
  for (let o = 0; o < octaves; o++) {
    sum += amp * tileNoise(u, v, p, seed + o * 7919);
    norm += amp; amp *= 0.5; p *= 2;
  }
  return sum / norm;
}

function finalizeTex(cv, { srgb = false, repeat = [1, 1], anisotropy = 8, clamp = false } = {}) {
  const tex = new THREE.CanvasTexture(cv);
  if (clamp) {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  } else {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

// Convert a scalar height buffer [0..1] into a tangent-space normal map via Sobel filter
function heightToNormalCanvas(heights, size, strength = 2.4) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(size, size);
  const H = (x, y) => heights[(((y % size) + size) % size) * size + (((x % size) + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (H(x + 1, y - 1) + 2 * H(x + 1, y) + H(x + 1, y + 1)) -
                 (H(x - 1, y - 1) + 2 * H(x - 1, y) + H(x - 1, y + 1));
      const dy = (H(x - 1, y + 1) + 2 * H(x, y + 1) + H(x + 1, y + 1)) -
                 (H(x - 1, y - 1) + 2 * H(x, y - 1) + H(x + 1, y - 1));
      let nx = -dx * strength, ny = -dy * strength, nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      nx *= inv; ny *= inv; nz *= inv;
      const i = (y * size + x) * 4;
      img.data[i] = Math.round((nx * 0.5 + 0.5) * 255);
      img.data[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      img.data[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return cv;
}

function makePbrNoiseSet(size, seed, paletteFn, { basePeriod = 6, normalStrength = 2.6, repeat = [1, 1], anisotropy = 8 } = {}) {
  const cvC = document.createElement('canvas'); cvC.width = cvC.height = size;
  const ctxC = cvC.getContext('2d');
  const imgC = ctxC.createImageData(size, size);
  const cvR = document.createElement('canvas'); cvR.width = cvR.height = size;
  const ctxR = cvR.getContext('2d');
  const imgR = ctxR.createImageData(size, size);
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const n1 = tileFbm(u, v, basePeriod, 4, seed);
      const n2 = tileFbm(u, v, basePeriod * 2, 3, seed + 131);
      const { r, g, b, h, rough } = paletteFn(u, v, n1, n2);
      const idx = y * size + x;
      heights[idx] = h;
      const i = idx * 4;
      imgC.data[i] = Math.max(0, Math.min(255, Math.round(r)));
      imgC.data[i + 1] = Math.max(0, Math.min(255, Math.round(g)));
      imgC.data[i + 2] = Math.max(0, Math.min(255, Math.round(b)));
      imgC.data[i + 3] = 255;
      const rv = Math.max(0, Math.min(255, Math.round(rough * 255)));
      imgR.data[i] = imgR.data[i + 1] = imgR.data[i + 2] = rv; imgR.data[i + 3] = 255;
    }
  }
  ctxC.putImageData(imgC, 0, 0);
  ctxR.putImageData(imgR, 0, 0);
  const cvN = heightToNormalCanvas(heights, size, normalStrength);
  return {
    map: finalizeTex(cvC, { srgb: true, repeat, anisotropy }),
    normalMap: finalizeTex(cvN, { srgb: false, repeat, anisotropy }),
    roughnessMap: finalizeTex(cvR, { srgb: false, repeat, anisotropy }),
  };
}

// Rich alpha-cutout broadleaf branch spray (for realistic non-sphere oak/maple crowns!)
function makeBroadleafSprayTex(seed = 77) {
  const S = 256;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, S, S);
  const rand = mulberry(seed);

  // Subtle branching twig skeleton
  ctx.strokeStyle = '#4a3520';
  ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(S * 0.5, S * 0.94); ctx.quadraticCurveTo(S * 0.48, S * 0.55, S * 0.52, S * 0.14); ctx.stroke();
  const twigs = [
    [0.5, 0.72, 0.2, 0.48], [0.5, 0.68, 0.82, 0.45],
    [0.5, 0.46, 0.16, 0.26], [0.51, 0.44, 0.84, 0.22],
    [0.51, 0.28, 0.34, 0.09], [0.51, 0.28, 0.68, 0.09],
  ];
  ctx.lineWidth = 2.6;
  for (const [x0, y0, x1, y1] of twigs) {
    ctx.beginPath(); ctx.moveTo(x0 * S, y0 * S); ctx.lineTo(x1 * S, y1 * S); ctx.stroke();
  }

  // Dense layered serrated leaf cluster
  for (let i = 0; i < 115; i++) {
    const t = rand();
    const ang = rand() * Math.PI * 2;
    const rad = Math.pow(rand(), 0.62) * 0.42;
    const cx = (0.5 + Math.cos(ang) * rad) * S;
    const cy = (0.48 + Math.sin(ang) * rad * 0.92) * S;
    const rot = ang + (rand() - 0.5) * 0.8;
    const lw = 11 + rand() * 14, lh = lw * (1.3 + rand() * 0.6);
    const shade = 0.72 + (1 - cy / S) * 0.32 + (rand() - 0.5) * 0.25;
    const r = Math.min(255, Math.round(78 * shade + (t > 0.85 ? 24 : 0)));
    const g = Math.min(255, Math.round(132 * shade + (rand() - 0.5) * 18));
    const b = Math.min(255, Math.round(52 * shade));
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, lw * 0.55, lh * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();
    // Leaf midrib highlight
    ctx.strokeStyle = `rgba(${Math.min(255, r + 35)},${Math.min(255, g + 35)},${b + 12},0.45)`;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, -lh * 0.42); ctx.lineTo(0, lh * 0.42); ctx.stroke();
    ctx.restore();
  }
  return finalizeTex(cv, { srgb: true, clamp: true });
}

// Alpha-cutout conifer pine bough spray (layered drooping needles)
function makePineBoughTex(seed = 202) {
  const S = 256;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, S, S);
  const rand = mulberry(seed);

  // Central woody stem
  ctx.strokeStyle = '#47311e'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(S * 0.5, S * 0.96); ctx.lineTo(S * 0.5, S * 0.1); ctx.stroke();

  // Radiating needle fans
  for (let row = 0; row < 14; row++) {
    const f = row / 13;
    const py = S * (0.9 - f * 0.78);
    const span = (1.0 - f * 0.62) * 0.46 * S;
    for (const side of [-1, 1]) {
      const subN = 8;
      for (let k = 0; k < subN; k++) {
        const bx = S * 0.5 + side * span * (k / subN) * (0.85 + rand() * 0.2);
        const by = py + (rand() - 0.5) * 6;
        const len = 18 + (1 - f) * 18 + rand() * 14;
        const ang = side * (0.45 + rand() * 0.7) - Math.PI * 0.5;
        const shade = 0.68 + f * 0.35 + (rand() - 0.5) * 0.22;
        ctx.strokeStyle = `rgb(${Math.round(38 * shade)},${Math.round(82 * shade)},${Math.round(42 * shade)})`;
        ctx.lineWidth = 3.2 + rand() * 1.8;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(ang) * len, by + Math.sin(ang) * len);
        ctx.stroke();
      }
    }
  }
  return finalizeTex(cv, { srgb: true, clamp: true });
}

// Multi-blade natural grass tuft (two varieties: lush meadow & tall dry-green steppe)
function makeGrassTuftTex(dry = false, seed = 41) {
  const S = 128;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, S, S);
  const rand = mulberry(seed);
  const count = dry ? 12 : 16;
  for (let i = 0; i < count; i++) {
    const x0 = S * (0.08 + rand() * 0.84);
    const h = S * (dry ? 0.58 + rand() * 0.38 : 0.42 + rand() * 0.46);
    const lean = (rand() - 0.5) * S * 0.42;
    const baseW = dry ? 4.5 + rand() * 3.5 : 5 + rand() * 4;
    const grad = ctx.createLinearGradient(x0, S, x0 + lean, S - h);
    if (dry) {
      grad.addColorStop(0, '#4e5b2c');
      grad.addColorStop(0.55, '#868d43');
      grad.addColorStop(1, '#c4b86a');
    } else {
      grad.addColorStop(0, '#2a4a1c');
      grad.addColorStop(0.55, '#4b7e2f');
      grad.addColorStop(1, '#84ae48');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x0 - baseW * 0.5, S);
    ctx.quadraticCurveTo(x0 + lean * 0.35 - baseW * 0.25, S - h * 0.55, x0 + lean, S - h);
    ctx.quadraticCurveTo(x0 + lean * 0.35 + baseW * 0.3, S - h * 0.55, x0 + baseW * 0.5, S);
    ctx.closePath(); ctx.fill();
  }
  return finalizeTex(cv, { srgb: true, clamp: true });
}

// Building facade generator returning matched albedo, emissive night window, normal & roughness maps
function makeFacadeSet({ bg, trim, winDay, winNight, cols, rows, litProb, winWFrac = 0.62, winHFrac = 0.58, brick = false, seed = 11 }) {
  const S = 512;
  const cvD = document.createElement('canvas'); cvD.width = cvD.height = S;
  const cvE = document.createElement('canvas'); cvE.width = cvE.height = S;
  const cvR = document.createElement('canvas'); cvR.width = cvR.height = S;
  const heights = new Float32Array(S * S);
  const d = cvD.getContext('2d'), e = cvE.getContext('2d'), r = cvR.getContext('2d');
  const rand = mulberry(seed);

  d.fillStyle = bg; d.fillRect(0, 0, S, S);
  e.fillStyle = '#000000'; e.fillRect(0, 0, S, S);
  r.fillStyle = '#d4d4d4'; r.fillRect(0, 0, S, S);
  heights.fill(0.75);

  // Concrete / brick micro-weathering
  if (brick) {
    const bh = 16, bw = 32;
    for (let y = 0; y < S; y += bh) {
      d.fillStyle = 'rgba(0,0,0,0.16)'; d.fillRect(0, y, S, 2);
      const off = (Math.floor(y / bh) % 2) * (bw * 0.5);
      for (let x = -bw; x < S + bw; x += bw) {
        const j = 0.85 + rand() * 0.3;
        d.fillStyle = `rgba(${j > 1 ? 255 : 0},${j > 1 ? 230 : 0},${j > 1 ? 210 : 0},${Math.abs(j - 1) * 0.25})`;
        d.fillRect(x + off + 1, y + 2, bw - 2, bh - 2);
      }
    }
  } else {
    for (let i = 0; i < 4500; i++) {
      const px = rand() * S, py = rand() * S;
      d.fillStyle = rand() > 0.5 ? 'rgba(0,0,0,0.045)' : 'rgba(255,255,255,0.04)';
      d.fillRect(px, py, 3 + rand() * 5, 3 + rand() * 8);
    }
  }

  // Subtle vertical grime streaks under cornices/edges
  for (let i = 0; i < 65; i++) {
    const sx = rand() * S, len = 30 + rand() * 140;
    const g = d.createLinearGradient(sx, 0, sx, len);
    g.addColorStop(0, 'rgba(20,22,20,0.22)'); g.addColorStop(1, 'rgba(20,22,20,0)');
    d.fillStyle = g; d.fillRect(sx, 0, 4 + rand() * 8, len);
  }

  const cw = S / cols, rh = S / rows;
  for (let row = 0; row < rows; row++) {
    // Horizontal concrete belt course
    d.fillStyle = trim; d.fillRect(0, row * rh, S, 6);
    d.fillStyle = 'rgba(0,0,0,0.22)'; d.fillRect(0, row * rh + 6, S, 4);
    for (let col = 0; col < cols; col++) {
      const ww = cw * winWFrac, wh = rh * winHFrac;
      const wx = col * cw + (cw - ww) * 0.5, wy = row * rh + (rh - wh) * 0.54;

      // Recessed outer frame + bottom stone sill
      d.fillStyle = 'rgba(18,22,28,0.6)'; d.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);
      d.fillStyle = trim; d.fillRect(wx - 6, wy + wh + 2, ww + 12, 6);

      // Sky-reflective glass gradient
      const grad = d.createLinearGradient(wx, wy, wx, wy + wh);
      grad.addColorStop(0, winDay[0]); grad.addColorStop(0.55, winDay[1]); grad.addColorStop(1, winDay[0]);
      d.fillStyle = grad; d.fillRect(wx, wy, ww, wh);
      // Interior blind / curtain hint
      if (rand() < 0.42) {
        d.fillStyle = 'rgba(215,205,190,0.22)';
        d.fillRect(wx + 2, wy + 2, ww - 4, wh * (0.25 + rand() * 0.3));
      }
      // Low roughness on glass panes for crisp sky reflection!
      r.fillStyle = '#1f1f1f'; r.fillRect(wx, wy, ww, wh);
      // Recess height in normal buffer
      for (let yy = Math.max(0, Math.floor(wy)); yy < Math.min(S, Math.ceil(wy + wh)); yy++) {
        for (let xx = Math.max(0, Math.floor(wx)); xx < Math.min(S, Math.ceil(wx + ww)); xx++) heights[yy * S + xx] = 0.18;
      }

      // Mullion dividers
      d.fillStyle = trim;
      d.fillRect(wx + ww * 0.5 - 2, wy, 4, wh);
      d.fillRect(wx, wy + wh * 0.52 - 1.5, ww, 3);

      // Night window illumination
      if (hash2(col, row, seed * 17 + cols) < litProb) {
        const warm = hash2(col + 13, row + 7, seed) > 0.28;
        e.fillStyle = warm ? winNight : '#c8deff';
        e.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
      }
    }
  }
  const cvN = heightToNormalCanvas(heights, S, 3.0);
  return {
    map: finalizeTex(cvD, { srgb: true }),
    emissiveMap: finalizeTex(cvE, { srgb: true }),
    normalMap: finalizeTex(cvN, { srgb: false }),
    roughnessMap: finalizeTex(cvR, { srgb: false }),
  };
}

export function buildTextures(renderer) {
  const aniso = Math.min(8, renderer ? renderer.capabilities.getMaxAnisotropy() : 4);
  const T = {};

  // Terrain PBR splat textures (sampled cleanly inside custom terrain shader!)
  T.grass = makePbrNoiseSet(256, 101, (u, v, n1, n2) => {
    const patch = 0.8 + n1 * 0.42;
    const h = n1 * 0.55 + n2 * 0.45;
    return { r: 62 * patch + n2 * 18, g: 108 * patch + n2 * 24, b: 44 * patch, h, rough: 0.92 - n2 * 0.08 };
  }, { basePeriod: 8, normalStrength: 2.2, anisotropy: aniso });

  T.dryGrass = makePbrNoiseSet(256, 211, (u, v, n1, n2) => {
    const p = 0.82 + n1 * 0.36;
    return { r: 128 * p + n2 * 22, g: 118 * p + n2 * 18, b: 64 * p, h: n1 * 0.5 + n2 * 0.5, rough: 0.94 };
  }, { basePeriod: 8, normalStrength: 2.0, anisotropy: aniso });

  T.dirt = makePbrNoiseSet(256, 307, (u, v, n1, n2) => {
    const pebble = n2 > 0.72 ? 26 : 0;
    const p = 0.78 + n1 * 0.44;
    return { r: 112 * p + pebble, g: 88 * p + pebble, b: 62 * p + pebble, h: n1 * 0.6 + n2 * 0.4, rough: 0.95 };
  }, { basePeriod: 7, normalStrength: 3.1, anisotropy: aniso });

  T.rock = makePbrNoiseSet(256, 409, (u, v, n1, n2) => {
    const strata = Math.sin(v * Math.PI * 10 + n1 * 3.5) * 0.14;
    const p = 0.74 + n1 * 0.45 + strata;
    return { r: 114 * p, g: 116 * p, b: 120 * p, h: 0.5 + (n1 - 0.5) * 0.7 + strata, rough: 0.88 };
  }, { basePeriod: 6, normalStrength: 4.0, anisotropy: aniso });

  // Asphalt road with shoulder lines, wear tracks, cracks & dashed yellow divider
  const roadS = 512;
  const rC = document.createElement('canvas'); rC.width = rC.height = roadS;
  const rCtx = rC.getContext('2d');
  const rHeights = new Float32Array(roadS * roadS);
  const rImg = rCtx.createImageData(roadS, roadS);
  for (let y = 0; y < roadS; y++) {
    for (let x = 0; x < roadS; x++) {
      const u = x / roadS, v = y / roadS;
      const n1 = tileFbm(u, v, 10, 3, 503);
      const n2 = hash2(x, y, 509);
      const wear = Math.exp(-Math.pow((u - 0.28) * 9, 2)) + Math.exp(-Math.pow((u - 0.72) * 9, 2));
      const base = 42 + n1 * 22 + n2 * 14 - wear * 9;
      const i = (y * roadS + x) * 4;
      rImg.data[i] = base; rImg.data[i + 1] = base + 1; rImg.data[i + 2] = base + 4; rImg.data[i + 3] = 255;
      rHeights[y * roadS + x] = n1 * 0.5 + n2 * 0.3;
    }
  }
  rCtx.putImageData(rImg, 0, 0);
  // Subtle gravel shoulders & lane markings
  rCtx.fillStyle = '#cfcec4';
  rCtx.fillRect(roadS * 0.045, 0, roadS * 0.024, roadS);
  rCtx.fillRect(roadS * 0.931, 0, roadS * 0.024, roadS);
  rCtx.fillStyle = '#e0b84e';
  rCtx.fillRect(roadS * 0.487, roadS * 0.06, roadS * 0.026, roadS * 0.34);
  rCtx.fillRect(roadS * 0.487, roadS * 0.56, roadS * 0.026, roadS * 0.34);
  T.roadAsphalt = finalizeTex(rC, { srgb: true, anisotropy: aniso });
  T.roadNormal = finalizeTex(heightToNormalCanvas(rHeights, roadS, 2.2), { srgb: false, anisotropy: aniso });

  // Concrete sidewalk paving
  T.concrete = makePbrNoiseSet(256, 613, (u, v, n1, n2) => {
    const seam = (u * 4 % 1 < 0.035 || v * 4 % 1 < 0.035) ? -0.18 : 0;
    const p = 0.85 + n1 * 0.16 + seam;
    return { r: 168 * p, g: 166 * p, b: 160 * p, h: 0.6 + seam + n2 * 0.15, rough: 0.9 };
  }, { basePeriod: 6, normalStrength: 2.0, repeat: [6, 6], anisotropy: aniso });

  // Furrowed tree bark
  T.bark = makePbrNoiseSet(128, 701, (u, v, n1, n2) => {
    const ridge = Math.sin(u * Math.PI * 18 + n1 * 4.0) * 0.5 + 0.5;
    const p = 0.55 + ridge * 0.45 + n2 * 0.15;
    return { r: 88 * p, g: 64 * p, b: 44 * p, h: ridge * 0.75 + n2 * 0.25, rough: 0.96 };
  }, { basePeriod: 6, normalStrength: 4.2, anisotropy: aniso });

  // Shingled roof
  T.roofShingle = makePbrNoiseSet(256, 809, (u, v, n1, n2) => {
    const row = Math.floor(v * 8);
    const edge = ((v * 8) % 1) < 0.1 ? -0.25 : 0;
    const col = ((u * 8 + (row % 2) * 0.5) % 1) < 0.05 ? -0.12 : 0;
    const p = 0.8 + n1 * 0.25 + edge + col;
    return { r: 122 * p, g: 68 * p, b: 48 * p, h: 0.55 + edge + col + n2 * 0.1, rough: 0.86 };
  }, { basePeriod: 6, normalStrength: 2.8, repeat: [3, 3], anisotropy: aniso });

  // Rich building facades
  T.commercial = makeFacadeSet({ bg: '#72869b', trim: '#3e4c5c', winDay: ['#5884ad', '#314f6c'], winNight: '#ffd68c', cols: 6, rows: 8, litProb: 0.56, winWFrac: 0.72, winHFrac: 0.68, seed: 11 });
  T.residential = makeFacadeSet({ bg: '#b97b62', trim: '#92887a', winDay: ['#526f86', '#334857'], winNight: '#ffd182', cols: 4, rows: 5, litProb: 0.48, winWFrac: 0.5, winHFrac: 0.55, brick: true, seed: 23 });
  T.apartment = makeFacadeSet({ bg: '#c8bea9', trim: '#8c8376', winDay: ['#59758a', '#354959'], winNight: '#ffd894', cols: 5, rows: 6, litProb: 0.45, winWFrac: 0.54, winHFrac: 0.56, seed: 37 });
  T.house = makeFacadeSet({ bg: '#dfd4be', trim: '#7b634a', winDay: ['#557389', '#324858'], winNight: '#ffd690', cols: 2, rows: 2, litProb: 0.62, winWFrac: 0.4, winHFrac: 0.44, seed: 53 });
  T.barn = makeFacadeSet({ bg: '#8e3b2e', trim: '#f2ece2', winDay: ['#362820', '#241a15'], winNight: '#ffbe66', cols: 2, rows: 1, litProb: 0.25, winWFrac: 0.34, winHFrac: 0.38, seed: 67 });

  // Alpha-cutout foliage cards (NO sphere trees!)
  T.broadleafSpray = makeBroadleafSprayTex(77);
  T.pineBough = makePineBoughTex(202);
  T.grassLush = makeGrassTuftTex(false, 41);
  T.grassDry = makeGrassTuftTex(true, 97);

  // Soft contact shadow blob
  const shCv = document.createElement('canvas'); shCv.width = shCv.height = 64;
  const shCtx = shCv.getContext('2d');
  const sg = shCtx.createRadialGradient(32, 32, 2, 32, 32, 32);
  sg.addColorStop(0, 'rgba(0,0,0,0.52)'); sg.addColorStop(0.55, 'rgba(0,0,0,0.22)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = sg; shCtx.fillRect(0, 0, 64, 64);
  T.shadowBlob = finalizeTex(shCv, { srgb: true, clamp: true });

  return T;
}
