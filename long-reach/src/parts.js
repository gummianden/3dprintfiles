// Things both 3D views use: shapes that can be rebuilt while they are shown, black plastic, the wooden desk and thick lines.
import { BufferGeometry, BufferAttribute, DynamicDrawUsage, MeshStandardMaterial, Mesh, Group, Shape, ExtrudeGeometry, EdgesGeometry, CanvasTexture, SRGBColorSpace, RepeatWrapping, DoubleSide, DirectionalLight, HemisphereLight, PMREMGenerator, Vector2 } from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';

// a geometry with room to grow, so that a new size does not mean new memory
export class Live extends BufferGeometry {
  set(m) {
    const n = m.p.length, k = m.i.length;
    if (!this.index || this.index.array.length < k || this.attributes.position.array.length < n) { this.dispose(); const a = Math.ceil(n * 1.7 / 3) * 3; for (const s of ['position', 'normal']) this.setAttribute(s, new BufferAttribute(new Float32Array(a), 3).setUsage(DynamicDrawUsage)); this.setIndex(new BufferAttribute(new Uint32Array(Math.ceil(k * 1.7)), 1).setUsage(DynamicDrawUsage)); }
    this.attributes.position.array.set(m.p); this.attributes.normal.array.set(m.n); this.index.array.set(m.i);
    for (const b of [this.attributes.position, this.attributes.normal, this.index]) b.needsUpdate = true; this.setDrawRange(0, k); return this;
  }
}
export const plastic = () => new MeshStandardMaterial({ color: 0x101116, roughness: .46, side: DoubleSide, transparent: true, forceSinglePass: true });
export function light(renderer, scene, camera, tint = 0xffffff) {
  const pm = new PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .06).texture; scene.environmentIntensity = .5; scene.environmentRotation.y = 3.9; pm.dispose();
  const key = new DirectionalLight(0xffffff, 3), rim = new DirectionalLight(tint, 3.6); key.position.set(-1.1, 1.6, 1.2); rim.position.set(1.6, .8, -1.2); camera.add(key, rim, key.target, rim.target); scene.add(camera, new HemisphereLight(0xffffff, tint, .4));
}
export const lines = (pos, color, width) => { const m = new LineMaterial({ color, linewidth: width, transparent: true }), s = new LineSegments2(new LineSegmentsGeometry().setPositions(pos), m); s.frustumCulled = false; return s; };

// oak, drawn once: boards with their own grain and a few knots
let oak; function wood() {
  if (oak) return oak; const w = 2048, h = 1024, c = Object.assign(document.createElement('canvas'), { width: w, height: h }), x = c.getContext('2d'); let seed = 11; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let b = 0; b < 4; b++) {
    const y0 = b * h / 4, bh = h / 4, tone = R(); x.save(); x.beginPath(); x.rect(0, y0, w, bh); x.clip(); x.fillStyle = `rgb(${206 + tone * 18 | 0},${152 + tone * 18 | 0},${92 + tone * 14 | 0})`; x.fillRect(0, y0, w, bh);
    const knots = Array.from({ length: 2 }, () => [R() * w, y0 + bh * (.25 + R() * .5), 18 + R() * 26]);
    for (let i = 0; i < 150; i++) { const at = y0 - 20 + (bh + 40) * i / 150 + R() * 3, f = .0016 + R() * .0006, ph = b * 2 + i * .012, dark = R(); x.strokeStyle = dark > .35 ? `rgba(112,66,28,${.05 + R() * .24})` : `rgba(250,216,168,${.08 + R() * .2})`; x.lineWidth = .5 + R() * 2.4; x.beginPath();
      for (let u = 0; u <= w; u += 12) { let y = at + Math.sin(u * f + ph) * 13 + Math.sin(u * f * 3.7 + ph * 2) * 4; for (const [kx, ky, kr] of knots) { const dx = (u - kx) / (kr * 3.4), dy = y - ky; y += Math.sign(dy || 1) * kr * Math.exp(-dx * dx - (dy / (kr * 1.7)) ** 2); } x.lineTo(u, y); } x.stroke(); }
    for (const [kx, ky, kr] of knots) for (let q = 0; q < 5; q++) { x.strokeStyle = `rgba(92,50,20,${.45 - q * .06})`; x.lineWidth = 1.6; x.beginPath(); x.ellipse(kx, ky, kr * (.25 + q * .2), kr * (.12 + q * .12), 0, 0, 7); x.stroke(); }
    x.fillStyle = 'rgba(70,38,14,.5)'; x.fillRect(0, y0, w, 1.6); x.restore();
  }
  oak = new CanvasTexture(c); oak.colorSpace = SRGBColorSpace; oak.wrapS = oak.wrapT = RepeatWrapping; oak.anisotropy = 8; oak.rotation = Math.PI / 2; oak.repeat.set(1 / 420, 1 / 210); return oak;
}
// A desk you can see through. Its underside may slope up towards the front edge.
export function desk(depth, length, color, width = 1.6) {
  const g = new Group(), mat = new MeshStandardMaterial({ map: wood(), color: 0x9c8674, roughness: .7, envMapIntensity: .6, transparent: true, opacity: .5, depthWrite: false }), mesh = new Mesh(new BufferGeometry(), mat); mesh.renderOrder = 5; let edge = null, was = ''; g.add(mesh); g.mat = mat;
  g.shape = (thick, slope) => {
    const key = thick.toFixed(2) + '|' + slope.toFixed(2); if (key === was) return; was = key; const front = slope > .5 ? Math.max(6, thick * .32) : thick, P = slope > .5 ? [[0, 0], [depth, 0], [depth, -thick], [slope, -thick], [0, -front]] : [[0, 0], [depth, 0], [depth, -thick], [0, -thick]];
    const e = new ExtrudeGeometry(new Shape(P.map(q => new Vector2(...q))), { depth: length, bevelEnabled: false }).translate(0, 0, -length / 2), u = e.attributes.uv, n = e.attributes.normal, p = e.attributes.position; for (let i = 0; i < u.count; i++) Math.abs(n.getZ(i)) > .5 ? u.setXY(i, p.getX(i), p.getY(i)) : u.setXY(i, p.getX(i) - p.getY(i), p.getZ(i));
    mesh.geometry.dispose(); mesh.geometry = e; const pos = [...new EdgesGeometry(e, 8).attributes.position.array]; if (!edge) { edge = lines(pos, color, width); edge.renderOrder = 6; g.add(edge); g.edge = edge.material; } else { edge.geometry.dispose(); edge.geometry = new LineSegmentsGeometry().setPositions(pos); }
  };
  return g;
}
