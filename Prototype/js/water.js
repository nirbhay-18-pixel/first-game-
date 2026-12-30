// BLOODWORLD — Realistic horizontal river water shader with flowing ripples, Fresnel reflections, depth tint & shoreline foam
import * as THREE from 'three';

export const WATER_Y = -0.35;

export function buildRiverWater(scene, W, toThree, fog) {
  const curvePts = W.river.pointsM.map(([x, z]) => toThree(x, z));
  const curve = new THREE.CatmullRomCurve3(curvePts);
  const SAMPLES = 136;
  const halfW = W.river.widthM * 0.82;
  const verts = [], uvs = [], idx = [];
  const up = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i <= SAMPLES; i++) {
    const t = i / SAMPLES;
    const p = curve.getPoint(t);
    const tan = curve.getTangent(t).setY(0).normalize();
    const right = new THREE.Vector3().crossVectors(tan, up).normalize();
    const L = p.clone().addScaledVector(right, -halfW);
    const R = p.clone().addScaledVector(right, halfW);
    verts.push(L.x, WATER_Y, L.z, R.x, WATER_Y, R.z);
    uvs.push(0, t * 52, 1, t * 52);
    if (i < SAMPLES) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();

  const uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.4, 0.6, -0.5).normalize() },
    uSunColor: { value: new THREE.Color(0xfff1d6) },
    uSkyColor: { value: new THREE.Color(0x88b4dc) },
    uFogColor: { value: fog.color.clone() },
    uFogDensity: { value: fog.density },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vFogDepth;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.y += sin(p.x * 0.21 + uTime * 1.7) * 0.055 + cos(p.z * 0.16 - uTime * 1.35) * 0.045;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        vec4 mv = viewMatrix * wp;
        vFogDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vFogDepth;

      void main() {
        float edge = min(vUv.x, 1.0 - vUv.x);
        float w1 = sin(vUv.y * 13.0 - uTime * 2.5 + vUv.x * 8.5);
        float w2 = cos(vUv.y * 20.0 - uTime * 3.2 - vUv.x * 12.0);
        float w3 = sin(vWorldPos.x * 0.42 + vWorldPos.z * 0.34 + uTime * 2.1);
        float w4 = cos(vWorldPos.x * 0.9 - vWorldPos.z * 0.7 - uTime * 2.8);
        vec3 n = normalize(vec3((w1 + w3 * 0.7 + w4 * 0.35) * 0.08, 1.0, (w2 - w3 * 0.65 + w4 * 0.3) * 0.08));

        vec3 V = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(dot(n, V), 0.0), 3.4);

        vec3 shallowCol = vec3(0.16, 0.40, 0.42);
        vec3 deepCol = vec3(0.05, 0.20, 0.33);
        vec3 baseCol = mix(shallowCol, deepCol, smoothstep(0.0, 0.35, edge));
        vec3 col = mix(baseCol, uSkyColor * 0.95, clamp(0.22 + fresnel * 0.72, 0.0, 0.90));

        vec3 L = normalize(uSunDir);
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(n, H), 0.0), 110.0) * smoothstep(0.0, 0.14, L.y);
        col += uSunColor * spec * 1.25;

        float foamNoise = 0.5 + 0.5 * sin(vUv.y * 29.0 - uTime * 2.2 + w1 * 2.1);
        float foam = (1.0 - smoothstep(0.01, 0.11, edge)) * smoothstep(0.28, 0.82, foamNoise);
        col = mix(col, vec3(0.86, 0.92, 0.95), foam * 0.56);

        float alpha = smoothstep(0.0, 0.075, edge) * (0.74 + fresnel * 0.22);
        float fogF = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.96));
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 2;
  scene.add(mesh);

  return {
    mesh,
    update(time, lighting, fog) {
      uniforms.uTime.value = time;
      uniforms.uSunDir.value.copy(lighting.sunDir);
      uniforms.uSunColor.value.copy(lighting.sunColor);
      uniforms.uSkyColor.value.copy(lighting.skyColor);
      uniforms.uFogColor.value.copy(fog.color);
      uniforms.uFogDensity.value = fog.density;
    },
  };
}
