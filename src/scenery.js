import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { env, rand, scalePoints } from "./env.js";

export function createSky() {
  const group = new THREE.Group();
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(420, 32, 24),
    new THREE.ShaderMaterial({
      uniforms: env,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 vDir;
        void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `varying vec3 vDir;
        uniform vec3 uZenith, uMid, uHorizon; uniform float uFlash;
        void main(){
          float h = max(normalize(vDir).y, 0.);
          vec3 c = mix(uHorizon, uMid, smoothstep(0., .2, h));
          c = mix(c, uZenith, smoothstep(.12, .62, h));
          c += vec3(.16, .11, .07) * uFlash * (1. - h);
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }`,
    }),
  );
  dome.renderOrder = -10;
  dome.frustumCulled = false;

  const count = 900;
  const position = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const a = rand(0, Math.PI * 2);
    const y = rand(0.06, 1);
    const r = Math.sqrt(1 - y * y);
    position.set([Math.cos(a) * r * 400, y * 400, Math.sin(a) * r * 400], i * 3);
    seed[i] = Math.random();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
  const stars = scalePoints(
    new THREE.Points(
      geometry,
      new THREE.ShaderMaterial({
        uniforms: { ...env, uPx: { value: 1 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `attribute float aSeed; uniform float uTime, uPx; varying float vA;
          void main(){
            vec4 mv = modelViewMatrix * vec4(position, 1.);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = max(1.5, (.7 + 1.5 * pow(aSeed, 6.)) * uPx / -mv.z);
            vA = (.35 + .65 * aSeed) * (.75 + .25 * sin(uTime * (.6 + aSeed * 2.) + aSeed * 60.));
          }`,
        fragmentShader: `varying float vA; uniform float uNight;
          void main(){
            float d = length(gl_PointCoord - .5) * 2.;
            gl_FragColor = vec4(1., .95, .86, vA * uNight * smoothstep(1., .2, d));
            #include <colorspace_fragment>
          }`,
      }),
    ),
  );
  stars.renderOrder = -9;
  group.add(dome, stars);
  return group;
}

export function createWater(resolution) {
  const shader = {
    name: "PondShader",
    uniforms: {
      color: { value: null },
      tDiffuse: { value: null },
      textureMatrix: { value: null },
      uTime: { value: 0 },
      uCalm: { value: 1 },
      uHorizon: { value: new THREE.Color() },
      uDeep: { value: new THREE.Color("#1d3a35") },
      uRipples: { value: Array.from({ length: 8 }, () => new THREE.Vector3(0, 0, -99)) },
    },
    vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW;
      void main(){
        vUv = textureMatrix * vec4(position, 1.);
        vec4 w = modelMatrix * vec4(position, 1.);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `uniform sampler2D tDiffuse; uniform vec3 color, uHorizon, uDeep, uRipples[8];
      uniform float uTime, uCalm; varying vec4 vUv; varying vec3 vW;
      void main(){
        vec2 p = vW.xz;
        vec2 n = vec2(0.);
        n += vec2(.8, .6) * cos(dot(p, vec2(.8, .6)) * 1.3 + uTime * .9);
        n += vec2(-.5, .86) * cos(dot(p, vec2(-.5, .86)) * 2.3 + uTime * 1.2) * .7;
        n += vec2(.2, .98) * cos(dot(p, vec2(.2, .98)) * 5.1 - uTime * 1.7 + sin(p.x)) * .45;
        n += vec2(-.9, .4) * cos(dot(p, vec2(-.9, .4)) * 7.7 + uTime * 2.1 + sin(p.y * .7)) * .25;
        n *= uCalm;
        float ring = 0.;
        for (int i = 0; i < 8; i++) {
          vec2 d = p - uRipples[i].xy;
          float age = uTime - uRipples[i].z;
          float r = length(d), front = r - age * 1.7;
          float w = sin(front * 8.) * exp(-front * front * 2.) * exp(-age * .8);
          n += d / max(r, .01) * w * 5.;
          ring += w;
        }
        vec3 toCam = cameraPosition - vW;
        float dist = length(toCam);
        vec4 uv = vUv;
        uv.xy += n * vec2(.006, .012) * uv.w * smoothstep(0., 6., dist) / (1. + dist * .02);
        vec3 refl = texture2DProj(tDiffuse, uv).rgb;
        float facing = max(toCam.y / dist, 0.);
        float fres = pow(1. - facing, 2.5);
        vec3 c = mix(uDeep * (.35 + uHorizon * .8), refl, .28 + .66 * fres);
        c += uHorizon * max(ring, 0.) * .35;
        c = mix(c, uHorizon, smoothstep(70., 280., dist));
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  };
  const water = new Reflector(new THREE.PlaneGeometry(900, 900), {
    shader, textureWidth: resolution.x, textureHeight: resolution.y, clipBias: 0.003, multisample: 0,
  });
  water.rotation.x = -Math.PI / 2;
  const u = water.material.uniforms;
  u.uTime = env.uTime;
  u.uHorizon = env.uHorizon;
  let next = 0;
  water.ripple = (x, z) => u.uRipples.value[next++ % 8].set(x, z, env.uTime.value);
  water.calm = (v) => { u.uCalm.value = v; };
  return water;
}

function palmTexture(seed) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 1024;
  const c = canvas.getContext("2d");
  c.strokeStyle = c.fillStyle = "#fff";
  c.lineCap = "round";
  const lean = [-70, 50, 95, -30][seed];
  const top = { x: 256 + lean, y: 270 };
  for (let i = 0; i <= 60; i++) {
    const t = i / 60;
    c.beginPath();
    c.arc(256 + lean * t * t, 1024 - (1024 - top.y) * t, 13 - 7 * t, 0, 7);
    c.fill();
  }
  // Each frond is a drooping rib with leaflets hanging from it.
  const fronds = 15;
  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * Math.PI * 2 + seed * 0.4;
    const reach = 150 + ((i * 37 + seed * 53) % 70);
    const dx = Math.cos(a) * reach;
    const up = Math.sin(a) * 120 - 50;
    const point = (t) => ({ x: top.x + dx * t, y: top.y + up * t + 150 * t * t });
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(top.x, top.y);
    for (let t = 0.05; t <= 1; t += 0.05) { const q = point(t); c.lineTo(q.x, q.y); }
    c.stroke();
    c.lineWidth = 2.6;
    for (let t = 0.12; t < 1; t += 0.028) {
      const q = point(t);
      const leaf = 64 * Math.sin(Math.PI * Math.min(1, t * 0.8 + 0.16));
      for (const side of [-1, 1]) {
        c.beginPath();
        c.moveTo(q.x, q.y);
        c.quadraticCurveTo(q.x + side * leaf * 0.4 + dx * 0.05, q.y + leaf * 0.2, q.x + side * leaf * 0.5 + dx * 0.1, q.y + leaf);
        c.stroke();
      }
    }
  }
  return new THREE.CanvasTexture(canvas);
}

function bankTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 2048;
  canvas.height = 256;
  const c = canvas.getContext("2d");
  c.fillStyle = "#fff";
  c.fillRect(0, 226, 2048, 30);
  for (let i = 0; i < 420; i++) {
    const x = rand(0, 2048);
    const hill = 60 + 45 * Math.sin(x * 0.0123) + 30 * Math.sin(x * 0.0307 + 2);
    const r = rand(10, 34);
    for (const wrap of [-2048, 0, 2048]) {
      c.beginPath();
      c.arc(x + wrap, 256 - rand(0, hill), r, 0, 7);
      c.fill();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

// `extra` lengthens the pond beyond its first 200 metres.
export function createBanks(extra) {
  const group = new THREE.Group();
  const material = (map, repeat = 1) =>
    new THREE.ShaderMaterial({
      uniforms: { ...env, uMap: { value: map }, uRepeat: { value: repeat }, uTint: { value: new THREE.Color("#101f2c") } },
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 vUv; varying float vDist; uniform float uRepeat;
        void main(){
          vUv = vec2(uv.x * uRepeat, uv.y);
          vec4 mv = modelViewMatrix * vec4(position, 1.);
          vDist = length(mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `varying vec2 vUv; varying float vDist; uniform sampler2D uMap; uniform vec3 uTint, uHorizon, uMid;
        void main(){
          float a = texture2D(uMap, vUv).a;
          if (a < .02) discard;
          vec3 haze = mix(uHorizon, uMid, .35);
          gl_FragColor = vec4(mix(uTint, haze, .12 + .74 * smoothstep(12., 170., vDist)), a);
          #include <colorspace_fragment>
        }`,
    });

  const bank = bankTexture();
  const strip = (width, height, repeat, x, z, turn) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material(bank, repeat));
    mesh.position.set(x, height / 2 - 0.3, z);
    mesh.rotation.y = turn;
    mesh.renderOrder = -6;
    group.add(mesh);
  };
  strip(420, 15, 3, 0, -215 - extra, 0);
  strip(330 + extra, 9, 4 + extra / 82, -36, -80 - extra / 2, Math.PI / 2);
  strip(330 + extra, 9, 4 + extra / 82, 36, -80 - extra / 2, -Math.PI / 2);

  const palms = [0, 1, 2, 3].map((s) => material(palmTexture(s)));
  const plane = new THREE.PlaneGeometry(1, 2).translate(0, 1, 0);
  const spots = [];
  for (let z = 4; z > -200 - extra; z -= rand(8, 14)) {
    for (const side of [-1, 1]) spots.push([side * rand(17, 34), z + rand(-4, 4)]);
  }
  for (let i = 0; i < 16; i++) spots.push([rand(-70, 70), rand(-206, -188) - extra]);
  // Far palms first, so the transparent layers stack correctly.
  spots.sort((a, b) => a[1] - b[1]);
  spots.forEach(([x, z], i) => {
    const palm = new THREE.Mesh(plane, palms[i % 4]);
    const s = rand(6, 9.5);
    palm.scale.set(s * (Math.random() < 0.5 ? -1 : 1), s, 1);
    palm.position.set(x, -0.3, z);
    palm.renderOrder = -5;
    group.add(palm);
  });
  return group;
}
