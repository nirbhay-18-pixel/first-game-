// BLOODWORLD — Physically-inspired atmospheric sky dome, volumetric-feel clouds, sun/moon/stars & lighting
import * as THREE from 'three';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };

export function createSkyAndLighting(scene, renderer) {
  const hemiLight = new THREE.HemisphereLight(0xd4e8ff, 0x566444, 0.95);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff5e4, 2.75);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.left = -140; sunLight.shadow.camera.right = 140;
  sunLight.shadow.camera.top = 140; sunLight.shadow.camera.bottom = -140;
  sunLight.shadow.camera.near = 15; sunLight.shadow.camera.far = 750;
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.04;
  sunLight.shadow.radius = 2.2;
  scene.add(sunLight); scene.add(sunLight.target);

  // Cool sky-bounce fill light so shadowed facades, tree interiors and characters stay legible
  const fillLight = new THREE.DirectionalLight(0x9fc2f0, 0.78);
  fillLight.castShadow = false;
  scene.add(fillLight);

  const moonLight = new THREE.DirectionalLight(0x9fbaff, 0.5);
  moonLight.castShadow = false;
  scene.add(moonLight); scene.add(moonLight.target);

  const uniforms = {
    uSunDir: { value: new THREE.Vector3(0.5, 0.65, -0.4).normalize() },
    uZenithColor: { value: new THREE.Color(0x2867b2) },
    uHorizonColor: { value: new THREE.Color(0xc0d9ee) },
    uGroundColor: { value: new THREE.Color(0x52614a) },
    uSunColor: { value: new THREE.Color(0xfff1d2) },
    uNightFactor: { value: 0.0 },
    uWeatherDim: { value: 1.0 },
    uTime: { value: 0.0 },
  };
  const skyMat = new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      uniform vec3 uZenithColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uGroundColor;
      uniform vec3 uSunColor;
      uniform float uNightFactor;
      uniform float uWeatherDim;
      uniform float uTime;
      varying vec3 vDir;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3)); p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(vec3(i, 1.0)), b = hash(vec3(i + vec2(1,0), 1.0));
        float c = hash(vec3(i + vec2(0,1), 1.0)), d = hash(vec3(i + vec2(1,1), 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      float fbm(vec2 p) {
        float s = 0.0, a = 0.5;
        for (int i = 0; i < 4; i++) { s += a * vnoise(p); p *= 2.07; a *= 0.5; }
        return s;
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = mix(uHorizonColor, uZenithColor, pow(clamp(h, 0.0, 1.0), 0.52));
        if (h < 0.0) col = mix(uHorizonColor, uGroundColor, clamp(-h * 4.5, 0.0, 1.0));

        // Mie horizon scattering at sunrise/sunset
        float sunCos = max(dot(d, normalize(uSunDir)), 0.0);
        float glow = exp(-abs(h) * 4.5) * pow(sunCos, 2.6) * (1.0 - uNightFactor * 0.85) * uWeatherDim;
        col += vec3(0.88, 0.44, 0.16) * glow * 0.52;

        // Crisp sun disc + subtle halo (never washed-out bloom)
        float sunDisc = smoothstep(0.9991, 0.9995, sunCos);
        float sunHalo = pow(sunCos, 128.0) * 0.42 + pow(sunCos, 14.0) * 0.10;
        col += uSunColor * (sunDisc * 2.1 + sunHalo) * smoothstep(-0.08, 0.08, uSunDir.y) * uWeatherDim;

        // Procedural soft cirrus & cumulus cloud deck integrated right into the sky!
        if (h > 0.03) {
          vec2 uv = d.xz / (h + 0.18) * 1.45 + vec2(uTime * 0.008, uTime * 0.003);
          float cl = fbm(uv);
          float coverage = mix(0.60, 0.34, clamp(1.0 - uWeatherDim, 0.0, 1.0));
          float cloudAlpha = smoothstep(coverage, coverage + 0.24, cl) * smoothstep(0.03, 0.20, h);
          vec3 cloudLit = mix(vec3(0.96, 0.96, 0.98), vec3(0.42, 0.46, 0.52), 1.0 - uWeatherDim);
          cloudLit = mix(cloudLit, vec3(0.22, 0.27, 0.40), uNightFactor * 0.85);
          cloudLit += vec3(0.95, 0.56, 0.28) * glow * 0.55;
          col = mix(col, cloudLit, cloudAlpha * 0.78);
        }

        // Moon opposite sun
        vec3 moonDir = -normalize(uSunDir);
        float moonCos = max(dot(d, moonDir), 0.0);
        col += vec3(0.84, 0.89, 1.0) * (smoothstep(0.9992, 0.9996, moonCos) * 1.3 + pow(moonCos, 48.0) * 0.16)
               * uNightFactor * smoothstep(-0.05, 0.1, moonDir.y) * (0.25 + 0.75 * uWeatherDim);

        // Twinkling stars at night
        if (uNightFactor > 0.08 && h > 0.05) {
          float s = hash(floor(d * 210.0));
          if (s > 0.9962) {
            float tw = 0.65 + 0.35 * sin(uTime * 2.2 + s * 310.0);
            col += vec3(0.92, 0.95, 1.0) * tw * smoothstep(0.05, 0.28, h) * uNightFactor * uWeatherDim * 0.85;
          }
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(5200, 32, 20), skyMat);
  skyDome.frustumCulled = false;
  scene.add(skyDome);

  // Subtle PMREM environment map for glossy cars, windows & wet roads
  let envRT = null;
  function bakeEnv(skyCol, groundCol) {
    if (!renderer) return;
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envScene = new THREE.Scene();
      const gradMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        uniforms: { uTop: { value: skyCol.clone() }, uBot: { value: groundCol.clone() } },
        vertexShader: `varying vec3 vP; void main(){ vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: `uniform vec3 uTop,uBot; varying vec3 vP; void main(){ gl_FragColor=vec4(mix(uBot,uTop,smoothstep(-0.15,0.55,vP.y)),1.0); }`,
      });
      envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 16, 12), gradMat));
      if (envRT) envRT.dispose();
      envRT = pmrem.fromScene(envScene, 0.04);
      scene.environment = envRT.texture;
      pmrem.dispose();
    } catch (_) { /* optional */ }
  }
  bakeEnv(new THREE.Color(0x6da0d8), new THREE.Color(0x4b563c));

  const sunDir = new THREE.Vector3();
  const zDay = new THREE.Color(0x2867b2), zNight = new THREE.Color(0x060b1c), zStorm = new THREE.Color(0x3a4654);
  const hDay = new THREE.Color(0xbfd7ed), hNight = new THREE.Color(0x13203d), hDusk = new THREE.Color(0xd98555), hStorm = new THREE.Color(0x62707e);
  const zenith = new THREE.Color(), horizon = new THREE.Color();

  function update(hour, weather, thunderFlash, focusPos, camPos, time, fog) {
    const sunAngle = ((hour - 6) / 24) * Math.PI * 2;
    const sunElev = Math.sin(sunAngle) * 0.88;
    const horiz = Math.cos(sunAngle);
    sunDir.set(horiz * 0.92, sunElev, -0.38).normalize();

    const dayFactor = clamp(smoothstep(-0.08, 0.25, sunDir.y), 0.0, 1.0);
    const nightFactor = 1.0 - dayFactor;
    const twilight = smoothstep(-0.18, 0.05, sunDir.y) * (1.0 - smoothstep(0.05, 0.34, sunDir.y));
    const weatherDim = weather === 'Storm' ? 0.32 : (weather === 'Rain' ? 0.48 : (weather === 'Cloudy' ? 0.72 : 1.0));

    // Snap shadow camera to 2m grid to stop shadow edge shimmering
    const sx = Math.round(focusPos.x / 2) * 2, sz = Math.round(focusPos.z / 2) * 2;
    sunLight.position.set(sx + sunDir.x * 260, Math.max(40, sunDir.y * 260 + focusPos.y), sz + sunDir.z * 260);
    sunLight.target.position.set(sx, focusPos.y, sz);
    sunLight.target.updateMatrixWorld();

    sunLight.intensity = (2.68 * dayFactor) * weatherDim + thunderFlash * 4.5;
    sunLight.color.setRGB(1.0, lerp(0.96, 0.68, twilight * 0.75), lerp(0.91, 0.44, twilight * 0.82));
    fillLight.position.set(focusPos.x - sunDir.x * 160, 115, focusPos.z - sunDir.z * 160);
    fillLight.intensity = lerp(0.34, 0.88, dayFactor) * (0.65 + 0.35 * weatherDim) + twilight * 0.42;
    fillLight.color.setHex(twilight > 0.25 ? 0x9aaad8 : 0xa0c2f0);
    moonLight.position.set(focusPos.x - sunDir.x * 200, Math.max(40, -sunDir.y * 200 + focusPos.y), focusPos.z - sunDir.z * 200);
    moonLight.intensity = nightFactor * 0.68 * weatherDim;
    hemiLight.intensity = lerp(0.42, 0.95, dayFactor) * (0.64 + 0.36 * weatherDim) + twilight * 0.24;

    zenith.copy(zNight).lerp(zDay, dayFactor).lerp(zStorm, (1 - weatherDim) * 0.8);
    horizon.copy(hNight).lerp(hDay, dayFactor).lerp(hDusk, twilight * 0.78 * weatherDim).lerp(hStorm, (1 - weatherDim) * 0.8);

    skyDome.position.copy(camPos);
    uniforms.uSunDir.value.copy(sunDir);
    uniforms.uZenithColor.value.copy(zenith);
    uniforms.uHorizonColor.value.copy(horizon);
    uniforms.uGroundColor.value.copy(horizon).multiplyScalar(0.5);
    uniforms.uSunColor.value.copy(sunLight.color);
    uniforms.uNightFactor.value = nightFactor;
    uniforms.uWeatherDim.value = weatherDim;
    uniforms.uTime.value = time;

    scene.background.copy(horizon);
    fog.color.copy(horizon);
    fog.density = (weather === 'Storm' ? 0.0028 : (weather === 'Rain' ? 0.0020 : (weather === 'Cloudy' ? 0.0013 : 0.00088))) + nightFactor * 0.00042;

    return { sunDir, sunColor: sunLight.color, dayFactor, nightFactor, twilight, weatherDim, skyColor: horizon.clone().lerp(zenith, 0.38) };
  }

  return { sunLight, moonLight, fillLight, hemiLight, skyDome, update, bakeEnv };
}
