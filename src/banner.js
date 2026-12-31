import * as THREE from "three";
import { env } from "./env.js";

export const WIDTH = 3.3;
export const TOP = 5.4;
// Where the photo sits on the cloth, for upright and for wide photos.
const TALL = { w: 1024, h: 1400, x: 92, y: 110, pw: 840, ph: 1120 };
const WIDE = { w: 1024, h: 910, x: 92, y: 110, pw: 840, ph: 630 };
const ZARI = "#d9a94a";

// Embroidery: a vine along a strip, with leaves, small flowers and mirror discs.
function vine(c, x0, y0, x1, y1, amp) {
  const length = Math.hypot(x1 - x0, y1 - y0);
  const waves = Math.round(length / 150);
  c.save();
  c.translate(x0, y0);
  c.rotate(Math.atan2(y1 - y0, x1 - x0));
  const at = (d) => Math.sin((d / length) * waves * Math.PI * 2) * amp;
  c.strokeStyle = c.fillStyle = ZARI;
  c.lineWidth = 3.2;
  c.beginPath();
  for (let d = 0; d <= length; d += 4) c.lineTo(d, at(d));
  c.stroke();
  const step = length / waves / 6;
  for (let i = 0; i < waves * 6; i++) {
    const d = (i + 0.5) * step;
    const side = i % 2 ? 1 : -1;
    c.save();
    c.translate(d, at(d));
    c.rotate(side * 0.95);
    c.beginPath();
    c.ellipse(13, 0, 12, 4.6, 0, 0, 7);
    c.fill();
    c.restore();
  }
  for (let i = 0; i < waves * 2; i++) {
    const d = ((i + 0.5) * length) / waves / 2;
    const y = -at(d) * 0.75;
    if (i % 2) {
      for (let k = 0; k < 6; k++) {
        c.beginPath();
        c.arc(d + Math.cos(k * 1.047) * 8, y + Math.sin(k * 1.047) * 8, 4.8, 0, 7);
        c.fillStyle = "#efd9b6";
        c.fill();
      }
      c.beginPath(); c.arc(d, y, 4, 0, 7); c.fillStyle = ZARI; c.fill();
    } else {
      const g = c.createLinearGradient(d - 9, y - 9, d + 9, y + 9);
      g.addColorStop(0, "#f7fbff"); g.addColorStop(0.5, "#93a7c9"); g.addColorStop(1, "#e8eef8");
      c.beginPath(); c.arc(d, y, 13, 0, 7); c.fillStyle = ZARI; c.fill();
      c.beginPath(); c.arc(d, y, 9, 0, 7); c.fillStyle = g; c.fill();
      c.fillStyle = ZARI;
    }
  }
  c.restore();
}

function clothTexture(image, TEX, anisotropy, scale) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(TEX.w * scale);
  canvas.height = Math.round(TEX.h * scale);
  const c = canvas.getContext("2d");
  c.scale(scale, scale);
  c.fillStyle = "#16234f";
  c.fillRect(0, 0, TEX.w, TEX.h);
  c.fillStyle = "rgba(255,255,255,.028)";
  for (let y = 0; y < TEX.h; y += 4) c.fillRect(0, y, TEX.w, 1.5);
  for (let x = 0; x < TEX.w; x += 4) c.fillRect(x, 0, 1.5, TEX.h);

  const { x, y, pw, ph } = TEX;
  vine(c, x / 2, 60, x / 2, TEX.h - 100, 13);
  vine(c, TEX.w - x / 2, 60, TEX.w - x / 2, TEX.h - 100, 13);
  vine(c, x, y / 2, x + pw, y / 2, 15);
  vine(c, x, y + ph + 70, x + pw, y + ph + 70, 26);
  c.fillStyle = ZARI;
  c.fillRect(0, TEX.h - 30, TEX.w, 5);
  c.fillRect(0, TEX.h - 20, TEX.w, 12);

  c.drawImage(image, x, y, pw, ph);
  c.strokeStyle = ZARI;
  c.lineWidth = 4;
  c.strokeRect(x - 2, y - 2, pw + 4, ph + 4);
  c.lineWidth = 2.5;
  c.setLineDash([11, 8]);
  c.strokeRect(x - 11, y - 11, pw + 22, ph + 22);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

