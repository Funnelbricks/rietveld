// One WebGL renderer for the whole page. Each [data-3d] element owns a 2D canvas that receives its frame,
// so any number of stages costs one GL context and the static render underneath stays as fallback.
//   data-3d="alt12"  data-mode="turn" (turntable) | "breath" (opens and closes within one turn) | "scrub" (follows scroll)
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { BUILD } from './models.js?v=3ac6635c';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TAU = Math.PI * 2, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = t => t * t * (3 - 2 * t);

const gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
gl.setPixelRatio(1); gl.setClearColor(0, 0); gl.setScissorTest(true);
gl.toneMapping = THREE.NeutralToneMapping; gl.toneMappingExposure = 1.02;
gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(20, 1, 1, 2000);
const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(-14, 62, 26); key.castShadow = true;
key.shadow.mapSize.set(1536, 1536); key.shadow.bias = -.0005; key.shadow.normalBias = .06; key.shadow.radius = 7;
Object.assign(key.shadow.camera, { left: -36, right: 36, top: 30, bottom: -30, near: 5, far: 150 });
const rim = new THREE.DirectionalLight(0xdfeaff, 1.5); rim.position.set(40, 20, -40);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: .26 })); floor.receiveShadow = true;
scene.add(key, rim, floor);

// ---------------------------------------------------------------- models, built on first use
const cache = {}, STEP = .2;
function model(name) {
  if (cache[name]) return cache[name];
  const m = BUILD[name](), turn = new THREE.Group(), axis = new THREE.Group();
  turn.add(axis); axis.add(m.root); turn.visible = false; scene.add(turn);
  m.root.updateMatrixWorld(true);
  let last = 0;
  for (const p of m.parts) {
    p.home = p.obj.position.clone(); const b = new THREE.Box3().setFromObject(p.obj); p.z = [b.min.z, b.max.z];
    p.moves = Object.entries(p.moves).map(([k, d]) => { last = Math.max(last, +k); return [+k, Array.isArray(d) ? d : [0, 0, d]]; });
  }
  m.steps = last + 1; m.turn = turn; m.axis = axis; m.boxes = [];
  m.root.traverse(o => { if (o.isMesh) { o.geometry.computeBoundingBox(); m.boxes.push(o); } });
  return cache[name] = m;
}
function pose(m, open, yaw, upright, spread = 1) { // open 0..1 runs through the steps; the model stays centred on its own length
  let lo = 1e9, hi = -1e9;
  for (const p of m.parts) {
    p.obj.position.copy(p.home);
    for (const [k, d] of p.moves) { const t = ease(clamp(open * m.steps - k)); const s = t * spread; p.obj.position.x += d[0] * s; p.obj.position.y += d[1] * s; p.obj.position.z += d[2] * s; }
    const dz = p.obj.position.z - p.home.z; lo = Math.min(lo, p.z[0] + dz); hi = Math.max(hi, p.z[1] + dz);
  }
  m.root.position.z = -(lo + hi) / 2;
  m.axis.rotation.x = upright ? -Math.PI / 2 : 0; m.turn.rotation.y = yaw; m.turn.updateMatrixWorld(true);
}
const V = new THREE.Vector3();
function eachCorner(m, fn) { for (const o of m.boxes) { const b = o.geometry.boundingBox; for (let i = 0; i < 8; i++) fn(V.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(o.matrixWorld)); } }

