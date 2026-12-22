// The Pathtråcer field: a still life, a lamp, and the paths its light takes. Ordinary three.js; only about a dozen lines are worked out, when the lamp moves.
import { Scene, PerspectiveCamera, Group, Mesh, InstancedMesh, MeshPhysicalMaterial, MeshBasicMaterial, ShaderMaterial, ShadowMaterial, SphereGeometry, LatheGeometry, PlaneGeometry, CircleGeometry, BufferGeometry, BufferAttribute, DynamicDrawUsage, SpotLight, HemisphereLight, Vector2, Vector3, Color, Matrix4, DoubleSide, BackSide, CanvasTexture, SRGBColorSpace } from 'three';

// place, depth, radius, surface, and the colour of the light that leaves it. Units are millimetres.
const BALLS = [
  { x: -124, z: -6, r: 43, m: { color: '#ffffff', metalness: 1, roughness: .035 }, ray: '#ffffff' },
  { x: -66, z: 58, r: 19, m: { color: '#f4b400', roughness: .28, clearcoat: 1, clearcoatRoughness: .06 }, ray: '#ffd451' },
  { x: 47, z: 34, r: 34, m: { color: '#1c3fe0', roughness: .3, clearcoat: 1, clearcoatRoughness: .04 }, ray: '#7f9bff' },
  { x: 116, z: -34, r: 50, m: { color: '#f4b400', roughness: .34, clearcoat: 1, clearcoatRoughness: .08 }, ray: '#ffd451' },
  { x: 170, z: 36, r: 25, m: { color: '#f7efe4', roughness: .75 }, ray: '#fff3e2' },
  { x: 99, z: 62, r: 12, m: { color: '#4a0b1c', roughness: .25, clearcoat: 1, clearcoatRoughness: .04 }, ray: '#ff9d86' },
];
const CAN = { x: -30, z: -34, r: 47, h: 112 }, LAMP_Z = 46, TILT = .17;
export const COUNT = BALLS.length;

