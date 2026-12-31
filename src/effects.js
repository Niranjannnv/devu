import * as THREE from "three";
import { env, rand, smooth } from "./env.js";

const dummy = new THREE.Object3D();
const UP = new THREE.Vector3(0, 1, 0);

// One curved petal: base at the origin, tip along +y, cupped towards +z.
function petalGeometry(width, cup, curl) {
  const geometry = new THREE.PlaneGeometry(1, 1, 4, 6);
  const at = geometry.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const u = at.getX(i) * 2;
    const v = at.getY(i) + 0.5;
    const w = width * Math.pow(Math.sin(Math.PI * Math.min(0.97, 0.1 + v * 0.87)), 0.7);
    at.setXYZ(i, (u * w) / 2, v, cup * u * u * w + curl * v * v);
  }
  geometry.computeVertexNormals();
  return geometry;
}

// Marigold and rose petals drifting down round the camera. They tumble in the
// air, settle on the pond, float for a while and then fall again further on.
function createPetals(count) {
  const mesh = new THREE.InstancedMesh(
    petalGeometry(0.62, 0.3, 0.22),
    new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.55 }),
    count,
  );
  mesh.frustumCulled = false;
  const tints = ["#ff9d1e", "#ffb52e", "#f27a12", "#ffc94d", "#d8375a", "#ef6d86"].map((c) => new THREE.Color(c));
  const spare = Math.floor(count * 0.35);
  const petals = Array.from({ length: count }, (_, i) => {
    mesh.setColorAt(i, tints[i % tints.length]);
    return {
      p: new THREE.Vector3(0, -9, 0), v: new THREE.Vector3(), r: new THREE.Euler(rand(0, 6), rand(0, 6), rand(0, 6)),
      spin: new THREE.Vector3(rand(-2, 2), rand(-1.4, 1.4), rand(-2, 2)),
      size: rand(0.09, 0.17), phase: rand(0, 6.3), rest: 0, burst: i < spare, placed: false,
    };
  });
  let next = 0;

  return {
    mesh,
    burst(x, y, z, n = 14) {
      for (let i = 0; i < Math.min(n, spare); i++) {
        const q = petals[next++ % spare];
        q.p.set(x + rand(-1.4, 1.4), y + rand(-0.6, 0.9), z + rand(0.1, 0.5));
        q.v.set(rand(-1.8, 1.8), rand(0.6, 2.8), rand(0.3, 2));
        q.rest = 0;
        q.placed = true;
      }
    },
    update(dt, t, camera) {
      const { x: cx, z: cz } = camera.position;
      petals.forEach((q, i) => {
        const away = q.p.z > cz - 1 || q.p.z < cz - 21;
        if (!q.burst && (!q.placed || away || q.rest > 7)) {
          // The first fall fills the whole height; later ones start above the frame.
          q.p.set(cx + rand(-6.5, 6.5), q.placed ? rand(6, 9.5) : rand(0.5, 9), cz - rand(3.5, 18));
          q.v.set(0, 0, 0);
          q.rest = 0;
          q.placed = true;
        }
        if (q.p.y > 0.035 && !q.rest) {
          const drag = Math.exp(-1.7 * dt);
          q.v.x = q.v.x * drag + Math.sin(t * 1.3 + q.phase) * 0.7 * dt;
          q.v.y = q.v.y * drag - 1.05 * dt;
          q.v.z = q.v.z * drag + Math.cos(t * 0.9 + q.phase) * 0.5 * dt;
          q.p.addScaledVector(q.v, dt);
          q.r.x += q.spin.x * dt;
          q.r.y += q.spin.y * dt;
          q.r.z += q.spin.z * dt;
        } else if (q.placed) {
          q.rest += dt;
          q.p.y = 0.035;
          q.p.x += Math.sin(q.phase) * 0.05 * dt;
          const flat = 1 - Math.exp(-5 * dt);
          q.r.x += (-Math.PI / 2 + Math.sin(t + q.phase) * 0.06 - q.r.x) * flat;
          q.r.y += (0 - q.r.y) * flat;
        }
        dummy.position.copy(q.p);
        dummy.rotation.copy(q.r);
        dummy.scale.setScalar(q.placed ? q.size * (1 - smooth(5.5, 7, q.rest)) : 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

// Lotuses on both sides of the path. Each opens as the camera comes near.
function createLotuses(count, from, to) {
  const RINGS = [[8, 1, 1.28], [7, 0.86, 0.86], [5, 0.66, 0.42]];
  const each = RINGS.reduce((sum, [n]) => sum + n, 0);
  const flowers = new THREE.InstancedMesh(
    petalGeometry(0.46, 0.34, 0.12),
    new THREE.MeshStandardMaterial({
      side: THREE.DoubleSide, roughness: 0.5, emissive: "#5a1c38", emissiveIntensity: 0.35,
    }),
    count * each,
  );
  const heart = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.1, 10, 8),
    new THREE.MeshStandardMaterial({ color: "#ffd257", emissive: "#ffab2e", emissiveIntensity: 0.9 }),
    count,
  );
  const leaf = new THREE.CircleGeometry(1, 28, 0.16, Math.PI * 2 - 0.32);
  leaf.rotateX(-Math.PI / 2);
  const rim = leaf.attributes.position;
  for (let i = 1; i < rim.count; i++) rim.setY(i, 0.05 + Math.sin(i * 1.7) * 0.02);
  leaf.computeVertexNormals();
  const pads = new THREE.InstancedMesh(
    leaf,
    new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.42, side: THREE.DoubleSide }),
    count * 3,
  );
  flowers.frustumCulled = heart.frustumCulled = pads.frustumCulled = false;

  const pink = new THREE.Color("#f0749c");
  const pale = new THREE.Color("#ffe3ea");
  const tint = new THREE.Color();
  const spots = Array.from({ length: count }, (_, n) => {
    const side = n % 2 ? 1 : -1;
    const spot = {
      x: side * rand(2.5, 6.4), z: from + ((to - from) * (n + rand(0.1, 0.9))) / count,
      size: rand(0.42, 0.66), turn: rand(0, 6.3), phase: rand(0, 6.3), open: -1,
    };
    const blush = rand(0, 0.7);
    RINGS.forEach(([petals], ring) => {
      const first = RINGS.slice(0, ring).reduce((sum, [m]) => sum + m, 0);
      for (let k = 0; k < petals; k++) {
        flowers.setColorAt(n * each + first + k, tint.copy(pale).lerp(pink, blush * (0.5 + ring * 0.25)));
      }
    });
    for (let k = 0; k < 3; k++) {
      const a = spot.turn + k * 2.2;
      const far = k ? rand(0.8, 1.25) : 0.15;
      dummy.position.set(spot.x + Math.cos(a) * far, 0.02 + k * 0.006, spot.z + Math.sin(a) * far);
      dummy.rotation.set(0, a, 0);
      dummy.scale.setScalar(rand(0.42, 0.78));
      dummy.updateMatrix();
      pads.setMatrixAt(n * 3 + k, dummy.matrix);
      pads.setColorAt(n * 3 + k, tint.set("#2f6a4c").offsetHSL(rand(-0.03, 0.03), 0, rand(-0.05, 0.05)));
    }
    return spot;
  });

  const place = new THREE.Matrix4();
  const petal = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const lean = new THREE.Quaternion();
  const RIGHT = new THREE.Vector3(1, 0, 0);
  const at = new THREE.Vector3();
  const scale = new THREE.Vector3();

  return {
    objects: [pads, flowers, heart],
    update(dt, camera, still) {
      let changed = false;
      spots.forEach((spot, n) => {
        const goal = still ? 1 : 1 - smooth(5, 13, camera.position.z - spot.z);
        const open = spot.open < 0 ? goal : spot.open + (goal - spot.open) * (1 - Math.exp(-1.6 * dt));
        if (Math.abs(open - spot.open) < 0.0015) return;
        spot.open = open;
        changed = true;
        place.makeTranslation(spot.x, 0.09, spot.z);
        let id = n * each;
        RINGS.forEach(([petals, length, wide], ring) => {
          for (let k = 0; k < petals; k++) {
            turn.setFromAxisAngle(UP, spot.turn + ring * 0.45 + (k / petals) * Math.PI * 2);
            lean.setFromAxisAngle(RIGHT, 0.1 + wide * (0.12 + 0.88 * open));
            at.set(0, 0, 0.06).applyQuaternion(turn);
            petal.compose(at, turn.multiply(lean), scale.setScalar(spot.size * length));
            flowers.setMatrixAt(id++, petal.premultiply(place));
          }
        });
        heart.setMatrixAt(n, petal.compose(at.set(spot.x, 0.17, spot.z), lean.identity(), scale.setScalar(spot.size * (0.6 + open))));
      });
      if (changed) flowers.instanceMatrix.needsUpdate = heart.instanceMatrix.needsUpdate = true;
    },
  };
}

// Paper sky lanterns that climb over the pond at midnight. All motion is in the shader.
function createLanterns(count, z) {
  const profile = [[0.3, 0], [0.38, 0.12], [0.47, 0.5], [0.5, 0.82], [0.43, 1.06], [0.24, 1.2], [0, 1.25]];
  const geometry = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 14);
  const seed = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) seed.set([rand(-1, 1), i / count, rand(0, 1), rand(0, 1)], i * 4);
  geometry.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seed, 4));
  const uniforms = { uTime: env.uTime, uShow: { value: 0 }, uWide: { value: 26 }, uZ: { value: z } };
  const mesh = new THREE.InstancedMesh(
    geometry,
    new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 aSeed; uniform float uTime, uShow, uWide, uZ; varying float vH, vA, vFlick, vFace;
        void main(){
          float climb = fract(aSeed.y + uTime * (.012 + aSeed.w * .008));
          float far = aSeed.z;
          float size = mix(1., 1.7, aSeed.w);
          float sway = sin(uTime * .5 + aSeed.y * 40.) * .12;
          vec3 p = position * size;
          p.xy = mat2(cos(sway), sin(sway), -sin(sway), cos(sway)) * p.xy;
          p += vec3((aSeed.x + sign(aSeed.x) * .4 * (1. - far)) * uWide * (.5 + far) + sin(uTime * .23 + aSeed.w * 30.) * 1.1,
                    .3 + climb * climb * .6 * 46. + climb * 18., uZ - far * 46.);
          vH = position.y / 1.25;
          vFlick = .86 + .14 * sin(uTime * 9. + aSeed.w * 80.) * sin(uTime * 5.3 + aSeed.y * 50.);
          vA = uShow * smoothstep(0., .05, climb) * (1. - smoothstep(.75, 1., climb));
          vFace = abs(normalize(normalMatrix * normal).z);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
        }`,
      fragmentShader: `varying float vH, vA, vFlick, vFace;
        void main(){
          vec3 c = mix(vec3(1., .74, .3), vec3(.86, .2, .05), smoothstep(.05, 1., vH));
          c += vec3(.5, .4, .2) * exp(-vH * 5.);
          gl_FragColor = vec4(c * vFlick * (.62 + .5 * vFace), vA * .93);
          #include <colorspace_fragment>
        }`,
    }),
    count,
  );
  dummy.position.set(0, 0, 0);
  dummy.rotation.set(0, 0, 0);
  dummy.scale.setScalar(1);
  dummy.updateMatrix();
  for (let i = 0; i < count; i++) mesh.setMatrixAt(i, dummy.matrix);
  mesh.frustumCulled = false;
  mesh.visible = false;
  return { mesh, uniforms };
}

// A flock that crosses ahead of the camera while there is light in the sky.
function createBirds(count) {
  const v = [];
  for (const s of [-1, 1]) {
    v.push(0, 0, -0.14, 0, 0, 0.16, s * 0.42, 0, 0.1, 0, 0, -0.14, s * 0.42, 0, 0.1, s * 0.46, 0, -0.1);
    v.push(s * 0.46, 0, -0.1, s * 0.42, 0, 0.1, s * 1.05, 0, 0.14);
  }
  v.push(-0.05, 0, 0, 0.05, 0, 0, 0, 0, -0.42, -0.05, 0, 0, 0, 0, 0.4, 0.05, 0, 0);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  const seed = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const row = Math.ceil(i / 2) * (i % 2 ? 1 : -1);
    seed.set([Math.abs(row) * -1.5 + rand(-0.4, 0.4), rand(-0.6, 0.6), row * 1.3 + rand(-0.4, 0.4), rand(0, 6.3)], i * 4);
  }
  geometry.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seed, 4));
  const uniforms = { uTime: env.uTime, uShow: { value: 1 }, uAhead: { value: new THREE.Vector3() }, uTint: { value: new THREE.Color("#1a1836") } };
  const mesh = new THREE.InstancedMesh(
    geometry,
    new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 aSeed; uniform float uTime; uniform vec3 uAhead;
        void main(){
          float beat = uTime * 7. + aSeed.w;
          float glide = smoothstep(-.2, .5, sin(uTime * .6 + aSeed.w));
          vec3 p = position;
          float w = abs(p.x);
          p.y += w * (sin(beat - w * 1.3) * .75 * glide + .16);
          p.x *= 1. - .16 * abs(sin(beat)) * glide;
          p = vec3(-p.z, p.y, p.x);
          float cross = mod(uTime * 2.6, 110.) - 55.;
          p += vec3(cross + aSeed.x, aSeed.y + sin(uTime * .8 + aSeed.w) * .35 + sin(cross * .07) * 2., aSeed.z) + uAhead;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
        }`,
      fragmentShader: `uniform float uShow; uniform vec3 uTint;
        void main(){ gl_FragColor = vec4(uTint, uShow * .85);
          #include <colorspace_fragment>
        }`,
    }),
    count,
  );
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

