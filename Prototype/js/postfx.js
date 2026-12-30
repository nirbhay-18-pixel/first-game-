// BLOODWORLD — Lightweight post-processing pipeline (no external addons).
// Scene is rendered into an HDR render target, then:
//   - bloom: bright-pass + separable gaussian blur at quarter resolution (2 iterations)
//   - ambient occlusion: depth-only SSAO at half resolution (subtle contact darkening)
//   - composite: scene + bloom, multiplied by AO, ACES filmic tone map, sRGB encode.
// If WebGL2 render targets or depth textures are unavailable, isReady() returns false
// and the caller falls back to a direct renderer.render(scene, camera).
import * as THREE from 'three';

const QUAD_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const BRIGHT_FRAG = `
  uniform sampler2D tScene;
  uniform float uThreshold;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D(tScene, vUv).rgb;
    float br = max(c.r, max(c.g, c.b));
    float knee = uThreshold * 0.6;
    float soft = clamp(br - uThreshold + knee, 0.0, 2.0 * knee);
    soft = soft * soft / (4.0 * knee + 0.0001);
    float contrib = max(soft, br - uThreshold) / max(br, 0.0001);
    vec3 outc = min(c * contrib, vec3(12.0));
    gl_FragColor = vec4(outc, 1.0);
  }
`;

const BLUR_FRAG = `
  uniform sampler2D tInput;
  uniform vec2 uDir;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D(tInput, vUv).rgb * 0.2270270270;
    c += texture2D(tInput, vUv + uDir * 1.3846153846).rgb * 0.3162162162;
    c += texture2D(tInput, vUv - uDir * 1.3846153846).rgb * 0.3162162162;
    c += texture2D(tInput, vUv + uDir * 3.2307692308).rgb * 0.0702702703;
    c += texture2D(tInput, vUv - uDir * 3.2307692308).rgb * 0.0702702703;
    gl_FragColor = vec4(c, 1.0);
  }
`;

const AO_FRAG = `
  uniform sampler2D tDepth;
  uniform vec2 uProjScale;
  uniform float uNear;
  uniform float uFar;
  uniform float uRadius;
  varying vec2 vUv;

  float linearDepth(vec2 uv) {
    float d = texture2D(tDepth, uv).x;
    float z = d * 2.0 - 1.0;
    return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear));
  }

  void main() {
    float c = linearDepth(vUv);
    if (c >= uFar * 0.99) { gl_FragColor = vec4(1.0, 1.0, 1.0, 1.0); return; }
    float uvRadiusX = uRadius * uProjScale.x / (2.0 * c);
    float uvRadiusY = uRadius * uProjScale.y / (2.0 * c);
    float bias = 0.045;
    float occ = 0.0;
    const int SAMPLES = 12;
    for (int i = 0; i < SAMPLES; i++) {
      float fi = float(i);
      float ang = fi * 2.39996323;
      float r = (fi + 0.5) / float(SAMPLES);
      vec2 off = vec2(cos(ang) * uvRadiusX, sin(ang) * uvRadiusY) * r;
      vec2 suv = vUv + off;
      if (suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0) continue;
      float s = linearDepth(suv);
      float dz = c - s;
      if (dz > bias && dz < uRadius * 4.0) {
        occ += smoothstep(0.0, 1.0, (uRadius - dz) / uRadius);
      }
    }
    float ao = 1.0 - clamp(occ / float(SAMPLES) * 1.9, 0.0, 0.72);
    gl_FragColor = vec4(ao, ao, ao, 1.0);
  }
`;

