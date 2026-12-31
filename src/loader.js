// Keeps the cover up until the font, every photo, the film and the 3D scene are ready.
const shares = { font: 1, photos: 30, film: 62, scene: 7 };
const loaded = {};
const flames = document.querySelectorAll("#cover i");
const again = document.getElementById("again");
export const film = document.getElementById("film");
let stall = 0;
let failed = false;

export function report(part, amount) {
  if (failed) return;
  loaded[part] = Math.min(1, amount);
  let total = 0;
  for (const key in shares) total += shares[key] * (loaded[key] ?? 0);
  flames.forEach((flame, n) => flame.classList.toggle("lit", total >= (100 * (n + 1)) / flames.length - 0.01));
  if (!again.hidden) window.stuck(false);
  clearTimeout(stall);
  if (total < 99.9) stall = setTimeout(() => window.stuck(), 20000);
}

export function fail() {
  failed = true;
  clearTimeout(stall);
  window.stuck();
}

export async function twice(task) {
  try {
    return await task();
  } catch {
    // A phone often loses its connection for a moment, so wait before the second try.
    await new Promise((done) => setTimeout(done, 1500));
    return task();
  }
}

async function loadFilm() {
  if (location.protocol === "file:") {
    await new Promise((ready, broken) => {
      film.onloadeddata = ready;
      film.onerror = broken;
      film.preload = "auto";
      film.load();
    });
  } else {
    const plain = film.src;
    const response = await fetch(plain);
    if (!response.ok) throw new Error(`film.mp4: ${response.status}`);
    const size = Number(response.headers.get("content-length")) || 5e6;
    const reader = response.body.getReader();
    const parts = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      got += value.length;
      report("film", (0.98 * got) / size);
    }
    film.onerror = () => {
      film.onerror = null;
      film.src = plain;
    };
    film.src = URL.createObjectURL(new Blob(parts, { type: "video/mp4" }));
  }
  report("film", 1);
}

// Without the film the page still opens, only without that section.
export const fetchFilm = () =>
  twice(loadFilm).catch(() => {
    film.closest(".film").hidden = true;
    report("film", 1);
  });

export async function warm(renderer, scene, camera, mirror) {
  // The reflection is drawn into a texture, which needs its own version of each shader.
  for (const target of [null, mirror]) {
    renderer.setRenderTarget(target);
    const compiled = renderer.compileAsync(scene, camera);
    renderer.setRenderTarget(null);
    await compiled;
  }
  // One draw with everything visible sends every shape and texture to the graphics chip.
  const before = [];
  scene.traverse((object) => {
    before.push([object, object.visible, object.frustumCulled]);
    object.visible = true;
    object.frustumCulled = false;
  });
  renderer.render(scene, camera);
  for (const [object, visible, culled] of before) {
    object.visible = visible;
    object.frustumCulled = culled;
  }
}

export function reveal() {
  clearTimeout(stall);
  window.scrollTo(0, 0);
  document.documentElement.classList.remove("loading");
  const cover = document.getElementById("cover");
  // The flames fade too, and their events bubble up here.
  cover.addEventListener("transitionend", (event) => {
    if (event.target === cover) cover.remove();
  });

  // The film plays only while it is on screen, and never by itself under reduced motion.
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) film.pause();
      else if (!calm.matches) film.play().catch(() => {});
    },
    { threshold: 0.35 },
  ).observe(film);
}
