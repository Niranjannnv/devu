import * as THREE from "three";
import { env, rand, scalePoints } from "./env.js";

const SPREAD = 0.55;

export function createLights(count) {
  const from = new Float32Array(count * 3);
  const to = new Float32Array(count * 3);
  const seed = new Float32Array(count * 3);
  for (let i = 0; i < count * 3; i++) seed[i] = Math.random();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(to, 3));
  geometry.setAttribute("aFrom", new THREE.BufferAttribute(from, 3));
  geometry.setAttribute("aSeed", new THREE.BufferAttribute(seed, 3));
  const uniforms = {
    uTime: env.uTime, uPx: { value: 1 }, uMix: { value: 1 }, uWander: { value: 0.02 },
    uSize: { value: 0.13 }, uAlpha: { value: 1 },
  };
  const points = scalePoints(
    new THREE.Points(
      geometry,
      new THREE.ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `attribute vec3 aFrom, aSeed; varying float vA; varying float vWarm;
          uniform float uTime, uPx, uMix, uWander, uSize;
          void main(){
            float m = clamp(uMix * (1. + ${SPREAD}) - aSeed.x * ${SPREAD}, 0., 1.);
            m = m * m * (3. - 2. * m);
            vec3 p = mix(aFrom, position, m);
            p += (aSeed - .5) * vec3(2.4, 2., 3.) * sin(m * 3.14159);
            vec3 t = uTime * (.35 + aSeed * .6) + aSeed.yzx * 40.;
            p += uWander * vec3(sin(t.x), sin(t.y * 1.3), cos(t.z));
            vec4 mv = modelViewMatrix * vec4(p, 1.);
            gl_Position = projectionMatrix * mv;
            float flicker = .75 + .25 * sin(uTime * (2. + aSeed.z * 5.) + aSeed.y * 50.);
            gl_PointSize = clamp(uSize * (.7 + .8 * aSeed.y * aSeed.y) * uPx / -mv.z, 1.5, 60.);
            vA = flicker * smoothstep(.6, 2.5, -mv.z);
            vWarm = aSeed.z;
          }`,
        fragmentShader: `varying float vA, vWarm; uniform float uAlpha;
          void main(){
            float d = length(gl_PointCoord - .5) * 2.;
            float core = smoothstep(.42, .1, d), halo = pow(max(1. - d, 0.), 2.);
            vec3 c = mix(vec3(1., .5, .13), vec3(1., .72, .3), vWarm);
            gl_FragColor = vec4(mix(c, vec3(1., .9, .66), core), (core + halo * .5) * vA * uAlpha);
            #include <colorspace_fragment>
          }`,
      }),
    ),
  );
  points.renderOrder = 5;

  let duration = 1;
  const ease = (m) => m * m * (3 - 2 * m);
  return {
    points,
    count,
    uniforms,
    // fill(i, out) writes the new place of light i.
    moveTo(fill, seconds) {
      const mix = uniforms.uMix.value;
      const out = [0, 0, 0];
      for (let i = 0; i < count; i++) {
        const m = ease(Math.min(1, Math.max(0, mix * (1 + SPREAD) - seed[i * 3] * SPREAD)));
        for (let k = 0; k < 3; k++) from[i * 3 + k] += (to[i * 3 + k] - from[i * 3 + k]) * m;
        fill(i, out);
        to.set(out, i * 3);
      }
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.aFrom.needsUpdate = true;
      duration = Math.max(seconds, 0.001);
      uniforms.uMix.value = 0;
    },
    update(dt) {
      uniforms.uMix.value = Math.min(1, uniforms.uMix.value + dt / duration);
    },
  };
}

// Even sample of the shape of a word: returns x, y pairs one unit wide.
const cache = new Map();
export function wordPoints(word, count) {
  const key = `${word}/${count}`;
  if (cache.has(key)) return cache.get(key);
  const canvas = document.createElement("canvas");
  const c = canvas.getContext("2d", { willReadFrequently: true });
  const font = "600 260px Kalnia, Georgia, serif";
  c.font = font;
  const width = Math.ceil(c.measureText(word).width) + 40;
  canvas.width = width;
  canvas.height = 420;
  c.font = font;
  c.textBaseline = "alphabetic";
  c.fillText(word, 20, 300);
  const data = c.getImageData(0, 0, width, 420).data;
  const filled = (x, y) => data[((y | 0) * width + (x | 0)) * 4 + 3] > 128;
  let area = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 128) area++;
  const step = Math.sqrt(area / count) * 0.97;
  const spots = [];
  for (let y = 0; y < 420; y += step) {
    for (let x = 0; x < width; x += step) {
      const px = x + rand(-0.35, 0.35) * step;
      const py = y + rand(-0.35, 0.35) * step;
      if (px >= 0 && py >= 0 && px < width && py < 420 && filled(px, py)) spots.push([(px - width / 2) / width, (205 - py) / width]);
    }
  }
  for (let i = spots.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [spots[i], spots[j]] = [spots[j], spots[i]];
  }
  const result = { spots: spots.length ? spots : [[0, 0]], aspect: width / 260 };
  cache.set(key, result);
  return result;
}

