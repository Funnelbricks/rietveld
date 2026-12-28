// Procedural product models (cm). The shaft runs along z, the pulley or pinion points to +z.
// Every builder returns { root, parts, spin }. A part has `moves`: { step: dz } or { step: [dx, dy, dz] };
// moves are cumulative per step, so parts that sit behind each other travel as one stack and never cross.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const PI = Math.PI, TAU = PI * 2;

// ---------------------------------------------------------------- materials
const castN = (() => { // sand-cast grain
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), im = g.createImageData(S, S);
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < S * S; i++) { im.data[i * 4] = 128 + (rnd() - .5) * 60; im.data[i * 4 + 1] = 128 + (rnd() - .5) * 60; im.data[i * 4 + 2] = 255; im.data[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0); g.filter = 'blur(1px)'; g.drawImage(c, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(.35, .35); return t;
})();
const std = (color, roughness, metalness, more) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...more });
const M = {
  alu: std(0xb9bfc5, .4, .92, { normalMap: castN, normalScale: new THREE.Vector2(.35, .35) }),
  machined: std(0xe2e5e8, .2, 1),
  steel: std(0x9ba1a7, .3, 1),
  lam: std(0x82888e, .46, .9),
  dark: std(0x3a3e43, .5, .8),
  zinc: std(0xc3c7cb, .34, .95),
  copper: std(0xb9704a, .26, 1),
  brass: std(0xd2ac62, .28, 1),
  plastic: std(0x1b1d20, .5, .05),
  plastic2: std(0x2c2f33, .62, .05),
  rubber: std(0x141517, .9, 0),
  carbon: std(0x232426, .75, .3),
  pcb: std(0x16302a, .55, .1),
  chip: std(0x101113, .4, .2),
  hole: std(0x08090a, 1, 0),
  paint: std(0x202327, .36, .45),
  magnet: std(0x4a4d52, .55, .6),
};

// ---------------------------------------------------------------- geometry helpers
const lathe = (pts, seg = 96) => new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(Math.max(r, .0001), z)), seg).rotateX(PI / 2);
// lathe with hard edges: every profile segment is its own strip. Profiles are wound so that normals always face out.
const turned = (pts, seg = 72) => {
  if (pts.reduce((a, [r, z], i) => { const [r2, z2] = pts[(i + 1) % pts.length]; return a + r * z2 - r2 * z; }, 0) < 0) pts = [...pts].reverse();
  return mergeGeometries(pts.slice(1).map((p, i) => lathe([pts[i], p], seg)));
};
// closed ring, corners chamfered by c
const ring = (ro, ri, z0, z1, c = .08, seg = 72) => turned([[ri, z0 + c], [ri + c, z0], [ro - c, z0], [ro, z0 + c], [ro, z1 - c], [ro - c, z1], [ri + c, z1], [ri, z1 - c], [ri, z0 + c]].map(p => [Math.max(p[0], 0), p[1]]), seg);
const rod = (r, z0, z1, x = 0, y = 0, seg = 28) => ring(r, 0, z0, z1, Math.min(.06, r / 4), seg).translate(x, y, 0);
const box = (w, h, d, x = 0, y = 0, z = 0, r = .12) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)).translate(x, y, z);
const around = (n, fn, a0 = 0) => Array.from({ length: n }, (_, i) => fn(i, a0 + i / n * TAU)).flat();
const rotZ = (g, a) => g.rotateZ(a);
const extr = (shape, depth, z = 0, bevel = .1, seg = 24) => new THREE.ExtrudeGeometry(shape, { depth: depth - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: seg }).translate(0, 0, z + bevel);
const clean = g => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; };
const mesh = (list, mat) => { const m = new THREE.Mesh(mergeGeometries([list].flat(Infinity).map(clean)), mat); m.castShadow = m.receiveShadow = true; return m; };
const group = (...ms) => { const g = new THREE.Group(); g.add(...ms.flat().filter(Boolean)); return g; };
const hex = (r, h, z, x = 0, y = 0) => new THREE.CylinderGeometry(r, r, h, 6).rotateX(PI / 2).translate(x, y, z + h / 2);
const bolt = (x, y, z, r = .32, dir = 1) => [ring(r * 1.55, 0, 0, .1, .02, 24), hex(r * 1.2, r * 1.1, .1)].map(g => (dir < 0 ? g.rotateX(PI) : g).translate(x, y, z));

function kit() {
  const root = new THREE.Group(), parts = [], spin = [];
  const part = (obj, moves = {}, extra) => { root.add(obj); parts.push({ obj, moves }); if (extra === 'spin') spin.push(obj); return obj; };
  return { root, parts, spin, part };
}

