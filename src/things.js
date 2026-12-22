// Everything in 3D, drawn on one see-through canvas above the fields, so that the holder can reach across the seam.
import { WebGLRenderer, Scene, PerspectiveCamera, PMREMGenerator, DirectionalLight, HemisphereLight, MeshStandardMaterial, BufferGeometry, BufferAttribute, DynamicDrawUsage, Mesh, Group, ACESFilmicToneMapping, NeutralToneMapping, VSMShadowMap, DoubleSide } from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { light, surroundings } from './light.js';
import { holder, screw, derive, turnOf, DEF, KNOB } from './holder.js';

class Live extends BufferGeometry {
  set(m) {
    const n = m.p.length, k = m.i.length;
    if (!this.index || this.index.array.length < k || this.attributes.position.array.length < n) { this.dispose(); const a = Math.ceil(n * 1.6 / 3) * 3; for (const s of ['position', 'normal']) this.setAttribute(s, new BufferAttribute(new Float32Array(a), 3).setUsage(DynamicDrawUsage)); this.setIndex(new BufferAttribute(new Uint32Array(Math.ceil(k * 1.6)), 1).setUsage(DynamicDrawUsage)); }
    this.attributes.position.array.set(m.p); this.attributes.normal.array.set(m.n); this.index.array.set(m.i); for (const b of [this.attributes.position, this.attributes.normal, this.index]) b.needsUpdate = true; this.setDrawRange(0, k);
  }
}
const FOV = 15, TAN = Math.tan(FOV / 2 * Math.PI / 180);
export function things(canvas, ready) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); renderer.toneMapping = ACESFilmicToneMapping; renderer.autoClear = false;
  const pm = new PMREMGenerator(renderer), env = pm.fromScene(new RoomEnvironment(), .06).texture, C = light(pm.fromScene(surroundings(), .01).texture); pm.dispose(); renderer.shadowMap.enabled = true; renderer.shadowMap.type = VSMShadowMap; let W = 1, H = 1;
  const set = (tint, turn) => { const scene = new Scene(), cam = new PerspectiveCamera(FOV, 1, 10, 9000), key = new DirectionalLight(0xffffff, 3), rim = new DirectionalLight(tint, 3.8); scene.environment = env; scene.environmentIntensity = .55; scene.environmentRotation.y = turn; key.position.set(-1.1, 1.6, 1.2); rim.position.set(1.6, .8, -1.2); cam.add(key, rim, key.target, rim.target); const g = new Group(); g.rotation.order = 'ZXY'; scene.add(cam, new HemisphereLight(0xffffff, tint, .45), g); return { scene, cam, g }; };
  const A = set(0xdfe7ff, 3.9), B = set(0xfff1cf, 3.9), plastic = () => new MeshStandardMaterial({ color: 0x111217, roughness: .46, side: DoubleSide });
  const mat = plastic(), body = new Mesh(new Live(), mat), bolt = new Mesh(new Live(), mat); body.frustumCulled = bolt.frustumCulled = false; A.g.add(body, bolt); let made = '', D = null, here = false;
  new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load('assets/model/grip-lite.glb', g => { const m = plastic(); m.roughness = .52; g.scene.traverse(o => { if (o.isMesh) { o.material = m; o.frustumCulled = false; } }); B.g.add(g.scene); renderer.compile(B.scene, B.cam); here = true; ready?.(); }, undefined, e => { console.warn('The side grip could not be shown.', e); document.documentElement.classList.add('fail'); });
  // puts a set on the page: where its middle sits in pixels, how many pixels a millimetre is, and how it is turned
  const place = (s, o) => { const ht = H / o.s, dist = ht / 2 / TAN; s.cam.aspect = W / H; s.cam.near = Math.max(5, dist - 500); s.cam.far = dist + 500; s.cam.position.set(0, 0, dist); s.cam.setViewOffset(W, H, W / 2 - o.x, H / 2 - o.y, W, H); s.g.rotation.set(o.ph, o.th, o.rz || 0); renderer.clearDepth(); renderer.render(s.scene, s.cam); };
  return {
    size(w, h) { W = w; H = h; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2, Math.sqrt(5e6 / (w * h)))); renderer.setSize(W, H, false); },
    draw(a, b, c) {
      const k = [a.reach, a.round, a.seat, a.width].map(v => v.toFixed(1)).join(); if (k !== made) { made = k; const p = { ...DEF, desk_max: 34, screw_reach: a.reach, top_end_round: a.round, jaw_end_round: a.round, seat_round: a.seat, width: a.width }; D = derive(p); body.geometry.set(holder(p, 30)); bolt.geometry.set(screw(p, 30)); }
      bolt.position.set(D.screw_reach, a.tip - KNOB - D.screwL, 0); bolt.rotation.y = turnOf(D, a.tip); for (const m of [body, bolt]) m.position.y = (m === bolt ? a.tip - KNOB - D.screwL : 0) + 22;
      renderer.clear(); if (c.s > .01) { C.pose(c); renderer.toneMapping = NeutralToneMapping; renderer.setScissor(0, 0, W, H - c.seam); renderer.setScissorTest(true); place(C, c); renderer.setScissorTest(false); renderer.toneMapping = ACESFilmicToneMapping; } if (here && b.s > .01) place(B, b); if (a.s > .01) place(A, a);
    },
  };
}
