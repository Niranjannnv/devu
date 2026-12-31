import { createEffects } from "./effects.js";
import * as THREE from "three";
import { env, setSky, smooth, rand } from "./env.js";
import { createSky, createWater, createBanks } from "./scenery.js";
import { createBanner, WIDTH, TOP } from "./banner.js";
import { createLights, createLamps, wordPoints } from "./lights.js";
import { fail, fetchFilm, film, report, reveal, twice, warm } from "./loader.js";
import { createFireworks } from "./fireworks.js";

const settings = { name: "Devu", from: "", ...window.NEW_YEAR };
document.querySelectorAll("[data-name]").forEach((el) => { el.textContent = settings.name; });
document.title = `Happy New Year, ${settings.name}`;
if (settings.from) {
  const el = document.querySelector("[data-from]");
  el.textContent = settings.from;
  el.hidden = false;
}

const wish = document.getElementById("wish");
const button = document.getElementById("count");
const motionQuery = matchMedia("(prefers-reduced-motion: reduce)");
let still = motionQuery.matches;
let filmTop = 0;
let filmEnd = 0;
let filmPose = "";
history.scrollRestoration = "manual";

function fallback() {
  const images = [...document.querySelectorAll(".photo img")];
  let fetched = 0;
  const photos = images.map((image) => {
    image.loading = "eager";
    return image
      .decode()
      .catch(() => {})
      .then(() => report("photos", ++fetched / images.length));
  });
  Promise.all([...photos, fetchFilm()]).then(reveal);

  document.documentElement.classList.add("no-webgl");
  button.addEventListener("click", () => {
    wish.textContent = `Happy New Year, ${settings.name}.`;
    button.remove();
  });
}

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: document.getElementById("scene"), antialias: true, powerPreference: "high-performance" });
} catch {
  fallback();
}
if (renderer) start().catch((error) => { console.error(error); fallback(); });

function loadImage(src) {
  const image = new Image();
  image.src = src;
  return image.decode().then(() => image);
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.onload = resolve;
    script.onerror = reject;
    document.head.append(script);
  });
}