// ---------------------------------------------------------------- shared alternator pieces
// cast end shield: spokes that bend from the wall over the shoulder to the bearing hub, so you see the copper through the slots
function shield({ R = 6.6, depth = 3.4, n = 18, w = .52, hub = 2.3, mat = M.alu, th = .5, band = true, bossA = [], bearing = 1.75 }) {
  const s = new THREE.Shape(), k = Math.min(1.5, depth * .5);
  s.moveTo(R, .4); s.lineTo(R, depth - k); s.quadraticCurveTo(R, depth, R - k * 1.1, depth); s.lineTo(hub - .1, depth);
  s.lineTo(hub - .1, depth - th); s.lineTo(R - k * 1.15, depth - th); s.quadraticCurveTo(R - th, depth - th, R - th, depth - k - .1); s.lineTo(R - th, .4);
  const spoke = new THREE.ExtrudeGeometry(s, { depth: w - .16, bevelEnabled: true, bevelSize: .06, bevelThickness: .08, bevelSegments: 2, curveSegments: 8 }).translate(0, 0, -(w - .16) / 2).rotateX(PI / 2);
  const g = [ring(R + .12, R - .75, 0, .75, .1), around(n, (i, a) => rotZ(spoke.clone(), a))];
  if (band) g.push(ring(R - k * .95, R - k * .95 - .42, depth - th - .02, depth + .05, .06));
  g.push(turned([[bearing, depth - 1.5], [hub, depth - 1.5], [hub + .25, depth - th], [hub + .25, depth + .1], [hub - .1, depth + .45], [bearing + .15, depth + .45], [bearing, depth + .3], [bearing, depth - 1.5]]));
  for (const a of bossA) g.push(rod(.62, 0, 1.7, Math.cos(a) * (R + .32), Math.sin(a) * (R + .32)));
  return mesh(g, mat);
}
function ear(R, D, a, z, t, r = 1.05, base = 1.9) {
  const s = new THREE.Shape(); s.moveTo(R - 1, -base); s.quadraticCurveTo(R + .4, -r * 1.15, D, -r); s.absarc(D, 0, r, -PI / 2, PI / 2); s.quadraticCurveTo(R + .4, r * 1.15, R - 1, base); s.closePath();
  const h = new THREE.Path(); h.absarc(D, 0, r * .52, 0, TAU, true); s.holes.push(h);
  return { alu: rotZ(extr(s, t, z, .12), a), bush: rotZ(ring(r * .54, r * .4, z - .1, z + t + .1, .04, 32).translate(D, 0, 0), a) };
}
function bearing(ro = 1.72, ri = .85, w = 1) {
  const m = (ro + ri) / 2;
  return group(mesh([ring(ro, ro - .26, -w / 2, w / 2, .06), ring(ri + .24, ri, -w / 2, w / 2, .06)], M.machined),
    mesh(around(9, (i, a) => new THREE.SphereGeometry((ro - ri) * .24, 16, 12).translate(Math.cos(a) * m, Math.sin(a) * m, 0)), M.zinc),
    mesh(ring(m + .12, m - .12, -.1, .1, .02), M.brass));
}
function pulley(r = 2.75, len = 2.7, grooves = 6, cap = true) {
  const p = [[.8, 0], [r - .1, 0], [r, .1], [r, .3]], g0 = .32, gw = (len - .64) / grooves;
  for (let i = 0; i < grooves; i++) p.push([r - .34, g0 + gw * (i + .42)], [r - .34, g0 + gw * (i + .58)], [r, g0 + gw * (i + 1)]);
  p.push([r, len - .1], [r - .1, len], [r - .55, len], [r - .75, len - .5], [1.3, len - .5], [1.3, len - .1], [.8, len - .1], [.8, 0]);
  return group(mesh(turned(p, 80), M.dark), cap ? mesh([ring(r - .78, 0, len - .62, len - .22, .12), ring(1.25, .8, len - .3, len + .12, .1)], M.plastic) : mesh([hex(1.15, .8, len - .45), rod(.72, len - .4, len + .7)], M.zinc));
}
function claw(R, L, n, flip) { // one half of a claw-pole rotor, base plate at z = L/2 (front) with fingers pointing back
  const wb = TAU * R / (n * 2) * .98, wt = wb * .42, s = new THREE.Shape(), k = 8;
  for (let i = 0; i <= k; i++) s[i ? 'lineTo' : 'moveTo'](-wb + 2 * wb * i / k, 0);
  for (let i = 0; i <= k; i++) s.lineTo(wt - 2 * wt * i / k, L);
  s.closePath();
  const f = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: true, bevelSize: .09, bevelThickness: .09, bevelSegments: 2, steps: 1 });
  const P = f.attributes.position;
  for (let i = 0; i < P.count; i++) { const u = P.getX(i), v = P.getY(i), w = 1 - P.getZ(i), r = R - w * (1.15 - .8 * v / L), a = u / R * .86; P.setXYZ(i, Math.cos(a) * r, Math.sin(a) * r, L / 2 - v); }
  const out = clean(f); out.computeVertexNormals();
  const g = [around(n, (i, a) => rotZ(out.clone(), a)), ring(R - 1.35, .8, L / 2 - .95, L / 2 + .08, .1), around(n, (i, a) => rotZ(box(1.7, wb * 1.25, 1, R - 1.6, 0, L / 2 - .42, .15), a))];
  const m = mesh(g, M.steel); if (flip) { m.rotation.y = PI; m.rotation.z = PI / n; } return m;
}
function fan(R, z, n, dir = 1, h = 1) {
  return mesh([ring(R - 1.1, 1.1, z - .06, z + .06, .02), around(n, (i, a) => rotZ(box(1.9, .13, h, R - 1.05, 0, 0, .05).rotateZ(.55 * dir).translate(0, 0, z + dir * h / 2), a + (i % 3) * .06))], M.zinc);
}
function rotor({ R = 4.55, L = 4, front = 8.4, back = 6.6, magnets = false, brushes = true }) {
  const coil = [[1.7, -L / 2 + 1]]; for (let i = 0; i <= 26; i++) coil.push([R - 1.35 + (i % 2) * .09, -L / 2 + 1 + (L - 2) * i / 26]); coil.push([1.7, L / 2 - 1]);
  return group(claw(R, L, 6), claw(R, L, 6, true), mesh(turned(coil, 64), M.copper),
    mesh([rod(.82, -back, front), rod(1.05, L / 2 + .1, L / 2 + 1.5)], M.machined), fan(R - .1, L / 2 + .18, 11, 1), fan(R - .1, -L / 2 - .18, 9, -1),
    brushes && mesh([ring(.98, .8, -back + .3, -back + .8, .03), ring(.98, .8, -back + 1, -back + 1.5, .03)], M.copper),
    brushes && mesh(ring(.94, .8, -back + .1, -back + 1.7, .02), M.plastic),
    magnets && mesh(around(12, (i, a) => rotZ(box(.55, .42, L * .62, R - .42, 0, 0, .05).rotateX(i % 2 ? .3 : -.3), a + PI / 12)), M.magnet));
}
function stator({ R = 6.62, L = 3.4, n = 48 }) {
  const lam = [[4.75, -L / 2]]; const c = Math.round(L * 8);
  lam.push([R, -L / 2]); for (let i = 1; i < c; i++) lam.push([R - (i % 2) * .07, -L / 2 + L * i / c]); lam.push([R, L / 2], [4.75, L / 2], [4.75, -L / 2]);
  const pin = (r1, r2, h) => { // one hairpin end turn: rises out of its slot, leans over and dives into the next pole
    const d = TAU / n * 3, at = (r, a, z) => new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, z);
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3([at(r1, 0, 0), at(r1, .02, .42), at((r1 + r2) / 2, d / 2, h), at(r2, d - .02, .42), at(r2, d, 0)], false, 'catmullrom', .35), 12, .125, 5);
  };
  const a1 = pin(5.02, 5.36, 1.55), a2 = pin(5.62, 5.98, 1.75);
  const front = around(n, (i, a) => [rotZ(a1.clone(), a).translate(0, 0, L / 2), rotZ(a2.clone(), a + .05).translate(0, 0, L / 2)]);
  const weld = around(n, (i, a) => [5.02, 5.36, 5.66, 5.98].map((r, k) => rotZ(box(.24, .2, 1.15, r, 0, -L / 2 - .5, .04).rotateX(k % 2 ? .22 : -.22), a)));
  return group(mesh(turned(lam, 96), M.lam), mesh(around(8, (i, a) => rotZ(box(.09, .34, L + .02, R, 0, 0, .03), a)), M.dark),
    mesh([front, weld], M.copper), mesh(around(n, (i, a) => rotZ(box(.5, .2, L + .1, 4.72, 0, 0, .04), a)), M.steel));
}
function rectifier(R = 5.1) {
  const s = new THREE.Shape(); s.absarc(0, 0, R, -.55, PI + .55, false); s.absarc(0, 0, 2.1, PI + .55, -.55, true); s.closePath();
  const dio = [.05, .62, 1.2, 1.94, 2.52, 3.09];
  return group(mesh([extr(s, .5, 0, .07), around(15, (i, a) => rotZ(box(1.05, .13, .9, R - .75, 0, .25, .04), a), 0).filter((_, i) => i <= 7)], M.alu),
    mesh(dio.map(a => [rod(.62, -.55, .1, Math.cos(a) * 3.35, Math.sin(a) * 3.35)]), M.zinc),
    mesh(dio.map(a => [rod(.13, -1.05, -.5, Math.cos(a) * 3.35, Math.sin(a) * 3.35), rotZ(box(1.1, .16, .1, 4, 0, -.95, .03), a)]), M.copper),
    mesh([rod(.36, -2.7, 0, -4.1, 2.1), hex(.62, .45, -1.3, -4.1, 2.1), hex(.62, .4, -1.95, -4.1, 2.1)], M.brass));
}
function regulator() {
  return group(mesh([box(3.5, 2.6, 1.3, 0, -3.2, 0, .2), box(1.5, 1.9, 1.7, 0, -1.55, .1, .15), box(2.2, 1.5, 1.6, 2.1, -4.4, -.25, .22)], M.plastic),
    mesh(box(2.5, 1.7, .16, -.25, -3.2, -.7, .05), M.alu), mesh(box(1.6, .95, .4, 2.1, -4.4, -1.02, .1), M.hole),
    mesh([-.45, 0, .45].map(x => box(.12, .4, .5, 2.1 + x, -4.4, -.95, .02)), M.brass),
    mesh([box(.42, .8, .42, 0, -.75, .5, .03), box(.42, .8, .42, 0, -.75, -.2, .03)], M.carbon));
}
const bolts4 = (A, r, z0, z1) => mesh(A.map(a => [rod(.22, z0, z1, Math.cos(a) * r, Math.sin(a) * r, 16), bolt(Math.cos(a) * r, Math.sin(a) * r, z1, .34)]), M.zinc);