const NOISE = `float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p){ return noise(p) * .55 + noise(p * 2.1 + 3.) * .28 + noise(p * 4.3 + 7.) * .17; }`;

function plate(uniforms, fragment) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `${NOISE} varying vec2 vP; ${fragment}`,
    }),
  );
  mesh.frustumCulled = false;
  return mesh;
}

// The moon with its seas and halo, and a meteor every few seconds at night.
function createHeavens() {
  const group = new THREE.Group();
  const moonShow = { value: 0 };
  const moon = plate({ uShow: moonShow }, `uniform float uShow;
    void main(){
      float d = length(vP) * 4.;
      float disc = 1. - smoothstep(.97, 1.02, d);
      vec2 q = vP * 4.;
      vec3 n = vec3(q, sqrt(max(0., 1. - dot(q, q))));
      vec2 s = q / (.55 + n.z);
      float seas = smoothstep(.42, .66, fbm(s * 1.9 + 4.2));
      float rough = fbm(s * 9.);
      float light = smoothstep(-.35, .75, dot(n, normalize(vec3(.55, .35, .6))));
      vec3 c = mix(vec3(1., .96, .86), vec3(.66, .66, .72), seas * .75) * (.82 + .3 * rough) * (.22 + .85 * light);
      c = mix(vec3(1., .95, .86), c, smoothstep(.3, 1., uShow));
        float halo = exp(-max(d - 1., 0.) * 1.7) * .3 * (1. - smoothstep(2.6, 4., d));
      gl_FragColor = vec4(mix(vec3(1., .9, .72), c, disc), uShow * max(disc, halo));
      #include <colorspace_fragment>
    }`);
  moon.scale.setScalar(48);
  moon.position.set(-27, 92, -300);
  moon.renderOrder = -8;

  const meteorShow = { value: 0 };
  const meteor = plate({ uShow: meteorShow }, `uniform float uShow;
    void main(){
      float x = vP.x * .5 + .5;
      float a = pow(x, 2.6) * exp(-abs(vP.y) * mix(9., 3.2, x)) * (1. - smoothstep(.985, 1., x));
      gl_FragColor = vec4(mix(vec3(.62, .74, 1.), vec3(1., .97, .88), x), a * uShow);
      #include <colorspace_fragment>
    }`);
  meteor.renderOrder = -7;
  group.add(moon, meteor);
  let wait = 2;
  let life = 9;
  const from = new THREE.Vector2();
  const way = new THREE.Vector2();
  return {
    group,
    update(dt, camera, night, dawn, still) {
      group.position.set(camera.position.x, 0, camera.position.z);
      moonShow.value = smooth(0.4, 0.75, night) * (1 - dawn) * (0.3 + 0.7 * night);
    // The moon climbs to the upper left as midnight nears, so it never sits behind the year.
    const climb = smooth(0.55, 1, night);
    const side = Math.min(1, Math.max(0.5, camera.aspect));
    moon.position.set(-27 - 45 * side * climb, 92 + 30 * climb, -300);
      life += dt;
      wait -= dt;
      if (wait < 0 && night > 0.35 && dawn < 0.2 && !still) {
        const half = 125 * Math.min(1.3, camera.aspect);
        const a = rand(0.35, 0.75);
        way.set(Math.cos(a) * (Math.random() < 0.5 ? -1 : 1), -Math.sin(a));
        from.set(-way.x * half * rand(0.2, 0.8), rand(85, 125));
        meteor.rotation.z = Math.atan2(way.y, way.x);
        life = 0;
        wait = rand(4, 9);
      }
      const k = life / 0.95;
      meteor.visible = k < 1;
      if (k < 1) {
        const go = 110 * (1 - (1 - k) * (1 - k));
        meteor.position.set(from.x + way.x * go, from.y + way.y * go, -290);
        meteor.scale.set(6 + 20 * Math.sin(Math.PI * Math.min(1, k * 1.2)), 0.8, 1);
        meteorShow.value = Math.sin(Math.PI * k) * (night - 0.2) * 1.2;
      }
    },
  };
}