async function start() {
  // The word shapes are sampled from this font, so it has to be ready first.
  await document.fonts.load("600 260px Kalnia", settings.name + "0123456789").catch(() => {});
  report("font", 1);
  // Opened straight from disk, WebGL may not read the photo files, so a script carries copies.
  if (location.protocol === "file:") await loadScript("photos.js");

  const phone = Math.min(innerWidth, innerHeight) < 600;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 900);
  const sky = createSky();
  const water = createWater({ x: 512, y: 512 });
  const lights = createLights(phone ? 3200 : 5200);
  // One banner per photo in the page. FAR is how much longer the walk is than one with four.
  const photos = [...document.querySelectorAll(".photo img")];
  const LAST = photos.length;
  const BANNER_Z = photos.map((_, n) => -12 - 14 * n);
  const FAR = -60 - BANNER_Z[LAST - 1];
  const lamps = createLamps(FAR);
  const fireworks = createFireworks();
  const effects = createEffects({ phone, last: BANNER_Z[LAST - 1], far: FAR });
  const hemisphere = new THREE.HemisphereLight("#ffe0c0", "#2a3550", 2);
  const key = new THREE.DirectionalLight("#ffd9a8", 1.6);
  key.position.set(-4, 5, 8);
  scene.add(sky, water, createBanks(FAR), lights.points, ...lamps.objects, ...effects.objects, fireworks.group, hemisphere, key);

  const anisotropy = Math.min(phone ? 4 : 16, renderer.capabilities.getMaxAnisotropy());
  const banners = photos.map((img) => {
    const src = img.getAttribute("src");
    const banner = createBanner(+img.getAttribute("width") > +img.getAttribute("height"), anisotropy, phone ? 0.75 : 1);
    banner.src = window.PHOTOS?.[src] ?? src;
    banner.ready = 0;
    scene.add(banner.group);
    return banner;
  });

  // Fetch photos just ahead of the walk and drop them well behind it.
  function stock(p, target, dt) {
    let made = false;
    banners.forEach((banner, n) => {
      const ahead = Math.abs(target - (n + 1));
      if (ahead < 2.6 && !banner.loading) {
        banner.loading = loadImage(banner.src).then((image) => { banner.image = image; }, () => { banner.loading = null; });
      }
      const near = Math.abs(p - (n + 1));
      if (!banner.shown && banner.image && near < 1.7 && ahead < 2.6 && !made) {
        banner.show(banner.image);
        banner.ready = 0;
        made = true;
      } else if (banner.shown && near > 2.6) {
        banner.hide();
      }
      banner.ready = banner.shown ? Math.min(1, banner.ready + dt / 0.8) : 0;
    });
  }

  // ---- Layout -------------------------------------------------------------
  const sections = [...document.querySelectorAll(".stop")];
  let stops = [];
  let marks = [];
  let ratio = Math.min(devicePixelRatio, 1.75);
  let portrait = false;
  let wordWidth = 9;
  let shape = "";

  function layout() {
    const filmSection = film.closest(".film");
    filmTop = filmSection.offsetTop;
    filmEnd = filmTop + filmSection.offsetHeight;
    const w = innerWidth;
    const h = renderer.domElement.clientHeight || innerHeight;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    water.getRenderTarget().setSize(Math.round((w * ratio) / 2), Math.round((h * ratio) / 2));
    camera.aspect = w / h;
    portrait = camera.aspect < 1;
    camera.updateProjectionMatrix();

    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    wordWidth = Math.min(9.5, 2 * tan * 14 * camera.aspect * 0.86);
    const back = portrait ? Math.max(9.8, (WIDTH + 0.7) / (2 * tan * camera.aspect)) : 7.6;
    const side = portrait ? 0 : Math.min(2.3, tan * back * camera.aspect - 2.5);
    const at = (x, y, z, lx, ly, lz) => ({ pos: new THREE.Vector3(x, y, z), look: new THREE.Vector3(lx, ly, lz) });
    stops = [at(0, 2.2, 14, 0, 3.1, 0)];
    banners.forEach((banner, i) => {
      const x = i % 2 ? side : -side;
      banner.x = x;
      banner.group.position.x = x;
      banner.turn = portrait ? 0 : -Math.sign(x) * 0.16;
      const z = BANNER_Z[i];
      // On a phone a landscape photo is short, so the view tilts up to bring it closer to its caption.
      const wide = banner.image && banner.image.width > banner.image.height;
      stops.push(at(0, portrait ? 2.6 : 2.7, z + back, 0, portrait ? (wide ? 3.3 : 1.75) : 3, z));
    });
    stops.push(at(0, 2.2, -74 - FAR, 0, portrait ? 3.8 : 3.6, -88 - FAR), at(0, 4.6, -82 - FAR, 0, 5.4, -104 - FAR));

    marks = sections.map((el) => ({ top: el.offsetTop, stay: Math.max(1, el.offsetHeight - innerHeight) }));
    shape = "";
  }

  // Scroll position as a stop number: whole while a section is held, between
  // two whole numbers while one gives way to the next.
  function progress() {
    const y = scrollY;
    for (let i = marks.length - 1; i >= 0; i--) {
      if (y < marks[i].top && i > 0) continue;
      const end = marks[i].top + marks[i].stay;
      if (y <= end || i === marks.length - 1) return { p: i, hold: Math.min(1, Math.max(0, (y - marks[i].top) / marks[i].stay)) };
      return { p: i + (y - end) / (marks[i + 1].top - end), hold: 1 };
    }
    return { p: 0, hold: 0 };
  }

  // ---- What the lights draw -----------------------------------------------
  let digits = "2026";
  let first = true;

  function word(text, y, z, maxWidth, maxHeight) {
    const { spots, aspect } = wordPoints(text, lights.count);
    const width = Math.min(maxWidth, maxHeight * aspect);
    return (i, out) => {
      const [x, h] = spots[i % spots.length];
      out[0] = x * width;
      out[1] = y + h * width;
      out[2] = z + rand(-0.12, 0.12);
    };
  }
  const fireflies = (_i, out) => {
    out[0] = (Math.random() < 0.5 ? -1 : 1) * rand(5, 17);
    out[1] = rand(0.3, 7) * rand(0.4, 1);
    out[2] = rand(-80 - FAR, 2);
  };
  const lift = (_i, out) => {
    out[0] = rand(-20, 20);
    out[1] = rand(0.5, 22);
    out[2] = rand(-122, -90) - FAR;
  };

  function chooseShape(p) {
    const want = p < 0.3 ? "name" : p < LAST + 0.45 ? "fireflies" : p < LAST + 1.4 ? digits : "lift";
    if (want === shape) return;
    shape = want;
    const quick = still ? 0 : 1;
    const maxHeight = 4.4;
    if (want === "name") lights.moveTo(word(settings.name, 4.7, 0, wordWidth, maxHeight), (first ? 3.2 : 1.6) * quick);
    else if (want === "fireflies") lights.moveTo(fireflies, 2.4 * quick);
    else if (want === "lift") lights.moveTo(lift, 5 * quick);
    else lights.moveTo(word(want, 5.1, -88 - FAR, wordWidth, maxHeight), (want.length > 1 ? 1.5 : 0.6) * quick);
    first = false;
  }

  // ---- Midnight -----------------------------------------------------------
  let finale = 0;
  let launches = 0;
  const launch = () => fireworks.launch(rand(-11, 11) * Math.min(1, camera.aspect), rand(9, 14), rand(-106, -98) - FAR, launches++ % 4 === 0);

  button.addEventListener("click", () => {
    if (digits === "2027") {
      launch();
      return;
    }
    button.disabled = true;
    let left = 5;
    const tick = () => {
      digits = left > 0 ? String(left) : "2027";
      if (left > 0) {
        wish.textContent = String(left);
        left--;
        setTimeout(tick, 1000);
        return;
      }
      wish.textContent = `Happy New Year, ${settings.name}.`;
      if (still) button.remove();
      else {
        button.textContent = "Send up another firework";
        button.disabled = false;
        finale = 14;
      }
    };
    tick();
  });

  // ---- Pointer ------------------------------------------------------------
  const pointer = new THREE.Vector2();
  const eased = new THREE.Vector2();
  const ray = new THREE.Raycaster();
  const hit = new THREE.Vector3();
  const surface = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const aim = (e) => pointer.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / renderer.domElement.clientHeight) * 2);

  function clothUnder() {
    ray.setFromCamera(pointer, camera);
    const { origin, direction } = ray.ray;
    for (const banner of banners) {
      const t = (banner.group.position.z - origin.z) / direction.z;
      if (!banner.group.visible || t < 0) continue;
      const x = origin.x + direction.x * t - banner.group.position.x;
      const y = origin.y + direction.y * t;
      if (Math.abs(x) < WIDTH / 2 && y < TOP && y > TOP - banner.height) return { banner, x, y };
    }
    return null;
  }

  addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch" || still) return;
    aim(e);
    const over = clothUnder();
    if (over) over.banner.push(over.x, over.y, Math.min(0.5, Math.hypot(e.movementX, e.movementY) * 0.012));
  }, { passive: true });

  addEventListener("click", (e) => {
    if (e.target.closest("button, .letter, .film")) return;
    const keep = pointer.clone();
    aim(e);
    const over = clothUnder();
    if (over) {
      over.banner.push(over.x, over.y, still ? 0 : 3);
      const { x, z } = over.banner.group.position;
      if (!still) effects.burst(over.x + x, over.y, z);
    }
    else if (ray.ray.intersectPlane(surface, hit) && hit.distanceTo(camera.position) < 70) {
      lamps.add(hit.x, hit.z);
      water.ripple(hit.x, hit.z);
    }
    if (e.pointerType === "touch") pointer.copy(keep);
  });

  // ---- Frame --------------------------------------------------------------
  const pos = new THREE.Vector3();
  const look = new THREE.Vector3();
  let current = null;
  let held = 0;
  let last = performance.now();
  let slow = 0;
  let frames = 0;

  // The film lies flat on the water, then stands up as it scrolls into place.
  function raiseFilm() {
    const rise = still ? 1 : smooth(filmTop - innerHeight * 0.6, filmTop + innerHeight * 0.15, scrollY);
    const pose = rise < 1 ? `perspective(1100px) rotateX(${((1 - rise) * 68).toFixed(1)}deg)` : "none";
    if (pose !== filmPose) film.style.transform = filmPose = pose;
  }

  function frame(now) {
    raiseFilm();
    const raw = (now - last) / 1000;
    const dt = Math.min(raw, 0.05);
    last = now;
    env.uTime.value += dt;
    const t = env.uTime.value;

    const target = progress();
    if (current === null) current = target.p;
    if (still) {
      current = Math.round(target.p);
      held = 0;
    } else {
      current += (target.p - current) * (1 - Math.exp(-dt * 7));
      held += (target.hold - held) * (1 - Math.exp(-dt * 4));
    }
    const p = current;
    const i = Math.min(stops.length - 2, Math.floor(p));
    const k = smooth(0, 1, p - i);
    const a = stops[i];
    const b = stops[i + 1];
    pos.lerpVectors(a.pos, b.pos, k);
    look.lerpVectors(a.look, b.look, k);
    // Step around the banner just seen instead of walking through it.
    if (i >= 1 && i <= LAST) {
      const away = portrait ? (i % 2 ? 1 : -1) : -Math.sign(banners[i - 1].x);
      const swing = Math.sin(Math.PI * k) * (portrait ? 3.6 : 1);
      pos.x += away * swing;
      look.x += away * swing * 0.75;
    }
    if (!still) {
      eased.lerp(pointer, 1 - Math.exp(-dt * 3));
      const near = Math.max(0, 1 - Math.abs(p - Math.round(p)) * 3);
      pos.z -= held * 0.5 * near;
      pos.x += eased.x * 0.35 + Math.sin(t * 0.3) * 0.06;
      pos.y += eased.y * 0.15 + Math.sin(t * 0.43) * 0.04;
    }
    camera.position.copy(pos);
    camera.lookAt(look);
    sky.position.set(pos.x, 0, pos.z);

    const night = smooth(0.4, LAST + 0.3, p);
    const dawn = smooth(LAST + 1.15, LAST + 2, p);
    setSky(night, dawn);
    hemisphere.intensity = 2 - 1.1 * night + 1.6 * dawn;
    key.intensity = 1.6 - 0.7 * night + dawn;

    stock(p, target.p, still ? 1 : dt);
    banners.forEach((banner, n) => {
      const stop = n + 1;
      const rise = still ? 1 : smooth(stop - 0.8, stop - 0.4, p);
      banner.group.visible = rise > 0 && p < stop + 0.95 && (!still || Math.round(p) === stop);
      banner.group.position.set(banner.x, -7 * (1 - rise), BANNER_Z[n]);
      // Each cloth turns in from a different side as it rises.
      banner.group.rotation.y = banner.turn + (1 - rise) * [0, 1.4, -1.4][n % 3];
      banner.open = Math.min(smooth(0, 1, banner.ready), still ? 1 : smooth(stop - 0.5, stop - 0.04, p));
      banner.update(dt);
      // Petals shake loose once, as the cloth finishes unrolling.
      if (banner.open < 0.5) banner.shaken = false;
      else if (banner.open > 0.98 && !banner.shaken) {
        banner.shaken = true;
        if (!still) effects.burst(banner.x, 4.6, BANNER_Z[n]);
      }
    });

    chooseShape(p);
    lights.update(dt);
    const loose = shape === "fireflies" || shape === "lift";
    const u = lights.uniforms;
    const soft = 1 - Math.exp(-dt * 2);
    u.uWander.value += ((still ? 0 : loose ? 0.7 : 0.025) - u.uWander.value) * soft;
    u.uSize.value += ((loose ? 0.1 : 0.125 * Math.sqrt(wordWidth / 9.5) * (phone ? 1.25 : 1)) - u.uSize.value) * soft;
    // The numbers stay dark while the film is on screen, so they do not show behind it.
    const onFilm = smooth(filmTop - innerHeight * 0.8, filmTop - innerHeight * 0.2, scrollY)
      * (1 - smooth(filmEnd - innerHeight * 0.55, filmEnd - innerHeight * 0.05, scrollY));
    u.uAlpha.value = (loose ? 0.8 : 1) * (1 - 0.35 * dawn) * (1 - onFilm);
    lamps.update(still ? 0 : 1);
    effects.update(dt, camera, { night, dawn, party: smooth(LAST + 0.6, LAST + 1, p), still });

    if (finale > 0 && p > LAST + 0.6 && p < LAST + 1.6) {
      const before = Math.floor(finale / 0.75);
      finale -= dt;
      if (Math.floor(finale / 0.75) !== before) launch();
    }
    fireworks.update();
    renderer.render(scene, camera);

    // Drop the resolution on devices that cannot keep up.
    if (raw < 0.25) {
      slow += raw;
      if (++frames === 90) {
        if (slow / 90 > 0.026 && ratio > 0.8) {
          ratio = Math.max(0.75, ratio * 0.8);
          const keepShape = shape;
          layout();
          shape = keepShape;
        }
        slow = frames = 0;
      }
    }
  }

  layout();
  let width = innerWidth;
  let resizing;
  addEventListener("resize", () => {
    clearTimeout(resizing);
    // Phones resize when the address bar hides; only a new width needs a new layout.
    resizing = setTimeout(() => {
      const keepShape = shape;
      const changed = innerWidth !== width;
      width = innerWidth;
      layout();
      if (!changed) shape = keepShape;
    }, 120);
  });
  const setMotion = () => {
    still = motionQuery.matches;
    water.calm(still ? 0.15 : 1);
    banners.forEach((b) => b.wind(still ? 0.25 : 1));
  };
  motionQuery.addEventListener("change", setMotion);
  setMotion();

  // A mouse wheel moves the page in jumps, so the page glides to where the
  // wheel points. Touch screens keep their own scrolling and stop at each card.
  const touch = matchMedia("(hover: none) and (pointer: coarse)");
  let goal = 0;
  let place = 0;
  let glide = 0;
  let glideTime = 0;
  const glideOn = (now) => {
    // The keyboard, the scrollbar or a resize moved the page: let it win.
    if (still || Math.abs(scrollY - place) > 2) return void (glide = 0);
    const dt = Math.min(0.05, Math.max(0, now - glideTime) / 1000);
    glideTime = now;
    place += (goal - place) * (1 - Math.exp(-9 * dt));
    if (Math.abs(goal - place) < 0.5) place = goal;
    scrollTo(0, place);
    glide = place === goal ? 0 : requestAnimationFrame(glideOn);
  };
  addEventListener("wheel", (e) => {
    if (still || touch.matches || e.ctrlKey || e.shiftKey || !e.deltaY || !e.cancelable) return;
    if (document.documentElement.classList.contains("loading")) return;
    e.preventDefault();
    if (!glide) {
      goal = place = scrollY;
      glideTime = performance.now();
      glide = requestAnimationFrame(glideOn);
    }
    const unit = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? innerHeight : 1;
    const end = document.documentElement.scrollHeight - innerHeight;
    goal = Math.min(end, Math.max(0, goal + e.deltaY * unit));
  }, { passive: false });
  let fetched = 0;
  try {
    await Promise.all([
      ...banners.map(async (banner) => {
        banner.loading = true;
        banner.image = await twice(() => loadImage(banner.src));
        report("photos", ++fetched / banners.length);
      }),
      fetchFilm(),
    ]);
  } catch (error) {
    console.error(error);
    return fail();
  }
  layout();
  await warm(renderer, scene, camera, water.getRenderTarget());
  renderer.setAnimationLoop(frame);
  for (let n = 0; n < 120 && (n < 6 || !banners[0].shown); n++) await new Promise(requestAnimationFrame);
  report("scene", 1);
  reveal();
}
