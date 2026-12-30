// BLOODWORLD — Graphics quality presets (Low / Medium / High / Ultra).
// Pure module: no DOM or WebGL access, so it can be unit tested in Node.

export const QUALITY_PRESETS = [
  {
    key: 'low', label: 'Low', index: 0,
    pixelRatio: 0.7, anisotropy: 2,
    shadows: false, shadowMapSize: 1024,
    grassCount: 6000, grassFadeDist: 120, grassDensity: 0.4,
    treeLeafLod: 110, treeFarLod: 240,
    bloom: false, bloomStrength: 0, ao: false, aoStrength: 0,
  },
  {
    key: 'medium', label: 'Medium', index: 1,
    pixelRatio: 0.85, anisotropy: 4,
    shadows: true, shadowMapSize: 1024,
    grassCount: 10000, grassFadeDist: 170, grassDensity: 0.65,
    treeLeafLod: 180, treeFarLod: 360,
    bloom: true, bloomStrength: 0.35, ao: false, aoStrength: 0,
  },
  {
    key: 'high', label: 'High', index: 2,
    pixelRatio: 1.0, anisotropy: 8,
    shadows: true, shadowMapSize: 2048,
    grassCount: 16000, grassFadeDist: 230, grassDensity: 1.0,
    treeLeafLod: 260, treeFarLod: 520,
    bloom: true, bloomStrength: 0.42, ao: true, aoStrength: 0.55,
  },
  {
    key: 'ultra', label: 'Ultra', index: 3,
    pixelRatio: 1.25, anisotropy: 16,
    shadows: true, shadowMapSize: 4096,
    grassCount: 24000, grassFadeDist: 290, grassDensity: 1.0,
    treeLeafLod: 340, treeFarLod: 700,
    bloom: true, bloomStrength: 0.5, ao: true, aoStrength: 0.65,
  },
];

// Old saves may hold preset indexes 0..4. Map them onto the 4 current presets.
export function normalizeQuality(q) {
  const n = Math.round(Number(q));
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(QUALITY_PRESETS.length - 1, n);
}

export function qualityPreset(q) {
  return QUALITY_PRESETS[normalizeQuality(q)];
}

// Effective post-effect settings: the preset gates which effects are allowed,
// the user settings can switch an allowed effect off.
export function effectivePostFx(preset, settings = {}) {
  const wantsBloom = settings.bloom !== false;
  const wantsAo = settings.ao !== false;
  const bloom = !!preset.bloom && wantsBloom;
  const ao = !!preset.ao && wantsAo;
  return {
    bloom,
    bloomStrength: bloom ? preset.bloomStrength : 0,
    ao,
    aoStrength: ao ? preset.aoStrength : 0,
  };
}

// Sun shadow map cap for a preset (resolution is clamped to the preset size).
export function shadowSettings(preset) {
  return { enabled: !!preset.shadows, mapSize: preset.shadowMapSize };
}