// Banks of low mist lying across the pond. Each thins out before the camera reaches it.
function createMist(count, from, to) {
  const group = new THREE.Group();
  const planes = Array.from({ length: count }, (_, i) => {
    const uniforms = { uTime: env.uTime, uTint: env.uHorizon, uShow: { value: 0 }, uSeed: { value: i * 7.3 } };
    const mesh = plate(uniforms, `uniform float uTime, uShow, uSeed; uniform vec3 uTint;
      void main(){
        float n = fbm(vec2(vP.x * 3.4 + uTime * .035 + uSeed, vP.y * 1.3 - uTime * .02));
        float edge = (1. - smoothstep(.55, 1., abs(vP.x))) * smoothstep(-1., -.72, vP.y) * (1. - smoothstep(-.35, 1., vP.y));
        gl_FragColor = vec4(mix(uTint, vec3(1.), .18), smoothstep(.28, .85, n) * edge * uShow);
        #include <colorspace_fragment>
      }`);
    mesh.position.set(i % 2 ? 3 : -3, 1.1, from + ((to - from) * i) / (count - 1));
    mesh.scale.set(17, 1.5, 1);
    group.add(mesh);
    return { mesh, uniforms };
  });
  return {
    group,
    update(camera) {
      for (const { mesh, uniforms } of planes) {
        const away = camera.position.z - mesh.position.z;
        uniforms.uShow.value = 0.42 * smooth(4, 11, away) * (1 - smooth(34, 60, away));
        mesh.visible = uniforms.uShow.value > 0.01;
      }
    },
  };
}

