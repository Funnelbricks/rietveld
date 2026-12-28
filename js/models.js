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

// ---------------------------------------------------------------- 2. 48 V belt starter generator: liquid cooled, inverter on the back
function bsg48() {
  const { root, parts, spin, part } = kit(), L = 4, R = 6.6, A = [PI / 4, PI * .75, PI * 1.25, PI * 1.75];
  const e1 = [ear(R, 9.3, PI / 2 + .75, .3, 2, 1.1), ear(R, 9.3, PI / 2 - .75, .3, 2, 1.1), ear(R, 9.4, -PI / 2, .3, 2.6, 1.25)];
  const fs = group(shield({ R, depth: 3.6, n: 11, w: 1.35, hub: 2.5, bossA: A }), mesh(e1.map(e => e.alu), M.alu), mesh(e1.map(e => e.bush), M.steel)); fs.position.z = L / 2;
  // cooling jacket around the stator, with two hose nozzles
  const jp = [[R - .35, -L / 2], [R + .5, -L / 2]]; for (let i = 0; i <= 5; i++) { const z = -L / 2 + .35 + i * (L - .7) / 5; jp.push([R + .5, z - .16], [R + .82, z - .1], [R + .82, z + .1], [R + .5, z + .16]); } jp.push([R + .5, L / 2], [R - .35, L / 2], [R - .35, -L / 2]);
  const noz = x => new THREE.CylinderGeometry(.62, .62, 2.6, 28).translate(0, 8.2, 0).rotateZ(x);
  const lip = x => new THREE.CylinderGeometry(.78, .78, .3, 28).translate(0, 9.2, 0).rotateZ(x);
  const jacket = group(mesh([turned(jp, 96)], M.alu), mesh([noz(1.25), lip(1.25), noz(1.62), lip(1.62)], M.machined));
  const rs = group(mesh([ring(R + .3, 2.2, -.9, 0, .12), box(13.4, 13.4, .9, 0, 0, -1.2, .4)], M.alu)); rs.position.z = -L / 2;
  // inverter: six power modules on a copper bus ring
  const pcb = group(mesh(ring(5.9, 2, -.12, .12, .03), M.pcb), mesh(around(6, (i, a) => rotZ(box(1.9, 2.1, .55, 4.1, 0, -.36, .08), a)), M.chip),
    mesh([ring(5.75, 5.35, .12, .5, .04), around(6, (i, a) => rotZ(box(1.5, .5, .16, 5, 0, -.68, .04), a))], M.copper),
    mesh(around(4, (i, a) => rotZ(rod(.42, -1.25, -.1, 2.75, 0), a), .5), M.dark), mesh(around(12, (i, a) => rotZ(box(.3, .3, .2, 2.9, 0, -.2, .03), a)), M.zinc)); pcb.position.z = -L / 2 - 2.6;
  const lid = group(mesh([box(13.4, 13.4, 2.6, 0, 0, 0, .7), Array.from({ length: 13 }, (_, i) => box(.28, 11.6, 1.5, -5.1 + i * .85, 0, -1.8, .08))], M.alu),
    mesh([box(3.6, 2.2, 2.3, -3.4, 7.3, .1, .25), box(2.8, 1.8, 2, 3.6, 7.2, .1, .25)], M.plastic), mesh([box(2.6, .3, 1.3, -3.4, 8.36, .1, .08), box(2, .3, 1.1, 3.6, 8.06, .1, .08)], M.hole),
    mesh([-4, -2.8].map(x => new THREE.CylinderGeometry(.26, .26, 1.3, 20).translate(x, 8.6, .1)), M.copper),
    mesh([[-6, -6], [6, -6], [-6, 6], [6, 6]].map(([x, y]) => bolt(x, y, -1.3, .3, -1)), M.zinc)); lid.position.z = -L / 2 - 4.2;
  const pu = pulley(3.05, 3.4, 8, false); pu.position.z = 6.6; const be = bearing(); be.position.z = 5;
  part(bolts4(A, R + .32, -L / 2 - .8, L / 2 + 1.7), { 0: 15.5, 1: 9 });
  part(pu, { 0: 17, 1: 9 }, 'spin'); part(fs, { 0: 10.5, 1: 9 }); part(be, { 0: 6.4, 1: 9 });
  part(rotor({ L: 4.4, front: 9.2, back: 5.2, magnets: true }), { 1: 10 }, 'spin'); part(group(stator({ R: 6.25, L: L - .2 }), jacket));
  part(rs, { 2: -6 }); part(pcb, { 2: -6, 3: -3.6 }); part(lid, { 2: -6, 3: -8.5 });
  return { root, parts, spin };
}