// what the shiny things mirror: a warm studio in the colours of the page, with soft lamps
export function surroundings() {
  const s = new Scene(); s.add(new Mesh(new SphereGeometry(10, 64, 48), new ShaderMaterial({ side: BackSide, vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec3 d;
    vec3 c(float r, float g, float b) { return pow(vec3(r, g, b), vec3(2.2)); }
    float pane(vec2 p, vec2 at, vec2 half_, float soft) { vec2 q = smoothstep(half_ + soft, half_ - soft, abs(p - at)); return q.x * q.y; }
    void main() { vec3 n = normalize(d); vec2 p = vec2(atan(n.x, n.z), asin(clamp(n.y, -1., 1.)));
      vec3 floor_ = mix(c(.95, .52, .4), c(.42, .12, .1), smoothstep(-.05, -1.2, p.y)), wall = mix(c(1., .8, .68), c(.62, .5, .48), smoothstep(-.05, 1.35, p.y)), o = mix(floor_, wall, smoothstep(-.09, .07, p.y));
      o = mix(o, c(.14, .28, .88), pane(p, vec2(-1.15, .82), vec2(.5, .2), .12)); o = mix(o, c(.96, .7, 0.), pane(p, vec2(1.0, .82), vec2(.5, .2), .12));
      o += vec3(1., .96, .9) * (7. * pane(p, vec2(-.62, .62), vec2(.3, .2), .07) + 4.5 * pane(p, vec2(1.75, .3), vec2(.1, .55), .06) + 2. * pane(p, vec2(-2.3, .4), vec2(.35, .3), .2)); gl_FragColor = vec4(o, 1.); }` }))); return s;
}

function speaker() {
  const N = 34, SU = N * 12, R = CAN.r, H = CAN.h, B = 11, prof = []; for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + i / 20 * Math.PI; prof.push([R - B + Math.cos(a) * B, B + Math.sin(a) * B]); } for (let i = 1; i < 18; i++) prof.push([R, B + (H - 2 * B) * i / 18]); for (let i = 0; i <= 10; i++) { const a = i / 20 * Math.PI; prof.push([R - B + Math.cos(a) * B, H - B + Math.sin(a) * B]); } prof.push([26, H]);
  const p = [], ix = []; for (const [r, y] of prof) { const t = Math.min(1, Math.max(0, Math.min(y - 7, H - 7 - y) / 10)), f = t * t * (3 - 2 * t); for (let i = 0; i <= SU; i++) { const a = i / SU * Math.PI * 2, q = r - f * 3.8 * (1 - Math.abs(Math.sin(a * N / 2)) ** .7); p.push(Math.sin(a) * q, y, Math.cos(a) * q); } }
  for (let k = 0; k < prof.length - 1; k++) for (let i = 0; i < SU; i++) { const a = k * (SU + 1) + i, c = a + SU + 1; ix.push(a, a + 1, c, a + 1, c + 1, c); }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
const glow = stops => { const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }), x = c.getContext('2d'), g = x.createRadialGradient(128, 128, 0, 128, 128, 128); for (const [t, q] of stops) g.addColorStop(t, q); x.fillStyle = g; x.fillRect(0, 0, 256, 256); const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t; };

export function light(env) {
  const scene = new Scene(), cam = new PerspectiveCamera(15, 1, 10, 9000), g = new Group(); scene.add(cam, g); scene.environment = env; scene.environmentIntensity = .62; scene.environmentRotation.x = TILT;
  const sun = new SpotLight(0xfff8ef, 3.7, 0, .62, .6, 0); g.add(sun, sun.target, new HemisphereLight(0xffffff, 0xf28a6b, .5)); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 9; sun.shadow.blurSamples = 20; sun.shadow.bias = -.0004; sun.shadow.camera.near = 200; sun.shadow.camera.far = 1100;
  const solid = (geo, o) => { const m = new Mesh(geo, new MeshPhysicalMaterial(o)); m.castShadow = m.receiveShadow = true; g.add(m); return m; }, ball = new SphereGeometry(1, 80, 56), balls = BALLS.map(b => { const m = solid(ball, b.m); m.scale.setScalar(b.r); return m; });
  const can = new Group(); g.add(can); can.position.set(CAN.x, 0, CAN.z); const ring = (pts, o) => solid(new LatheGeometry(pts.map(q => new Vector2(...q)), 128), o);
  can.add(solid(speaker(), { color: '#f7efe4', roughness: .5 }), ring([[0, 106], [26, 106], [26, 112]], { color: '#2c0a10', roughness: .6, side: DoubleSide }), ring([[21.500, 106], [21.500, 120], [21, 121.400], [19.600, 122], [0, 121.400]], { color: '#ffffff', metalness: 1, roughness: .16 }));
  // the floor is only shadows, thinning out towards the back, and a dark touch right under each thing
  const mat = new ShadowMaterial({ color: 0x8a1420, opacity: .62 }); mat.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('void main() {', 'varying float vBack;\nvoid main() { vBack = position.y;'); s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vBack;\nvoid main() {').replace('#include <tonemapping_fragment>', 'gl_FragColor.a *= smoothstep(260., 40., vBack);\n#include <tonemapping_fragment>'); };
  const floor = new Mesh(new PlaneGeometry(1800, 640), mat); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; floor.renderOrder = 1; g.add(floor);
  const over = o => new MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, ...o }), dark = glow([[0, 'rgba(90,8,20,.85)'], [.45, 'rgba(100,10,22,.45)'], [1, 'rgba(110,12,24,0)']]), under = [...BALLS.map(b => [b.x, b.z, b.r * .95]), [CAN.x, CAN.z, CAN.r * 1.28]].map(([x, z, r]) => { const m = new Mesh(new PlaneGeometry(2, 2), over({ map: dark })); m.rotation.x = -Math.PI / 2; m.scale.setScalar(r); m.position.set(x, .3, z); m.renderOrder = 2; g.add(m); return m; });
  // lamp: a bulb, its glow, and the wide warm light it throws on the field behind
  const hot = glow([[0, 'rgba(255,255,255,1)'], [.16, 'rgba(255,248,232,.8)'], [.45, 'rgba(255,226,190,.25)'], [1, 'rgba(255,215,180,0)']]);
  const wash = new Mesh(new PlaneGeometry(820, 820), new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uO: { value: 0 } }, vertexShader: 'varying vec2 q; void main() { q = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 q; uniform float uO; void main() { float r = length(q), a = max(0., exp(-r * r * 5.) - .0067) * uO, n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5; gl_FragColor = vec4(vec3(1., .82, .66) , a + n / 110. * step(.004, a)); }' })), halo = new Mesh(new PlaneGeometry(74, 74), over({ map: hot })), bulb = new Mesh(new CircleGeometry(7.500, 48), over({ color: 0xffffff })); wash.renderOrder = 0; halo.renderOrder = 8; bulb.renderOrder = 9; for (const m of [wash, halo, bulb]) m.rotation.x = -TILT; g.add(wash, halo, bulb);
  // paths: every stretch is one thin strip, every place the light lands a small spark
  const MAX = (COUNT + 1) * 4, pos = new Float32Array(MAX * 12), col = new Float32Array(MAX * 16), ix = []; for (let i = 0; i < MAX; i++) ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2); const lines = new BufferGeometry(); lines.setAttribute('position', new BufferAttribute(pos, 3).setUsage(DynamicDrawUsage)); lines.setAttribute('color', new BufferAttribute(col, 4).setUsage(DynamicDrawUsage)); lines.setIndex(ix);
  const rays = new Mesh(lines, over({ vertexColors: true, side: DoubleSide })), sparks = new InstancedMesh(new PlaneGeometry(1, 1).rotateX(-TILT), over({ map: hot, depthTest: false }), MAX); rays.frustumCulled = sparks.frustumCulled = false; rays.renderOrder = 6; sparks.renderOrder = 7; g.add(rays, sparks);
  const tint = BALLS.map(b => new Color(b.ray)), WHITE = new Color('#ffffff'), CREAM = new Color('#fff1df'), eye = new Vector3(0, Math.sin(TILT), Math.cos(TILT)), P = new Vector3(), D = new Vector3(), Q = new Vector3(), N = new Vector3(), U = new Vector3(), M = new Matrix4();
  const AIM = [[-.1, .5], [.1, .3], [-.2, .62], [-.42, .52], [-.2, .5], [0, .4], [-.3, .35]];

  function trace(o, thick) {
    let n = 0, k = 0, ground = false; const aims = [...BALLS.map((b, i) => [b.x, b.r + o.hop[i], b.z, b.r]), [CAN.x, 60, CAN.z, CAN.r]];
    aims.forEach(([ax, ay, az, r], j) => {
      P.set(o.lx, o.ly, LAMP_Z); const [u, v] = AIM[j]; D.set(ax + r * u, ay + r * v, az + r * .3).sub(P).normalize(); let left = o.grow * 900, power = o.bright, c = WHITE;
      for (let b = 0; b < 4 && left > 0 && power > .03; b++) {
        let t = b ? 420 : 900, next = null; const land = (d, x, y, z, q) => { if (d > .05 && d < t) { t = d; N.set(x, y, z); next = q; } };
        if (D.y < 0) land(-P.y / D.y, 0, 1, 0, c); const f = t; 
        BALLS.forEach((q, i) => { const oy = q.r + o.hop[i], x = P.x - q.x, y = P.y - oy, z = P.z - q.z, h = x * D.x + y * D.y + z * D.z, e = h * h - (x * x + y * y + z * z - q.r * q.r); if (e > 0 && h < 0) { const d = -h - Math.sqrt(e); land(d, (x + D.x * d) / q.r, (y + D.y * d) / q.r, (z + D.z * d) / q.r, tint[i]); } });
        { const x = P.x - CAN.x, z = P.z - CAN.z, a = D.x * D.x + D.z * D.z, h = x * D.x + z * D.z, e = h * h - a * (x * x + z * z - CAN.r * CAN.r); if (e > 0 && h < 0) { const d = (-h - Math.sqrt(e)) / a, y = P.y + D.y * d; if (y > 0 && y < CAN.h) land(d, (x + D.x * d) / CAN.r, 0, (z + D.z * d) / CAN.r, CREAM); } if (D.y < 0) { const d = (CAN.h - P.y) / D.y; if (Math.hypot(x + D.x * d, z + D.z * d) < CAN.r) land(d, 0, 1, 0, CREAM); } }
        const len = Math.min(t, left), fade = b ? Math.exp(-len / 95) : .72, w = thick * (b ? .85 : 1); Q.copy(P).addScaledVector(D, len); U.crossVectors(D, eye).normalize().multiplyScalar(w);
        for (const [i, p, s, a] of [[0, P, 1, power], [1, P, -1, power], [2, Q, 1, power * fade], [3, Q, -1, power * fade]]) { pos.set([p.x + U.x * s, p.y + U.y * s, p.z + U.z * s], n * 12 + i * 3); col.set([c.r, c.g, c.b, a], n * 16 + i * 4); } n++;
        ground = t === f && next; if (!next || len < t || ground) break; const size = (b ? 13 : 20) * Math.sqrt(power); if (k < MAX) sparks.setMatrixAt(k++, M.makeScale(size, size, size).setPosition(Q)); power *= fade * (b ? .6 : 1.15); left -= t; P.copy(Q).addScaledVector(N, .05); D.addScaledVector(N, -2 * D.dot(N)).normalize(); c = next;
      }
    }); lines.setDrawRange(0, n * 6); lines.attributes.position.needsUpdate = lines.attributes.color.needsUpdate = true; sparks.count = k; sparks.instanceMatrix.needsUpdate = true;
  }
  return {
    scene, cam, g,
    // o: lamp position lx ly, how far the light has come, brightness, and how high each ball is
    pose(o) {
      balls.forEach((m, i) => { const h = o.hop[i]; m.position.set(BALLS[i].x, BALLS[i].r + h, BALLS[i].z); under[i].material.opacity = Math.max(.15, 1 - h / 40); });
      const on = Math.min(1, o.grow * 3); for (const m of [halo, bulb]) { m.position.set(o.lx, o.ly, LAMP_Z); m.material.opacity = on; } wash.position.set(o.lx, o.ly, -160); wash.material.uniforms.uO.value = on * (.5 + .32 * o.bright);
      // the lamp that shades sits where the bulb is, but further towards the viewer, so shadows stay calm
      const a = Math.max(-1.1, Math.min(1.1, o.lx / 190)); sun.position.set(a * 430, 330 + Math.min(170, o.ly), 330 - 60 * Math.abs(a)); sun.target.position.set(20, 20, 0); trace(o, .75 / o.s + .14);
    },
  };
}