export function createEffects({ phone, last, far }) {
  const petals = createPetals(phone ? 90 : 180);
  const lotuses = createLotuses(phone ? 26 : 40, 4, last - 12);
  const lanterns = createLanterns(phone ? 44 : 90, -106 - far);
  const birds = createBirds(phone ? 9 : 15);
  const heavens = createHeavens();
  const mist = createMist(phone ? 9 : 16, -4, last - 24);
  return {
    objects: [heavens.group, birds.mesh, mist.group, ...lotuses.objects, petals.mesh, lanterns.mesh],
    burst: petals.burst,
    update(dt, camera, { night, dawn, party, still }) {
      const t = env.uTime.value;
      petals.mesh.visible = !still;
      if (!still) petals.update(dt, t, camera);
      lotuses.update(dt, camera, still);
      heavens.update(dt, camera, night, dawn, still);
      mist.update(camera);
      birds.uniforms.uShow.value = Math.max(1 - night * 1.6, dawn);
      birds.uniforms.uAhead.value.set(0, 17, camera.position.z - 52);
      birds.mesh.visible = !still && birds.uniforms.uShow.value > 0.02;
      lanterns.uniforms.uShow.value = party;
      lanterns.uniforms.uWide.value = 30 * Math.min(1, Math.max(0.5, camera.aspect));
      lanterns.mesh.visible = party > 0.01;
    },
  };
}