export function createBanner(wide, anisotropy, scale) {
  const TEX = wide ? WIDE : TALL;
  const HEIGHT = (WIDTH * TEX.h) / TEX.w;
  const group = new THREE.Group();
  const uniforms = {
    uTime: env.uTime,
    uNight: env.uNight,
    uMap: { value: null },
    uOpen: { value: 0 },
    uWind: { value: 1 },
    uPhase: { value: Math.random() * 9 },
    uPush: { value: new THREE.Vector3(0.5, 2, 0) },
  };
  const cloth = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1, 36, 110),
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.DoubleSide,
      vertexShader: `
        #define W ${WIDTH.toFixed(3)}
        #define H ${HEIGHT.toFixed(3)}
        uniform float uTime, uOpen, uWind, uPhase; uniform vec3 uPush;
        varying vec2 vUv; varying vec3 vN, vW;
        // Point on the cloth: x across, s down from the rod. Past uOpen it is still rolled up.
        vec3 cloth(float x, float s){
          float open = uOpen * (H + .02);
          vec3 p = vec3(x, -s, 0.);
          if (s > open) {
            float r = .17 - (s - open) * .017;
            float a = (s - open) / .15;
            p.y = -open - r * sin(a);
            p.z = .17 - r * cos(a);
          }
          float k = min(s, open) / H;
          float t = uTime + uPhase;
          p.z += uWind * k * (.2 * sin(x * 1.5 + s * 1.1 - t * 1.5) + .09 * sin(x * 3.1 - s * 1.9 + t * 2.1));
          p.x += uWind * k * k * .07 * sin(t * .9);
          vec2 d = vec2(x - uPush.x, s - uPush.y);
          p.z -= uPush.z * k * exp(-dot(d, d) * .7);
          return p;
        }
        void main(){
          vUv = uv;
          float x = position.x * W, s = (1. - uv.y) * H, e = .02;
          vec3 p = cloth(x, s);
          vec3 n = cross(cloth(x + e, s) - p, p - cloth(x, s + e));
          vN = normalize(mat3(modelMatrix) * n);
          vec4 w = modelMatrix * vec4(p, 1.);
          vW = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: `
        uniform sampler2D uMap; uniform float uNight; varying vec2 vUv; varying vec3 vN, vW;
        void main(){
          vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
          bool front = gl_FrontFacing;
          if (!front) n = -n;
          vec3 l = normalize(vec3(-.45, .5, .8));
          vec3 c = texture2D(uMap, vUv).rgb;
          vec2 q = vUv * vec2(${TEX.w}., ${TEX.h}.);
          float photo = step(${TEX.x}., q.x) * step(q.x, ${TEX.x + TEX.pw}.) *
            step(${TEX.h - TEX.y - TEX.ph}., q.y) * step(q.y, ${TEX.h - TEX.y}.);
          float lit = max(dot(n, l), 0.);
          if (front) {
            float gold = (1. - photo) * smoothstep(.05, .3, c.r);
            vec3 h = normalize(l + v);
            c *= mix(1., .55 + .62 * lit, mix(1., .55, photo));
            c += gold * vec3(1., .72, .32) * pow(max(dot(n, h), 0.), 40.) * .55;
            c *= mix(1., .92, uNight);
          } else {
            c = vec3(.0080, .0168, .0782) * (.5 + 1.1 * lit);
          }
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }`,
    }),
  );
  cloth.position.y = TOP;
  cloth.frustumCulled = false;

  const brass = new THREE.MeshStandardMaterial({ color: "#c08f3a", roughness: 0.4, metalness: 0.35 });
  const wood = new THREE.MeshStandardMaterial({ color: "#3d2a22", roughness: 0.8 });
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, WIDTH + 0.5, 12), brass);
  rod.rotation.z = Math.PI / 2;
  rod.position.set(0, TOP + 0.03, -0.03);
  group.add(cloth, rod);
  for (const side of [-1, 1]) {
    const x = side * (WIDTH / 2 + 0.18);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, TOP + 1.2, 10), wood);
    pole.position.set(x, (TOP + 1.2) / 2 - 1, -0.1);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), brass);
    finial.position.set(x, TOP + 0.28, -0.1);
    finial.scale.y = 1.4;
    group.add(pole, finial);
  }

  // A tap pushes the cloth, which then swings back like a spring.
  let push = 0;
  let speed = 0;
  return {
    group,
    height: HEIGHT,
    get shown() { return uniforms.uMap.value !== null; },
    // Each cloth takes several megabytes of graphics memory, so it exists only near its stop.
    show(image) { uniforms.uMap.value = clothTexture(image, TEX, anisotropy, scale); },
    hide() {
      uniforms.uMap.value?.dispose();
      uniforms.uMap.value = null;
    },
    set open(v) { uniforms.uOpen.value = v; },
    wind(v) { uniforms.uWind.value = v; },
    push(x, y, force) {
      uniforms.uPush.value.x = x;
      uniforms.uPush.value.y = TOP - y;
      speed += force;
    },
    update(dt) {
      speed += (-38 * push - 3.2 * speed) * dt;
      push += speed * dt;
      uniforms.uPush.value.z = push;
    },
  };
}