// ---------------------------------------------------------------- 1. modern 12 V alternator: hairpin stator, freewheel pulley, twin internal fans
function alt12() {
  const { root, parts, spin, part } = kit(), L = 3.4, R = 6.6, A = [.5, 2.1, 3.65, 5.75].map(a => a + .1);
  const ears = [ear(R, 9.1, PI / 2 + .1, .3, 2.2), ear(R, 9.2, -PI / 2 - .62, .3, 2.6, 1.15), ear(R, 9.2, -PI / 2 + .62, .3, 2.6, 1.15)];
  const fs = group(shield({ R, depth: 4, bossA: A }), mesh(ears.map(e => e.alu), M.alu), mesh(ears.map(e => e.bush), M.steel));
  fs.position.z = L / 2;
  const back = [ear(R, 9.2, -PI / 2 - .62, -2.1, 1.5, 1.15), ear(R, 9.2, -PI / 2 + .62, -2.1, 1.5, 1.15)];
  const rs = shield({ R, depth: 3.5, n: 20, bossA: A.map(a => PI - a) }); rs.rotation.y = PI;
  const rear = group(rs, mesh(back.map(e => e.alu), M.alu), mesh(back.map(e => e.bush), M.steel)); rear.position.z = -L / 2;
  const cover = group(shield({ R: 5.9, depth: 2.7, n: 30, w: .34, hub: 2.6, mat: M.plastic, th: .3, bearing: .01 }), mesh(ring(2.7, 0, 2.35, 2.75, .12), M.plastic)); cover.rotation.y = PI; cover.position.z = -L / 2 - 3.6;
  const pu = pulley(); pu.position.z = 6.4;
  const be = bearing(); be.position.z = 5.05;
  const rec = rectifier(); rec.rotation.z = .2; rec.position.z = -L / 2 - 4.7;
  const reg = regulator(); reg.position.z = -L / 2 - 4.9;
  part(bolts4(A, R + .32, -L / 2 - 1.4, L / 2 + 1.7), { 0: 15.5, 1: 9 });
  part(pu, { 0: 17, 1: 9 }, 'spin'); part(fs, { 0: 10.5, 1: 9 }); part(be, { 0: 6.4, 1: 9 });
  part(rotor({ L: 4, front: 8.6, back: 7.4 }), { 1: 9.5 }, 'spin'); part(stator({ L }));
  part(rear, { 2: -6.5 }); part(rec, { 2: -6.5, 3: -4 }); part(reg, { 2: -6.5, 3: -4, 4: -3 }); part(cover, { 2: -6.5, 3: -6.5, 4: -5 });
  return { root, parts, spin };
}

export const BUILD = { alt12 };