// ---------------------------------------------------------------- 3. 24 V heavy duty alternator: external fan, long stator, pad mount
function alt24() {
  const { root, parts, spin, part } = kit(), L = 5.6, R = 7, A = [.45, PI - .45, PI + .45, TAU - .45];
  const pad = z => box(8.6, 2.6, 2.4, 0, -R - .9, z, .3), hole = z => [-3, 3].map(x => ring(.62, 0, z - 1.26, z + 1.26, .02, 28).translate(x, -R - 1.1, 0));
  const fs = group(shield({ R, depth: 4.2, n: 14, w: .8, hub: 2.6, bossA: A }), mesh([pad(1.7), box(2.6, 2.2, 1.8, 0, R + .7, 1.5, .3)], M.alu), mesh([hole(1.7), ring(.55, 0, .55, 2.45, .02, 28).translate(0, R + 1, 0)], M.hole)); fs.position.z = L / 2;
  const rs = shield({ R, depth: 4, n: 14, w: .8, hub: 2.6, bossA: A.map(a => PI - a) }); rs.rotation.y = PI;
  const rear = group(rs, mesh(pad(-1.7), M.alu), mesh(hole(-1.7), M.hole)); rear.position.z = -L / 2;
  const fb = around(12, (i, a) => rotZ(box(3, .22, 1.5, 4.7, 0, 0, .08).rotateX(.55), a));
  const ef = group(mesh([ring(3.6, 1, -.16, .16, .05), fb], M.zinc)); ef.position.z = L / 2 + 5.8;
  const pu = pulley(3.2, 3.6, 8, false); pu.position.z = L / 2 + 6.4; const be = bearing(1.75, .85, 1.1); be.position.z = L / 2 + 3.4;
  const rec = rectifier(5.4); rec.position.z = -L / 2 - 5.1;
  const reg = regulator(); reg.position.z = -L / 2 - 5.2;
  const cover = group(mesh([turned([[6.3, 0], [6.3, -2.1], [5.6, -2.9], [0, -2.9]], 96), box(4.6, 3, 1.7, 0, 3.1, -3.2, .3)], M.plastic), mesh(around(9, (i, a) => rotZ(box(2.4, .34, .1, 4.1, 0, -2.92, .03), a), 2.4).slice(0, 7), M.hole),
    mesh([rod(.42, -5.4, -3.5, -1.2, 3.1), rod(.36, -5, -3.5, 1.2, 3.1), hex(.75, .5, -4.6, -1.2, 3.1), hex(.62, .45, -4.5, 1.2, 3.1)], M.brass)); cover.position.z = -L / 2 - 4;
  part(bolts4(A, R + .32, -L / 2 - 1.6, L / 2 + 1.7), { 0: 13.5, 1: 11 });
  part(pu, { 0: 20, 1: 11 }, 'spin'); part(ef, { 0: 16.5, 1: 11 }, 'spin'); part(fs, { 0: 9.5, 1: 11 }); part(be, { 0: 6, 1: 11 });
  part(rotor({ R: 4.6, L: 6, front: 11.6, back: 8.6 }), { 1: 11.5 }, 'spin'); part(stator({ R: 7.02, L }));
  part(rear, { 2: -7.5 }); part(rec, { 2: -7.5, 3: -4 }); part(reg, { 2: -7.5, 3: -4, 4: -3 }); part(cover, { 2: -7.5, 3: -7.5, 4: -5 });
  return { root, parts, spin };
}

