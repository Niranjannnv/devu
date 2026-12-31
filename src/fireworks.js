import * as THREE from "three";
import { env, rand, scalePoints } from "./env.js";

const RISE = 1.1;
const RAYS = 120;
const TRAIL = 5;
const COLORS = ["#ffc65c", "#ffe2b0", "#ff8f86", "#a9e0b4", "#9db8ff"];

export function createFireworks(pool = 8) {
  const group = new THREE.Group();
  const count = RAYS * TRAIL;
  const dir = new Float32Array(count * 3);
  const lag = new Float32Array(count);
  for (let i = 0; i < RAYS; i++) {
    const y = 1 - (2 * (i + 0.5)) / RAYS;
    const a = i * 2.39996;
    const r = Math.sqrt(1 - y * y);
    const v = rand(0.82, 1.08);
    for (let k = 0; k < TRAIL; k++) {
      dir.set([Math.cos(a) * r * v, y * v, Math.sin(a) * r * v], (i * TRAIL + k) * 3);
      lag[i * TRAIL + k] = k / TRAIL;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(dir, 3));
  geometry.setAttribute("aLag", new THREE.BufferAttribute(lag, 1));

  // The same burst with its rays sent out along a heart curve.
  const heartDir = new Float32Array(count * 3);
  for (let i = 0; i < RAYS; i++) {
    const a = (i / RAYS) * Math.PI * 2;
    const v = i % 5 ? rand(0.97, 1.03) : rand(0.3, 0.9);
    const x = Math.sin(a) ** 3 * 0.94 * v;
    const y = ((13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 17) * v;
    for (let k = 0; k < TRAIL; k++) heartDir.set([x, y, rand(-0.03, 0.03)], (i * TRAIL + k) * 3);
  }
  const heartGeometry = new THREE.BufferGeometry();
  heartGeometry.setAttribute("position", new THREE.BufferAttribute(heartDir, 3));
  heartGeometry.setAttribute("aLag", geometry.attributes.aLag);

  const bursts = Array.from({ length: pool }, () => {
    const uniforms = {
      uTime: env.uTime, uPx: { value: 1 }, uStart: { value: -99 }, uPower: { value: 9 },
      uAt: { value: new THREE.Vector3() }, uColor: { value: new THREE.Color() },
    };
    const points = scalePoints(
      new THREE.Points(
        geometry,
        new THREE.ShaderMaterial({
          uniforms,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          vertexShader: `attribute float aLag; uniform float uTime, uStart, uPower, uPx; uniform vec3 uAt; varying float vA, vHot;
            void main(){
              float t = uTime - uStart;
              vec3 p; float size = .34;
              if (t < ${RISE}) {
                float k = clamp(t / ${RISE} - aLag * .16, 0., 1.);
                p = uAt * vec3(1., 1. - pow(1. - k, 2.), 1.);
                p.x += sin(k * 9.) * .12;
                vA = (1. - aLag) * .07; vHot = 1.; size = .3;
              } else {
                float b = max(t - ${RISE} - aLag * .3, 0.);
                p = uAt + position * uPower * (1. - exp(-1.9 * b)) / 1.9;
                p.y -= .85 * b * b;
                float life = clamp(1. - b / 2.7, 0., 1.);
                vA = life * (1. - aLag * .8) * (.7 + .3 * sin(uTime * 24. + position.x * 90.));
                vHot = exp(-b * 2.6);
                size *= .55 + .7 * life;
              }
              vec4 mv = modelViewMatrix * vec4(p, 1.);
              gl_Position = projectionMatrix * mv;
              gl_PointSize = max(1.5, size * uPx / -mv.z);
            }`,
          fragmentShader: `uniform vec3 uColor; varying float vA, vHot;
            void main(){
              float d = length(gl_PointCoord - .5) * 2.;
              gl_FragColor = vec4(mix(uColor, vec3(1., .95, .85), vHot * .8), vA * pow(max(1. - d, 0.), 1.4) * 1.5);
              #include <colorspace_fragment>
            }`,
        }),
      ),
    );
    points.visible = false;
    group.add(points);
    return { points, uniforms };
  });

  let next = 0;
  return {
    group,
    launch(x, y, z, heart = false) {
      const { points, uniforms } = bursts[next % pool];
      uniforms.uStart.value = env.uTime.value;
      uniforms.uAt.value.set(x, y, z);
      points.geometry = heart ? heartGeometry : geometry;
      uniforms.uPower.value = heart ? 11 : rand(8, 13);
      uniforms.uColor.value.set(heart ? "#ff5f7d" : COLORS[next % COLORS.length]);
      points.visible = true;
      next++;
    },
    update() {
      let flash = 0;
      for (const { points, uniforms } of bursts) {
        const t = env.uTime.value - uniforms.uStart.value - RISE;
        if (t > 3.2) points.visible = false;
        else if (t > 0) flash += Math.exp(-t * 4);
      }
      env.uFlash.value = Math.min(flash, 1.5);
    },
  };
}