const EXTRA = 40;

export function createLamps(extra) {
  const SET = Math.round(44 + extra * 0.3);
  const total = SET + EXTRA;
  const profile = [[0, 0], [0.12, 0], [0.2, 0.04], [0.27, 0.12], [0.3, 0.17], [0.27, 0.17], [0.2, 0.09], [0, 0.07]];
  const bowls = new THREE.InstancedMesh(
    new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 20),
    new THREE.MeshStandardMaterial({ color: "#a2573a", roughness: 0.85, emissive: "#ff8a2a", emissiveIntensity: 0.12, side: THREE.DoubleSide }),
    total,
  );
  bowls.frustumCulled = false;
  const position = new Float32Array(total * 3);
  const seed = new Float32Array(total).map(() => Math.random());
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
  const flames = scalePoints(
    new THREE.Points(
      geometry,
      new THREE.ShaderMaterial({
        uniforms: { uTime: env.uTime, uPx: { value: 1 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `attribute float aSeed; uniform float uTime, uPx; varying float vF;
          void main(){
            vec4 mv = modelViewMatrix * vec4(position, 1.);
            gl_Position = projectionMatrix * mv;
            vF = sin(uTime * 7. + aSeed * 60.) * .6 + sin(uTime * 12.7 + aSeed * 20.) * .4;
            gl_PointSize = clamp((1.5 + .06 * vF) * uPx / -mv.z, 2., 420.);
          }`,
        fragmentShader: `varying float vF;
          void main(){
            vec2 p = (gl_PointCoord - .5) * vec2(2., -2.);
            float halo = pow(max(1. - length(p), 0.), 2.6);
            vec2 q = p - vec2(vF * .025 * smoothstep(-.05, .3, p.y), .06);
            float w = .075 * sqrt(clamp((.26 - q.y) / .34, 0., 1.));
            float flame = smoothstep(w, w * .45, abs(q.x)) * smoothstep(-.12, -.05, q.y) * step(q.y, .26);
            vec3 c = vec3(1., .42, .1) * halo * .55 + mix(vec3(1., .55, .12), vec3(1., .93, .7), smoothstep(.2, -.05, q.y)) * flame;
            gl_FragColor = vec4(c, 1.);
            #include <colorspace_fragment>
          }`,
      }),
    ),
  );
  flames.renderOrder = 6;

  const lamps = Array.from({ length: total }, (_, i) => {
    if (i >= SET) return { x: 0, z: 40, born: 0, scale: 0 };
    const side = i % 2 ? 1 : -1;
    return { x: side * rand(3.2, 11), z: 6 - (i / SET) * (104 + extra) + rand(-1, 1), born: -9, scale: rand(0.85, 1.25) };
  });
  let next = 0;
  const matrix = new THREE.Matrix4();
  return {
    objects: [bowls, flames],
    add(x, z) {
      lamps[SET + (next++ % EXTRA)] = { x, z, born: env.uTime.value, scale: 1.1 };
    },
    update(calm) {
      const t = env.uTime.value;
      lamps.forEach((l, i) => {
        const grow = Math.min(1, (t - l.born) / 0.5);
        const s = l.scale * grow * (2 - grow);
        const x = l.x + Math.sin(t * 0.21 + i) * 0.35 * calm;
        const y = Math.sin(t * 1.1 + i * 2.3) * 0.025 * calm - 0.03;
        const z = l.z + Math.cos(t * 0.17 + i * 1.7) * 0.35 * calm;
        matrix.makeScale(s, s, s).setPosition(x, y, z);
        bowls.setMatrixAt(i, matrix);
        position.set(s > 0.01 ? [x, y + 0.24 * s, z] : [0, -50, 0], i * 3);
      });
      bowls.instanceMatrix.needsUpdate = true;
      geometry.attributes.position.needsUpdate = true;
    },
  };
}