// ---------------------------------------------------------------- 4. gear reduction starter motor
function gear(n, r, len, z, bore = .7) {
  const s = new THREE.Shape(), p = TAU / n;
  for (let i = 0; i < n; i++) for (const [f, k] of [[-.27, .74], [-.13, 1], [.13, 1], [.27, .74]]) { const a = (i + f) * p, q = r * k; s[i || f > -.27 ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); }
  s.closePath(); const h = new THREE.Path(); h.absarc(0, 0, bore, 0, TAU, true); s.holes.push(h); return extr(s, len, z, .06, 16);
}
function starter() {
  const { root, parts, spin, part } = kit(), Y = 5.75;
  // nose: closed at the tip, open window where the pinion meets the ring gear
  const cut = (pts, open) => { const g = new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(r, z)), 64, open / 2, TAU - open), s = new THREE.Shape(pts.map(([r, z]) => new THREE.Vector2(r, z)));
    const cap = a => new THREE.ShapeGeometry(s).rotateY(a - PI / 2); return [g, cap(open / 2), cap(-open / 2)].map(q => clean(q).rotateX(PI / 2).rotateZ(-PI / 2 + PI)); };
  const window_ = cut([[3.25, 1.6], [3.75, 1.6], [2.9, 6.2], [2.45, 6.2], [3.25, 1.6]], 2.2);
  const fl = new THREE.Shape(); fl.moveTo(-6.3, -1.1); fl.absarc(-6.3, 0, 1.15, -PI / 2, PI / 2, true); fl.lineTo(-3.4, 3.2); fl.lineTo(-2.6, 7.6); fl.quadraticCurveTo(0, 8.9, 2.6, 7.6); fl.lineTo(3.4, 3.2); fl.lineTo(6.3, 1.15); fl.absarc(6.3, 0, 1.15, PI / 2, -PI / 2, true); fl.lineTo(3, -3.4); fl.quadraticCurveTo(0, -4.7, -3, -3.4); fl.closePath();
  for (const [x, y, r] of [[-6.3, 0, .58], [6.3, 0, .58], [0, 0, 2.9]]) { const h = new THREE.Path(); h.absarc(x, y, r, 0, TAU, true); fl.holes.push(h); }
  const noseM = M.alu.clone(); noseM.side = THREE.DoubleSide;
  const nose = group(mesh([extr(fl, 1.7, 0, .16), window_, turned([[2.45, 6.1], [2.92, 6.1], [2.6, 7.3], [1.7, 8], [0, 8]], 64), rod(2.5, .2, 2.6, 0, Y), [-.5, .5].map(a => rotZ(box(.5, 3.4, 1.4, 0, 4.9, 1.9, .15), a))], noseM),
    mesh([-6.3, 6.3].map(x => ring(.6, .44, -.08, 1.78, .03, 28).translate(x, 0, 0)), M.steel));
  const pin = group(mesh(gear(10, 1.95, 2.3, 3.5), M.machined), mesh([ring(2.35, .7, 1, 3.3, .2), ring(2.7, .7, .35, .95, .1)], M.steel), mesh(rod(.68, -.8, 7.4), M.machined));
  const plan = group(mesh([ring(3.35, 2.85, -1.7, -.2, .1), around(3, (i, a) => rod(.24, -2, .1, Math.cos(a) * 1.95, Math.sin(a) * 1.95, 16))], M.steel), mesh(around(3, (i, a) => gear(14, 1.12, 1.1, -1.5, .26).translate(Math.cos(a) * 1.95, Math.sin(a) * 1.95, 0)), M.machined), mesh(ring(2.7, .7, -.18, .1, .05), M.zinc));
  const arm = group(mesh([rod(.55, -10.6, -.9), gear(9, .85, 1.1, -1.5, .2)], M.machined), mesh([ring(2.55, .5, -7, -3, .05), around(16, (i, a) => rotZ(box(.3, .7, 4, 2.45, 0, -5, .06), a))], M.lam),
    mesh([around(16, (i, a) => [rotZ(box(.26, .3, 5.6, 2.36, 0, -5, .08), a + PI / 16)]), ring(2.4, 1, -3.1, -2.4, .25), ring(2.45, 1, -8, -6.9, .3)], M.copper),
    mesh([ring(1.45, .5, -9.9, -8.1, .05)], M.copper), mesh(around(20, (i, a) => rotZ(box(.1, .05, 1.7, 1.45, 0, -9, .01), a)), M.hole));
  const yoke = group(mesh(turned([[3.35, -9.4], [3.72, -9.4], [3.8, -9.3], [3.8, -.6], [3.72, -.5], [3.35, -.5], [3.35, -9.4]], 80), M.paint), mesh(around(6, (i, a) => rotZ(box(.55, 2.4, 5, 3.05, 0, -5, .15), a)), M.magnet));
  const br = group(mesh(ring(3.3, 1.7, -9.9, -9.5, .05), M.plastic2), mesh(around(4, (i, a) => rotZ(box(1.1, .9, 1, 2.35, 0, -9.1, .06), a), .4), M.brass), mesh(around(4, (i, a) => rotZ(box(.6, .7, .8, 1.75, 0, -9.1, .04), a), .4), M.carbon));
  const cap = group(mesh([turned([[3.8, -9.4], [3.85, -9.9], [3.6, -10.8], [2.6, -11.1], [1.4, -11.1], [1.2, -11.6], [0, -11.6]], 80), [.8, .8 + PI].map(a => rod(.5, -11.1, -9.5, Math.cos(a) * 3.35, Math.sin(a) * 3.35))], M.alu), mesh([.8, .8 + PI].map(a => bolt(Math.cos(a) * 3.35, Math.sin(a) * 3.35, -11.1, .3, -1)), M.zinc));
  const sol = group(mesh([turned([[0, -.1], [2.45, -.1], [2.55, -.25], [2.55, -5.6], [2.4, -5.8], [0, -5.8]], 72)], M.zinc), mesh([turned([[2.4, -5.8], [2.5, -5.9], [2.4, -7.2], [2, -7.6], [0, -7.6]], 72), box(1.1, 1.3, 1.6, 2.2, .9, -6.6, .15)], M.plastic),
    mesh([[-1, .7], [1, .7]].map(([x, y]) => [rod(.4, -9.5, -7.4, x, y), hex(.68, .45, -8.4, x, y)]), M.copper), mesh(box(.2, .7, 1, 2.8, .9, -7.2, .05), M.zinc));
  sol.position.y = Y;
  const spring = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 90 }, (_, i) => new THREE.Vector3(Math.cos(i * .42) * 1.05, Math.sin(i * .42) * 1.05, i * .03 - .2))), 240, .11, 6);
  const plu = group(mesh([rod(.85, -2.4, 1.6), rod(.35, 1.4, 2.4)], M.machined), mesh(spring, M.steel)); plu.position.y = Y;
  const lever = mesh([box(.7, 4.6, .55, 0, 3.6, 1.6, .15), box(3.2, .7, .55, 0, 1.6, 1.6, .15)], M.plastic2);
  const strap = mesh([box(.9, .28, 1.4, -1.6, 4.2, -9.2, .08).rotateZ(.12), box(.8, 1.9, .24, -1.3, 5.2, -9.3, .08)], M.copper);
  part(nose, { 0: 12 }); part(pin, { 0: 4.5 }, 'spin'); part(lever, { 0: [0, 2.2, 3] });
  part(plan, { 2: 1.8 }); part(plu, { 1: [0, 2.6, 2.4] }); part(sol, { 1: [0, 2.6, -2.6] }); part(strap, { 1: [0, 2.6, -5] });
  part(yoke, { 2: -1 }); part(arm, { 2: -10.4 }, 'spin'); part(br, { 2: -12, 3: -2.2 }); part(cap, { 2: -12, 3: -5.4 });
  return { root, parts, spin };
}

