import * as THREE from "three";

// Uniforms shared by every shader in the scene.
export const env = {
  uTime: { value: 0 },
  uNight: { value: 0 },
  uFlash: { value: 0 },
  uZenith: { value: new THREE.Color() },
  uMid: { value: new THREE.Color() },
  uHorizon: { value: new THREE.Color() },
};

const palette = (z, m, h) => [z, m, h].map((c) => new THREE.Color(c));
const DUSK = palette("#1b2a60", "#6d5784", "#eda67f");
const NIGHT = palette("#070d26", "#14204d", "#3a3f6e");
const DAWN = palette("#7fa0c4", "#f0c9b0", "#ffe3bd");
const slots = [env.uZenith, env.uMid, env.uHorizon];

export function setSky(night, dawn) {
  slots.forEach((slot, i) => slot.value.copy(DUSK[i]).lerp(NIGHT[i], night).lerp(DAWN[i], dawn));
  env.uNight.value = night * (1 - dawn);
}

// Point sizes are in world units, so they must follow the height of whichever
// target is being drawn (the water reflection is smaller than the screen).
const size = new THREE.Vector2();
export function scalePoints(points) {
  points.frustumCulled = false;
  points.onBeforeRender = (renderer, _scene, camera) => {
    const target = renderer.getRenderTarget();
    const height = target ? target.height : renderer.getDrawingBufferSize(size).y;
    points.material.uniforms.uPx.value = (height * camera.projectionMatrix.elements[5]) / 2;
    points.material.uniformsNeedUpdate = true;
  };
  return points;
}

export const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const rand = (a, b) => a + Math.random() * (b - a);