const COMPOSITE_FRAG = `
  uniform sampler2D tScene;
  uniform sampler2D tBloom;
  uniform sampler2D tAO;
  uniform vec2 uAoBlur;
  uniform float uBloomStrength;
  uniform float uAoStrength;
  uniform float uAoEnabled;
  uniform float uExposure;
  varying vec2 vUv;

  vec3 rrtOdtFit(vec3 v) {
    vec3 a = v * (v + 0.0245786) - 0.000090537;
    vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
    return a / b;
  }
  vec3 acesFilmic(vec3 color) {
    const mat3 inMat = mat3(
      vec3(0.59719, 0.07600, 0.02840),
      vec3(0.35458, 0.90834, 0.13383),
      vec3(0.04823, 0.01566, 0.83777)
    );
    const mat3 outMat = mat3(
      vec3(1.60475, -0.10208, -0.00327),
      vec3(-0.53108, 1.10813, -0.07276),
      vec3(-0.07367, -0.00605, 1.07602)
    );
    color *= uExposure / 0.6;
    color = inMat * color;
    color = rrtOdtFit(color);
    color = outMat * color;
    return clamp(color, 0.0, 1.0);
  }
  vec3 toSRGB(vec3 c) {
    vec3 low = c * 12.92;
    vec3 high = pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) * 1.055 - 0.055;
    return mix(high, low, step(c, vec3(0.0031308)));
  }

  void main() {
    vec3 col = texture2D(tScene, vUv).rgb;
    if (uAoEnabled > 0.5) {
      // 5-tap soften of the half-resolution AO buffer
      float ao = texture2D(tAO, vUv).r * 0.4;
      ao += texture2D(tAO, vUv + vec2(uAoBlur.x, 0.0)).r * 0.15;
      ao += texture2D(tAO, vUv - vec2(uAoBlur.x, 0.0)).r * 0.15;
      ao += texture2D(tAO, vUv + vec2(0.0, uAoBlur.y)).r * 0.15;
      ao += texture2D(tAO, vUv - vec2(0.0, uAoBlur.y)).r * 0.15;
      col *= mix(1.0, ao, uAoStrength);
    }
    if (uBloomStrength > 0.0) {
      col += texture2D(tBloom, vUv).rgb * uBloomStrength;
    }
    col = acesFilmic(col);
    col = toSRGB(col);
    gl_FragColor = vec4(col, 1.0);
  }
`;