// ---------------------------------------------------------------- 5. air conditioning compressor
function compressor() {
  const { root, parts, spin, part } = kit();
  const lug = (a, z) => ear(5, 6.9, a, z, 1.6, .85, 1.5), e = [lug(PI / 2 + .5, 1), lug(-PI / 2 - .5, 1), lug(PI / 2 + .5, -7.4), lug(-PI / 2 + .5, -7.4)];
  const A = [.3, 1.55, 2.8, 4.1, 5.3];
  const plate = group(mesh([ring(3.3, 1.1, 8.1, 8.45, .1), around(3, (i, a) => rotZ(box(3, 1, .2, 2.1, 0, 8.6, .08), a))], M.zinc), mesh([hex(.75, .6, 8.7), rod(1.15, 8.1, 8.75)], M.steel), mesh(around(3, (i, a) => rod(.32, 8.6, 8.85, Math.cos(a) * 2.75, Math.sin(a) * 2.75)), M.rubber));
  const pu = pulley(5.1, 3.1, 7, false); pu.children[1].visible = false; pu.position.z = 4.8;
  const coil = group(mesh(ring(3.9, 2.4, 3.6, 5.2, .1), M.paint), mesh(ring(3.75, 2.6, 5.18, 5.35, .03), M.copper));
  const front = group(mesh([turned([[1.6, 5.6], [2.2, 5.6], [2.2, 3.4], [4.6, 2.6], [5, 2.2], [5, 0], [1.6, 0]], 80), e.slice(0, 2).map(x => x.alu), A.map(a => rod(.62, 0, 2.6, Math.cos(a) * 4.75, Math.sin(a) * 4.75))], M.alu), mesh(e.slice(0, 2).map(x => x.bush), M.steel));
  const swash = group(mesh(ring(3.7, .8, -.35, .35, .1).rotateX(.32), M.machined), mesh([rod(.8, -4, 8.2)], M.machined)); swash.position.z = -1.6;
  const pist = group(mesh(around(5, (i, a) => rod(.95, -5.4, -2.7, Math.cos(a) * 3, Math.sin(a) * 3)), M.machined), mesh(around(5, (i, a) => [ring(.98, .8, -4.9, -4.75, .01, 32), ring(.98, .8, -4.5, -4.35, .01, 32)].map(g => g.translate(Math.cos(a) * 3, Math.sin(a) * 3, 0))), M.dark));
  const bp = [[4.4, -.1], [5, -.1]]; for (let i = 0; i < 6; i++) { const z = -.7 - i * .95; bp.push([5, z + .3], [4.8, z + .2], [4.8, z - .2], [5, z - .3]); } bp.push([5, -6.6], [4.4, -6.6], [4.4, -.1]);
  const body = mesh([turned(bp, 80), A.map(a => rod(.62, -6.6, 0, Math.cos(a) * 4.75, Math.sin(a) * 4.75))], M.alu);
  const head = group(mesh([turned([[4.4, -6.7], [5, -6.7], [5, -9], [4.5, -9.6], [0, -9.6]], 80), e.slice(2).map(x => x.alu), box(5.6, 3, 2.6, 0, 4.6, -8.2, .5)], M.alu), mesh(e.slice(2).map(x => x.bush), M.steel),
    mesh([[-1.4, 1], [1.4, .75]].map(([x, r]) => new THREE.CylinderGeometry(r, r, 1.2, 32).translate(x, 6.3, -8.2)), M.machined), mesh([[-1.4, .66], [1.4, .46]].map(([x, r]) => new THREE.CylinderGeometry(r, r, .1, 32).translate(x, 6.9, -8.2)), M.hole), mesh(A.map(a => bolt(Math.cos(a) * 3.7, Math.sin(a) * 3.7, -9.6, .3, -1)), M.zinc));
  part(plate, { 0: 17 }, 'spin'); part(pu, { 0: 13 }, 'spin'); part(coil, { 0: 9.5 }); part(front, { 0: 5.5 });
  part(swash, { 1: .8 }, 'spin'); part(pist, { 1: -3 }); part(body, { 1: -8.5 }); part(head, { 1: -8.5, 2: -5 });
  return { root, parts, spin };
}