// ---------------------------------------------------------------- stage
const YAW0 = -.72;
class Stage {
  constructor(el) {
    this.el = el; this.mode = el.dataset.mode || 'turn'; this.name = el.dataset['3d'];
    this.cv = el.querySelector('canvas') || el.appendChild(document.createElement('canvas')); this.cv.setAttribute('aria-hidden', 'true');
    this.ctx = this.cv.getContext('2d'); this.refl = el.dataset.reflect ? document.querySelector(el.dataset.reflect) : null; this.rctx = this.refl?.getContext('2d');
    this.track = this.mode === 'scrub' ? el.closest('[data-track]') : null;
    this.spread = +(el.dataset.spread || (this.mode === 'breath' ? .4 : 1)); this.t = 0; this.p = 0; this.fits = {}; this.seen = false; this.visible = false;
  }
  path(u) { // u 0..1 -> [open, yaw]
    if (this.mode === 'scrub') return this.up ? [u, YAW0 + u * 2.4] : [u, YAW0 - .5 * ease(clamp(u * 1.6))];
    return [this.mode === 'breath' ? ease(clamp(1 - Math.abs(u - .365) / .3)) : 0, YAW0 + u * TAU]; // widest open while it is seen from the side
  }
  size() {
    const r = this.el.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2) * (this.q || 1), w = Math.round(r.width * d), h = Math.round(r.height * d);
    if (!w || !h) return false;
    if (w !== this.w || h !== this.h) { this.w = this.cv.width = w; this.h = this.cv.height = h; if (this.refl) { this.refl.width = w; this.refl.height = h; } this.up = this.mode === 'scrub' && w < h; this.fits = {}; }
    return true;
  }
  fit(m) { // one fixed camera per model that holds the whole path of the animation
    if (this.fits[this.name]) return this.fits[this.name];
    const elev = this.up ? .5 : .24, view = new THREE.Vector3(0, elev, 1).normalize(), right = new THREE.Vector3(1, 0, 0), up = new THREE.Vector3().crossVectors(view, right);
    const fov = 20, ty = Math.tan(fov * Math.PI / 360), tx = ty * this.w / this.h, mx = +(this.el.dataset.mx || .94), my = +(this.el.dataset.my || .9), pts = [];
    let y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < 40; i++) { const [o, a] = this.path(i / 39); pose(m, o, a, this.up, this.spread); eachCorner(m, v => { pts.push(v.clone()); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }); }
    pose(m, 0, 0, this.up); let base = 1e9; eachCorner(m, v => base = Math.min(base, v.y));
    const target = new THREE.Vector3(0, (y0 + y1) / 2, 0); let d = 0;
    for (const p of pts) { V.subVectors(p, target); const z = V.dot(view); d = Math.max(d, z + Math.abs(V.dot(right)) / (mx * tx), z + Math.abs(V.dot(up)) / (my * ty)); }
    return this.fits[this.name] = { pos: target.clone().addScaledVector(view, d), target, fov, base };
  }
  draw(u) {
    if (!this.size()) return;
    const m = model(this.name), f = this.fit(m), [open, yaw] = this.path(u), { w, h } = this;
    pose(m, open, yaw, this.up, this.spread);
    if (gl.domElement.width < w || gl.domElement.height < h) gl.setSize(Math.max(w, gl.domElement.width), Math.max(h, gl.domElement.height), false);
    const H = gl.domElement.height; gl.setViewport(0, H - h, w, h); gl.setScissor(0, H - h, w, h);
    cam.fov = f.fov; cam.aspect = w / h; cam.position.copy(f.pos); cam.lookAt(f.target); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    floor.visible = !this.up && !this.el.dataset.nofloor; floor.position.y = f.base - .02;
    m.turn.visible = true; gl.render(scene, cam); m.turn.visible = false;
    this.ctx.clearRect(0, 0, w, h); this.ctx.drawImage(gl.domElement, 0, 0, w, h, 0, 0, w, h);
    if (this.rctx) { // mirror image on the water: flipped around the line where the product stands
      const y = (1 - V.set(0, f.base, 0).project(cam).y) / 2 * h; this.rctx.clearRect(0, 0, w, h); this.rctx.save(); this.rctx.translate(0, 2 * y); this.rctx.scale(1, -1); this.rctx.drawImage(gl.domElement, 0, 0, w, h, 0, 0, w, h); this.rctx.restore();
    }
    if (!this.seen) { this.seen = true; this.el.classList.add('live'); }
  }
  progress() { const r = this.track.getBoundingClientRect(); return clamp(-r.top / (r.height - innerHeight)); }
  tick(dt) {
    const m = cache[this.name];
    if (this.track) {
      const goal = this.progress(), was = this.p; this.p += (goal - this.p) * Math.min(1, dt * 9); if (Math.abs(goal - this.p) < .0004) this.p = goal;
      const u = clamp((this.p - .06) / .82), n = m ? m.steps : 5; this.u = u;
      const step = Math.min(n - 1, Math.floor(u * n)); if (step !== this.step) { this.step = step; this.el.dispatchEvent(new CustomEvent('step', { detail: step, bubbles: true })); }
      if (this.seen && this.p === was && this.still) return; this.still = this.p === was;
      return this.draw(u);
    }
    this.t = (this.t + dt / (this.mode === 'breath' ? 20 : 26)) % 1;
    const [open] = this.path(this.t); if (m) for (const s of m.spin) s.rotation.z += dt * 2.4 * (1 - clamp(open * 4));
    this.draw(this.t);
  }
}

const stages = [...document.querySelectorAll('[data-3d]')].map(el => (el.stage = new Stage(el)));
const io = new IntersectionObserver(es => es.forEach(e => e.target.stage.visible = e.isIntersecting), { rootMargin: '120px' });
stages.forEach(s => io.observe(s.el));

export const ready = new Promise(res => new RGBELoader().load(new URL('./studio.hdr', import.meta.url).href, hdr => {
  hdr.mapping = THREE.EquirectangularReflectionMapping; scene.environment = hdr; scene.environmentIntensity = .85; scene.environmentRotation.y = 2.2; res();
}));
export { Stage, gl };

let last = 0, slow = 0, frames = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const raw = (now - last) / 1000, dt = Math.min(raw, .05); last = now; if (document.hidden) return;
  let drew = 0; for (const s of stages) if (s.visible) { s.tick(dt); drew++; }
  // slow GPU: lower the internal resolution in steps, ignoring the first second and a half of warm-up
  if (drew && ++frames > 90) { slow = slow * .95 + (raw > 1 / 38 ? .05 : 0); if (slow > .6 && (stages[0].q || 1) > .5) { stages.forEach(s => s.q = (s.q || 1) - .2); slow = 0; frames = 0; } }
}
ready.then(() => {
  if (!calm) return requestAnimationFrame(loop);
  const still = () => stages.forEach(s => s.draw(s.mode === 'scrub' ? 1 : 0)); still(); addEventListener('resize', still); // reduced motion: one frame, no movement
  stages.forEach(s => s.el.addEventListener('redraw', () => s.draw(0)));
});