export function createPostFX(renderer) {
  let ready = false;
  let w = 0, h = 0;
  let sceneRT = null, bloomA = null, bloomB = null, aoRT = null, depthTex = null;
  const gl2 = !!(renderer && renderer.capabilities && renderer.capabilities.isWebGL2);
  const canHalfFloat = gl2 && !!(renderer.extensions && (renderer.extensions.has('EXT_color_buffer_half_float') || renderer.extensions.has('EXT_color_buffer_float')));

  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const quadCam = new THREE.Camera();
  const quadScene = new THREE.Scene();
  const quadMesh = new THREE.Mesh(quadGeo, null);
  quadMesh.frustumCulled = false;
  quadScene.add(quadMesh);

  const brightMat = new THREE.ShaderMaterial({
    vertexShader: QUAD_VERT, fragmentShader: BRIGHT_FRAG, depthTest: false, depthWrite: false,
    uniforms: { tScene: { value: null }, uThreshold: { value: 1.15 } },
  });
  const blurMat = new THREE.ShaderMaterial({
    vertexShader: QUAD_VERT, fragmentShader: BLUR_FRAG, depthTest: false, depthWrite: false,
    uniforms: { tInput: { value: null }, uDir: { value: new THREE.Vector2() } },
  });
  const aoMat = new THREE.ShaderMaterial({
    vertexShader: QUAD_VERT, fragmentShader: AO_FRAG, depthTest: false, depthWrite: false,
    uniforms: {
      tDepth: { value: null }, uProjScale: { value: new THREE.Vector2(1, 1) },
      uNear: { value: 0.15 }, uFar: { value: 7500 }, uRadius: { value: 0.85 },
    },
  });
  const compositeMat = new THREE.ShaderMaterial({
    vertexShader: QUAD_VERT, fragmentShader: COMPOSITE_FRAG, depthTest: false, depthWrite: false,
    uniforms: {
      tScene: { value: null }, tBloom: { value: null }, tAO: { value: null },
      uAoBlur: { value: new THREE.Vector2() },
      uBloomStrength: { value: 0 }, uAoStrength: { value: 0 }, uAoEnabled: { value: 0 },
      uExposure: { value: 1.0 },
    },
  });

  function disposeTargets() {
    for (const t of [sceneRT, bloomA, bloomB, aoRT]) if (t) t.dispose();
    if (depthTex) depthTex.dispose();
    sceneRT = bloomA = bloomB = aoRT = depthTex = null;
  }

  function resize() {
    if (!renderer) return;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const nw = Math.max(2, Math.floor(size.x)), nh = Math.max(2, Math.floor(size.y));
    if (nw === w && nh === h && sceneRT) return;
    w = nw; h = nh;
    disposeTargets();
    if (!gl2) { ready = false; return; }
    const colorType = canHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;
    sceneRT = new THREE.WebGLRenderTarget(w, h, {
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      type: colorType, depthBuffer: true, stencilBuffer: false,
    });
    depthTex = new THREE.DepthTexture(w, h);
    sceneRT.depthTexture = depthTex;

    const bw = Math.max(2, Math.floor(w / 4)), bh = Math.max(2, Math.floor(h / 4));
    const bloomOpts = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: colorType, depthBuffer: false, stencilBuffer: false };
    bloomA = new THREE.WebGLRenderTarget(bw, bh, bloomOpts);
    bloomB = new THREE.WebGLRenderTarget(bw, bh, bloomOpts);

    const aw = Math.max(2, Math.floor(w / 2)), ah = Math.max(2, Math.floor(h / 2));
    aoRT = new THREE.WebGLRenderTarget(aw, ah, {
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      type: THREE.UnsignedByteType, depthBuffer: false, stencilBuffer: false,
    });
    ready = true;
  }

  function pass(material, target) {
    quadMesh.material = material;
    renderer.setRenderTarget(target);
    renderer.render(quadScene, quadCam);
  }

  function render(scene, camera, cfg) {
    if (!ready) { renderer.setRenderTarget(null); renderer.render(scene, camera); return false; }
    // 1) Scene into the HDR target (tone mapping is applied in the composite pass)
    renderer.setRenderTarget(sceneRT);
    renderer.render(scene, camera);

    // 2) Ambient occlusion from scene depth
    if (cfg.ao) {
      aoMat.uniforms.tDepth.value = depthTex;
      aoMat.uniforms.uNear.value = camera.near;
      aoMat.uniforms.uFar.value = camera.far;
      aoMat.uniforms.uProjScale.value.set(camera.projectionMatrix.elements[0], camera.projectionMatrix.elements[5]);
      pass(aoMat, aoRT);
    }

    // 3) Bloom: bright pass + two separable gaussian iterations at quarter resolution
    if (cfg.bloom) {
      brightMat.uniforms.tScene.value = sceneRT.texture;
      pass(brightMat, bloomA);
      const bw = bloomA.width, bh = bloomA.height;
      for (let i = 0; i < 2; i++) {
        blurMat.uniforms.tInput.value = bloomA.texture;
        blurMat.uniforms.uDir.value.set((1 + i) / bw, 0);
        pass(blurMat, bloomB);
        blurMat.uniforms.tInput.value = bloomB.texture;
        blurMat.uniforms.uDir.value.set(0, (1 + i) / bh);
        pass(blurMat, bloomA);
      }
    }

    // 4) Composite to the screen
    compositeMat.uniforms.tScene.value = sceneRT.texture;
    compositeMat.uniforms.tBloom.value = bloomA.texture;
    compositeMat.uniforms.tAO.value = aoRT ? aoRT.texture : null;
    compositeMat.uniforms.uBloomStrength.value = cfg.bloom ? cfg.bloomStrength : 0;
    compositeMat.uniforms.uAoEnabled.value = cfg.ao ? 1 : 0;
    compositeMat.uniforms.uAoStrength.value = cfg.ao ? cfg.aoStrength : 0;
    compositeMat.uniforms.uAoBlur.value.set(1.5 / Math.max(1, w / 2), 1.5 / Math.max(1, h / 2));
    compositeMat.uniforms.uExposure.value = renderer.toneMappingExposure ?? 1.0;
    pass(compositeMat, null);
    return true;
  }

  return {
    resize,
    render,
    isReady: () => ready,
    info: () => ({ ready, halfFloat: canHalfFloat, width: w, height: h, hasDepth: !!depthTex }),
  };
}