// ---------------------------------------------------------------- 6. battery: lid lifts off six cells
function battery() {
  const { root, parts, spin, part } = kit();
  const wall = (w, h, d, x, y, z) => box(w, h, d, x, y, z, .18);
  const caseB = mesh([wall(24, 15, .5, 0, 0, 8.4), wall(24, 15, .5, 0, 0, -8.4), wall(.5, 15, 17, 11.8, 0, 0), wall(.5, 15, 17, -11.8, 0, 0), wall(24, .6, 17, 0, -7.3, 0), wall(24.6, 1, 17.7, 0, -6.9, 0), wall(24.6, .8, 17.7, 0, 6.6, 0).scale(1, 1, 1)].slice(0, 6).concat([[8.75, -8.75].map(z => wall(24.4, .8, .5, 0, 6.6, z)), [12.05, -12.05].map(x => wall(.5, .8, 17.6, x, 6.6, 0))].flat()), M.plastic);
  const rib = mesh(Array.from({ length: 15 }, (_, i) => [8.7, -8.7].map(z => box(.35, 9.5, .3, -10.5 + i * 1.5, -.6, z, .1))), M.plastic);
  const cells = Array.from({ length: 6 }, (_, c) => { const x = -9.6 + c * 3.84; return group(mesh(Array.from({ length: 7 }, (_, i) => box(.2, 12, 15.4, x - 1.5 + i * .5, -.6, 0, .04)), c % 2 ? M.lam : M.steel), mesh([box(3.3, .7, 1.2, x, 5.9, c % 2 ? 5 : -5, .15)], M.zinc)); });
  const lid = group(mesh([box(24.8, 2.2, 17.9, 0, 8, 0, .5), box(20, .7, 6.4, 0, 9.2, 0, .3)], M.plastic2), mesh(Array.from({ length: 6 }, (_, i) => new THREE.CylinderGeometry(.85, .85, .4, 32).translate(-8.2 + i * 3.28, 9.6, 0)), M.plastic),
    mesh([-9.6, 9.6].map(x => new THREE.CylinderGeometry(.82, .95, 1.8, 36).translate(x, 9.9, 6)), M.zinc), mesh([-9.6, 9.6].map(x => new THREE.CylinderGeometry(1.5, 1.6, .5, 36).translate(x, 9.2, 6)), M.plastic));
  part(group(caseB, rib)); part(group(...cells), { 0: [0, 9, 0] }); part(lid, { 0: [0, 16, 0] });
  return { root, parts, spin };
}

export const BUILD = { alt12, bsg48, alt24, starter, compressor, battery };
